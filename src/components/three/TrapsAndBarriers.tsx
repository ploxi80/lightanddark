import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { CombatState } from '../../game/combatSim';
import {
  getLavaTrapTexture,
  getWaterCausticOverlayTexture,
  getWaterPoolTexture,
} from './textures';
import { getTrapSharedResources } from './arenaGeometryCache';

interface TrapsAndBarriersProps {
  combatRef: React.MutableRefObject<CombatState>;
  biome: 'light' | 'mid' | 'dark';
}

const COLOR_LAVA_IDLE_LIGHT = new THREE.Color('#f59e0b');
const COLOR_LAVA_IDLE = new THREE.Color('#ea580c');
const COLOR_LAVA_TELEGRAPH = new THREE.Color('#fbbf24');
const COLOR_LAVA_ACTIVE = new THREE.Color('#fef08a');
const COLOR_SPIKE_IDLE_LIGHT = new THREE.Color('#d99b38');
const COLOR_SPIKE_IDLE = new THREE.Color('#92400e');
const COLOR_SPIKE_TELEGRAPH = new THREE.Color('#fbbf24');
const COLOR_SPIKE_ACTIVE = new THREE.Color('#ef4444');

/**
 * High-detail Arena Barriers, Traps & Destructible Crystals built from centrally cached
 * merged geometries (`mergePartSpecs`) and procedural canvas textures for rich tabletop-fantasy
 * visuals with minimal draw calls and zero GPU memory leaks across repeated combat mounts.
 */
