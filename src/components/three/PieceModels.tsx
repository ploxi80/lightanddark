import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { Side, UnitTypeId } from '../../game/types';
import { getUnitDef } from '../../game/units';
import {
  ARENA_MELEE_AIM_WORLD_Y,
  ARENA_PROJECTILE_AIM_WORLD_Y,
  createRadialProgressMaterial,
  getPedestalPrototype,
  getPiecePrototype,
  getSharedImprisonCage,
  getSharedInvulnShield,
  getSharedPedestalShadow,
  getSharedRingGeometries,
  MergedMeshEntry,
} from './pieceGeometryCache';

export interface CombatFighterAnimState {
  attacking: boolean;
  invulnerable: boolean;
  hitFlash: boolean;
  cooldownRatio: number; // 0 (ready) .. 1 (cooling)
  hpRatio: number; // 0 .. 1 live combat HP
  moveSpeed: number; // 0 .. 1.5 normalized ground movement speed
  phoenixMorphActive: boolean; // true while Phoenix/Shapeshifter is transformed into Fiery Explosion fireball
  phoenixBirdScale: number; // 0..1 bird mesh scale during ignition / rebirth morph
}

export interface PieceFigureProps {
  unitId: UnitTypeId;
  side: Side;
  hpRatio?: number; // 0..1 for pedestal HP ring
  selected?: boolean;
  imprisoned?: boolean;
  isAttacking?: boolean;
  isInvulnerable?: boolean;
  mimicShimmer?: boolean;
  showPedestal?: boolean;
  disableRaycast?: boolean;
  scale?: number;
  animSeed?: number;
  cooldownRatio?: number; // 0 (ready) .. 1 (cooling)
  /** Optional mutable ref for zero-re-render combat animations (wings, weapon, invuln, cooldown). */
  combatAnimRef?: React.MutableRefObject<CombatFighterAnimState>;
}

const NOOP_RAYCAST = () => null;

const MergedMeshList: React.FC<{
  meshes: MergedMeshEntry[];
  transparentRenderOrder?: number;
  disableRaycast?: boolean;
}> = React.memo(({ meshes, transparentRenderOrder = 0, disableRaycast = false }) => (
  <>
    {meshes.map((entry, idx) => (
      <mesh
        key={idx}
        geometry={entry.geometry}
        material={entry.material}
        castShadow={entry.castShadow}
        receiveShadow={entry.receiveShadow}
        renderOrder={entry.material.transparent ? transparentRenderOrder : 0}
        raycast={disableRaycast ? NOOP_RAYCAST : undefined}
        dispose={null}
      />
    ))}
  </>
));

const IGNORE_BOARD_RAYCAST_USERDATA = { ignoreBoardRaycast: true } as const;

const LIGHT_CD_READY = new THREE.Color('#fde047');
const DARK_CD_READY = new THREE.Color('#f43f5e');
const ELEM_CD_READY = new THREE.Color('#38bdf8');
const CD_COOLING = new THREE.Color('#94a3b8');
const HP_GREEN = new THREE.Color('#22c55e');
const HP_AMBER = new THREE.Color('#f59e0b');
const HP_RED = new THREE.Color('#ef4444');

/**
 * High-performance tabletop-miniature piece using centrally cached merged prototypes
 * (shared across all instances of a unit type, with dispose={null} on all shared GPU resources).
 */
