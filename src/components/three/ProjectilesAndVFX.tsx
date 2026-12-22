import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { CombatState, ProjectileVisualKind } from '../../game/combatSim';
import { getProjectilePrototype } from './arenaGeometryCache';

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
const MAX_SLASHES = 4;
const MAX_SPARKS = 80;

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

  const slashRefs = useRef<Array<THREE.Mesh | null>>([]);
  const slashMats = useRef<Array<THREE.MeshBasicMaterial | null>>([]);

  const sparkInstancedRef = useRef<THREE.InstancedMesh>(null);
  const dummyObj = useMemo(() => new THREE.Object3D(), []);
  const tmpColor = useMemo(() => new THREE.Color(), []);

  // Shared VFX geometries (disposed cleanly on combat unmount)
  const sharedGeos = useMemo(() => {
    const aoeOuterRing = new THREE.RingGeometry(0.74, 1.0, 32);
    const aoeInnerRing = new THREE.RingGeometry(0.42, 0.56, 28);
    const aoeDome = new THREE.SphereGeometry(0.92, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2);
    const slashArc = new THREE.RingGeometry(0.82, 1.82, 22, 1, -Math.PI * 0.48, Math.PI * 0.96);
    const sparkGeo = new THREE.OctahedronGeometry(0.6, 0);
    const sparkMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    });
    return { aoeOuterRing, aoeInnerRing, aoeDome, slashArc, sparkGeo, sparkMat };
  }, []);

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

    // 2. Multi-Layered AoE Rings
    for (let i = 0; i < MAX_AOE; i++) {
      const grp = aoeGroupRefs.current[i];
      if (!grp) continue;
      const ring = sim.aoeRings[i];
      if (!ring) {
        grp.visible = false;
        continue;
      }
      grp.visible = true;
      grp.position.set(ring.x, 0.08, ring.z);
      grp.scale.set(ring.radius, 1, ring.radius);
      const fade = Math.max(0, 1 - ring.elapsed / ring.duration);
      const rMat = aoeRingMats.current[i];
      const irMat = aoeInnerRingMats.current[i];
      const dMat = aoeDomeMats.current[i];
      if (rMat) {
        rMat.color.set(ring.color);
        rMat.opacity = 0.88 * fade;
      }
      if (irMat) {
        irMat.color.set(ring.kind === 'phoenix' ? '#fde047' : '#ffe4e6');
        irMat.opacity = 0.72 * fade;
      }
      if (dMat) {
        dMat.color.set(ring.kind === 'phoenix' ? '#fb923c' : '#fb7185');
        dMat.opacity = (ring.kind === 'phoenix' ? 0.38 : 0.22) * fade;
      }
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
