import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { useArchonStore } from '../../game/store';
import {
  ARENA_HALF_SIZE,
  CombatEvent,
  CombatState,
  createCombatState,
  samplePhoenixFireball,
  stepCombatSimulation,
} from '../../game/combatSim';
import {
  CombatControlInput,
  hasGamepadCombatActivity,
  inputDeviceRuntime,
  markGamepadInput,
  markMouseInput,
  pollGamepadCombatInput,
  shouldUseMouseAim,
  updateMousePosition,
} from '../../game/gamepad';
import {
  ARENA_COUNTDOWN_DELAY_SEC,
  COMBAT_FINISH_DELAY_MS,
  COMBAT_RETURN_PORTAL_START_MS,
  easeOutCubic,
  sampleArenaReveal,
} from '../../game/combatTransition';
import { CombatOutcome, Difficulty, Faction, Side } from '../../game/types';
import { CombatFighterAnimState, PieceFigure } from './PieceModels';
import { ARENA_PROJECTILE_AIM_WORLD_Y } from './pieceGeometryCache';
import { TrapsAndBarriers } from './TrapsAndBarriers';
import { ProjectilesAndVFX } from './ProjectilesAndVFX';
import { getArenaBiomeMeshes } from './arenaGeometryCache';
import {
  getArenaFloorTexture,
  getArenaMoatTexture,
  getArenaStoneBumpTexture,
  getPowerPointRuneTexture,
  getSuddenDeathLavaTexture,
} from './textures';
import { soundManager } from '../../audio/sound';

/**
 * Lightweight single-draw-call ambient particles for the 3D Combat Arena
 * (golden sun motes in Light, misty sparks in Mid, rising embers in Dark).
 */
const ArenaAmbientParticles: React.FC<{ biome: 'light' | 'mid' | 'dark'; count: number }> =
  React.memo(({ biome, count }) => {
    const pointsRef = useRef<THREE.Points>(null);

    const geometry = useMemo(() => {
      const geo = new THREE.BufferGeometry();
      const positions = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) {
        const edgeSide = i % 4;
        const spread = (Math.random() - 0.5) * 24;
        const rim = 9.2 + Math.random() * 4.5;
        positions[i * 3] =
          edgeSide === 0 ? spread : edgeSide === 1 ? spread : edgeSide === 2 ? -rim : rim;
        positions[i * 3 + 1] = 0.4 + Math.random() * 6.0;
        positions[i * 3 + 2] =
          edgeSide === 0 ? -rim : edgeSide === 1 ? rim : spread;
      }
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      return geo;
    }, [count]);

    useEffect(() => {
      return () => {
        geometry.dispose();
      };
    }, [geometry]);

    useFrame((state) => {
      if (!pointsRef.current) return;
      const t = state.clock.elapsedTime;
      pointsRef.current.rotation.y = t * (biome === 'dark' ? 0.05 : 0.03);
      pointsRef.current.position.y = Math.sin(t * 0.8) * 0.32;
    });

    const color = biome === 'light' ? '#fde68a' : biome === 'mid' ? '#bae6fd' : '#ff6b35';

    return (
      <points ref={pointsRef} geometry={geometry}>
        <pointsMaterial
          color={color}
          size={biome === 'dark' ? 0.14 : 0.11}
          transparent
          opacity={biome === 'dark' ? 0.72 : 0.5}
          depthWrite={false}
          sizeAttenuation
        />
      </points>
    );
  });

export const SUDDEN_DEATH_VERT = /* glsl */ `
  varying vec2 vWorldXZ;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldXZ = wp.xz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

export const SUDDEN_DEATH_FRAG = /* glsl */ `
  uniform sampler2D uLavaTex;
  uniform float uTime;
  uniform float uSafeHalf;
  uniform float uProgress;
  varying vec2 vWorldXZ;

  void main() {
    float cheb = max(abs(vWorldXZ.x), abs(vWorldXZ.y));
    float fullFade = 1.0 - smoothstep(0.92, 1.0, uProgress);
    float ripple = sin(vWorldXZ.x * 2.4 + uTime * 3.2) * cos(vWorldXZ.y * 2.4 - uTime * 2.7) * 0.14 * fullFade;
    float distIntoLava = cheb - (uSafeHalf + ripple) + smoothstep(0.96, 1.0, uProgress) * 0.55;

    if (distIntoLava < -0.38) discard;

    vec2 uv1 = vWorldXZ * 0.15 + vec2(uTime * 0.042, uTime * 0.028);
    vec2 uv2 = vWorldXZ * 0.23 - vec2(uTime * 0.031, -uTime * 0.046);
    vec3 tex1 = texture2D(uLavaTex, uv1).rgb;
    vec3 tex2 = texture2D(uLavaTex, uv2).rgb;
    vec3 magma = mix(tex1, tex2, 0.45);

    float pulse = 0.88 + 0.18 * sin(uTime * 3.8 + cheb * 1.35);
    vec3 lavaColor = vec3(0.76, 0.06, 0.02) + magma * vec3(1.18, 0.54, 0.12) * pulse;

    float rim = smoothstep(0.56, 0.0, abs(distIntoLava));
    vec3 edgeColor = mix(
      vec3(1.0, 0.30, 0.02),
      vec3(1.0, 0.90, 0.28),
      smoothstep(0.22, 0.0, abs(distIntoLava))
    );
    vec3 col = mix(lavaColor, edgeColor, rim * 0.86 * fullFade);

    float alpha = smoothstep(-0.38, 0.05, distIntoLava) * 0.93;
    gl_FragColor = vec4(col, alpha);
  }