export const PieceFigure: React.FC<PieceFigureProps> = React.memo(
  ({
    unitId,
    side,
    hpRatio = 1,
    selected = false,
    imprisoned = false,
    isAttacking = false,
    isInvulnerable = false,
    mimicShimmer = false,
    showPedestal = true,
    disableRaycast = false,
    scale = 1,
    animSeed = 0,
    cooldownRatio,
    combatAnimRef,
  }) => {
    const rootRef = useRef<THREE.Group>(null);
    const leftWingRef = useRef<THREE.Group>(null);
    const rightWingRef = useRef<THREE.Group>(null);
    const leftLegRef = useRef<THREE.Group>(null);
    const rightLegRef = useRef<THREE.Group>(null);
    const backLeftLegRef = useRef<THREE.Group>(null);
    const backRightLegRef = useRef<THREE.Group>(null);
    const weaponRef = useRef<THREE.Group>(null);
    const runeRef = useRef<THREE.Group>(null);
    const rune2Ref = useRef<THREE.Group>(null);
    const capeRef = useRef<THREE.Group>(null);
    const spinRef = useRef<THREE.Group>(null);
    const outerSpinRef = useRef<THREE.Group>(null);
    const cageRef = useRef<THREE.Mesh>(null);
    const invulnMeshRef = useRef<THREE.Mesh>(null);
    const hitFlashMeshRef = useRef<THREE.Mesh>(null);
    const cdMeshRef = useRef<THREE.Mesh>(null);
    const arenaHpGroupRef = useRef<THREE.Group>(null);
    const walkPhaseRef = useRef<number>(0);

    const proto = useMemo(
      () => getPiecePrototype(unitId, mimicShimmer, showPedestal),
      [unitId, mimicShimmer, showPedestal]
    );
    const pedestal = useMemo(
      () => (showPedestal ? getPedestalPrototype(side) : null),
      [showPedestal, side]
    );
    const rings = useMemo(() => getSharedRingGeometries(), []);
    const pedestalShadow = useMemo(
      () => (showPedestal ? getSharedPedestalShadow() : null),
      [showPedestal]
    );
    const imprisonCage = useMemo(
      () => (imprisoned ? getSharedImprisonCage() : null),
      [imprisoned]
    );
    const invulnShield = useMemo(() => getSharedInvulnShield(), []);

    // Per-piece lightweight shader material for 3D HP ring (board pedestal OR combat arena!)
    const hasHpRing = showPedestal || combatAnimRef !== undefined;
    const hpMat = useMemo(
      () => (hasHpRing ? createRadialProgressMaterial('#22c55e', 1, 0.96) : null),
      [hasHpRing]
    );

    // Per-combatant lightweight shader material for 3D Cooldown ring (updated in useFrame!)
    const hasCooldownRing = cooldownRatio !== undefined || combatAnimRef !== undefined;
    const cdMat = useMemo(
      () => (hasCooldownRing ? createRadialProgressMaterial('#fde047', 1, 0.92) : null),
      [hasCooldownRing]
    );

    const selectionMat = useMemo(() => {
      if (!selected) return null;
      return new THREE.MeshBasicMaterial({
        color: side === 'light' ? '#fde047' : '#fb7185',
        transparent: true,
        opacity: 0.85,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
    }, [selected, side]);

    const hitFlashMat = useMemo(() => {
      if (!combatAnimRef) return null;
      return new THREE.MeshBasicMaterial({
        color: '#fff1f2',
        transparent: true,
        opacity: 0.52,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
      });
    }, [combatAnimRef]);

    useEffect(() => {
      return () => {
        hpMat?.dispose();
        cdMat?.dispose();
        hitFlashMat?.dispose();
      };
    }, [hpMat, cdMat, hitFlashMat]);

    useEffect(() => {
      return () => {
        selectionMat?.dispose();
      };
    }, [selectionMat]);

    // Update HP Ring uniform cleanly when hpRatio changes
    useEffect(() => {
      if (!hpMat) return;
      const clamped = Math.max(0.02, Math.min(1, hpRatio));
      hpMat.uniforms.uProgress.value = clamped;
      hpMat.uniforms.uColor.value.set(
        clamped > 0.6 ? '#22c55e' : clamped > 0.3 ? '#f59e0b' : '#ef4444'
      );
    }, [hpMat, hpRatio]);

    const readyColor =
      side === 'light' ? LIGHT_CD_READY : side === 'dark' ? DARK_CD_READY : ELEM_CD_READY;
    const aimChevronMat =
      side === 'light'
        ? rings.arenaAimChevronLightMat
        : side === 'dark'
        ? rings.arenaAimChevronDarkMat
        : rings.arenaAimChevronElemMat;
    const aimTrailMat =
      side === 'light'
        ? rings.arenaAimTrailLightMat
        : side === 'dark'
        ? rings.arenaAimTrailDarkMat
        : rings.arenaAimTrailElemMat;
    const attackType = getUnitDef(unitId).attackType;
    const showAimTrail = attackType === 'projectile';
    const aimWorldY =
      attackType === 'melee' ? ARENA_MELEE_AIM_WORLD_Y : ARENA_PROJECTILE_AIM_WORLD_Y;
    const aimLocalY = aimWorldY / Math.max(0.01, scale);

    useFrame((state, delta) => {
      const t = state.clock.elapsedTime + animSeed;
      const dt = Math.min(delta, 0.05);
      const attacking = combatAnimRef ? combatAnimRef.current.attacking : isAttacking;
      const invuln = combatAnimRef ? combatAnimRef.current.invulnerable : isInvulnerable;
      const hitFlash = combatAnimRef ? combatAnimRef.current.hitFlash : false;
      const moveSpeed = combatAnimRef ? combatAnimRef.current.moveSpeed : 0;
      const isDead = combatAnimRef ? combatAnimRef.current.hpRatio <= 0.001 : false;
      const phoenixMorphActive = combatAnimRef ? combatAnimRef.current.phoenixMorphActive : false;
      const phoenixBirdScale = combatAnimRef ? combatAnimRef.current.phoenixBirdScale : 1;

      if (moveSpeed > 0.04) {
        walkPhaseRef.current += dt * (7.5 + Math.min(1.5, moveSpeed) * 6.5);
      }

      const walkPhase = walkPhaseRef.current;
      const walkFactor = moveSpeed > 0.04 ? Math.min(1, moveSpeed) : 0;

      if (rootRef.current) {
        const hitPunch = hitFlash && !isDead ? 1.08 : 1;
        const morphScale = phoenixMorphActive ? Math.max(0.001, phoenixBirdScale) : 1;
        rootRef.current.visible = !phoenixMorphActive || phoenixBirdScale > 0.04;
        rootRef.current.scale.setScalar(hitPunch * morphScale);
        if (isDead) {
          rootRef.current.position.y = 0;
          rootRef.current.rotation.z = 0;
        } else if (proto.floats) {
          rootRef.current.position.y = 0.2 + Math.sin(t * 2.85) * 0.075;
          rootRef.current.rotation.z = THREE.MathUtils.lerp(rootRef.current.rotation.z, 0, dt * 8);
        } else if (walkFactor > 0) {
          const strideBob = Math.abs(Math.sin(walkPhase)) * 0.052 * walkFactor;
          rootRef.current.position.y = THREE.MathUtils.lerp(rootRef.current.position.y, strideBob, dt * 14);
          rootRef.current.rotation.z = THREE.MathUtils.lerp(
            rootRef.current.rotation.z,
            Math.sin(walkPhase) * 0.045 * walkFactor,
            dt * 12
          );
        } else {
          rootRef.current.position.y = Math.sin(t * 2.2) * 0.015;
          rootRef.current.rotation.z = THREE.MathUtils.lerp(rootRef.current.rotation.z, 0, dt * 10);
        }
      }

      if (leftLegRef.current && rightLegRef.current) {
        const isQuadruped = Boolean(backLeftLegRef.current && backRightLegRef.current);
        const swingAmp = walkFactor * (isQuadruped ? 0.52 : 0.62);
        const targetL = walkFactor > 0 ? Math.sin(walkPhase) * swingAmp : 0;
        const targetR = walkFactor > 0 ? -Math.sin(walkPhase) * swingAmp : 0;
        const lerpRate = Math.min(1, dt * (walkFactor > 0 ? 18 : 10));

        leftLegRef.current.rotation.x = THREE.MathUtils.lerp(
          leftLegRef.current.rotation.x,
          targetL,
          lerpRate
        );
        rightLegRef.current.rotation.x = THREE.MathUtils.lerp(
          rightLegRef.current.rotation.x,
          targetR,
          lerpRate
        );
        if (backLeftLegRef.current && backRightLegRef.current) {
          // Diagonal trot/gallop gait: FL + BR move together, FR + BL move together
          backRightLegRef.current.rotation.x = THREE.MathUtils.lerp(
            backRightLegRef.current.rotation.x,
            targetL,
            lerpRate
          );
          backLeftLegRef.current.rotation.x = THREE.MathUtils.lerp(
            backLeftLegRef.current.rotation.x,
            targetR,
            lerpRate
          );
        }
      }

      if (leftWingRef.current && rightWingRef.current) {
        const flap = Math.sin(t * (attacking ? 12 : 4.2)) * 0.26;
        leftWingRef.current.rotation.y = 0.27 + flap;
        rightWingRef.current.rotation.y = -0.27 - flap;
        leftWingRef.current.rotation.z = 0.11 + flap * 0.32;
        rightWingRef.current.rotation.z = -0.11 - flap * 0.32;
      }

      if (weaponRef.current) {
        const baseRotX = proto.weapon?.rotation?.[0] ?? 0;
        weaponRef.current.rotation.x = attacking ? baseRotX + Math.sin(t * 24) * 0.72 : baseRotX;
      }

      if (runeRef.current) {
        runeRef.current.rotation.y = side === 'dark' ? -t * 1.3 : t * 1.25;
        runeRef.current.rotation.z = Math.sin(t * 1.1) * 0.18;
      }

      if (rune2Ref.current) {
        rune2Ref.current.rotation.x = t * 1.5;
        rune2Ref.current.rotation.z = t * 1.1;
      }

      if (capeRef.current) {
        capeRef.current.rotation.x = 0.1 + Math.sin(t * 2.4) * 0.045;
      }

      if (spinRef.current) {
        spinRef.current.rotation.y = t * (unitId === 'elem_air' ? 3.6 : 1.4);
      }

      if (outerSpinRef.current) {
        outerSpinRef.current.rotation.y = -t * (unitId === 'elem_air' ? 2.2 : 0.9);
      }

      if (cageRef.current) {
        cageRef.current.rotation.y = t * 0.75;
      }

      if (invulnMeshRef.current) {
        invulnMeshRef.current.visible = invuln && !phoenixMorphActive;
        if (invuln && !phoenixMorphActive) {
          invulnMeshRef.current.rotation.y = t * 2.2;
        }
      }

      if (hitFlashMeshRef.current) {
        hitFlashMeshRef.current.visible = hitFlash && !isDead && !phoenixMorphActive;
      }

      if (hpMat && combatAnimRef) {
        const ratio = Math.max(0, Math.min(1, combatAnimRef.current.hpRatio));
        if (arenaHpGroupRef.current) {
          arenaHpGroupRef.current.visible = ratio > 0.001 && !phoenixMorphActive;
        }
        hpMat.uniforms.uProgress.value = ratio <= 0.001 ? 0 : Math.max(0.02, ratio);
        hpMat.uniforms.uColor.value.copy(
          ratio > 0.6 ? HP_GREEN : ratio > 0.3 ? HP_AMBER : HP_RED
        );
      }

      if (cdMat) {
        if (cdMeshRef.current && combatAnimRef) {
          cdMeshRef.current.visible = !isDead && !phoenixMorphActive;
        }
        const cd = combatAnimRef ? combatAnimRef.current.cooldownRatio : cooldownRatio ?? 0;
        cdMat.uniforms.uProgress.value = Math.max(0.03, 1 - cd);
        const ready = cd <= 0.015;
        cdMat.uniforms.uColor.value.copy(ready ? readyColor : CD_COOLING);
        cdMat.uniforms.uOpacity.value = ready ? 0.92 : 0.45;
      }
    });

    return (
      <group scale={scale}>
        {/* Soft Ground Contact Shadow Disc (replaces heavy per-frame ContactShadows FBO pass) */}
        {showPedestal && pedestalShadow && (
          <mesh
            geometry={pedestalShadow.geometry}
            material={pedestalShadow.material}
            position={[0, 0.004, 0]}
            rotation={[-Math.PI / 2, 0, 0]}
            raycast={disableRaycast ? NOOP_RAYCAST : undefined}
            userData={IGNORE_BOARD_RAYCAST_USERDATA}
            dispose={null}
          />
        )}

        {/* Ornate Cached Pedestal (shared across all pieces of each faction) */}
        {showPedestal && pedestal && (
          <group position={[0, 0.055, 0]}>
            <MergedMeshList meshes={pedestal.baseMeshes} disableRaycast={disableRaycast} />
            <mesh
              geometry={pedestal.rimGeometry}
              material={selected ? pedestal.selectedRimMaterial : pedestal.rimMaterial}
              position={[0, 0.05, 0]}
              raycast={disableRaycast ? NOOP_RAYCAST : undefined}
              dispose={null}
            />
            {hpMat && (
              <mesh
                geometry={rings.hpRingGeo}
                material={hpMat}
                position={[0, 0.064, 0]}
                rotation={[-Math.PI / 2, 0, Math.PI / 2]}
                raycast={disableRaycast ? NOOP_RAYCAST : undefined}
                dispose={null}
              />
            )}
          </group>
        )}

        {/* GPU Shader Combat Cooldown Ring (above all floor traps, below transparent fighter bodies) */}
        {cdMat && (
          <mesh
            ref={cdMeshRef}
            geometry={rings.cdRingGeo}
            material={cdMat}
            position={[0, !showPedestal ? 0.108 : 0.04, 0]}
            rotation={[-Math.PI / 2, 0, 0]}
            renderOrder={!showPedestal ? 9 : 0}
            dispose={null}
          />
        )}

        {/* GPU Shader Combat Arena HP Ring & Shot-Height Aiming Indicator (0 React re-renders!) */}
        {!showPedestal && hpMat && combatAnimRef && (
          <group ref={arenaHpGroupRef}>
            <mesh
              geometry={rings.arenaHpRingGeo}
              material={rings.arenaHpTrackMat}
              position={[0, 0.096, 0]}
              rotation={[-Math.PI / 2, 0, Math.PI / 2]}
              renderOrder={8}
              dispose={null}
            />
            <mesh
              geometry={rings.arenaHpRingGeo}
              material={hpMat}
              position={[0, 0.102, 0]}
              rotation={[-Math.PI / 2, 0, Math.PI / 2]}
              renderOrder={9}
              dispose={null}
            />
            {/* Floating aiming chevron (+ fading 4-dash trail for ranged units) at exact shot height Y=0.78 (melee Y=0.72) */}
            <group position={[0, aimLocalY, 0]}>
              <mesh
                geometry={rings.arenaAimChevronBorderGeo}
                material={rings.arenaAimChevronBorderMat}
                position={[0, -0.004, 0]}
                renderOrder={13}
                dispose={null}
              />
              <mesh
                geometry={rings.arenaAimChevronGeo}
                material={aimChevronMat}
                position={[0, 0, 0]}
                renderOrder={14}
                dispose={null}
              />
              {showAimTrail && (
                <>
                  <mesh
                    geometry={rings.arenaAimTrailBorderGeo}
                    material={rings.arenaAimTrailBorderMat}
                    position={[0, -0.004, 0]}
                    renderOrder={13}
                    dispose={null}
                  />
                  <mesh
                    geometry={rings.arenaAimTrailGeo}
                    material={aimTrailMat}
                    position={[0, 0, 0]}
                    renderOrder={14}
                    dispose={null}
                  />
                </>
              )}
            </group>
          </group>
        )}

        {/* Selection Beacon */}
        {selected && selectionMat && (
          <mesh
            geometry={rings.selectionRingGeo}
            material={selectionMat}
            position={[0, 0.03, 0]}
            rotation={[-Math.PI / 2, 0, 0]}
            raycast={disableRaycast ? NOOP_RAYCAST : undefined}
            userData={IGNORE_BOARD_RAYCAST_USERDATA}
            dispose={null}
          />
        )}

        {/* Cached High-Detail Unit Prototype with Preserved Animated Sub-Groups */}
        <group position={[0, showPedestal ? 0.11 : 0.04, 0]}>
          <group ref={rootRef}>
            <MergedMeshList
              meshes={proto.staticMeshes}
              transparentRenderOrder={!showPedestal ? 12 : 0}
              disableRaycast={disableRaycast}
            />

            {proto.leftWing && (
              <group ref={leftWingRef} position={proto.leftWing.pivot} rotation={proto.leftWing.rotation}>
                <MergedMeshList
                  meshes={proto.leftWing.meshes}
                  transparentRenderOrder={!showPedestal ? 12 : 0}
                  disableRaycast={disableRaycast}
                />
              </group>
            )}
            {proto.rightWing && (
              <group ref={rightWingRef} position={proto.rightWing.pivot} rotation={proto.rightWing.rotation}>
                <MergedMeshList
                  meshes={proto.rightWing.meshes}
                  transparentRenderOrder={!showPedestal ? 12 : 0}
                  disableRaycast={disableRaycast}
                />
              </group>
            )}
            {proto.leftLeg && (
              <group ref={leftLegRef} position={proto.leftLeg.pivot} rotation={proto.leftLeg.rotation}>
                <MergedMeshList
                  meshes={proto.leftLeg.meshes}
                  transparentRenderOrder={!showPedestal ? 12 : 0}
                  disableRaycast={disableRaycast}
                />
              </group>
            )}
            {proto.rightLeg && (
              <group ref={rightLegRef} position={proto.rightLeg.pivot} rotation={proto.rightLeg.rotation}>
                <MergedMeshList
                  meshes={proto.rightLeg.meshes}
                  transparentRenderOrder={!showPedestal ? 12 : 0}
                  disableRaycast={disableRaycast}
                />
              </group>
            )}
            {proto.backLeftLeg && (
              <group
                ref={backLeftLegRef}
                position={proto.backLeftLeg.pivot}
                rotation={proto.backLeftLeg.rotation}
              >
                <MergedMeshList
                  meshes={proto.backLeftLeg.meshes}
                  transparentRenderOrder={!showPedestal ? 12 : 0}
                  disableRaycast={disableRaycast}
                />
              </group>
            )}
            {proto.backRightLeg && (
              <group
                ref={backRightLegRef}
                position={proto.backRightLeg.pivot}
                rotation={proto.backRightLeg.rotation}
              >
                <MergedMeshList
                  meshes={proto.backRightLeg.meshes}
                  transparentRenderOrder={!showPedestal ? 12 : 0}
                  disableRaycast={disableRaycast}
                />
              </group>
            )}
            {proto.weapon && (
              <group ref={weaponRef} position={proto.weapon.pivot} rotation={proto.weapon.rotation}>
                <MergedMeshList
                  meshes={proto.weapon.meshes}
                  transparentRenderOrder={!showPedestal ? 12 : 0}
                  disableRaycast={disableRaycast}
                />
              </group>
            )}
            {proto.cape && (
              <group ref={capeRef} position={proto.cape.pivot} rotation={proto.cape.rotation}>
                <MergedMeshList
                  meshes={proto.cape.meshes}
                  transparentRenderOrder={!showPedestal ? 12 : 0}
                  disableRaycast={disableRaycast}
                />
              </group>
            )}
            {proto.rune && (
              <group ref={runeRef} position={proto.rune.pivot} rotation={proto.rune.rotation}>
                <MergedMeshList
                  meshes={proto.rune.meshes}
                  transparentRenderOrder={!showPedestal ? 12 : 0}
                  disableRaycast={disableRaycast}
                />
              </group>
            )}
            {proto.rune2 && (
              <group ref={rune2Ref} position={proto.rune2.pivot} rotation={proto.rune2.rotation}>
                <MergedMeshList
                  meshes={proto.rune2.meshes}
                  transparentRenderOrder={!showPedestal ? 12 : 0}
                  disableRaycast={disableRaycast}
                />
              </group>
            )}
            {proto.spin && (
              <group ref={spinRef} position={proto.spin.pivot} rotation={proto.spin.rotation}>
                <MergedMeshList
                  meshes={proto.spin.meshes}
                  transparentRenderOrder={!showPedestal ? 12 : 0}
                  disableRaycast={disableRaycast}
                />
              </group>
            )}
            {proto.outerSpin && (
              <group ref={outerSpinRef} position={proto.outerSpin.pivot} rotation={proto.outerSpin.rotation}>
                <MergedMeshList
                  meshes={proto.outerSpin.meshes}
                  transparentRenderOrder={!showPedestal ? 12 : 0}
                  disableRaycast={disableRaycast}
                />
              </group>
            )}
          </group>
        </group>

        {/* Phoenix Invulnerability Shield (toggled via ref for 0 React re-renders in combat!) */}
        {(isInvulnerable || combatAnimRef !== undefined) && (
          <mesh
            ref={invulnMeshRef}
            visible={isInvulnerable}
            geometry={invulnShield.geometry}
            material={invulnShield.material}
            position={[0, 0.65, 0]}
            renderOrder={!showPedestal ? 13 : 0}
            dispose={null}
          />
        )}

        {/* Brief Additive 3D Hit-Flash Aura (matches 2D combat hit flash parity!) */}
        {hitFlashMat && (
          <mesh
            ref={hitFlashMeshRef}
            visible={false}
            geometry={invulnShield.geometry}
            material={hitFlashMat}
            position={[0, 0.58, 0]}
            scale={0.86}
            renderOrder={!showPedestal ? 13 : 0}
            dispose={null}
          />
        )}

        {/* Merged Single-Draw-Call Imprison Energy Cage */}
        {imprisoned && imprisonCage && (
          <mesh
            ref={cageRef}
            geometry={imprisonCage.geometry}
            material={imprisonCage.material}
            position={[0, 0.62, 0]}
            raycast={disableRaycast ? NOOP_RAYCAST : undefined}
            dispose={null}
          />
        )}
      </group>
    );
  }
);
