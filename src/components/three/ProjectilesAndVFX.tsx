import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import {
  CombatState,
  ProjectileVisualKind,
  samplePhoenixFireball,
} from '../../game/combatSim';
import { getProjectilePrototype } from './arenaGeometryCache';
import { getSuddenDeathLavaTexture } from './textures';

interface ProjectilesAndVFXProps {
  combatRef: React.MutableRefObject<CombatState>;
}

interface ActiveProjMeta {
  id: number;
  visualKind: ProjectileVisualKind;
  initX: number;
  initZ: number;
  initYaw: number;
}

const MAX_AOE = 4;
const MAX_PHOENIX_FIREBALLS = 2;
const MAX_SLASHES = 4;
const MAX_SPARKS = 80;

export const PHOENIX_FIREBALL_VERT = /* glsl */ `
  uniform float uTime;
  uniform float uIntensity;
  varying vec2 vUv;
  varying vec3 vWorldNormal;
  varying vec3 vWorldPos;

  void main() {
    vUv = uv;
    float boil =
      sin(position.x * 5.2 + uTime * 9.0) *
      cos(position.y * 5.8 - uTime * 8.2) *
      sin(position.z * 5.2 + uTime * 7.6);
    vec3 displaced = position + normal * (boil * 0.048 * uIntensity);
    vec4 wp = modelMatrix * vec4(displaced, 1.0);
    vWorldPos = wp.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

export const PHOENIX_FIREBALL_FRAG = /* glsl */ `
  uniform sampler2D uLavaTex;
  uniform float uTime;
  uniform float uIntensity;
  uniform float uFlash;
  uniform float uDarkTint;
  varying vec2 vUv;
  varying vec3 vWorldNormal;
  varying vec3 vWorldPos;

  void main() {
    vec3 viewDir = normalize(cameraPosition - vWorldPos);
    float ndv = abs(dot(normalize(vWorldNormal), viewDir));
    float fresnel = pow(1.0 - clamp(ndv, 0.0, 1.0), 1.55);

    vec2 uv1 = vUv * vec2(2.4, 1.8) + vec2(uTime * 0.24, -uTime * 0.42);
    vec2 uv2 = vUv * vec2(3.6, 2.5) + vec2(-uTime * 0.31, -uTime * 0.56);
    float n1 = texture2D(uLavaTex, uv1).r;
    float n2 = texture2D(uLavaTex, uv2).g;
    float plasma = clamp(n1 * 0.58 + n2 * 0.52, 0.0, 1.0);

    // Light Phoenix: deep volcanic red -> fiery red-orange -> blazing orange -> rich golden-yellow (no white!)
    vec3 lightDeep  = vec3(0.68, 0.06, 0.01);
    vec3 lightMid   = vec3(0.95, 0.24, 0.02);
    vec3 lightOrng  = vec3(1.00, 0.50, 0.04);
    vec3 lightGold  = vec3(1.00, 0.82, 0.14);

    // Dark Shapeshifter-Phoenix: shadow-crimson -> blood-magenta -> ember-orange -> dark amber
    vec3 darkDeep   = vec3(0.34, 0.03, 0.14);
    vec3 darkMid    = vec3(0.82, 0.07, 0.22);
    vec3 darkOrng   = vec3(0.96, 0.28, 0.06);
    vec3 darkGold   = vec3(0.98, 0.58, 0.16);

    vec3 c0 = mix(lightDeep, darkDeep, uDarkTint);
    vec3 c1 = mix(lightMid, darkMid, uDarkTint);
    vec3 c2 = mix(lightOrng, darkOrng, uDarkTint);
    vec3 c3 = mix(lightGold, darkGold, uDarkTint);

    float heat = clamp(plasma * 0.72 + fresnel * 0.48 + uFlash * 0.34, 0.0, 1.0);
    vec3 fireCol = mix(c0, c1, smoothstep(0.06, 0.36, heat));
    fireCol = mix(fireCol, c2, smoothstep(0.34, 0.68, heat));
    fireCol = mix(fireCol, c3, smoothstep(0.66, 0.98, heat));

    float floorFade = smoothstep(-0.04, 0.24, vWorldPos.y);
    float alpha = (0.48 + plasma * 0.22 + fresnel * 0.42 + uFlash * 0.18) * floorFade * uIntensity;
    gl_FragColor = vec4(fireCol, clamp(alpha, 0.0, 0.94));
  }