`;

/**
 * Single-draw-call GPU shader floor overlay for Arena Sudden Death.
 * Stays hidden until t >= 30s, then creeps evenly inward from all 4 edges
 * over 30s with boiling red-orange magma and a glowing molten leading rim.
 */
const SuddenDeathLava3D: React.FC<{ combatRef: React.MutableRefObject<CombatState> }> = React.memo(
  ({ combatRef }) => {
    const meshRef = useRef<THREE.Mesh>(null);
    const lavaTex = useMemo(() => getSuddenDeathLavaTexture(), []);

    const geometry = useMemo(
      () => new THREE.PlaneGeometry(ARENA_HALF_SIZE * 2 + 0.2, ARENA_HALF_SIZE * 2 + 0.2),
      []
    );

    const material = useMemo(
      () =>
        new THREE.ShaderMaterial({
          vertexShader: SUDDEN_DEATH_VERT,
          fragmentShader: SUDDEN_DEATH_FRAG,
          uniforms: {
            uLavaTex: { value: lavaTex },
            uTime: { value: 0 },
            uSafeHalf: { value: ARENA_HALF_SIZE },
            uProgress: { value: 0 },
          },
          transparent: true,
          depthWrite: false,
          toneMapped: false,
        }),
      [lavaTex]
    );

    useEffect(() => {
      return () => {
        geometry.dispose();
        material.dispose();
      };
    }, [geometry, material]);

    useFrame((state) => {
      const mesh = meshRef.current;
      if (!mesh) return;
      const sim = combatRef.current;
      if (!sim.suddenDeathEnabled || sim.suddenDeathProgress <= 0) {
        mesh.visible = false;
        return;
      }
      mesh.visible = true;
      material.uniforms.uTime.value = state.clock.elapsedTime;
      material.uniforms.uSafeHalf.value = sim.suddenDeathSafeHalfSize;
      material.uniforms.uProgress.value = sim.suddenDeathProgress;
    });

    return (
      <mesh
        ref={meshRef}
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, 0.018, 0]}
        geometry={geometry}
        material={material}
        visible={false}
        renderOrder={2}
      />
    );
  }
);

function getArrivalBeamColor(side: Side): string {
  if (side === 'light') return '#fbbf24';
  if (side === 'dark') return '#f43f5e';
  return '#38bdf8';
}

/**
 * Lightweight zero-re-render 3D arrival beams & touchdown rune rings at both fighter spawn points.
 * Plays smoothly during the post-portal Arena reveal and auto-hides (0 draw calls during combat!).
 */
const ArenaArrivalVFX: React.FC<{
  attackerX: number;
  attackerZ: number;
  attackerSide: Side;
  defenderX: number;
  defenderZ: number;
  defenderSide: Side;
  revealStartRef: React.MutableRefObject<number | null>;
}> = React.memo(
  ({
    attackerX,
    attackerZ,
    attackerSide,
    defenderX,
    defenderZ,
    defenderSide,
    revealStartRef,
  }) => {
    const groupRef = useRef<THREE.Group>(null);
    const attBeamRef = useRef<THREE.Mesh>(null);
    const defBeamRef = useRef<THREE.Mesh>(null);
    const attRingRef = useRef<THREE.Mesh>(null);
    const defRingRef = useRef<THREE.Mesh>(null);

    const resources = useMemo(() => {
      const beamGeo = new THREE.CylinderGeometry(0.32, 0.92, 6.2, 20, 1, true);
      const ringGeo = new THREE.RingGeometry(0.55, 0.92, 32);

      const attBeamMat = new THREE.MeshBasicMaterial({
        color: getArrivalBeamColor(attackerSide),
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
      });
      const defBeamMat = new THREE.MeshBasicMaterial({
        color: getArrivalBeamColor(defenderSide),
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
      });
      const attRingMat = new THREE.MeshBasicMaterial({
        color: getArrivalBeamColor(attackerSide),
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
      });
      const defRingMat = new THREE.MeshBasicMaterial({
        color: getArrivalBeamColor(defenderSide),
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
      });

      return { beamGeo, ringGeo, attBeamMat, defBeamMat, attRingMat, defRingMat };
    }, [attackerSide, defenderSide]);

    useEffect(() => {
      return () => {
        resources.beamGeo.dispose();
        resources.ringGeo.dispose();
        resources.attBeamMat.dispose();
        resources.defBeamMat.dispose();
        resources.attRingMat.dispose();
        resources.defRingMat.dispose();
      };
    }, [resources]);

    useFrame((state) => {
      const grp = groupRef.current;
      if (!grp) return;
      const startedAt = revealStartRef.current;
      if (startedAt === null) {
        grp.visible = false;
        return;
      }

      const reveal = sampleArenaReveal(startedAt, performance.now());
      if (reveal.isComplete) {
        grp.visible = false;
        return;
      }

      grp.visible = true;
      const t = state.clock.elapsedTime;
      const arr = reveal.arrivalT;

      // Beam shines brightly during fighter descent, then dissolves cleanly after touchdown
      const beamAlpha =
        arr <= 0
          ? 0.25 * reveal.openT
          : arr < 0.72
          ? 0.34 + Math.sin((arr / 0.72) * Math.PI) * 0.28
          : Math.max(0, (1 - (arr - 0.72) / 0.28) * 0.34);

      const beamScaleXZ = 0.75 + (1 - easeOutCubic(arr)) * 0.55;
      resources.attBeamMat.opacity = beamAlpha;
      resources.defBeamMat.opacity = beamAlpha;

      if (attBeamRef.current) {
        attBeamRef.current.scale.set(beamScaleXZ, 1, beamScaleXZ);
        attBeamRef.current.rotation.y = t * 2.2;
      }
      if (defBeamRef.current) {
        defBeamRef.current.scale.set(beamScaleXZ, 1, beamScaleXZ);
        defBeamRef.current.rotation.y = -t * 2.2;
      }

      // Ground landing shockwave ring expands outward as fighters touch down
      const ringProgress = Math.max(0, Math.min(1, (arr - 0.35) / 0.65));
      const ringScale = 0.65 + easeOutCubic(ringProgress) * 2.45;
      const ringAlpha = ringProgress > 0 ? Math.max(0, (1 - ringProgress) * 0.85) : arr * 0.45;
      resources.attRingMat.opacity = ringAlpha;
      resources.defRingMat.opacity = ringAlpha;

      if (attRingRef.current) {
        attRingRef.current.scale.set(ringScale, ringScale, 1);
        attRingRef.current.rotation.z = t * 3.0;
      }
      if (defRingRef.current) {
        defRingRef.current.scale.set(ringScale, ringScale, 1);
        defRingRef.current.rotation.z = -t * 3.0;
      }
    });

    return (
      <group ref={groupRef} visible={false}>
        <mesh
          ref={attBeamRef}
          position={[attackerX, 3.1, attackerZ]}
          geometry={resources.beamGeo}
          material={resources.attBeamMat}
          renderOrder={14}
          dispose={null}
        />
        <mesh
          ref={defBeamRef}
          position={[defenderX, 3.1, defenderZ]}
          geometry={resources.beamGeo}
          material={resources.defBeamMat}
          renderOrder={14}
          dispose={null}
        />
        <mesh
          ref={attRingRef}
          position={[attackerX, 0.04, attackerZ]}
          rotation={[-Math.PI / 2, 0, 0]}
          geometry={resources.ringGeo}
          material={resources.attRingMat}
          renderOrder={14}
          dispose={null}
        />
        <mesh
          ref={defRingRef}
          position={[defenderX, 0.04, defenderZ]}
          rotation={[-Math.PI / 2, 0, 0]}
          geometry={resources.ringGeo}
          material={resources.defRingMat}
          renderOrder={14}
          dispose={null}
        />
      </group>
    );
  }
);

export interface CombatHudSnapshot {
  attackerHp: number;
  attackerMaxHp: number;
  attackerCooldownRatio: number;
  attackerInvulnerable: boolean;
  defenderHp: number;
  defenderMaxHp: number;
  defenderCooldownRatio: number;
  defenderInvulnerable: boolean;
  elapsed: number;
  paused: boolean;
  outcome: CombatOutcome | null;
  isRevealing: boolean;
  countdownRemaining: number;
  showFightBanner: boolean;
  suddenDeathEnabled: boolean;
  suddenDeathActive: boolean;
  suddenDeathProgress: number;
}

export type CombatAiFn = (
  state: CombatState,
  role: 'attacker' | 'defender',
  difficulty: Difficulty
) => CombatControlInput;

interface CombatArenaSceneProps {
  shakeRef: React.MutableRefObject<number>;
  onHudUpdate: (snapshot: CombatHudSnapshot) => void;
  onCombatEvents?: (events: CombatEvent[]) => void;
  aiController?: CombatAiFn;
  pausedExternal?: boolean;
}

function defaultFallbackAi(
  state: CombatState,
  role: 'attacker' | 'defender'
): CombatControlInput {
  const self = role === 'attacker' ? state.attacker : state.defender;
  const opp = role === 'attacker' ? state.defender : state.attacker;
  const dx = opp.x - self.x;
  const dz = opp.z - self.z;
  const dist = Math.max(0.01, Math.hypot(dx, dz));
  const nx = dx / dist;
  const nz = dz / dist;
  const desiredDist = self.attackType === 'melee' ? 1.2 : 5.5;
  const moveX = dist > desiredDist ? nx : -nx * 0.4;
  const moveZ = dist > desiredDist ? nz : -nz * 0.4;
  return {
    moveX,
    moveZ,
    aimX: nx,
    aimZ: nz,
    fire: dist < (self.attackType === 'melee' ? 2.1 : 12),
  };
}

/**
 * High-performance 3D Combat Arena:
 * - Zero React re-renders during combat (fighter anims & cooldown rings mutate refs in useFrame!)
 * - Merged static biome architecture per material group (24 draw calls -> 3-4 draw calls!)
 * - Preset-aware shadow maps & dynamic lights.
 */
export const CombatArenaScene: React.FC<CombatArenaSceneProps> = ({
  shakeRef,
  onHudUpdate,
  onCombatEvents,
  aiController,
  pausedExternal = false,
}) => {
  const combatSetup = useArchonStore((s) => s.combatSetup)!;
  const arenaMode = useArchonStore((s) => s.arenaMode);
  const aimMode = useArchonStore((s) => s.aimMode);
  const suddenDeathEnabled = useArchonStore((s) => s.suddenDeathEnabled);
  const gameMode = useArchonStore((s) => s.gameMode);
  const difficulty = useArchonStore((s) => s.difficulty);
  const graphicsQuality = useArchonStore((s) => s.graphicsQuality);
  const resolveCombat = useArchonStore((s) => s.resolveCombat);
  const startBoardReturnClose = useArchonStore((s) => s.startBoardReturnClose);
  const isFactionAi = useArchonStore((s) => s.isFactionAi);

  const { camera, raycaster, gl } = useThree();

  const combatRef = useRef<CombatState | null>(null);
  if (!combatRef.current) {
    combatRef.current = createCombatState(
      combatSetup,
      arenaMode,
      undefined,
      suddenDeathEnabled,
      aimMode
    );
  }
  const activeCombatRef = combatRef as React.MutableRefObject<CombatState>;
  const attackerMeshRef = useRef<THREE.Group>(null);
  const defenderMeshRef = useRef<THREE.Group>(null);

  // Zero-re-render mutable refs driving fighter weapon swings, walk legs, hit flash, HP ring & GPU cooldown ring!
  const attackerAnimRef = useRef<CombatFighterAnimState>({
    attacking: false,
    invulnerable: false,
    hitFlash: false,
    cooldownRatio: 0,
    hpRatio: combatSetup.attacker.startHp / Math.max(1, combatSetup.attacker.maxHp),
    moveSpeed: 0,
    phoenixMorphActive: false,
    phoenixBirdScale: 1,
  });
  const defenderAnimRef = useRef<CombatFighterAnimState>({
    attacking: false,
    invulnerable: false,
    hitFlash: false,
    cooldownRatio: 0,
    hpRatio: combatSetup.defender.startHp / Math.max(1, combatSetup.defender.maxHp),
    moveSpeed: 0,
    phoenixMorphActive: false,
    phoenixBirdScale: 1,
  });
  const prevAttPosRef = useRef<{ x: number; z: number }>({
    x: activeCombatRef.current.attacker.x,
    z: activeCombatRef.current.attacker.z,
  });
  const prevDefPosRef = useRef<{ x: number; z: number }>({
    x: activeCombatRef.current.defender.x,
    z: activeCombatRef.current.defender.z,
  });
  const initialRevealStart = useArchonStore.getState().arenaRevealStartedAt;
  const revealStartRef = useRef<number | null>(initialRevealStart);
  const revealDelayRef = useRef<number>(initialRevealStart !== null ? ARENA_COUNTDOWN_DELAY_SEC : 0);
  const countdownRef = useRef<number>(3.0);
  const lastCountdownStepRef = useRef<number>(4);
  const fightBannerTimerRef = useRef<number>(0);

  const keysRef = useRef<Set<string>>(new Set());
  const mouseFireRef = useRef(false);
  // Intersect mouse ray on the exact projectile flight plane (Y = 0.78) to eliminate camera parallax
  const aimPlane = useMemo(
    () => new THREE.Plane(new THREE.Vector3(0, 1, 0), -ARENA_PROJECTILE_AIM_WORLD_Y),
    []
  );
  const mouseNdcVec = useMemo(() => new THREE.Vector2(), []);
  const mouseWorldVec = useMemo(() => new THREE.Vector3(), []);

  const hudTimerRef = useRef(0);
  const finishTimerRef = useRef<number | null>(null);
  const returnPortalStartedRef = useRef(false);
  const resolvedRef = useRef(false);

  const biome: 'light' | 'mid' | 'dark' =
    combatSetup.tileLuminance <= 1 ? 'light' : combatSetup.tileLuminance <= 3 ? 'mid' : 'dark';

  const floorTex = useMemo(() => getArenaFloorTexture(biome), [biome]);
  const moatTex = useMemo(() => getArenaMoatTexture(biome), [biome]);
  const stoneBump = useMemo(() => getArenaStoneBumpTexture(), []);
  const runeTex = useMemo(() => getPowerPointRuneTexture(), []);
  const biomeArchitecture = useMemo(() => getArenaBiomeMeshes(biome), [biome]);
  const moatMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const portalRelicRef = useRef<THREE.Group>(null);
  const portalRingRef = useRef<THREE.Mesh>(null);

  // Clear held keys & mouse fire immediately whenever paused/modal opens
  useEffect(() => {
    if (pausedExternal) {
      keysRef.current.clear();
      mouseFireRef.current = false;
    }
  }, [pausedExternal]);

  // Keyboard & Mouse Listeners (ignore HUD button clicks; clear on window blur)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      keysRef.current.add(e.code);
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
        e.preventDefault();
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current.delete(e.code);
    };
    const onMouseDown = (e: MouseEvent) => {
      if (e.isTrusted && e.button === 0) {
        markMouseInput(e.clientX, e.clientY);
        if (e.target === gl.domElement) {
          mouseFireRef.current = true;
        }
      }
    };
    const onMouseUp = (e: MouseEvent) => {
      if (e.button === 0) mouseFireRef.current = false;
    };
    const onMouseMove = (e: MouseEvent) => {
      if (e.isTrusted) {
        updateMousePosition(e.clientX, e.clientY);
      }
    };
    const onBlur = () => {
      keysRef.current.clear();
      mouseFireRef.current = false;
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mouseup', onMouseUp);
    window.addEventListener('mousemove', onMouseMove, { passive: true });
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mouseup', onMouseUp);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('blur', onBlur);
    };
  }, [gl]);

  const readHumanInput = (
    faction: Faction,
    fighterX: number,
    fighterZ: number
  ): CombatControlInput => {
    const keys = keysRef.current;
    const isTwoPlayer = gameMode === '2p_local';
    const isPlayer2 = isTwoPlayer && faction === 'dark';

    let moveX = 0;
    let moveZ = 0;
    let fire = false;
    let aimX: number | undefined;
    let aimZ: number | undefined;

    const gpSlot: 0 | 1 = isPlayer2 ? 1 : 0;
    const gp = pollGamepadCombatInput(gpSlot, useArchonStore.getState().gamepadDeadzone);
    if (hasGamepadCombatActivity(gp)) {
      markGamepadInput();
    }

    if (!isPlayer2) {
      if (keys.has('KeyA') || (!isTwoPlayer && keys.has('ArrowLeft'))) moveX -= 1;
      if (keys.has('KeyD') || (!isTwoPlayer && keys.has('ArrowRight'))) moveX += 1;
      if (keys.has('KeyW') || (!isTwoPlayer && keys.has('ArrowUp'))) moveZ -= 1;
      if (keys.has('KeyS') || (!isTwoPlayer && keys.has('ArrowDown'))) moveZ += 1;
      fire =
        keys.has('Space') ||
        keys.has('KeyF') ||
        (!isTwoPlayer && mouseFireRef.current);

      // Continuous mouse-cursor aiming on projectile plane Y=0.78 when using Mouse+Keyboard (never on Gamepad!)
      if (
        shouldUseMouseAim(
          gameMode,
          isPlayer2,
          inputDeviceRuntime.lastDevice,
          inputDeviceRuntime.hasMousePos
        )
      ) {
        const rect = gl.domElement.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          mouseNdcVec.set(
            ((inputDeviceRuntime.mouseClientX - rect.left) / rect.width) * 2 - 1,
            -((inputDeviceRuntime.mouseClientY - rect.top) / rect.height) * 2 + 1
          );
          raycaster.setFromCamera(mouseNdcVec, camera);
          if (raycaster.ray.intersectPlane(aimPlane, mouseWorldVec)) {
            const dx = mouseWorldVec.x - fighterX;
            const dz = mouseWorldVec.z - fighterZ;
            if (Math.hypot(dx, dz) > 0.15) {
              aimX = dx;
              aimZ = dz;
            }
          }
        }
      }
    } else {
      if (keys.has('ArrowLeft')) moveX -= 1;
      if (keys.has('ArrowRight')) moveX += 1;
      if (keys.has('ArrowUp')) moveZ -= 1;
      if (keys.has('ArrowDown')) moveZ += 1;
      fire = keys.has('Enter') || keys.has('KeyM') || keys.has('Numpad0');
    }

    if (gp) {
      if (Math.hypot(gp.moveX, gp.moveZ) > 0.1) {
        moveX = gp.moveX;
        moveZ = gp.moveZ;
      }
      if (gp.aimX !== undefined && gp.aimZ !== undefined) {
        aimX = gp.aimX;
        aimZ = gp.aimZ;
      }
      if (gp.fire) fire = true;
    }

    return { moveX, moveZ, aimX, aimZ, fire };
  };

  useFrame((state, delta) => {
    const sim = activeCombatRef.current;
    const dt = Math.min(delta, 0.05);
    sim.paused = pausedExternal;
    sim.aimMode = aimMode;

    const t = state.clock.elapsedTime;
    if (biome === 'dark') {
      moatTex.offset.set(t * 0.025, t * 0.018);
      if (moatMatRef.current) {
        moatMatRef.current.emissiveIntensity = 1.25 + Math.sin(t * 2.1) * 0.32;
      }
    } else if (biome === 'mid') {
      moatTex.offset.set(t * 0.012, -t * 0.008);
    }

    if (portalRelicRef.current) {
      portalRelicRef.current.position.y = 2.65 + Math.sin(t * 2.2) * 0.14;
      portalRelicRef.current.rotation.y = t * 0.95;
    }
    if (portalRingRef.current) {
      portalRingRef.current.rotation.z = -t * 1.35;
      portalRingRef.current.rotation.x = Math.sin(t * 1.1) * 0.25;
    }

    let forceHudPush = false;

    if (!sim.finished && !sim.paused) {
      if (revealDelayRef.current > 0) {
        revealDelayRef.current = Math.max(0, revealDelayRef.current - dt);
        if (revealDelayRef.current === 0) {
          forceHudPush = true;
        }
      } else if (countdownRef.current > 0) {
        const currentStep = Math.ceil(countdownRef.current);
        if (currentStep !== lastCountdownStepRef.current) {
          lastCountdownStepRef.current = currentStep;
          soundManager.playCountdownTick(false);
          forceHudPush = true;
        }
        countdownRef.current = Math.max(0, countdownRef.current - dt);
        if (countdownRef.current === 0) {
          lastCountdownStepRef.current = 0;
          fightBannerTimerRef.current = 0.55;
          soundManager.playCountdownTick(true);
          forceHudPush = true;
        }
      } else {
        if (fightBannerTimerRef.current > 0) {
          fightBannerTimerRef.current = Math.max(0, fightBannerTimerRef.current - dt);
          if (fightBannerTimerRef.current === 0) {
            forceHudPush = true;
          }
        }

        const aiFn = aiController ?? defaultFallbackAi;

        const attIsAi = isFactionAi(sim.attacker.originalFaction);
        const defIsAi = isFactionAi(sim.defender.originalFaction);

        const attInput = attIsAi
          ? aiFn(sim, 'attacker', difficulty)
          : readHumanInput(sim.attacker.originalFaction, sim.attacker.x, sim.attacker.z);

        const defInput = defIsAi
          ? aiFn(sim, 'defender', difficulty)
          : readHumanInput(sim.defender.originalFaction, sim.defender.x, sim.defender.z);

        const events = stepCombatSimulation(sim, attInput, defInput, delta);
        if (events.length > 0 && onCombatEvents) {
          onCombatEvents(events);
        }
      }
    }

    if (sim.shakeIntensity > 0) {
      shakeRef.current = Math.max(shakeRef.current, sim.shakeIntensity);
    }

    // Update 3D fighter transforms & visual animation refs directly at 60 FPS (0 React re-renders!)
    const a = sim.attacker;
    const d = sim.defender;

    const attDispSpeed =
      dt > 0.0001 && a.hp > 0 && countdownRef.current <= 0 && !sim.paused
        ? Math.hypot(a.x - prevAttPosRef.current.x, a.z - prevAttPosRef.current.z) / dt
        : 0;
    const defDispSpeed =
      dt > 0.0001 && d.hp > 0 && countdownRef.current <= 0 && !sim.paused
        ? Math.hypot(d.x - prevDefPosRef.current.x, d.z - prevDefPosRef.current.z) / dt
        : 0;
    prevAttPosRef.current.x = a.x;
    prevAttPosRef.current.z = a.z;
    prevDefPosRef.current.x = d.x;
    prevDefPosRef.current.z = d.z;

    // Compute smooth fighter landing drop-in & scale settle during Arena Reveal
    let arrivalDropY = 0;
    let arrivalScale = 1;
    if (revealStartRef.current !== null) {
      const reveal = sampleArenaReveal(revealStartRef.current, performance.now());
      if (!reveal.isComplete) {
        const arrEased = easeOutCubic(reveal.arrivalT);
        arrivalDropY = (1 - arrEased) * 3.1;
        // Subtle scale-in + crisp touchdown settle bounce
        const settleBounce =
          reveal.arrivalT > 0.72
            ? Math.sin(((reveal.arrivalT - 0.72) / 0.28) * Math.PI) * 0.06
            : 0;
        arrivalScale = 0.72 + arrEased * 0.28 + settleBounce;
      } else {
        revealStartRef.current = null;
      }
    }

    if (attackerMeshRef.current) {
      attackerMeshRef.current.position.set(a.x, a.hp <= 0 ? 0.18 : arrivalDropY, a.z);
      attackerMeshRef.current.scale.set(arrivalScale, arrivalScale, arrivalScale);
      attackerMeshRef.current.rotation.y = Math.atan2(a.facingX, a.facingZ);
      attackerMeshRef.current.rotation.x = a.hp <= 0 ? Math.PI / 2 : 0;
    }
    if (defenderMeshRef.current) {
      defenderMeshRef.current.position.set(d.x, d.hp <= 0 ? 0.18 : arrivalDropY, d.z);
      defenderMeshRef.current.scale.set(arrivalScale, arrivalScale, arrivalScale);
      defenderMeshRef.current.rotation.y = Math.atan2(d.facingX, d.facingZ);
      defenderMeshRef.current.rotation.x = d.hp <= 0 ? Math.PI / 2 : 0;
    }

    const attCd = Math.min(1, a.cooldown / Math.max(0.01, a.cooldownDuration));
    const defCd = Math.min(1, d.cooldown / Math.max(0.01, d.cooldownDuration));

    let attPhoenixMorph = false;
    let attPhoenixScale = 1;
    let defPhoenixMorph = false;
    let defPhoenixScale = 1;
    for (let i = 0; i < sim.aoeRings.length; i++) {
      const ring = sim.aoeRings[i];
      if (ring.kind !== 'phoenix') continue;
      const sample = samplePhoenixFireball(ring.elapsed, ring.duration, ring.radius);
      if (ring.ownerRole === 'attacker') {
        attPhoenixMorph = true;
        attPhoenixScale = sample.birdScale;
      } else {
        defPhoenixMorph = true;
        defPhoenixScale = sample.birdScale;
      }
    }

    attackerAnimRef.current.attacking = a.attackAnimTimer > 0;
    attackerAnimRef.current.invulnerable = a.invulnerableTimer > 0;
    attackerAnimRef.current.hitFlash = a.hitFlashTimer > 0;
    attackerAnimRef.current.cooldownRatio = attCd;
    attackerAnimRef.current.hpRatio = Math.max(0, a.hp / Math.max(1, a.maxHp));
    attackerAnimRef.current.phoenixMorphActive = attPhoenixMorph && a.hp > 0;
    attackerAnimRef.current.phoenixBirdScale = attPhoenixScale;
    attackerAnimRef.current.moveSpeed = THREE.MathUtils.lerp(
      attackerAnimRef.current.moveSpeed,
      Math.min(1.5, attDispSpeed / 5.4),
      Math.min(1, dt * 16)
    );

    defenderAnimRef.current.attacking = d.attackAnimTimer > 0;
    defenderAnimRef.current.invulnerable = d.invulnerableTimer > 0;
    defenderAnimRef.current.hitFlash = d.hitFlashTimer > 0;
    defenderAnimRef.current.cooldownRatio = defCd;
    defenderAnimRef.current.hpRatio = Math.max(0, d.hp / Math.max(1, d.maxHp));
    defenderAnimRef.current.phoenixMorphActive = defPhoenixMorph && d.hp > 0;
    defenderAnimRef.current.phoenixBirdScale = defPhoenixScale;
    defenderAnimRef.current.moveSpeed = THREE.MathUtils.lerp(
      defenderAnimRef.current.moveSpeed,
      Math.min(1.5, defDispSpeed / 5.4),
      Math.min(1, dt * 16)
    );

    // Push lightweight HUD snapshot at ~16 Hz (outside Canvas subtree!)
    hudTimerRef.current += delta;
    if (forceHudPush || hudTimerRef.current >= 0.06 || sim.finished) {
      hudTimerRef.current = 0;
      onHudUpdate({
        attackerHp: a.hp,
        attackerMaxHp: a.maxHp,
        attackerCooldownRatio: attCd,
        attackerInvulnerable: a.invulnerableTimer > 0,
        defenderHp: d.hp,
        defenderMaxHp: d.maxHp,
        defenderCooldownRatio: defCd,
        defenderInvulnerable: d.invulnerableTimer > 0,
        elapsed: sim.elapsed,
        paused: sim.paused,
        outcome: sim.outcome,
        isRevealing: revealDelayRef.current > 0,
        countdownRemaining: countdownRef.current,
        showFightBanner: fightBannerTimerRef.current > 0,
        suddenDeathEnabled: sim.suddenDeathEnabled,
        suddenDeathActive: sim.suddenDeathEnabled && sim.suddenDeathProgress > 0,
        suddenDeathProgress: sim.suddenDeathProgress,
      });
    }

    if (sim.finished && sim.outcome && !resolvedRef.current) {
      if (finishTimerRef.current === null) {
        finishTimerRef.current = performance.now();
      } else {
        const elapsedFinish = performance.now() - finishTimerRef.current;
        if (!returnPortalStartedRef.current && elapsedFinish >= COMBAT_RETURN_PORTAL_START_MS) {
          returnPortalStartedRef.current = true;
          startBoardReturnClose();
        }
        if (elapsedFinish >= COMBAT_FINISH_DELAY_MS) {
          resolvedRef.current = true;
          resolveCombat(sim.outcome);
        }
      }
    }
  });

  const bgColors = { light: '#283652', mid: '#171c26', dark: '#140812' };
  const sim = activeCombatRef.current;

  return (
    <group>
      <color attach="background" args={[bgColors[biome]]} />
      <fog attach="fog" args={[bgColors[biome], 32, 62]} />

      {/* Biome-specific Lighting (optimized PointLights for Performance preset) */}
      <ambientLight
        intensity={biome === 'light' ? 0.8 : biome === 'mid' ? 0.72 : 0.72}
        color={biome === 'light' ? '#fff7e0' : biome === 'mid' ? '#dce5f0' : '#d8ccf0'}
      />
      <hemisphereLight
        args={[
          biome === 'light' ? '#fff8e7' : '#e2e8f0',
          biome === 'dark' ? '#3d334c' : '#475569',
          biome === 'light' ? 0.35 : 0.48,
        ]}
      />
      <directionalLight
        position={biome === 'light' ? [-8, 18, 10] : [6, 15, 8]}
        intensity={biome === 'light' ? 1.8 : biome === 'mid' ? 1.45 : 1.45}
        color={biome === 'light' ? '#fff4d2' : biome === 'mid' ? '#e2ecf8' : '#ffe0cc'}
        castShadow={graphicsQuality === 'high'}
        shadow-mapSize={graphicsQuality === 'high' ? [1024, 1024] : [512, 512]}
        shadow-camera-near={4}
        shadow-camera-far={42}
        shadow-camera-left={-14.5}
        shadow-camera-right={14.5}
        shadow-camera-top={14.5}
        shadow-camera-bottom={-14.5}
        shadow-bias={-0.0005}
        shadow-normalBias={0.02}
      />

      {graphicsQuality === 'high' && biome === 'dark' && (
        <>
          <pointLight position={[-9.5, 4.2, -9.5]} intensity={2.6} distance={18} color="#ff4500" />
          <pointLight position={[9.5, 4.2, -9.5]} intensity={2.6} distance={18} color="#ef4444" />
          <pointLight position={[0, 4.6, -9.2]} intensity={2.2} distance={16} color="#ff6b2b" />
        </>
      )}
      {graphicsQuality === 'high' && biome === 'light' && (
        <>
          <pointLight position={[0, 7.5, -2]} intensity={1.3} distance={24} color="#fef08a" />
          <pointLight position={[-9.5, 4.4, -9.5]} intensity={1.5} distance={16} color="#fbbf24" />
          <pointLight position={[9.5, 4.4, -9.5]} intensity={1.5} distance={16} color="#fbbf24" />
        </>
      )}
      {graphicsQuality === 'high' && biome === 'mid' && (
        <>
          <pointLight position={[-9.5, 4.2, -9.5]} intensity={1.6} distance={16} color="#38bdf8" />
          <pointLight position={[9.5, 4.2, -9.5]} intensity={1.6} distance={16} color="#a855f7" />
          {/* 3rd dormant light keeps NUM_POINT_LIGHTS === 3 across all 3 biomes (0 shader recompile on biome switch!) */}
          <pointLight position={[0, 4.6, -9.2]} intensity={0} distance={16} color="#38bdf8" />
        </>
      )}

      {/* Arena Floor with Subtle Chiseled Stone Bump Map */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow position={[0, 0, 0]}>
        <planeGeometry args={[ARENA_HALF_SIZE * 2 + 0.8, ARENA_HALF_SIZE * 2 + 0.8]} />
        <meshStandardMaterial
          map={floorTex}
          bumpMap={stoneBump}
          bumpScale={0.032}
          roughness={biome === 'light' ? 0.34 : biome === 'mid' ? 0.7 : 0.64}
          metalness={0.09}
        />
      </mesh>

      {/* Subtle Fighter Spawn Runes */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-6.2, 0.007, 0]} renderOrder={1}>
        <planeGeometry args={[2.3, 2.3]} />
        <meshBasicMaterial
          map={runeTex}
          color="#fbbf24"
          transparent
          opacity={0.28}
          depthWrite={false}
        />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[6.2, 0.007, 0]} renderOrder={1}>
        <planeGeometry args={[2.3, 2.3]} />
        <meshBasicMaterial
          map={runeTex}
          color="#f43f5e"
          transparent
          opacity={0.28}
          depthWrite={false}
        />
      </mesh>

      {/* Arena Sudden Death Encroaching Lava Floor Overlay (0 active draws before 30s) */}
      <SuddenDeathLava3D combatRef={activeCombatRef} />

      {/* Outer Textured & Animated Moat / Sunlit Marble Courtyard */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.38, 0]} receiveShadow>
        <planeGeometry args={[56, 56]} />
        <meshStandardMaterial
          ref={moatMatRef}
          map={moatTex}
          emissiveMap={biome === 'dark' ? moatTex : undefined}
          color={biome === 'dark' ? '#ff9e80' : biome === 'light' ? '#fffaf0' : '#dbeafe'}
          emissive={biome === 'dark' ? '#ff3d00' : '#000000'}
          emissiveIntensity={biome === 'dark' ? 1.3 : 0}
          roughness={biome === 'mid' ? 0.28 : biome === 'light' ? 0.56 : 0.72}
          metalness={biome === 'mid' ? 0.32 : 0.06}
        />
      </mesh>

      {/* Floating Arcane Relic Core inside the Monumental North Archway */}
      <group ref={portalRelicRef} position={[0, 2.65, -(ARENA_HALF_SIZE + 0.55)]}>
        <mesh>
          <octahedronGeometry args={[0.42, 0]} />
          <meshStandardMaterial
            color={biome === 'light' ? '#fef9c3' : biome === 'mid' ? '#bae6fd' : '#fecaca'}
            emissive={biome === 'light' ? '#facc15' : biome === 'mid' ? '#38bdf8' : '#ff4500'}
            emissiveIntensity={2.3}
            toneMapped={false}
          />
        </mesh>
        <mesh ref={portalRingRef}>
          <torusGeometry args={[0.72, 0.036, 8, 24]} />
          <meshStandardMaterial
            color={biome === 'light' ? '#e5b246' : biome === 'mid' ? '#94a3b8' : '#dc2626'}
            emissive={biome === 'light' ? '#f59e0b' : biome === 'mid' ? '#38bdf8' : '#ef4444'}
            emissiveIntensity={0.9}
            metalness={0.86}
            roughness={0.22}
          />
        </mesh>
      </group>

      {/* Merged Biome Architecture: Fortified Walls, Buttresses, North Archway, Towers & Braziers in 4-5 Draw Calls! */}
      <group>
        {biomeArchitecture.map((entry, idx) => (
          <mesh
            key={idx}
            geometry={entry.geometry}
            material={entry.material}
            castShadow={entry.castShadow}
            receiveShadow={entry.receiveShadow}
            dispose={null}
          />
        ))}
      </group>

      {/* Atmospheric Biome Perimeter Motes / Embers */}
      {graphicsQuality === 'high' && <ArenaAmbientParticles biome={biome} count={65} />}

      {/* Phasing Barriers & Enhanced 3D Arena Traps */}
      <TrapsAndBarriers combatRef={activeCombatRef} biome={biome} />

      {/* Cached Projectiles, AoE Rings, Slashes & Single-Draw-Call Instanced Sparks */}
      <ProjectilesAndVFX combatRef={activeCombatRef} />

      {/* Post-Portal Fighter Landing Light Beams & Touchdown Runes */}
      <ArenaArrivalVFX
        attackerX={sim.attacker.x}
        attackerZ={sim.attacker.z}
        attackerSide={sim.attacker.side}
        defenderX={sim.defender.x}
        defenderZ={sim.defender.z}
        defenderSide={sim.defender.side}
        revealStartRef={revealStartRef}
      />

      {/* Attacker 3D Fighter (Zero React Re-Renders via combatAnimRef!) */}
      <group ref={attackerMeshRef} position={[sim.attacker.x, 0, sim.attacker.z]}>
        <PieceFigure
          unitId={sim.attacker.effectiveUnitId}
          side={sim.attacker.side}
          showPedestal={false}
          scale={1.32}
          mimicShimmer={sim.attacker.isShapeshifter}
          combatAnimRef={attackerAnimRef}
        />
      </group>

      {/* Defender 3D Fighter (Zero React Re-Renders via combatAnimRef!) */}
      <group ref={defenderMeshRef} position={[sim.defender.x, 0, sim.defender.z]}>
        <PieceFigure
          unitId={sim.defender.effectiveUnitId}
          side={sim.defender.side}
          showPedestal={false}
          scale={1.32}
          mimicShimmer={sim.defender.isShapeshifter}
          combatAnimRef={defenderAnimRef}
        />
      </group>
    </group>
  );
};
