import React, { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import * as THREE from 'three';
import { useArchonStore } from '../../game/store';
import { virtualCursorRuntime } from '../../game/gamepad';
import { CameraPreset } from '../../game/types';
import {
  COMBAT_DUEL_LIFT_Y,
  easeInOutQuad,
  sampleArenaReveal,
  sampleCombatTransition,
} from '../../game/combatTransition';
import { boardToWorld } from './BoardTile';

const MIN_DISTANCE = 6.5;
const MAX_DISTANCE = 21;
const MIN_POLAR_ANGLE = 0.22;
const MAX_POLAR_ANGLE = Math.PI / 2.28;

const GP_ORBIT_SPEED_X = 2.15; // rad/s horizontal orbit (Right Stick X)
const GP_ORBIT_SPEED_Y = 1.45; // rad/s vertical tilt (Right Stick Y)
const GP_ZOOM_SPEED = 11.5; // units/s zoom (L1 in / L2 out)

const PRESET_POSITIONS: Record<CameraPreset, THREE.Vector3> = {
  light: new THREE.Vector3(-8.8, 9.8, 8.6),
  dark: new THREE.Vector3(8.8, 9.8, 8.6),
  top: new THREE.Vector3(0, 14.5, 4.4),
};

const BOARD_ORIGIN = new THREE.Vector3(0, 0, 0);
const COMBAT_CAM_POS = new THREE.Vector3(0, 21.2, 16.0);
const COMBAT_CAM_TARGET = new THREE.Vector3(0, 0, 1.35);
const COMBAT_INTRO_START_POS = new THREE.Vector3(0, 29.2, 22.8);
const COMBAT_INTRO_START_TARGET = new THREE.Vector3(0, 0.4, 0.2);

interface CameraRigProps {
  shakeRef?: React.MutableRefObject<number>;
}

export const CameraRig: React.FC<CameraRigProps> = ({ shakeRef }) => {
  const { camera, size } = useThree();
  const controlsRef = useRef<OrbitControlsImpl>(null);

  const phase = useArchonStore((s) => s.phase);
  const cameraPreset = useArchonStore((s) => s.cameraPreset);
  const cameraPresetTrigger = useArchonStore((s) => s.cameraPresetTrigger);
  const combatSetup = useArchonStore((s) => s.combatSetup);
  const combatTransition = useArchonStore((s) => s.combatTransition);
  const arenaRevealStartedAt = useArchonStore((s) => s.arenaRevealStartedAt);

  const isLerpingPreset = useRef(false);
  const targetVec = useRef(new THREE.Vector3());
  const lookAtVec = useRef(new THREE.Vector3());
  const offsetVec = useRef(new THREE.Vector3());
  const sphericalRef = useRef(new THREE.Spherical());
  const orbitVelX = useRef(0);
  const orbitVelY = useRef(0);
  const zoomVel = useRef(0);

  // Trigger smooth camera preset move (including returning to board after final combat gameover!)
  useEffect(() => {
    if (
      phase === 'board' ||
      phase === 'spell_target' ||
      phase === 'menu' ||
      phase === 'gameover'
    ) {
      isLerpingPreset.current = true;
    }
    if (phase === 'combat' || phase === 'transition' || phase === 'menu') {
      orbitVelX.current = 0;
      orbitVelY.current = 0;
      zoomVel.current = 0;
    }
  }, [cameraPreset, cameraPresetTrigger, phase]);

  // Seed combat camera (aspect-padded for narrow/portrait viewports; elevated swoop on fresh reveal)
  useEffect(() => {
    if (phase === 'combat') {
      const aspect = size.width / Math.max(1, size.height);
      const combatPad = aspect < 1.2 ? 1.2 / Math.max(0.62, aspect) : 1;
      if (arenaRevealStartedAt !== null) {
        const startPos = offsetVec.current
          .copy(COMBAT_INTRO_START_POS)
          .sub(COMBAT_INTRO_START_TARGET)
          .multiplyScalar(combatPad)
          .add(COMBAT_INTRO_START_TARGET);
        camera.position.copy(startPos);
        camera.lookAt(COMBAT_INTRO_START_TARGET);
      } else {
        const endPos = offsetVec.current
          .copy(COMBAT_CAM_POS)
          .sub(COMBAT_CAM_TARGET)
          .multiplyScalar(combatPad)
          .add(COMBAT_CAM_TARGET);
        camera.position.copy(endPos);
        camera.lookAt(COMBAT_CAM_TARGET);
      }
    } else if (phase === 'transition' && combatSetup) {
      const [tx, , tz] = boardToWorld(combatSetup.tile.col, combatSetup.tile.row);
      lookAtVec.current.set(tx, 0.55, tz);
    }
  }, [phase, camera, combatSetup, arenaRevealStartedAt, size.width, size.height]);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);

    if (phase === 'menu') {
      // Majestic slow orbit around the 3D board in main menu
      const t = state.clock.elapsedTime * 0.14;
      camera.position.set(Math.cos(t) * 12.2, 9.6, Math.sin(t) * 12.2);
      camera.lookAt(0, 0, 0);
      return;
    }

    if (phase === 'transition' && combatSetup) {
      const [tx, , tz] = boardToWorld(combatSetup.tile.col, combatSetup.tile.row);
      const aspect = size.width / Math.max(1, size.height);
      const aspectPad = aspect < 1.38 ? 1.38 / Math.max(0.75, aspect) : 1;

      if (combatTransition) {
        const sample = sampleCombatTransition(combatTransition, performance.now());
        if (sample.stage === 'approach') {
          const desired = targetVec.current.set(tx, 4.1, tz + 5.6 * aspectPad);
          camera.position.lerp(desired, Math.min(1, dt * 4.8));
          lookAtVec.current.lerp(offsetVec.current.set(tx, 0.55, tz), Math.min(1, dt * 7.5));
          camera.lookAt(lookAtVec.current);
          return;
        }

        const portalDive = sample.stage === 'clash' ? easeInOutQuad(sample.flashT) : 0;
        const dollyZ =
          sample.stage === 'clash'
            ? (4.45 - sample.clashT * 0.52 - portalDive * 1.65) * aspectPad
            : (5.4 - sample.ascendEased * 0.95) * aspectPad;
        const desiredY =
          sample.stage === 'clash'
            ? 2.32 - portalDive * 0.32
            : THREE.MathUtils.lerp(3.5, 2.32, sample.ascendEased);

        let shakeX = 0;
        let shakeY = 0;
        if (sample.stage === 'clash' && sample.clashT < 0.24) {
          const mag = (1 - sample.clashT / 0.24) * 0.14;
          shakeX = Math.sin(sample.elapsedMs * 0.095) * mag;
          shakeY = Math.cos(sample.elapsedMs * 0.12) * mag * 0.7;
        }

        const desired = targetVec.current.set(tx + shakeX, desiredY + shakeY, tz + dollyZ);
        camera.position.lerp(desired, Math.min(1, dt * (portalDive > 0 ? 11.5 : 6.8)));

        const targetLookY =
          sample.stage === 'clash'
            ? COMBAT_DUEL_LIFT_Y + 0.46 + portalDive * 0.1
            : THREE.MathUtils.lerp(0.55, COMBAT_DUEL_LIFT_Y + 0.46, sample.ascendEased);
        lookAtVec.current.set(tx, targetLookY, tz);
        camera.lookAt(lookAtVec.current);
        return;
      }

      const desired = targetVec.current.set(tx, 2.4, tz + 4.2 * aspectPad);
      camera.position.lerp(desired, Math.min(1, dt * 5.2));
      camera.lookAt(tx, 1.2, tz);
      return;
    }

    if (phase === 'combat') {
      const aspect = size.width / Math.max(1, size.height);
      const combatPad = aspect < 1.2 ? 1.2 / Math.max(0.62, aspect) : 1;
      const revealStart = useArchonStore.getState().arenaRevealStartedAt;
      if (revealStart !== null) {
        const reveal = sampleArenaReveal(revealStart, performance.now());
        if (!reveal.isComplete) {
          const p = reveal.openEased;
          const startPos = offsetVec.current
            .copy(COMBAT_INTRO_START_POS)
            .sub(COMBAT_INTRO_START_TARGET)
            .multiplyScalar(combatPad)
            .add(COMBAT_INTRO_START_TARGET);
          const endPos = targetVec.current
            .copy(COMBAT_CAM_POS)
            .sub(COMBAT_CAM_TARGET)
            .multiplyScalar(combatPad)
            .add(COMBAT_CAM_TARGET);
          camera.position.lerpVectors(startPos, endPos, p);
          lookAtVec.current.lerpVectors(COMBAT_INTRO_START_TARGET, COMBAT_CAM_TARGET, p);
          camera.lookAt(lookAtVec.current);
          return;
        }
      }

      const shake = shakeRef ? shakeRef.current : 0;
      if (shakeRef && shakeRef.current > 0) {
        shakeRef.current = Math.max(0, shakeRef.current - dt * 2.8);
      }
      const sx = shake > 0 ? (Math.random() - 0.5) * shake * 0.9 : 0;
      const sy = shake > 0 ? (Math.random() - 0.5) * shake * 0.6 : 0;
      targetVec.current
        .copy(COMBAT_CAM_POS)
        .sub(COMBAT_CAM_TARGET)
        .multiplyScalar(combatPad)
        .add(COMBAT_CAM_TARGET);
      targetVec.current.x += sx;
      targetVec.current.y += sy;
      camera.position.lerp(targetVec.current, Math.min(1, dt * 8));
      camera.lookAt(COMBAT_CAM_TARGET);
      return;
    }

    // Board / spell_target / gameover with OrbitControls + Gamepad Right-Stick Orbit & L1/L2 Zoom
    const targetOrbitX = virtualCursorRuntime.cameraOrbitX * GP_ORBIT_SPEED_X;
    const targetOrbitY = virtualCursorRuntime.cameraOrbitY * GP_ORBIT_SPEED_Y;
    const targetZoom = virtualCursorRuntime.cameraZoomDelta * GP_ZOOM_SPEED;

    const damp = Math.min(1, dt * 12);
    orbitVelX.current = THREE.MathUtils.lerp(orbitVelX.current, targetOrbitX, damp);
    orbitVelY.current = THREE.MathUtils.lerp(orbitVelY.current, targetOrbitY, damp);
    zoomVel.current = THREE.MathUtils.lerp(zoomVel.current, targetZoom, damp);

    const hasGamepadCamInput =
      Math.abs(orbitVelX.current) > 0.002 ||
      Math.abs(orbitVelY.current) > 0.002 ||
      Math.abs(zoomVel.current) > 0.005;

    if (hasGamepadCamInput && controlsRef.current) {
      isLerpingPreset.current = false;
      const controls = controlsRef.current;
      offsetVec.current.copy(camera.position).sub(controls.target);
      sphericalRef.current.setFromVector3(offsetVec.current);

      sphericalRef.current.theta -= orbitVelX.current * dt;
      sphericalRef.current.phi = THREE.MathUtils.clamp(
        sphericalRef.current.phi + orbitVelY.current * dt,
        MIN_POLAR_ANGLE,
        MAX_POLAR_ANGLE
      );
      sphericalRef.current.radius = THREE.MathUtils.clamp(
        sphericalRef.current.radius + zoomVel.current * dt,
        MIN_DISTANCE,
        MAX_DISTANCE
      );

      offsetVec.current.setFromSpherical(sphericalRef.current);
      camera.position.copy(controls.target).add(offsetVec.current);
      controls.update();
    } else if (isLerpingPreset.current && controlsRef.current) {
      const desired = PRESET_POSITIONS[cameraPreset];
      camera.position.lerp(desired, Math.min(1, dt * 5.5));
      controlsRef.current.target.lerp(BOARD_ORIGIN, Math.min(1, dt * 5.5));
      controlsRef.current.update();
      if (camera.position.distanceTo(desired) < 0.08) {
        isLerpingPreset.current = false;
      }
    }
  });

  const controlsEnabled = phase === 'board' || phase === 'spell_target' || phase === 'gameover';

  return (
    <OrbitControls
      ref={controlsRef}
      enabled={controlsEnabled}
      enableDamping
      dampingFactor={0.07}
      minDistance={MIN_DISTANCE}
      maxDistance={MAX_DISTANCE}
      minPolarAngle={MIN_POLAR_ANGLE}
      maxPolarAngle={MAX_POLAR_ANGLE}
      enablePan={false}
      onStart={() => {
        isLerpingPreset.current = false;
      }}
    />
  );
};
