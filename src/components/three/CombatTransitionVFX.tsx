import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useArchonStore } from '../../game/store';
import {
  COMBAT_DUEL_LIFT_Y,
  computeTransitionFighterPose3D,
  sampleCombatTransition,
} from '../../game/combatTransition';
import { Side, UnitTypeId } from '../../game/types';
import { boardToWorld } from './BoardTile';
import { PieceFigure } from './PieceModels';

function getParticipantGlowColor(side: Side, unitId: UnitTypeId): string {
  if (side === 'light') return '#fbbf24';
  if (side === 'dark') return '#f43f5e';
  if (unitId === 'elem_fire') return '#fb923c';
  if (unitId === 'elem_earth') return '#f59e0b';
  if (unitId === 'elem_water') return '#22d3ee';
  return '#7dd3fc';
}

interface SparkSeed {
  angle: number;
  radius: number;
  speed: number;
  heightOffset: number;
  burstX: number;
  burstY: number;
  burstZ: number;
}

/**
 * Dramatic 3D VFX rendered over the contested board tile during combat transition:
 * - Vertical energy ascension column & tile rune ring
 * - Counter-rotating faction aura rings & lift beams under both levitating combatants
 * - Spiraling ascension sparks that explode outward at the "VS" sword clash
 * - Dynamic faction & clash flash lighting
 * - Temporary 3D PieceFigure materialization when attacker is a summoned Elemental
 */