`;

/**
 * Renders a cached, pre-merged 3D projectile prototype (ZERO allocations on spawn, dispose={null}).
 */
const CachedProjectileMesh: React.FC<{ visualKind: ProjectileVisualKind }> = React.memo(
  ({ visualKind }) => {
    const meshes = useMemo(() => getProjectilePrototype(visualKind), [visualKind]);
    return (
      <>
        {meshes.map((entry, idx) => (
          <mesh
            key={idx}
            geometry={entry.geometry}
            material={entry.material}
            renderOrder={entry.material.transparent ? 14 : 0}
            dispose={null}
          />
        ))}
      </>
    );
  }
);

/**
 * High-performance VFX renderer:
 * - 15 bespoke unit-specific 3D projectiles using centrally cached merged prototypes (0 allocations!)
 * - All 80 sparks/crystal shards rendered in 1 single InstancedMesh (80 draw calls -> 1 draw call!)
 * - Shared geometries for AoE explosion/scream rings and melee slash arcs.
 */
export const ProjectilesAndVFX: React.FC<ProjectilesAndVFXProps> = React.memo(({ combatRef }) => {
  const [activeProjs, setActiveProjs] = useState<ActiveProjMeta[]>([]);
  const projIdsRef = useRef<number[]>([]);
  const projGroupMapRef = useRef<Map<number, THREE.Group>>(new Map());

  const aoeGroupRefs = useRef<Array<THREE.Group | null>>([]);
  const aoeRingMats = useRef<Array<THREE.MeshBasicMaterial | null>>([]);
  const aoeInnerRingMats = useRef<Array<THREE.MeshBasicMaterial | null>>([]);
  const aoeDomeMats = useRef<Array<THREE.MeshBasicMaterial | null>>([]);

  const phoenixGroupRefs = useRef<Array<THREE.Group | null>>([]);
  const phoenixOuterMeshRefs = useRef<Array<THREE.Mesh | null>>([]);
  const phoenixCoreMeshRefs = useRef<Array<THREE.Mesh | null>>([]);
  const phoenixCoronaMeshRefs = useRef<Array<THREE.Mesh | null>>([]);
  const phoenixGroundRimRefs = useRef<Array<THREE.Mesh | null>>([]);
  const phoenixCoreMats = useRef<Array<THREE.MeshBasicMaterial | null>>([]);
  const phoenixCoronaMats = useRef<Array<THREE.MeshBasicMaterial | null>>([]);
  const phoenixGroundRimMats = useRef<Array<THREE.MeshBasicMaterial | null>>([]);

  const slashRefs = useRef<Array<THREE.Mesh | null>>([]);
  const slashMats = useRef<Array<THREE.MeshBasicMaterial | null>>([]);

  const sparkInstancedRef = useRef<THREE.InstancedMesh>(null);
  const dummyObj = useMemo(() => new THREE.Object3D(), []);
  const tmpColor = useMemo(() => new THREE.Color(), []);
  const lavaTex = useMemo(() => getSuddenDeathLavaTexture(), []);

  // Shared VFX geometries & Phoenix fireball shader materials (disposed cleanly on combat unmount)
  const sharedGeos = useMemo(() => {
    const aoeOuterRing = new THREE.RingGeometry(0.74, 1.0, 32);
    const aoeInnerRing = new THREE.RingGeometry(0.42, 0.56, 28);
    const aoeDome = new THREE.SphereGeometry(0.92, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2);
    const phoenixOuterSphere = new THREE.SphereGeometry(1, 32, 22);
    const phoenixCoreSphere = new THREE.SphereGeometry(0.48, 20, 14);
    const phoenixCoronaSphere = new THREE.SphereGeometry(1.06, 24, 16);
    const phoenixGroundRim = new THREE.RingGeometry(0.91, 1.0, 36);
    const phoenixOuterMats = Array.from({ length: MAX_PHOENIX_FIREBALLS }, () =>
      new THREE.ShaderMaterial({
        vertexShader: PHOENIX_FIREBALL_VERT,
        fragmentShader: PHOENIX_FIREBALL_FRAG,
        uniforms: {
          uLavaTex: { value: lavaTex },
          uTime: { value: 0 },
          uIntensity: { value: 1 },
          uFlash: { value: 0 },
          uDarkTint: { value: 0 },
        },
        transparent: true,
        depthWrite: false,
        toneMapped: false,
      })
    );
    const slashArc = new THREE.RingGeometry(0.82, 1.82, 22, 1, -Math.PI * 0.48, Math.PI * 0.96);
    const sparkGeo = new THREE.OctahedronGeometry(0.6, 0);
    const sparkMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    });
    return {
      aoeOuterRing,
      aoeInnerRing,
      aoeDome,
      phoenixOuterSphere,
      phoenixCoreSphere,
      phoenixCoronaSphere,
      phoenixGroundRim,
      phoenixOuterMats,
      slashArc,
      sparkGeo,
      sparkMat,
    };
  }, [lavaTex]);

  // Pre-seed instanceColor on mount so USE_INSTANCING_COLOR compiles during the portal veil hold (no first-hit hitch!)
  useEffect(() => {
    const sparkInst = sparkInstancedRef.current;
    if (sparkInst) {
      tmpColor.set('#ffffff');
      sparkInst.setColorAt(0, tmpColor);
      if (sparkInst.instanceColor) sparkInst.instanceColor.needsUpdate = true;
      sparkInst.count = 0;
    }
  }, [tmpColor]);

  useEffect(() => {
    return () => {
      sharedGeos.aoeOuterRing.dispose();
      sharedGeos.aoeInnerRing.dispose();
      sharedGeos.aoeDome.dispose();
      sharedGeos.phoenixOuterSphere.dispose();
      sharedGeos.phoenixCoreSphere.dispose();
      sharedGeos.phoenixCoronaSphere.dispose();
      sharedGeos.phoenixGroundRim.dispose();
      sharedGeos.phoenixOuterMats.forEach((m) => m.dispose());
      sharedGeos.slashArc.dispose();
      sharedGeos.sparkGeo.dispose();
      sharedGeos.sparkMat.dispose();
    };
  }, [sharedGeos]);

  useFrame((state) => {
    const sim = combatRef.current;
    const t = state.clock.elapsedTime;

    // 1. Sync active projectile React list ONLY when IDs change (zero per-frame string/array allocations!)
    const prevIds = projIdsRef.current;
    const projs = sim.projectiles;
    let changed = prevIds.length !== projs.length;
    if (!changed) {
      for (let i = 0; i < projs.length; i++) {
        if (prevIds[i] !== projs[i].id) {
          changed = true;
          break;
        }
      }
    }
    if (changed) {
      projIdsRef.current = projs.map((p) => p.id);
      setActiveProjs(
        projs.map((p) => ({
          id: p.id,
          visualKind: p.visualKind,
          initX: p.x,
          initZ: p.z,
          initYaw: Math.atan2(p.vx, p.vz),
        }))
      );
    }

    // Update every active projectile's transform & weapon-specific flight animation at 60 FPS!
    for (const p of sim.projectiles) {
      const grp = projGroupMapRef.current.get(p.id);
      if (!grp) continue;

      const travelYaw = Math.atan2(p.vx, p.vz);
      grp.position.set(p.x, 0.78, p.z);

      if (
        p.visualKind === 'boulder_light' ||
        p.visualKind === 'boulder_dark' ||
        p.visualKind === 'elem_earth'
      ) {
        grp.position.y = 0.78 + Math.sin(p.age * 7) * 0.14;
        grp.rotation.set(p.age * 8.5, travelYaw + p.age * 5.2, p.age * 6.3);
      } else if (p.visualKind === 'whirlwind' || p.visualKind === 'elem_air') {
        grp.rotation.set(0, p.age * 16, 0);
      } else if (p.visualKind === 'lightning_bolt') {
        grp.rotation.set(0, travelYaw, Math.sin(t * 48 + p.id) * 0.65);
        const pulse = 0.92 + Math.sin(t * 55) * 0.14;
        grp.scale.set(pulse, pulse, 1);
      } else if (
        p.visualKind === 'fireball' ||
        p.visualKind === 'fiery_breath' ||
        p.visualKind === 'elem_fire'
      ) {
        grp.rotation.set(0, travelYaw, p.age * 9);
        const flicker = 0.95 + Math.sin(t * 32 + p.id) * 0.12;
        grp.scale.setScalar(flicker);
      } else {
        grp.rotation.set(0, travelYaw, 0);
        grp.scale.setScalar(1);
      }
    }

    // 2. Multi-Layered Banshee Sonic Rings + Authentic Volumetric Phoenix Fireballs
    let bansheeSlot = 0;
    let phoenixSlot = 0;

    for (let i = 0; i < sim.aoeRings.length; i++) {
      const ring = sim.aoeRings[i];

      if (ring.kind === 'phoenix') {
        if (phoenixSlot >= MAX_PHOENIX_FIREBALLS) continue;
        const slot = phoenixSlot++;
        const grp = phoenixGroupRefs.current[slot];
        if (!grp) continue;

        const owner = ring.ownerRole === 'attacker' ? sim.attacker : sim.defender;
        const isDarkMimic = owner.isShapeshifter;

        const sample = samplePhoenixFireball(ring.elapsed, ring.duration, ring.radius);
        const r = Math.max(0.25, sample.fireballRadius);
        const vertR = Math.min(r * 0.56, 2.05);
        const centerY = Math.min(r * 0.42, 1.32);

        grp.visible = true;
        grp.position.set(ring.x, 0, ring.z);

        const outerMat = sharedGeos.phoenixOuterMats[slot];
        outerMat.uniforms.uTime.value = t;
        outerMat.uniforms.uIntensity.value = sample.fireballIntensity;
        outerMat.uniforms.uFlash.value = sample.morphFlash;
        outerMat.uniforms.uDarkTint.value = isDarkMimic ? 1 : 0;

        const outerMesh = phoenixOuterMeshRefs.current[slot];
        if (outerMesh) {
          outerMesh.position.set(0, centerY, 0);
          outerMesh.scale.set(r, vertR, r);
          outerMesh.rotation.y = t * 1.45;
        }

        const coreMesh = phoenixCoreMeshRefs.current[slot];
        if (coreMesh) {
          const coreBoost = 1 + sample.morphFlash * 0.58 + Math.sin(t * 28 + slot) * 0.08;
          coreMesh.position.set(0, centerY, 0);
          coreMesh.scale.set(r * coreBoost, vertR * coreBoost, r * coreBoost);
          coreMesh.rotation.set(t * 2.2, -t * 3.1, 0);
        }
        const coreMat = phoenixCoreMats.current[slot];
        if (coreMat) {
          coreMat.color.set(isDarkMimic ? '#e11d48' : '#f97316');
          coreMat.opacity = Math.min(0.84, (0.48 + sample.morphFlash * 0.28) * sample.fireballIntensity);
        }

        const coronaMesh = phoenixCoronaMeshRefs.current[slot];
        if (coronaMesh) {
          const pulse = 1 + Math.sin(t * 18 + slot * 1.7) * 0.04;
          coronaMesh.position.set(0, centerY, 0);
          coronaMesh.scale.set(r * pulse, vertR * pulse, r * pulse);
          coronaMesh.rotation.y = -t * 2.1;
        }
        const coronaMat = phoenixCoronaMats.current[slot];
        if (coronaMat) {
          coronaMat.color.set(isDarkMimic ? '#be123c' : '#ea580c');
          coronaMat.opacity = (0.15 + sample.morphFlash * 0.14) * sample.fireballIntensity;
        }

        const rimMesh = phoenixGroundRimRefs.current[slot];
        if (rimMesh) {
          rimMesh.scale.set(r, r, 1);
        }
        const rimMat = phoenixGroundRimMats.current[slot];
        if (rimMat) {
          rimMat.color.set(isDarkMimic ? '#f43f5e' : '#f59e0b');
          rimMat.opacity = 0.84 * sample.fireballIntensity;
        }
        continue;
      }

      // Banshee Sonic Scream expanding rings
      if (bansheeSlot >= MAX_AOE) continue;
      const slot = bansheeSlot++;
      const grp = aoeGroupRefs.current[slot];
      if (!grp) continue;
      grp.visible = true;
      grp.position.set(ring.x, 0.08, ring.z);
      grp.scale.set(ring.radius, 1, ring.radius);
      const fade = Math.max(0, 1 - ring.elapsed / ring.duration);
      const rMat = aoeRingMats.current[slot];
      const irMat = aoeInnerRingMats.current[slot];
      const dMat = aoeDomeMats.current[slot];
      if (rMat) {
        rMat.color.set(ring.color);
        rMat.opacity = 0.88 * fade;
      }
      if (irMat) {
        irMat.color.set('#ffe4e6');
        irMat.opacity = 0.72 * fade;
      }
      if (dMat) {
        dMat.color.set('#fb7185');
        dMat.opacity = 0.22 * fade;
      }
    }

    for (let i = bansheeSlot; i < MAX_AOE; i++) {
      const grp = aoeGroupRefs.current[i];
      if (grp) grp.visible = false;
    }
    for (let i = phoenixSlot; i < MAX_PHOENIX_FIREBALLS; i++) {
      const grp = phoenixGroupRefs.current[i];
      if (grp) grp.visible = false;
    }

    // 3. Distinct Sword / Club Melee Slashes (centered on fighter, symmetric front semicircle!)
    for (let i = 0; i < MAX_SLASHES; i++) {
      const mesh = slashRefs.current[i];
      if (!mesh) continue;
      const sl = sim.meleeSlashes[i];
      if (!sl) {
        mesh.visible = false;
        continue;
      }
      mesh.visible = true;
      const progress = sl.elapsed / sl.duration;
      mesh.position.set(sl.x, 0.72, sl.z);
      // Local RingGeometry arc is centered on +X; after Rx(-PI/2), Rz(-sl.angle) aligns +X -> (cos(angle), 0, sin(angle))
      mesh.rotation.set(
        -Math.PI / 2,
        0,
        -sl.angle + (progress - 0.5) * (sl.kind === 'sword' ? 0.36 : 0.28)
      );
      const scale = (sl.kind === 'club' ? 0.92 : 0.85) + progress * 0.28;
      mesh.scale.set(scale, scale, 1);
      const mat = slashMats.current[i];
      if (mat) {
        mat.color.set(sl.kind === 'sword' ? '#bae6fd' : '#f87171');
        mat.opacity = Math.max(0, 1 - progress);
      }
    }

    // 4. All 80 Sparks & Crystal Shards in 1 Single InstancedMesh!
    const sparkInst = sparkInstancedRef.current;
    if (sparkInst) {
      const activeCount = Math.min(MAX_SPARKS, sim.sparks.length);
      sparkInst.count = activeCount;
      for (let i = 0; i < activeCount; i++) {
        const sp = sim.sparks[i];
        const fade = Math.max(0.01, 1 - sp.life / sp.maxLife);
        dummyObj.position.set(sp.x, sp.y, sp.z);
        dummyObj.rotation.set(t * 8 + i, t * 6 + i, 0);
        dummyObj.scale.setScalar(sp.size * fade * 1.8);
        dummyObj.updateMatrix();
        sparkInst.setMatrixAt(i, dummyObj.matrix);
        tmpColor.set(sp.color);
        sparkInst.setColorAt(i, tmpColor);
      }
      if (activeCount > 0) {
        sparkInst.instanceMatrix.needsUpdate = true;
        if (sparkInst.instanceColor) sparkInst.instanceColor.needsUpdate = true;
      }
    }
  });

  return (
    <group>
      {/* Active Unit-Specific 3D Projectiles (cached merged prototypes!) */}
      {activeProjs.map((meta) => (
        <group
          key={meta.id}
          position={[meta.initX, 0.78, meta.initZ]}
          rotation={[0, meta.initYaw, 0]}
          ref={(el) => {
            if (el) projGroupMapRef.current.set(meta.id, el);
            else projGroupMapRef.current.delete(meta.id);
          }}
        >
          <CachedProjectileMesh visualKind={meta.visualKind} />
        </group>
      ))}

      {/* Pooled Multi-Layer AoE Explosion / Sonic Scream Rings */}
      {Array.from({ length: MAX_AOE }).map((_, i) => (
        <group
          key={`aoe_${i}`}
          ref={(el) => {
            aoeGroupRefs.current[i] = el;
          }}
          visible={false}
        >
          <mesh geometry={sharedGeos.aoeOuterRing} rotation={[-Math.PI / 2, 0, 0]} renderOrder={10}>
            <meshBasicMaterial
              ref={(el) => {
                aoeRingMats.current[i] = el;
              }}
              color="#ff6b1a"
              transparent
              opacity={0.85}
              side={THREE.DoubleSide}
              depthWrite={false}
            />
          </mesh>
          <mesh
            geometry={sharedGeos.aoeInnerRing}
            position={[0, 0.05, 0]}
            rotation={[-Math.PI / 2, 0, 0]}
            renderOrder={10}
          >
            <meshBasicMaterial
              ref={(el) => {
                aoeInnerRingMats.current[i] = el;
              }}
              color="#fde047"
              transparent
              opacity={0.7}
              side={THREE.DoubleSide}
              depthWrite={false}
            />
          </mesh>
          <mesh geometry={sharedGeos.aoeDome} position={[0, 0, 0]} renderOrder={10}>
            <meshBasicMaterial
              ref={(el) => {
                aoeDomeMats.current[i] = el;
              }}
              color="#fef08a"
              transparent
              opacity={0.32}
              side={THREE.DoubleSide}
              depthWrite={false}
            />
          </mesh>
        </group>
      ))}

      {/* Pooled Volumetric GPU-Shader Phoenix Fireballs (Phoenix literally transforms into an expanding orb of fire!) */}
      {Array.from({ length: MAX_PHOENIX_FIREBALLS }).map((_, i) => (
        <group
          key={`phoenix_fb_${i}`}
          ref={(el) => {
            phoenixGroupRefs.current[i] = el;
          }}
          visible={false}
        >
          {/* Exact ground damage-radius ember rim */}
          <mesh
            ref={(el) => {
              phoenixGroundRimRefs.current[i] = el;
            }}
            geometry={sharedGeos.phoenixGroundRim}
            position={[0, 0.06, 0]}
            rotation={[-Math.PI / 2, 0, 0]}
            renderOrder={10}
            dispose={null}
          >
            <meshBasicMaterial
              ref={(el) => {
                phoenixGroundRimMats.current[i] = el;
              }}
              color="#fde047"
              transparent
              opacity={0.84}
              side={THREE.DoubleSide}
              depthWrite={false}
              toneMapped={false}
            />
          </mesh>
          {/* Boiling volumetric plasma fireball sphere */}
          <mesh
            ref={(el) => {
              phoenixOuterMeshRefs.current[i] = el;
            }}
            geometry={sharedGeos.phoenixOuterSphere}
            material={sharedGeos.phoenixOuterMats[i]}
            renderOrder={13}
            dispose={null}
          />
          {/* Glowing orange-amber inner fire core (normal blending prevents harsh white blowout!) */}
          <mesh
            ref={(el) => {
              phoenixCoreMeshRefs.current[i] = el;
            }}
            geometry={sharedGeos.phoenixCoreSphere}
            renderOrder={12}
            dispose={null}
          >
            <meshBasicMaterial
              ref={(el) => {
                phoenixCoreMats.current[i] = el;
              }}
              color="#f97316"
              transparent
              opacity={0.54}
              depthWrite={false}
              toneMapped={false}
            />
          </mesh>
          {/* Soft counter-rotating fiery outer corona */}
          <mesh
            ref={(el) => {
              phoenixCoronaMeshRefs.current[i] = el;
            }}
            geometry={sharedGeos.phoenixCoronaSphere}
            renderOrder={14}
            dispose={null}
          >
            <meshBasicMaterial
              ref={(el) => {
                phoenixCoronaMats.current[i] = el;
              }}
              color="#ea580c"
              transparent
              opacity={0.16}
              depthWrite={false}
              blending={THREE.AdditiveBlending}
              toneMapped={false}
            />
          </mesh>
        </group>
      ))}

      {/* Pooled Sword / Club Melee Slash Arcs */}
      {Array.from({ length: MAX_SLASHES }).map((_, i) => (
        <mesh
          key={`slash_${i}`}
          ref={(el) => {
            slashRefs.current[i] = el;
          }}
          geometry={sharedGeos.slashArc}
          renderOrder={14}
          visible={false}
        >
          <meshBasicMaterial
            ref={(el) => {
              slashMats.current[i] = el;
            }}
            color="#ffffff"
            transparent
            opacity={0.85}
            side={THREE.DoubleSide}
            depthWrite={false}
          />
        </mesh>
      ))}

      {/* Single InstancedMesh for ALL 80 Sparks & Crystal Shards (1 Draw Call!) */}
      <instancedMesh
        ref={sparkInstancedRef}
        args={[sharedGeos.sparkGeo, sharedGeos.sparkMat, MAX_SPARKS]}
        count={0}
        renderOrder={15}
        frustumCulled={false}
        dispose={null}
      />
    </group>
  );
});
