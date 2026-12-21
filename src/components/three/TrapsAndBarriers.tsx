import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { CombatState } from '../../game/combatSim';
import { getWaterPoolTexture } from './textures';
import { getTrapSharedResources } from './arenaGeometryCache';

interface TrapsAndBarriersProps {
  combatRef: React.MutableRefObject<CombatState>;
  biome: 'light' | 'mid' | 'dark';
}

/**
 * Optimized Arena Barriers & Traps using centrally cached shared & merged geometries
 * (5 spikes -> 1 draw call; 3 crystal shards -> 1 draw call; shared socket/monolith/lava/water geos)
 * with dispose={null} on shared resources so repeated combat mounts never leak GPU memory.
 */
export const TrapsAndBarriers: React.FC<TrapsAndBarriersProps> = React.memo(
  ({ combatRef, biome }) => {
    const barrierRefs = useRef<Array<THREE.Group | null>>([]);
    const barrierMatRefs = useRef<Array<THREE.MeshStandardMaterial | null>>([]);
    const lavaFlameRefs = useRef<Array<THREE.Mesh | null>>([]);
    const lavaGlowMatRefs = useRef<Array<THREE.MeshStandardMaterial | null>>([]);
    const spikeMeshRefs = useRef<Array<THREE.Mesh | null>>([]);
    const spikePlateMatRefs = useRef<Array<THREE.MeshStandardMaterial | null>>([]);
    const waterMeshRefs = useRef<Array<THREE.Mesh | null>>([]);
    const crystalMeshRefs = useRef<Array<THREE.Mesh | null>>([]);
    const crystalMatRefs = useRef<Array<THREE.MeshStandardMaterial | null>>([]);

    const shared = useMemo(() => getTrapSharedResources(), []);
    const waterTex = useMemo(() => getWaterPoolTexture(), []);

    const initialBarriers = useMemo(() => combatRef.current.barriers, [combatRef]);
    const initialTraps = useMemo(() => combatRef.current.traps, [combatRef]);
    const initialCrystals = useMemo(() => combatRef.current.crystals, [combatRef]);

    const monolithColor = biome === 'light' ? '#ddd4c3' : biome === 'mid' ? '#636873' : '#2a1d35';
    const runeGlowColor = biome === 'light' ? '#38bdf8' : biome === 'mid' ? '#a855f7' : '#f43f5e';

    const biomeSharedMats = useMemo(() => {
      const socketMat = new THREE.MeshBasicMaterial({
        color: runeGlowColor,
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
      });
      const crownMat = new THREE.MeshStandardMaterial({
        color: runeGlowColor,
        emissive: runeGlowColor,
        emissiveIntensity: 1.6,
        toneMapped: false,
      });
      const waterMat = new THREE.MeshBasicMaterial({
        map: waterTex,
        transparent: true,
        opacity: 0.86,
        depthWrite: false,
      });
      return { socketMat, crownMat, waterMat };
    }, [runeGlowColor, waterTex]);

    useEffect(() => {
      return () => {
        biomeSharedMats.socketMat.dispose();
        biomeSharedMats.crownMat.dispose();
        biomeSharedMats.waterMat.dispose();
      };
    }, [biomeSharedMats]);

    useFrame((state, delta) => {
      const sim = combatRef.current;
      const t = state.clock.elapsedTime;
      const dt = Math.min(delta, 0.05);
      const barrierLerp = 1 - Math.exp(-10 * dt);
      const spikeLerp = 1 - Math.exp(-22 * dt);

      // 1. Update Phasing Monoliths (framerate-independent + smooth transparency handoff)
      sim.barriers.forEach((b, idx) => {
        const grp = barrierRefs.current[idx];
        const mat = barrierMatRefs.current[idx];
        if (!grp || !mat) return;

        if (b.state === 'solid') {
          grp.position.y = THREE.MathUtils.lerp(grp.position.y, 0, barrierLerp);
          mat.opacity = THREE.MathUtils.lerp(mat.opacity, 1.0, barrierLerp);
          const shouldBeOpaque = mat.opacity >= 0.98;
          if (shouldBeOpaque && mat.transparent) {
            mat.transparent = false;
            mat.depthWrite = true;
            mat.opacity = 1;
            mat.needsUpdate = true;
          }
          mat.emissiveIntensity = 0.65;
        } else if (b.state === 'phasing') {
          grp.position.y = THREE.MathUtils.lerp(grp.position.y, -0.75, barrierLerp);
          if (!mat.transparent) {
            mat.transparent = true;
            mat.depthWrite = false;
            mat.needsUpdate = true;
          }
          mat.opacity = 0.42 + Math.sin(t * 10 + idx) * 0.16;
          mat.emissiveIntensity = 1.45;
        } else {
          grp.position.y = THREE.MathUtils.lerp(grp.position.y, -2.25, barrierLerp);
          if (!mat.transparent) {
            mat.transparent = true;
            mat.depthWrite = false;
            mat.needsUpdate = true;
          }
          mat.opacity = THREE.MathUtils.lerp(mat.opacity, 0.08, barrierLerp);
          mat.emissiveIntensity = 0.1;
        }
      });

      // 2. Update Arena Traps
      sim.traps.forEach((trap, idx) => {
        if (trap.kind === 'lava') {
          const flame = lavaFlameRefs.current[idx];
          const glowMat = lavaGlowMatRefs.current[idx];
          if (glowMat) {
            glowMat.emissiveIntensity =
              trap.state === 'idle'
                ? 0.35
                : trap.state === 'telegraph'
                ? 1.6 + Math.sin(t * 22) * 0.9
                : 3.2;
          }
          if (flame) {
            if (trap.state === 'active') {
              flame.visible = true;
              const pulse = 1 + Math.sin(t * 28 + idx) * 0.25;
              flame.scale.set(1.0, 1.4 * pulse, 1.0);
              flame.rotation.y = t * 4;
            } else if (trap.state === 'telegraph') {
              flame.visible = true;
              flame.scale.set(0.55, 0.28 + Math.sin(t * 20) * 0.1, 0.55);
            } else {
              flame.visible = false;
            }
          }
        } else if (trap.kind === 'spikes') {
          const spikes = spikeMeshRefs.current[idx];
          const plateMat = spikePlateMatRefs.current[idx];
          if (spikes) {
            const targetY =
              trap.state === 'active' ? 0.52 : trap.state === 'telegraph' ? 0.1 : -0.45;
            spikes.position.y = THREE.MathUtils.lerp(spikes.position.y, targetY, spikeLerp);
          }
          if (plateMat) {
            plateMat.emissiveIntensity =
              trap.state === 'telegraph'
                ? 1.5 + Math.sin(t * 24) * 0.8
                : trap.state === 'active'
                ? 1.8
                : 0.1;
          }
        } else if (trap.kind === 'water') {
          const mesh = waterMeshRefs.current[idx];
          if (mesh) {
            mesh.rotation.z = t * 0.22 * (idx % 2 === 0 ? 1 : -1);
            const s = 1 + Math.sin(t * 2.2 + idx) * 0.03;
            mesh.scale.set(s, s, 1);
          }
        }
      });

      // 3. Update Destructible Crystals
      sim.crystals.forEach((c, idx) => {
        const mesh = crystalMeshRefs.current[idx];
        const mat = crystalMatRefs.current[idx];
        if (!mesh || !mat) return;
        mesh.visible = !c.destroyed;
        if (!c.destroyed) {
          const dmgRatio = 1 - c.hp / c.maxHp;
          mat.emissiveIntensity = 0.65 + dmgRatio * 1.9;
          mesh.rotation.z = dmgRatio > 0.3 ? Math.sin(t * 18 + idx) * 0.035 * dmgRatio : 0;
        }
      });
    });

    return (
      <group>
        {/* Phasing Monolith Barriers */}
        {initialBarriers.map((b, idx) => (
          <group key={`barrier_${b.id}`} position={[b.x, 0, b.z]}>
            <mesh
              geometry={shared.socketRing}
              material={biomeSharedMats.socketMat}
              position={[0, 0.015, 0]}
              rotation={[-Math.PI / 2, 0, 0]}
              scale={b.radius / 0.85}
              dispose={null}
            />
            <group
              ref={(el) => {
                barrierRefs.current[idx] = el;
              }}
            >
              <mesh
                geometry={shared.monolithColumn}
                position={[0, 1.05, 0]}
                scale={[b.radius / 0.85, 1, b.radius / 0.85]}
                castShadow
                receiveShadow
              >
                <meshStandardMaterial
                  ref={(el) => {
                    barrierMatRefs.current[idx] = el;
                  }}
                  color={monolithColor}
                  emissive={runeGlowColor}
                  emissiveIntensity={0.65}
                  roughness={0.35}
                  metalness={0.4}
                />
              </mesh>
              <mesh
                geometry={shared.monolithCrown}
                material={biomeSharedMats.crownMat}
                position={[0, 2.15, 0]}
                dispose={null}
              />
            </group>
          </group>
        ))}

        {/* Enhanced Arena Traps */}
        {initialTraps.map((trap, idx) => {
          if (trap.kind === 'lava') {
            return (
              <group key={`trap_${trap.id}`} position={[trap.x, 0.02, trap.z]}>
                <mesh
                  geometry={shared.lavaRim}
                  material={shared.lavaRimMat}
                  rotation={[-Math.PI / 2, 0, 0]}
                  dispose={null}
                />
                <mesh
                  geometry={shared.lavaCore}
                  rotation={[-Math.PI / 2, 0, 0]}
                  position={[0, 0.006, 0]}
                >
                  <meshStandardMaterial
                    ref={(el) => {
                      lavaGlowMatRefs.current[idx] = el;
                    }}
                    color="#7c1d09"
                    emissive="#ff4d00"
                    emissiveIntensity={0.4}
                    toneMapped={false}
                  />
                </mesh>
                <mesh
                  ref={(el) => {
                    lavaFlameRefs.current[idx] = el;
                  }}
                  geometry={shared.lavaPlume}
                  material={shared.lavaPlumeMat}
                  position={[0, 0.95, 0]}
                  visible={false}
                  dispose={null}
                />
              </group>
            );
          }

          if (trap.kind === 'spikes') {
            return (
              <group key={`trap_${trap.id}`} position={[trap.x, 0.02, trap.z]}>
                <mesh
                  geometry={shared.spikeGrate}
                  rotation={[-Math.PI / 2, 0, 0]}
                >
                  <meshStandardMaterial
                    ref={(el) => {
                      spikePlateMatRefs.current[idx] = el;
                    }}
                    color="#334155"
                    emissive="#f59e0b"
                    emissiveIntensity={0.1}
                    metalness={0.8}
                    roughness={0.35}
                  />
                </mesh>
                {/* All 5 Retractable Steel Spikes merged into 1 single draw call! */}
                <mesh
                  ref={(el) => {
                    spikeMeshRefs.current[idx] = el;
                  }}
                  geometry={shared.spikeCluster}
                  material={shared.spikeMat}
                  position={[0, -0.45, 0]}
                  castShadow
                  dispose={null}
                />
              </group>
            );
          }

          return (
            <mesh
              key={`trap_${trap.id}`}
              ref={(el) => {
                waterMeshRefs.current[idx] = el;
              }}
              geometry={shared.waterDisc}
              material={biomeSharedMats.waterMat}
              position={[trap.x, 0.022, trap.z]}
              rotation={[-Math.PI / 2, 0, 0]}
              dispose={null}
            />
          );
        })}

        {/* Destructible Crystals (each 3-shard crystal merged into 1 draw call!) */}
        {initialCrystals.map((c, idx) => (
          <mesh
            key={`crystal_${c.id}`}
            ref={(el) => {
              crystalMeshRefs.current[idx] = el;
            }}
            geometry={shared.crystalCluster}
            position={[c.x, 0, c.z]}
            rotation={[0, (c.x * 1.3 + c.z * 0.9) % (Math.PI * 2), 0]}
            castShadow
            receiveShadow
          >
            <meshStandardMaterial
              ref={(el) => {
                crystalMatRefs.current[idx] = el;
              }}
              color="#ffffff"
              vertexColors
              emissive="#0ea5e9"
              emissiveIntensity={0.65}
              roughness={0.16}
              metalness={0.45}
              transparent
              opacity={0.88}
            />
          </mesh>
        ))}
      </group>
    );
  }
);