export const CombatTransitionVFX: React.FC = () => {
  const phase = useArchonStore((s) => s.phase);
  const combatSetup = useArchonStore((s) => s.combatSetup);
  const combatTransition = useArchonStore((s) => s.combatTransition);
  const graphicsQuality = useArchonStore((s) => s.graphicsQuality);

  const pillarRef = useRef<THREE.Mesh>(null);
  const groundRingRef = useRef<THREE.Mesh>(null);
  const leftAuraGroupRef = useRef<THREE.Group>(null);
  const leftRingOuterRef = useRef<THREE.Mesh>(null);
  const leftRingInnerRef = useRef<THREE.Mesh>(null);
  const leftBeamRef = useRef<THREE.Mesh>(null);
  const rightAuraGroupRef = useRef<THREE.Group>(null);
  const rightRingOuterRef = useRef<THREE.Mesh>(null);
  const rightRingInnerRef = useRef<THREE.Mesh>(null);
  const rightBeamRef = useRef<THREE.Mesh>(null);
  const clashFlashRingRef = useRef<THREE.Mesh>(null);
  const clashLightRef = useRef<THREE.PointLight>(null);
  const leftLightRef = useRef<THREE.PointLight>(null);
  const rightLightRef = useRef<THREE.PointLight>(null);
  const sparkPointsRef = useRef<THREE.Points>(null);
  const elementalGroupRef = useRef<THREE.Group>(null);

  const active = phase === 'transition' && combatSetup !== null && combatTransition !== null;
  const particleCount = graphicsQuality === 'high' ? 110 : 42;

  const leftParticipant = useMemo(() => {
    if (!combatSetup) return null;
    return combatSetup.attacker.originalFaction === 'light'
      ? combatSetup.attacker
      : combatSetup.defender;
  }, [combatSetup]);

  const rightParticipant = useMemo(() => {
    if (!combatSetup) return null;
    return combatSetup.attacker.originalFaction === 'dark'
      ? combatSetup.attacker
      : combatSetup.defender;
  }, [combatSetup]);

  const leftColor = leftParticipant
    ? getParticipantGlowColor(leftParticipant.side, leftParticipant.unitId)
    : '#fbbf24';
  const rightColor = rightParticipant
    ? getParticipantGlowColor(rightParticipant.side, rightParticipant.unitId)
    : '#f43f5e';

  const sparkSeeds = useMemo<SparkSeed[]>(() => {
    const seeds: SparkSeed[] = [];
    for (let i = 0; i < particleCount; i++) {
      const goldenAngle = i * 2.39996323;
      const elevation = ((i % 13) / 12 - 0.5) * 1.4;
      const burstSpeed = 1.4 + (i % 7) * 0.34;
      seeds.push({
        angle: goldenAngle,
        radius: 0.42 + (i % 9) * 0.12,
        speed: 1.8 + (i % 5) * 0.55,
        heightOffset: (i / particleCount) * 2.2,
        burstX: Math.cos(goldenAngle) * burstSpeed,
        burstY: elevation * burstSpeed * 0.72,
        burstZ: Math.sin(goldenAngle) * burstSpeed * 0.55,
      });
    }
    return seeds;
  }, [particleCount]);

  const resources = useMemo(() => {
    const pillarGeo = new THREE.CylinderGeometry(0.46, 0.78, 3.4, 24, 1, true);
    const groundRingGeo = new THREE.RingGeometry(0.42, 0.62, 32);
    const outerRingGeo = new THREE.RingGeometry(0.44, 0.56, 32);
    const innerRingGeo = new THREE.RingGeometry(0.27, 0.35, 6);
    const liftBeamGeo = new THREE.CylinderGeometry(0.16, 0.44, 1.45, 18, 1, true);
    const clashRingGeo = new THREE.RingGeometry(0.18, 0.36, 32);

    const sparkGeo = new THREE.BufferGeometry();
    const positions = new Float32Array(particleCount * 3);
    sparkGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

    const pillarMat = new THREE.MeshBasicMaterial({
      color: '#fde68a',
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    });
    const groundRingMat = new THREE.MeshBasicMaterial({
      color: '#fbbf24',
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    });
    const leftRingMat = new THREE.MeshBasicMaterial({
      color: '#fbbf24',
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    });
    const rightRingMat = new THREE.MeshBasicMaterial({
      color: '#f43f5e',
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    });
    const leftBeamMat = new THREE.MeshBasicMaterial({
      color: '#fde047',
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    });
    const rightBeamMat = new THREE.MeshBasicMaterial({
      color: '#fb7185',
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    });
    const clashRingMat = new THREE.MeshBasicMaterial({
      color: '#fffbeb',
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    });
    const sparkMat = new THREE.PointsMaterial({
      color: '#fef08a',
      size: 0.13,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      sizeAttenuation: true,
      toneMapped: false,
    });

    return {
      pillarGeo,
      groundRingGeo,
      outerRingGeo,
      innerRingGeo,
      liftBeamGeo,
      clashRingGeo,
      sparkGeo,
      pillarMat,
      groundRingMat,
      leftRingMat,
      rightRingMat,
      leftBeamMat,
      rightBeamMat,
      clashRingMat,
      sparkMat,
    };
  }, [particleCount]);

  useEffect(() => {
    resources.leftRingMat.color.set(leftColor);
    resources.leftBeamMat.color.set(leftColor);
    resources.rightRingMat.color.set(rightColor);
    resources.rightBeamMat.color.set(rightColor);
  }, [resources, leftColor, rightColor]);

  useEffect(() => {
    return () => {
      resources.pillarGeo.dispose();
      resources.groundRingGeo.dispose();
      resources.outerRingGeo.dispose();
      resources.innerRingGeo.dispose();
      resources.liftBeamGeo.dispose();
      resources.clashRingGeo.dispose();
      resources.sparkGeo.dispose();
      resources.pillarMat.dispose();
      resources.groundRingMat.dispose();
      resources.leftRingMat.dispose();
      resources.rightRingMat.dispose();
      resources.leftBeamMat.dispose();
      resources.rightBeamMat.dispose();
      resources.clashRingMat.dispose();
      resources.sparkMat.dispose();
    };
  }, [resources]);

  useEffect(() => {
    if (!active) {
      if (leftLightRef.current) leftLightRef.current.intensity = 0;
      if (rightLightRef.current) rightLightRef.current.intensity = 0;
      if (clashLightRef.current) clashLightRef.current.intensity = 0;
    }
  }, [active]);

  useFrame((state) => {
    if (!active) return;
    const st = useArchonStore.getState();
    const setup = st.combatSetup;
    const transition = st.combatTransition;
    if (st.phase !== 'transition' || !setup || !transition) return;

    const nowMs = performance.now();
    const sample = sampleCombatTransition(transition, nowMs);
    const t = state.clock.elapsedTime;
    const [tx, , tz] = boardToWorld(setup.tile.col, setup.tile.row);

    const attPose = computeTransitionFighterPose3D(
      'attacker',
      setup,
      transition,
      st.moveAnimation,
      nowMs,
      boardToWorld
    );
    const defPose = computeTransitionFighterPose3D(
      'defender',
      setup,
      transition,
      st.moveAnimation,
      nowMs,
      boardToWorld
    );

    const leftPose = setup.attacker.originalFaction === 'light' ? attPose : defPose;
    const rightPose = setup.attacker.originalFaction === 'dark' ? attPose : defPose;

    // Position temporary summoned Elemental model if applicable
    if (elementalGroupRef.current && setup.attacker.isElemental) {
      elementalGroupRef.current.position.set(attPose.x, attPose.y, attPose.z);
      elementalGroupRef.current.scale.set(attPose.scaleX, attPose.scaleY, attPose.scaleZ);
      elementalGroupRef.current.rotation.y = attPose.facingY;
    }

    // Ground rune ring on contested tile
    if (groundRingRef.current) {
      const pulse =
        sample.stage === 'approach'
          ? 0.8 + sample.approachT * 0.45
          : 1.25 + sample.ascendEased * 0.85;
      groundRingRef.current.position.set(tx, 0.032, tz);
      groundRingRef.current.scale.set(pulse, pulse, 1);
      groundRingRef.current.rotation.z = t * 2.4;
      resources.groundRingMat.opacity =
        sample.stage === 'approach'
          ? 0.35 + sample.approachT * 0.45
          : Math.max(0.15, 0.8 - sample.clashT * 0.45);
    }

    // Central ascension column (intensifies into swirling portal core during final portal close)
    if (pillarRef.current) {
      const portalPull = sample.flashT;
      const rise = sample.stage === 'approach' ? sample.approachT * 0.25 : 0.25 + sample.ascendEased * 0.95;
      const radiusScale = 0.85 + sample.ascendEased * 0.45 + portalPull * 0.65;
      pillarRef.current.position.set(tx, rise * 1.65, tz);
      pillarRef.current.scale.set(radiusScale, Math.max(0.1, rise + portalPull * 0.35), radiusScale);
      pillarRef.current.rotation.y = t * (1.4 + portalPull * 5.2);
      resources.pillarMat.opacity =
        sample.stage === 'approach'
          ? sample.approachT * 0.14
          : sample.stage === 'ascend'
          ? 0.16 + sample.ascendEased * 0.18
          : Math.min(0.65, Math.max(0.08, 0.28 - sample.clashT * 0.18) + portalPull * 0.55);
    }

    // Left & Right floating fighter aura rings & beams
    const auraVis = sample.stage === 'approach' ? sample.approachT * 0.25 : 0.25 + sample.ascendEased * 0.75;
    resources.leftRingMat.opacity = auraVis * 0.88;
    resources.rightRingMat.opacity = auraVis * 0.88;
    resources.leftBeamMat.opacity = sample.stage === 'approach' ? 0 : sample.ascendEased * 0.24;
    resources.rightBeamMat.opacity = sample.stage === 'approach' ? 0 : sample.ascendEased * 0.24;

    if (leftAuraGroupRef.current) {
      leftAuraGroupRef.current.position.set(leftPose.x, Math.max(0.04, leftPose.y - 0.04), leftPose.z);
    }
    if (leftRingOuterRef.current && leftRingInnerRef.current) {
      const s = 0.75 + sample.ascendEased * 0.48;
      leftRingOuterRef.current.scale.set(s, s, 1);
      leftRingOuterRef.current.rotation.z = t * 3.1;
      leftRingInnerRef.current.scale.set(s, s, 1);
      leftRingInnerRef.current.rotation.z = -t * 4.4;
    }
    if (leftBeamRef.current) {
      leftBeamRef.current.position.set(leftPose.x, leftPose.y * 0.5, leftPose.z);
      leftBeamRef.current.scale.set(1, Math.max(0.05, leftPose.y / 1.45), 1);
    }

    if (rightAuraGroupRef.current) {
      rightAuraGroupRef.current.position.set(rightPose.x, Math.max(0.04, rightPose.y - 0.04), rightPose.z);
    }
    if (rightRingOuterRef.current && rightRingInnerRef.current) {
      const s = 0.75 + sample.ascendEased * 0.48;
      rightRingOuterRef.current.scale.set(s, s, 1);
      rightRingOuterRef.current.rotation.z = -t * 3.1;
      rightRingInnerRef.current.scale.set(s, s, 1);
      rightRingInnerRef.current.rotation.z = t * 4.4;
    }
    if (rightBeamRef.current) {
      rightBeamRef.current.position.set(rightPose.x, rightPose.y * 0.5, rightPose.z);
      rightBeamRef.current.scale.set(1, Math.max(0.05, rightPose.y / 1.45), 1);
    }

    // Dynamic lights
    if (leftLightRef.current) {
      leftLightRef.current.position.set(leftPose.x, leftPose.y + 0.65, leftPose.z + 0.5);
      leftLightRef.current.intensity = 1.1 + sample.ascendEased * 2.2;
    }
    if (rightLightRef.current) {
      rightLightRef.current.position.set(rightPose.x, rightPose.y + 0.65, rightPose.z + 0.5);
      rightLightRef.current.intensity = 1.1 + sample.ascendEased * 2.2;
    }

    // Clash impact shockwave ring & flash light right between the two combatants
    const clashCenterY = COMBAT_DUEL_LIFT_Y + 0.55;
    if (clashFlashRingRef.current) {
      if (sample.stage === 'clash' && sample.clashT < 0.45) {
        const p = sample.clashT / 0.45;
        const ringScale = 0.4 + p * 5.8;
        clashFlashRingRef.current.visible = true;
        clashFlashRingRef.current.position.set(tx, clashCenterY, tz + 0.12);
        clashFlashRingRef.current.scale.set(ringScale, ringScale, 1);
        resources.clashRingMat.opacity = Math.max(0, (1 - p) * 0.92);
      } else {
        clashFlashRingRef.current.visible = false;
      }
    }
    if (clashLightRef.current) {
      clashLightRef.current.position.set(tx, clashCenterY, tz + 0.7);
      if (sample.stage === 'clash') {
        const burst = Math.max(0, 1 - sample.clashT / 0.35);
        const portalBloom = sample.flashT * 8.5;
        clashLightRef.current.intensity = burst * 7.5 + 0.8 + portalBloom;
      } else {
        clashLightRef.current.intensity = sample.ascendEased * 1.4;
      }
    }

    // Update spiraling / bursting spark particles (drawn back into swirling portal core on close)
    if (sparkPointsRef.current) {
      const posAttr = resources.sparkGeo.getAttribute('position') as THREE.BufferAttribute;
      const arr = posAttr.array as Float32Array;
      const portalPull = sample.flashT;
      for (let i = 0; i < sparkSeeds.length; i++) {
        const seed = sparkSeeds[i];
        if (sample.stage === 'clash') {
          const burstT = Math.min(1, sample.clashT * 1.45);
          const damp = 1 - Math.pow(1 - burstT, 2.2);
          const pullScale = 1 - portalPull * 0.88;
          const swirlAng = portalPull * (4.5 + seed.speed * 1.2);
          const cosA = Math.cos(swirlAng);
          const sinA = Math.sin(swirlAng);
          const bx = seed.burstX * damp * 1.45 * pullScale;
          const bz = seed.burstZ * damp * 1.2 * pullScale;
          arr[i * 3] = tx + bx * cosA - bz * sinA;
          arr[i * 3 + 1] = clashCenterY + (seed.burstY * damp * 1.35 + burstT * 0.25) * pullScale;
          arr[i * 3 + 2] = tz + bx * sinA + bz * cosA;
        } else {
          const swirlAngle = seed.angle + t * seed.speed * (sample.stage === 'ascend' ? 2.2 : 1.0);
          const rad = seed.radius * (0.65 + sample.ascendEased * 0.95);
          const yCycle = ((seed.heightOffset + t * (sample.stage === 'ascend' ? 2.6 : 1.1)) % 2.6);
          arr[i * 3] = tx + Math.cos(swirlAngle) * rad;
          arr[i * 3 + 1] = 0.08 + yCycle * (0.4 + sample.ascendEased * 0.8);
          arr[i * 3 + 2] = tz + Math.sin(swirlAngle) * rad * 0.7;
        }
      }
      posAttr.needsUpdate = true;
      resources.sparkMat.opacity =
        sample.stage === 'clash'
          ? Math.min(1, Math.max(0.15, 1 - sample.clashT * 0.7) + portalPull * 0.75)
          : 0.45 + sample.ascendEased * 0.5;
    }
  });

  // Keep group & 3 pointLights permanently mounted (visible={false}, intensity=0 when idle)
  // so NUM_POINT_LIGHTS stays constant and the first attack NEVER triggers a WebGL shader recompile!
  return (
    <group visible={active}>
      {/* Contested tile ground pulse ring */}
      <mesh
        ref={groundRingRef}
        geometry={resources.groundRingGeo}
        material={resources.groundRingMat}
        rotation={[-Math.PI / 2, 0, 0]}
        dispose={null}
      />

      {/* Vertical energy ascension column */}
      <mesh
        ref={pillarRef}
        geometry={resources.pillarGeo}
        material={resources.pillarMat}
        dispose={null}
      />

      {/* Left (Light) fighter levitation aura & beam */}
      <group ref={leftAuraGroupRef}>
        <mesh
          ref={leftRingOuterRef}
          geometry={resources.outerRingGeo}
          material={resources.leftRingMat}
          rotation={[-Math.PI / 2, 0, 0]}
          dispose={null}
        />
        <mesh
          ref={leftRingInnerRef}
          geometry={resources.innerRingGeo}
          material={resources.leftRingMat}
          position={[0, 0.03, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
          dispose={null}
        />
      </group>
      <mesh
        ref={leftBeamRef}
        geometry={resources.liftBeamGeo}
        material={resources.leftBeamMat}
        dispose={null}
      />

      {/* Right (Dark) fighter levitation aura & beam */}
      <group ref={rightAuraGroupRef}>
        <mesh
          ref={rightRingOuterRef}
          geometry={resources.outerRingGeo}
          material={resources.rightRingMat}
          rotation={[-Math.PI / 2, 0, 0]}
          dispose={null}
        />
        <mesh
          ref={rightRingInnerRef}
          geometry={resources.innerRingGeo}
          material={resources.rightRingMat}
          position={[0, 0.03, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
          dispose={null}
        />
      </group>
      <mesh
        ref={rightBeamRef}
        geometry={resources.liftBeamGeo}
        material={resources.rightBeamMat}
        dispose={null}
      />

      {/* Clash impact shockwave ring facing camera (+Z) */}
      <mesh
        ref={clashFlashRingRef}
        visible={false}
        geometry={resources.clashRingGeo}
        material={resources.clashRingMat}
        dispose={null}
      />

      {/* Permanently mounted dramatic lights (intensity=0 when idle -> 0 shader recompiles on first attack!) */}
      <pointLight ref={leftLightRef} color={leftColor} intensity={0} distance={6.5} decay={2} />
      <pointLight ref={rightLightRef} color={rightColor} intensity={0} distance={6.5} decay={2} />
      <pointLight ref={clashLightRef} color="#fffbeb" intensity={0} distance={9} decay={2} />

      {/* Spiraling / bursting energy sparks */}
      <points
        ref={sparkPointsRef}
        geometry={resources.sparkGeo}
        material={resources.sparkMat}
        dispose={null}
      />

      {/* Temporary 3D Elemental miniature for Summon Elemental duels */}
      {active && combatSetup?.attacker.isElemental && (
        <group ref={elementalGroupRef}>
          <PieceFigure
            unitId={combatSetup.attacker.unitId}
            side="elemental"
            hpRatio={1}
            showPedestal={false}
            scale={0.88}
          />
        </group>
      )}
    </group>
  );
};