export const TrapsAndBarriers: React.FC<TrapsAndBarriersProps> = React.memo(
  ({ combatRef, biome }) => {
    const barrierRefs = useRef<Array<THREE.Group | null>>([]);
    const barrierMatRefs = useRef<Array<THREE.MeshStandardMaterial | null>>([]);

    const lavaCoreRefs = useRef<Array<THREE.Mesh | null>>([]);
    const lavaGlowMatRefs = useRef<Array<THREE.MeshStandardMaterial | null>>([]);
    const lavaWarnRingRefs = useRef<Array<THREE.Mesh | null>>([]);
    const lavaWarnMatRefs = useRef<Array<THREE.MeshBasicMaterial | null>>([]);
    const lavaPlumeOuterRefs = useRef<Array<THREE.Mesh | null>>([]);
    const lavaPlumeInnerRefs = useRef<Array<THREE.Mesh | null>>([]);

    const spikeMeshRefs = useRef<Array<THREE.Mesh | null>>([]);
    const spikeWarnMatRefs = useRef<Array<THREE.MeshBasicMaterial | null>>([]);

    const waterMeshRefs = useRef<Array<THREE.Mesh | null>>([]);
    const waterOverlayRefs = useRef<Array<THREE.Mesh | null>>([]);

    const crystalGroupRefs = useRef<Array<THREE.Group | null>>([]);
    const crystalMeshRefs = useRef<Array<THREE.Mesh | null>>([]);
    const crystalMatRefs = useRef<Array<THREE.MeshStandardMaterial | null>>([]);

    const shared = useMemo(() => getTrapSharedResources(biome), [biome]);
    const lavaTex = useMemo(() => getLavaTrapTexture(biome), [biome]);
    const waterTex = useMemo(() => getWaterPoolTexture(biome), [biome]);
    const waterCausticTex = useMemo(() => getWaterCausticOverlayTexture(), []);

    const initialBarriers = useMemo(() => combatRef.current.barriers, [combatRef]);
    const initialTraps = useMemo(() => combatRef.current.traps, [combatRef]);
    const initialCrystals = useMemo(() => combatRef.current.crystals, [combatRef]);

    const monolithColor = biome === 'light' ? '#ddd4c3' : biome === 'mid' ? '#636873' : '#2a1d35';
    const runeGlowColor = biome === 'light' ? '#38bdf8' : biome === 'mid' ? '#a855f7' : '#f43f5e';

    const biomeSharedMats = useMemo(() => {
      const socketMat = new THREE.MeshBasicMaterial({
        color: runeGlowColor,
        transparent: true,
        opacity: 0.6,
        depthWrite: false,
      });
      const socketInnerMat = new THREE.MeshBasicMaterial({
        color: runeGlowColor,
        transparent: true,
        opacity: 0.34,
        depthWrite: false,
      });
      const crownMat = new THREE.MeshStandardMaterial({
        color: runeGlowColor,
        emissive: runeGlowColor,
        emissiveIntensity: 1.65,
        toneMapped: false,
      });
      const waterMat = new THREE.MeshBasicMaterial({
        map: waterTex,
        transparent: true,
        opacity: 0.92,
        depthWrite: false,
      });
      const waterOverlayMat = new THREE.MeshBasicMaterial({
        map: waterCausticTex,
        transparent: true,
        opacity: 0.56,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      return { socketMat, socketInnerMat, crownMat, waterMat, waterOverlayMat };
    }, [runeGlowColor, waterTex, waterCausticTex]);

    useEffect(() => {
      return () => {
        biomeSharedMats.socketMat.dispose();
        biomeSharedMats.socketInnerMat.dispose();
        biomeSharedMats.crownMat.dispose();
        biomeSharedMats.waterMat.dispose();
        biomeSharedMats.waterOverlayMat.dispose();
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

      // 2. Update Arena Traps (Lava Craters, Forged Spike Plates, Mossy Water Pools)
      sim.traps.forEach((trap, idx) => {
        if (trap.kind === 'lava') {
          const core = lavaCoreRefs.current[idx];
          const glowMat = lavaGlowMatRefs.current[idx];
          const warnRing = lavaWarnRingRefs.current[idx];
          const warnMat = lavaWarnMatRefs.current[idx];
          const plumeOuter = lavaPlumeOuterRefs.current[idx];
          const plumeInner = lavaPlumeInnerRefs.current[idx];

          if (core) {
            const spinSpeed =
              trap.state === 'active' ? 0.65 : trap.state === 'telegraph' ? 0.32 : 0.12;
            core.rotation.z += dt * spinSpeed * (idx % 2 === 0 ? 1 : -1);
            const breathe = 1 + Math.sin(t * 3.1 + idx) * 0.025;
            core.scale.set(breathe, breathe, 1);
          }

          if (glowMat) {
            glowMat.emissiveIntensity =
              trap.state === 'idle'
                ? 0.8 + Math.sin(t * 2.6 + idx) * 0.16
                : trap.state === 'telegraph'
                ? 1.9 + Math.sin(t * 22) * 0.85
                : 3.1;
          }

          if (warnRing && warnMat) {
            if (trap.state === 'active') {
              warnMat.color.copy(COLOR_LAVA_ACTIVE);
              warnMat.opacity = 0.72 + Math.sin(t * 24) * 0.2;
              const rs = 1.03 + Math.sin(t * 20 + idx) * 0.09;
              warnRing.scale.set(rs, rs, 1);
            } else if (trap.state === 'telegraph') {
              warnMat.color.copy(COLOR_LAVA_TELEGRAPH);
              warnMat.opacity = 0.46 + Math.sin(t * 22) * 0.42;
              const rs = 0.99 + Math.sin(t * 16 + idx) * 0.045;
              warnRing.scale.set(rs, rs, 1);
            } else {
              warnMat.color.copy(biome === 'light' ? COLOR_LAVA_IDLE_LIGHT : COLOR_LAVA_IDLE);
              warnMat.opacity = 0.2 + Math.sin(t * 2.4 + idx) * 0.06;
              warnRing.scale.set(0.98, 0.98, 1);
            }
          }

          if (plumeOuter && plumeInner) {
            if (trap.state === 'active') {
              plumeOuter.visible = true;
              plumeInner.visible = true;
              const pulseY = 1.15 + Math.sin(t * 28 + idx) * 0.28;
              const pulseXZ = 1.0 + Math.sin(t * 18 + idx) * 0.09;
              plumeOuter.scale.set(pulseXZ, pulseY, pulseXZ);
              plumeOuter.rotation.y = t * 4.4 + idx;

              const innerPulseY = 1.2 + Math.cos(t * 32 + idx) * 0.24;
              plumeInner.scale.set(0.96, innerPulseY, 0.96);
              plumeInner.rotation.y = -t * 6.2 - idx;
            } else if (trap.state === 'telegraph') {
              plumeOuter.visible = false;
              plumeInner.visible = true;
              const simmer = 0.2 + Math.sin(t * 22 + idx) * 0.08;
              plumeInner.scale.set(0.76, simmer, 0.76);
              plumeInner.rotation.y = -t * 3.0;
            } else {
              plumeOuter.visible = false;
              plumeInner.visible = false;
            }
          }
        } else if (trap.kind === 'spikes') {
          const spikes = spikeMeshRefs.current[idx];
          const warnMat = spikeWarnMatRefs.current[idx];

          if (spikes) {
            const targetY =
              trap.state === 'active' ? 0.52 : trap.state === 'telegraph' ? 0.09 : -0.5;
            spikes.position.y = THREE.MathUtils.lerp(spikes.position.y, targetY, spikeLerp);
            if (trap.state === 'telegraph') {
              // Subtle metallic rattle warning right before the blades snap upward
              spikes.position.x = Math.sin(t * 60 + idx) * 0.018;
              spikes.position.z = Math.cos(t * 54 + idx) * 0.018;
            } else {
              spikes.position.x = 0;
              spikes.position.z = 0;
            }
          }

          if (warnMat) {
            if (trap.state === 'telegraph') {
              warnMat.color.copy(COLOR_SPIKE_TELEGRAPH);
              warnMat.opacity = 0.52 + Math.sin(t * 24) * 0.4;
            } else if (trap.state === 'active') {
              warnMat.color.copy(COLOR_SPIKE_ACTIVE);
              warnMat.opacity = 0.86;
            } else {
              warnMat.color.copy(biome === 'light' ? COLOR_SPIKE_IDLE_LIGHT : COLOR_SPIKE_IDLE);
              warnMat.opacity = biome === 'light' ? 0.34 : 0.22;
            }
          }
        } else if (trap.kind === 'water') {
          const base = waterMeshRefs.current[idx];
          const overlay = waterOverlayRefs.current[idx];
          const dir = idx % 2 === 0 ? 1 : -1;
          if (base) {
            base.rotation.z = t * 0.14 * dir;
            const s = 1 + Math.sin(t * 2.0 + idx) * 0.018;
            base.scale.set(s, s, 1);
          }
          if (overlay) {
            overlay.rotation.z = -t * 0.24 * dir + idx * 0.9;
            const os = 0.99 + Math.cos(t * 2.5 + idx) * 0.024;
            overlay.scale.set(os, os, 1);
          }
        }
      });

      // 3. Update Destructible Crystals
      sim.crystals.forEach((c, idx) => {
        const grp = crystalGroupRefs.current[idx];
        const mesh = crystalMeshRefs.current[idx];
        const mat = crystalMatRefs.current[idx];
        if (!grp || !mesh || !mat) return;
        grp.visible = !c.destroyed;
        if (!c.destroyed) {
          const dmgRatio = 1 - c.hp / c.maxHp;
          mat.emissiveIntensity = 0.68 + dmgRatio * 1.95;
          mesh.rotation.z = dmgRatio > 0.3 ? Math.sin(t * 18 + idx) * 0.035 * dmgRatio : 0;
        }
      });
    });

    return (
      <group>
        {/* Phasing Monolith Barriers with Double Geometric Rune Sockets */}
        {initialBarriers.map((b, idx) => {
          const ringScale = b.radius / 0.85;
          return (
            <group key={`barrier_${b.id}`} position={[b.x, 0, b.z]}>
              <mesh
                geometry={shared.socketRing}
                material={biomeSharedMats.socketMat}
                position={[0, 0.015, 0]}
                rotation={[-Math.PI / 2, 0, 0]}
                scale={ringScale}
                dispose={null}
              />
              <mesh
                geometry={shared.socketRingInner}
                material={biomeSharedMats.socketInnerMat}
                position={[0, 0.018, 0]}
                rotation={[-Math.PI / 2, 0, Math.PI / 6]}
                scale={ringScale}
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
                  scale={[ringScale, 1, ringScale]}
                  renderOrder={6}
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
                  geometry={shared.monolithRuneStrips}
                  material={biomeSharedMats.crownMat}
                  position={[0, 1.05, 0]}
                  scale={[ringScale, 1, ringScale]}
                  dispose={null}
                />
                <mesh
                  geometry={shared.monolithCrown}
                  material={biomeSharedMats.crownMat}
                  position={[0, 2.24, 0]}
                  dispose={null}
                />
              </group>
            </group>
          );
        })}

        {/* Enhanced Arena Traps */}
        {initialTraps.map((trap, idx) => {
          if (trap.kind === 'lava') {
            return (
              <group
                key={`trap_${trap.id}`}
                position={[trap.x, 0.008, trap.z]}
                rotation={[0, (idx * 1.15) % (Math.PI * 2), 0]}
              >
                {/* Sculpted biome-matched crater ring & 6 glowing magma fissures (compact <= 0.10 world Y) */}
                {shared.lavaCraterMeshes.map((entry, mIdx) => (
                  <mesh
                    key={mIdx}
                    geometry={entry.geometry}
                    material={entry.material}
                    castShadow={entry.castShadow}
                    receiveShadow={entry.receiveShadow}
                    dispose={null}
                  />
                ))}
                {/* Animated boiling magma pool texture */}
                <mesh
                  ref={(el) => {
                    lavaCoreRefs.current[idx] = el;
                  }}
                  geometry={shared.lavaCore}
                  rotation={[-Math.PI / 2, 0, 0]}
                  position={[0, 0.044, 0]}
                  renderOrder={3}
                >
                  <meshStandardMaterial
                    ref={(el) => {
                      lavaGlowMatRefs.current[idx] = el;
                    }}
                    map={lavaTex}
                    emissiveMap={lavaTex}
                    color="#ffffff"
                    emissive={biome === 'light' ? '#f59e0b' : '#ff5a00'}
                    emissiveIntensity={0.85}
                    roughness={0.45}
                    transparent
                    depthWrite={false}
                    toneMapped={false}
                  />
                </mesh>
                {/* Pulsing telegraph & eruption shock ring */}
                <mesh
                  ref={(el) => {
                    lavaWarnRingRefs.current[idx] = el;
                  }}
                  geometry={shared.lavaWarnRing}
                  rotation={[-Math.PI / 2, 0, 0]}
                  position={[0, 0.056, 0]}
                  renderOrder={4}
                >
                  <meshBasicMaterial
                    ref={(el) => {
                      lavaWarnMatRefs.current[idx] = el;
                    }}
                    color={biome === 'light' ? '#f59e0b' : '#ea580c'}
                    transparent
                    opacity={0.2}
                    depthWrite={false}
                    toneMapped={false}
                  />
                </mesh>
                {/* Multi-layered volcanic flame geyser (renders cleanly ABOVE lavaCore & warnRing) */}
                <mesh
                  ref={(el) => {
                    lavaPlumeOuterRefs.current[idx] = el;
                  }}
                  geometry={shared.lavaPlumeOuter}
                  material={shared.lavaPlumeOuterMat}
                  position={[0, 0.06, 0]}
                  renderOrder={7}
                  visible={false}
                  dispose={null}
                />
                <mesh
                  ref={(el) => {
                    lavaPlumeInnerRefs.current[idx] = el;
                  }}
                  geometry={shared.lavaPlumeInner}
                  material={shared.lavaPlumeInnerMat}
                  position={[0, 0.06, 0]}
                  renderOrder={6}
                  visible={false}
                  dispose={null}
                />
              </group>
            );
          }

          if (trap.kind === 'spikes') {
            return (
              <group key={`trap_${trap.id}`} position={[trap.x, 0.008, trap.z]}>
                {/* Beveled biome-matched octagonal plate, 8 rivets, grate crossbars & 9 ports (compact <= 0.08 world Y) */}
                {shared.spikeBaseMeshes.map((entry, mIdx) => (
                  <mesh
                    key={mIdx}
                    geometry={entry.geometry}
                    material={entry.material}
                    castShadow={entry.castShadow}
                    receiveShadow={entry.receiveShadow}
                    dispose={null}
                  />
                ))}
                {/* Octagonal glowing warning border */}
                <mesh
                  geometry={shared.spikeWarnRing}
                  rotation={[-Math.PI / 2, 0, Math.PI / 8]}
                  position={[0, 0.06, 0]}
                  renderOrder={4}
                >
                  <meshBasicMaterial
                    ref={(el) => {
                      spikeWarnMatRefs.current[idx] = el;
                    }}
                    color={biome === 'light' ? '#d99b38' : '#92400e'}
                    transparent
                    opacity={biome === 'light' ? 0.34 : 0.22}
                    depthWrite={false}
                    toneMapped={false}
                  />
                </mesh>
                {/* All 9 forged square-blade steel spikes merged into 1 single draw call */}
                <mesh
                  ref={(el) => {
                    spikeMeshRefs.current[idx] = el;
                  }}
                  geometry={shared.spikeCluster}
                  material={shared.spikeMat}
                  position={[0, -0.5, 0]}
                  castShadow
                  dispose={null}
                />
              </group>
            );
          }

          return (
            <group
              key={`trap_${trap.id}`}
              position={[trap.x, 0.008, trap.z]}
              rotation={[0, (idx * 1.45) % (Math.PI * 2), 0]}
            >
              {/* Biome-matched river-stone shoreline, floating notched lily pads, blossom & marsh reeds */}
              {shared.waterRimMeshes.map((entry, mIdx) => (
                <mesh
                  key={mIdx}
                  geometry={entry.geometry}
                  material={entry.material}
                  castShadow={entry.castShadow}
                  receiveShadow={entry.receiveShadow}
                  dispose={null}
                />
              ))}
              {/* Deep biome-tuned basin with underwater caustics */}
              <mesh
                ref={(el) => {
                  waterMeshRefs.current[idx] = el;
                }}
                geometry={shared.waterDisc}
                material={biomeSharedMats.waterMat}
                position={[0, 0.022, 0]}
                rotation={[-Math.PI / 2, 0, 0]}
                renderOrder={3}
                dispose={null}
              />
              {/* Counter-rotating caustic shimmer & glint layer */}
              <mesh
                ref={(el) => {
                  waterOverlayRefs.current[idx] = el;
                }}
                geometry={shared.waterOverlayDisc}
                material={biomeSharedMats.waterOverlayMat}
                position={[0, 0.03, 0]}
                rotation={[-Math.PI / 2, 0, 0]}
                renderOrder={4}
                dispose={null}
              />
            </group>
          );
        })}

        {/* Destructible Crystals (sculpted stone-and-rune socket + 5-shard merged crystal cluster) */}
        {initialCrystals.map((c, idx) => (
          <group
            key={`crystal_${c.id}`}
            ref={(el) => {
              crystalGroupRefs.current[idx] = el;
            }}
            position={[c.x, 0, c.z]}
            rotation={[0, (c.x * 1.3 + c.z * 0.9) % (Math.PI * 2), 0]}
          >
            {shared.crystalBaseMeshes.map((entry, mIdx) => (
              <mesh
                key={mIdx}
                geometry={entry.geometry}
                material={entry.material}
                castShadow={entry.castShadow}
                receiveShadow={entry.receiveShadow}
                dispose={null}
              />
            ))}
            <mesh
              ref={(el) => {
                crystalMeshRefs.current[idx] = el;
              }}
              geometry={shared.crystalCluster}
              renderOrder={6}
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
                emissiveIntensity={0.68}
                roughness={0.16}
                metalness={0.45}
                transparent
                opacity={0.88}
              />
            </mesh>
          </group>
        ))}
      </group>
    );
  }
);
