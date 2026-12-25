import { describe, expect, it, vi } from 'vitest';
import {
  isActiveGameplayPhase,
  ScreenWakeLockController,
  shouldKeepScreenAwake,
  WakeLockDocumentLike,
  WakeLockLike,
  WakeLockSentinelLike,
  WakeLockWindowLike,
} from '../wakeLock';
import * as THREE from 'three';
import { ALL_FACTION_UNIT_IDS, createInitialPieces, ELEMENTAL_IDS, getUnitDef } from '../units';
import {
  applyRadialDeadzone,
  BoardGamepadController,
  DEFAULT_GAMEPAD_DEADZONE,
  DEFAULT_GAMEPAD_SENSITIVITY,
  getGamepadBySlot,
  hasGamepadCombatActivity,
  inputDeviceRuntime,
  markGamepadInput,
  markMouseInput,
  readGamepadCombatInput,
  resolveActiveGamepadSlot,
  shouldUseMouseAim,
  updateMousePosition,
} from '../gamepad';
import { getTaperedTubeGeo } from '../../components/three/models/geometryUtils';
import {
  buildArenaShaderWarmupScene,
  prewarmCombatants3D,
  scheduleArenaCacheWarmup,
} from '../../components/three/warmup3D';
import {
  pickBoardTileFromRay,
  resolveBoardTileFromIntersections,
  sampleBoardHoverColor,
  worldToBoardTile,
} from '../../components/three/BoardScene';
import { boardToWorld } from '../../components/three/BoardTile';
import {
  ARENA_MELEE_AIM_WORLD_Y,
  ARENA_PROJECTILE_AIM_WORLD_Y,
  disposePieceCache,
  getPiecePrototype,
  getPedestalPrototype,
  getSharedRingGeometries,
  MergedMeshEntry,
  PiecePrototype,
  remapColorToDarkVersion,
} from '../../components/three/pieceGeometryCache';
import {
  disposeArenaCache,
  getArenaBiomeMeshes,
  getBoardFrameMeshes,
  getProjectilePrototype,
  getTrapSharedResources,
} from '../../components/three/arenaGeometryCache';
import { ProjectileVisualKind } from '../combatSim';
import {
  advanceLuminanceCycle,
  BOARD_MATRIX,
  evaluateVictory,
  getColorBonus,
  getPieceAt,
  getReachableTiles,
  getTile,
  POWER_POINTS,
} from '../board';
import {
  createInitialSpellsUsed,
  getValidSpellTargets,
  isSpellCastable,
  pickRandomElemental,
} from '../spells';
import {
  ARENA_HALF_SIZE,
  ARENA_SPAWN_SAFE_RADIUS,
  createCombatState,
  generateArenaObstacles,
  getProjectileVisualKind,
  isInSuddenDeathLava,
  PHOENIX_EXPLOSION_DURATION,
  samplePhoenixFireball,
  snapDirectionTo8Way,
  stepCombatSimulation,
  SUDDEN_DEATH_DURATION_SEC,
  SUDDEN_DEATH_START_SEC,
} from '../combatSim';
import { chooseBoardAiAction, computeCombatAiInput } from '../ai';
import { useArchonStore } from '../store';
import { hashPassphrase, sha256Hex, verifySplashPassphrase } from '../auth';
import { AudioTrackLike, DEFAULT_MUSIC_VOLUME, MusicController } from '../../audio/music';
import { DEFAULT_SOUND_VOLUME, soundManager } from '../../audio/sound';
import {
  ARENA_REVEAL_HOLD_MS,
  ARENA_REVEAL_OPEN_MS,
  ARENA_REVEAL_TOTAL_MS,
  ASCEND_DURATION_MS,
  BOARD_RETURN_CLOSE_MS,
  CLASH_HOLD_MS,
  COMBAT_DUEL_LIFT_Y,
  COMBAT_DUEL_SEPARATION_X,
  COMBAT_FINISH_DELAY_MS,
  COMBAT_RETURN_PORTAL_START_MS,
  computeTransitionFighterPose3D,
  createCombatTransitionState,
  sampleArenaReveal,
  sampleBoardReturnClose,
  sampleCombatTransition,
  SUMMON_APPROACH_MS,
} from '../combatTransition';
import { CombatSetup, PieceMoveAnimation } from '../types';
import {
  computeFacingChevronLayout2D,
  drawUnitToken2D,
  SUPPORTED_2D_UNIT_IDS,
} from '../../components/twoD/unitArt2D';
import {
  drawUnitFigure2D,
  getFigurePalette,
} from '../../components/twoD/unitFigures2D';
import {
  computeAiTurnDelayMs,
  computeTurnBannerDelayMs,
  MOVE_LANDING_SETTLE_MS,
  TURN_BANNER_EXIT_MS,
  TURN_BANNER_HOLD_MS,
} from '../turnTiming';

describe('Archon Core Rules & Board Logic', () => {
  it('initializes exactly 18 Light and 18 Dark units on authentic coordinates', () => {
    const pieces = createInitialPieces();
    const light = pieces.filter((p) => p.faction === 'light');
    const dark = pieces.filter((p) => p.faction === 'dark');

    expect(light.length).toBe(18);
    expect(dark.length).toBe(18);

    const wizard = getPieceAt(pieces, 0, 4); // A5
    const sorceress = getPieceAt(pieces, 8, 4); // I5
    const phoenix = getPieceAt(pieces, 0, 5); // A6
    const dragon = getPieceAt(pieces, 8, 5); // I6
    const shapeshifter = getPieceAt(pieces, 8, 3); // I4

    expect(wizard?.unitId).toBe('wizard');
    expect(sorceress?.unitId).toBe('sorceress');
    expect(phoenix?.unitId).toBe('phoenix');
    expect(dragon?.unitId).toBe('dragon');
    expect(shapeshifter?.unitId).toBe('shapeshifter');
    expect(POWER_POINTS.length).toBe(5);
    expect(BOARD_MATRIX.length).toBe(9);
    expect(BOARD_MATRIX[0].length).toBe(9);
  });

  it('cycles luminance across 6 levels (10 cycle turns per full round-trip) and heals on peaks & power points', () => {
    const pieces = createInitialPieces();
    // Wound Wizard on A5 (Power Point) and Knight on B2 (non-PP)
    const wizard = pieces.find((p) => p.unitId === 'wizard')!;
    const knight = pieces.find((p) => p.unitId === 'knight')!;
    const goblin = pieces.find((p) => p.unitId === 'goblin')!;
    wizard.wounds = 4;
    knight.wounds = 3;
    goblin.imprisoned = true;

    let phase = 0;
    let dir: 1 | -1 = 1;
    let currentPieces = pieces;
    const sequence: number[] = [phase];

    for (let i = 0; i < 10; i++) {
      const res = advanceLuminanceCycle(phase, dir, false, currentPieces);
      phase = res.luminancePhase;
      dir = res.luminanceDirection;
      currentPieces = res.pieces;
      sequence.push(phase);
    }

    expect(sequence).toEqual([0, 1, 2, 3, 4, 5, 4, 3, 2, 1, 0]);
    // Goblin must have been freed at phase 5 (Dark peak)
    const updatedGoblin = currentPieces.find((p) => p.id === goblin.id)!;
    expect(updatedGoblin.imprisoned).toBe(false);
    // Wizard on Power Point healed fully across 10 cycles
    const updatedWizard = currentPieces.find((p) => p.id === wizard.id)!;
    expect(updatedWizard.wounds).toBe(0);
    // Knight healed at least +1 at the Light peak
    const updatedKnight = currentPieces.find((p) => p.id === knight.id)!;
    expect(updatedKnight.wounds).toBeLessThan(3);
  });

  it('executes Shift Time Peak Reverse at extremes AND reverses direction cleanly on mid-cycle phases', () => {
    const pieces = createInitialPieces();
    const res = advanceLuminanceCycle(0, 1, true, pieces);
    expect(res.luminancePhase).toBe(5);
    expect(res.luminanceDirection).toBe(-1);
    expect(res.peakTriggered).toBe('dark');

    // Case 1: Light casts Shift Time mid-cycle (phase=2, direction=+1 -> must flip to -1 and step 2 -> 1 after Dark moves)
    useArchonStore.getState().startNewGame({ gameMode: '2p_local' });
    useArchonStore.setState({ luminancePhase: 2, luminanceDirection: 1, currentTurn: 'light' });
    useArchonStore.getState().beginSpell('shift_time');
    expect(useArchonStore.getState().luminanceDirection).toBe(-1);
    expect(useArchonStore.getState().luminancePhase).toBe(2);
    expect(useArchonStore.getState().currentTurn).toBe('dark');

    // Dark finishes turn -> cycle must step BACKWARD from 2 to 1!
    const darkGoblin = useArchonStore
      .getState()
      .pieces.find((p) => p.faction === 'dark' && p.unitId === 'goblin')!;
    const darkReach = getReachableTiles(darkGoblin, useArchonStore.getState().pieces)[0];
    useArchonStore.getState().executeMove(darkGoblin.id, darkReach.col, darkReach.row);
    expect(useArchonStore.getState().luminancePhase).toBe(1);
    expect(useArchonStore.getState().luminanceDirection).toBe(-1);

    // Case 2: Dark casts Shift Time mid-cycle (phase=3, direction=+1 -> flips to -1 and immediately steps 3 -> 2)
    useArchonStore.getState().startNewGame({ gameMode: '2p_local' });
    useArchonStore.setState({ luminancePhase: 3, luminanceDirection: 1, currentTurn: 'dark' });
    useArchonStore.getState().beginSpell('shift_time');
    expect(useArchonStore.getState().luminancePhase).toBe(2);
    expect(useArchonStore.getState().luminanceDirection).toBe(-1);

    // Case 3: Both sides casting Shift Time on the same Peak cancels Peak Reverse cleanly
    useArchonStore.getState().startNewGame({ gameMode: '2p_local' });
    useArchonStore.setState({ luminancePhase: 0, luminanceDirection: 1, currentTurn: 'light' });
    useArchonStore.getState().beginSpell('shift_time');
    expect(useArchonStore.getState().pendingPeakReverse).toBe(true);
    useArchonStore.getState().beginSpell('shift_time'); // Dark casts on same peak
    expect(useArchonStore.getState().pendingPeakReverse).toBe(false);
    expect(useArchonStore.getState().luminancePhase).toBe(1); // normal step 0 -> 1
  });

  it('enforces 4-way orthogonal Ground movement (no diagonals), Fly/Teleport 8-way movement, and Imprison freeze', () => {
    const pieces = createInitialPieces();
    // Unicorn at A3 (0,2) is surrounded in col A & B, verify Ground cannot pass through friendly pieces
    const unicorn = getPieceAt(pieces, 0, 2)!;
    const unicornMoves = getReachableTiles(unicorn, pieces);
    // Column B is full of friendly pieces at row 0..8, so unicorn on A3 is boxed in!
    expect(unicornMoves.length).toBe(0);

    // Isolated Knight (Ground 3) on E5 (4,4): must reach exactly the 24 orthogonal diamond squares (Manhattan <= 3)
    const soloKnight = {
      id: 'knight_solo',
      unitId: 'knight' as const,
      faction: 'light' as const,
      col: 4,
      row: 4,
      wounds: 0,
      imprisoned: false,
      alive: true,
    };
    const knightMoves = getReachableTiles(soloKnight, [soloKnight]);
    expect(knightMoves.length).toBe(24); // 4 + 8 + 12 orthogonal diamond
    for (const m of knightMoves) {
      const manhattan = Math.abs(m.col - 4) + Math.abs(m.row - 4);
      expect(manhattan).toBeGreaterThanOrEqual(1);
      expect(manhattan).toBeLessThanOrEqual(3);
      // Every step in path must be strictly orthogonal (|dc| + |dr| === 1)
      for (let i = 1; i < m.path.length; i++) {
        const stepDist =
          Math.abs(m.path[i].col - m.path[i - 1].col) +
          Math.abs(m.path[i].row - m.path[i - 1].row);
        expect(stepDist).toBe(1);
      }
    }
    // Diagonal (7,7) is Manhattan 6 -> unreachable for Ground 3!
    expect(knightMoves.some((m) => m.col === 7 && m.row === 7)).toBe(false);
    // Corner (6,6) is Manhattan 4 -> unreachable for Ground 3!
    expect(knightMoves.some((m) => m.col === 6 && m.row === 6)).toBe(false);
    // (6,5) is Manhattan 3 -> reachable via 3 orthogonal steps!
    expect(knightMoves.some((m) => m.col === 6 && m.row === 5)).toBe(true);

    // Phoenix at A6 (0,5) is Fly 5 -> still moves 8-directionally (Chebyshev <= 5) over column B!
    const phoenix = getPieceAt(pieces, 0, 5)!;
    const phoenixMoves = getReachableTiles(phoenix, pieces);
    expect(phoenixMoves.some((m) => m.col === 5 && m.row === 0)).toBe(true); // diagonal 5 steps

    // Wizard at A5 (0,4) is Teleport 3 -> still teleports 8-directionally (Chebyshev <= 3)
    const wizard = getPieceAt(pieces, 0, 4)!;
    const wizardMoves = getReachableTiles(wizard, pieces);
    expect(wizardMoves.some((m) => m.col === 3 && m.row === 7)).toBe(true); // diagonal 3 steps

    // Imprisoned piece has 0 moves
    phoenix.imprisoned = true;
    expect(getReachableTiles(phoenix, pieces).length).toBe(0);
  });

  it('enforces Power Point spell immunity, Home PP spell drain, and Elemental no-repeat rule', () => {
    const pieces = createInitialPieces();
    const spellsUsed = createInitialSpellsUsed();

    // Sorceress on I5 is on a Power Point -> cannot be targeted by Imprison or Summon Elemental
    const imprisonTargets = getValidSpellTargets('imprison', 1, 'light', pieces, 2);
    expect(imprisonTargets.some((c) => c.col === 8 && c.row === 4)).toBe(false);

    // Imprison is blocked for Light when Dark peak (5) is active
    const blockedAtPeak = isSpellCastable('imprison', 'light', pieces, spellsUsed, 5);
    expect(blockedAtPeak.ok).toBe(false);

    // Home Power Point drain reduces color bonus on A5
    const a5 = getTile(0, 4);
    expect(getColorBonus('light', a5, 0, { light: 0, dark: 0 })).toBe(7);
    expect(getColorBonus('light', a5, 0, { light: 3, dark: 0 })).toBe(4);

    // Pick random elemental never repeats previous elemental
    for (let i = 0; i < 20; i++) {
      expect(pickRandomElemental('elem_fire')).not.toBe('elem_fire');
    }
  });

  it('detects all victory, tie, and stalemate conditions accurately', () => {
    const pieces = createInitialPieces();
    // Put 5 Light pieces on all 5 Power Points
    const lightFive = pieces.filter((p) => p.faction === 'light').slice(0, 5);
    POWER_POINTS.forEach((pp, i) => {
      // Clear any occupant first
      const occ = getPieceAt(pieces, pp.col, pp.row);
      if (occ && occ.faction === 'dark') occ.alive = false;
      lightFive[i].col = pp.col;
      lightFive[i].row = pp.row;
    });
    expect(evaluateVictory(pieces, 0, true)?.reason).toBe('power_points');

    // Stalemate after 12 cycles without combat when <= 2 pieces per side vs AI
    const few = createInitialPieces().map((p, idx) => ({
      ...p,
      alive: idx === 0 || idx === 18,
    }));
    expect(evaluateVictory(few, 12, true)?.reason).toBe('stalemate');
    expect(evaluateVictory(few, 12, false)).toBeNull();
  });
});

describe('Real-Time Combat Simulation & Special Unit Abilities', () => {
  it('makes Phoenix invulnerable during Fiery Explosion and allows Banshee to move while screaming', () => {
    const phoenixDef = getUnitDef('phoenix');
    const bansheeDef = getUnitDef('banshee');

    const sim = createCombatState(
      {
        tile: { col: 4, row: 4 },
        tileLabel: 'E5',
        tileLuminance: 2,
        attacker: {
          pieceId: 'phoenix_1',
          unitId: 'phoenix',
          side: 'light',
          originalFaction: 'light',
          startHp: phoenixDef.baseHp + 4,
          maxHp: phoenixDef.baseHp + 4,
          colorBonus: 4,
          isElemental: false,
        },
        defender: {
          pieceId: 'banshee_1',
          unitId: 'banshee',
          side: 'dark',
          originalFaction: 'dark',
          startHp: bansheeDef.baseHp + 3,
          maxHp: bansheeDef.baseHp + 3,
          colorBonus: 3,
          isElemental: false,
        },
      },
      'enhanced'
    );

    // Clear startup cooldown & obstacles to test Phoenix/Banshee mechanics on open ground
    sim.barriers = [];
    sim.traps = [];
    sim.crystals = [];
    sim.attacker.cooldown = 0;
    sim.defender.cooldown = 0;
    sim.attacker.x = -1;
    sim.attacker.z = 2.4;
    sim.defender.x = 1;
    sim.defender.z = 2.4;

    const initialPhoenixHp = sim.attacker.hp;
    const initialBansheeX = sim.defender.x;

    // Both trigger AoE simultaneously; Banshee keeps moving right (+X) while screaming
    stepCombatSimulation(
      sim,
      { moveX: 0, moveZ: 0, fire: true },
      { moveX: 1, moveZ: 0, fire: true },
      0.05
    );
    for (let i = 0; i < 6; i++) {
      stepCombatSimulation(
        sim,
        { moveX: 0, moveZ: 0, fire: false },
        { moveX: 1, moveZ: 0, fire: false },
        0.04
      );
    }

    // Phoenix is invulnerable while erupting -> takes 0 damage!
    expect(sim.attacker.invulnerableTimer).toBeGreaterThan(0);
    expect(sim.attacker.hp).toBe(initialPhoenixHp);

    // Banshee moved freely while screaming!
    expect(sim.defender.x).toBeGreaterThan(initialBansheeX + 0.4);
  });

  it('erupting Lava traps damage BOTH flying and ground units while flyers ignore Spikes & Water, and handles Double-KO', () => {
    const sim = createCombatState(
      {
        tile: { col: 4, row: 4 },
        tileLabel: 'E5',
        tileLuminance: 2,
        attacker: {
          pieceId: 'phoenix_1',
          unitId: 'phoenix', // flying
          side: 'light',
          originalFaction: 'light',
          startHp: 15,
          maxHp: 15,
          colorBonus: 4,
          isElemental: false,
        },
        defender: {
          pieceId: 'goblin_1',
          unitId: 'goblin', // ground
          side: 'dark',
          originalFaction: 'dark',
          startHp: 7.5,
          maxHp: 7.5,
          colorBonus: 3,
          isElemental: false,
        },
      },
      'enhanced'
    );

    // 1. Activate both lava traps directly and place flyer on trap 0, ground unit on trap 1
    const lava0 = sim.traps.find((t) => t.kind === 'lava')!;
    const lava1 = sim.traps.filter((t) => t.kind === 'lava')[1]!;
    lava0.timer = lava0.period * 0.8;
    lava1.timer = lava1.period * 0.8;
    sim.attacker.x = lava0.x;
    sim.attacker.z = lava0.z;
    sim.defender.x = lava1.x;
    sim.defender.z = lava1.z;

    stepCombatSimulation(
      sim,
      { moveX: 0, moveZ: 0, fire: false },
      { moveX: 0, moveZ: 0, fire: false },
      0.04
    );

    expect(sim.attacker.hp).toBeLessThan(15); // Flyer IS damaged by erupting lava geyser!
    expect(sim.defender.hp).toBeLessThan(7.5); // Ground unit burned too!

    // Flying Combat AI must actively steer away from an active lava trap
    sim.attacker.x = lava0.x + 0.5;
    sim.attacker.z = lava0.z;
    sim.attacker.aiSteerX = 0;
    sim.attacker.aiSteerZ = 0;
    sim.defender.x = lava0.x - 4.5;
    sim.defender.z = lava0.z;
    const flyerAi = computeCombatAiInput(sim, 'attacker', 'hard');
    expect(flyerAi.moveX).toBeGreaterThan(0.1);

    // 2. Activate both Spike traps -> flyer stays untouched while ground unit takes damage!
    const spikes = sim.traps.filter((t) => t.kind === 'spikes');
    const spike0 = spikes[0]!;
    const spike1 = spikes[1] ?? spike0;
    spike0.timer = spike0.period * 0.8;
    spike1.timer = spike1.period * 0.8;
    sim.hitstopTimer = 0;
    sim.attacker.trapDamageCooldown = 0;
    sim.defender.trapDamageCooldown = 0;
    const flyerHpBeforeSpikes = sim.attacker.hp;
    const groundHpBeforeSpikes = sim.defender.hp;
    sim.attacker.x = spike0.x;
    sim.attacker.z = spike0.z;
    sim.defender.x = spike1.x;
    sim.defender.z = spike1.z;

    stepCombatSimulation(
      sim,
      { moveX: 0, moveZ: 0, fire: false },
      { moveX: 0, moveZ: 0, fire: false },
      0.04
    );

    expect(sim.attacker.hp).toBe(flyerHpBeforeSpikes); // Flyer still ignores Spike plates!
    expect(sim.defender.hp).toBeLessThan(groundHpBeforeSpikes); // Ground unit hurt by Spikes!

    // Simultaneous KO -> Double-KO
    sim.attacker.hp = 0;
    sim.defender.hp = 0;
    sim.hitstopTimer = 0;
    stepCombatSimulation(
      sim,
      { moveX: 0, moveZ: 0, fire: false },
      { moveX: 0, moveZ: 0, fire: false },
      0.02
    );
    expect(sim.finished).toBe(true);
    expect(sim.outcome?.winner).toBe('double_ko');
  });

  it('Shapeshifter copies opponent weapon/speed and heals completely after combat', () => {
    const store = useArchonStore.getState();
    store.startNewGame({ gameMode: '2p_local' });

    const ss = useArchonStore.getState().pieces.find((p) => p.unitId === 'shapeshifter')!;
    const unicorn = useArchonStore.getState().pieces.find((p) => p.unitId === 'unicorn')!;

    // Move Shapeshifter adjacent and attack Unicorn
    useArchonStore.setState((s) => ({
      currentTurn: 'dark',
      pieces: s.pieces.map((p) =>
        p.id === ss.id ? { ...p, col: 1, row: 2, wounds: 5 } : p
      ),
    }));

    useArchonStore.getState().executeMove(ss.id, unicorn.col, unicorn.row);
    const setup = useArchonStore.getState().combatSetup!;
    expect(setup.attacker.copiedUnitId).toBe('unicorn');

    // Resolve combat with Shapeshifter winning wounded -> must heal to 0 wounds!
    useArchonStore.getState().enterCombatFromTransition();
    useArchonStore.getState().resolveCombat({
      winner: 'attacker',
      attackerRemainingHp: 4,
      defenderRemainingHp: 0,
      durationSec: 5,
    });

    const postSs = useArchonStore.getState().pieces.find((p) => p.id === ss.id)!;
    expect(postSs.alive).toBe(true);
    expect(postSs.wounds).toBe(0);
  });

  it('AI produces valid board moves and combat steering inputs across all difficulties', () => {
    const pieces = createInitialPieces();
    const spellsUsed = createInitialSpellsUsed();
    const action = chooseBoardAiAction(
      'light',
      pieces,
      0,
      1,
      spellsUsed,
      { light: 0, dark: 0 },
      'hard'
    );
    expect(action).not.toBeNull();

    const sim = createCombatState(
      {
        tile: { col: 4, row: 4 },
        tileLabel: 'E5',
        tileLuminance: 0,
        attacker: {
          pieceId: 'wizard_1',
          unitId: 'wizard',
          side: 'light',
          originalFaction: 'light',
          startHp: 16.5,
          maxHp: 16.5,
          colorBonus: 7,
          isElemental: false,
        },
        defender: {
          pieceId: 'dragon_1',
          unitId: 'dragon',
          side: 'dark',
          originalFaction: 'dark',
          startHp: 16.5,
          maxHp: 16.5,
          colorBonus: 0,
          isElemental: false,
        },
      },
      'enhanced'
    );
    const aiInp = computeCombatAiInput(sim, 'attacker', 'hard');
    expect(Number.isFinite(aiInp.moveX)).toBe(true);
    expect(Number.isFinite(aiInp.moveZ)).toBe(true);
  });

  it('spawns bespoke unit-specific 3D projectile visuals (including Shapeshifter mimicry)', () => {
    expect(getProjectileVisualKind('archer')).toBe('arrow');
    expect(getProjectileVisualKind('valkyrie')).toBe('magic_spear');
    expect(getProjectileVisualKind('golem')).toBe('boulder_light');
    expect(getProjectileVisualKind('troll')).toBe('boulder_dark');
    expect(getProjectileVisualKind('wizard')).toBe('fireball');
    expect(getProjectileVisualKind('sorceress')).toBe('lightning_bolt');
    expect(getProjectileVisualKind('djinni')).toBe('whirlwind');
    expect(getProjectileVisualKind('unicorn')).toBe('energy_bolt');
    expect(getProjectileVisualKind('dragon')).toBe('fiery_breath');
    expect(getProjectileVisualKind('basilisk')).toBe('eye_beam');
    expect(getProjectileVisualKind('manticore')).toBe('tail_quills');
    expect(getProjectileVisualKind('elem_air')).toBe('elem_air');
    expect(getProjectileVisualKind('elem_water')).toBe('elem_water');
    expect(getProjectileVisualKind('elem_earth')).toBe('elem_earth');
    expect(getProjectileVisualKind('elem_fire')).toBe('elem_fire');

    // Verify in live combat: Archer fires 'arrow' and Shapeshifter copying Archer also fires 'arrow'
    const sim = createCombatState(
      {
        tile: { col: 4, row: 4 },
        tileLabel: 'E5',
        tileLuminance: 2,
        attacker: {
          pieceId: 'archer_1',
          unitId: 'archer',
          side: 'light',
          originalFaction: 'light',
          startHp: 8.5,
          maxHp: 8.5,
          colorBonus: 4,
          isElemental: false,
        },
        defender: {
          pieceId: 'shapeshifter_1',
          unitId: 'shapeshifter',
          side: 'dark',
          originalFaction: 'dark',
          copiedUnitId: 'archer',
          startHp: 17.5,
          maxHp: 17.5,
          colorBonus: 3,
          isElemental: false,
        },
      },
      'classic'
    );
    sim.attacker.cooldown = 0;
    sim.defender.cooldown = 0;

    stepCombatSimulation(
      sim,
      { moveX: 0, moveZ: 0, aimX: 1, aimZ: 0, fire: true },
      { moveX: 0, moveZ: 0, aimX: -1, aimZ: 0, fire: true },
      0.02
    );

    expect(sim.projectiles.length).toBe(2);
    expect(sim.projectiles[0].visualKind).toBe('arrow');
    expect(sim.projectiles[1].visualKind).toBe('arrow');
  });
});

function countProtoMeshes(p: PiecePrototype): { calls: number; tris: number; geoIds: Set<string> } {
  const all: MergedMeshEntry[] = [
    ...p.staticMeshes,
    ...(p.leftWing?.meshes ?? []),
    ...(p.rightWing?.meshes ?? []),
    ...(p.weapon?.meshes ?? []),
    ...(p.rune?.meshes ?? []),
    ...(p.rune2?.meshes ?? []),
    ...(p.cape?.meshes ?? []),
    ...(p.spin?.meshes ?? []),
    ...(p.outerSpin?.meshes ?? []),
  ];
  let tris = 0;
  const geoIds = new Set<string>();
  for (const m of all) {
    geoIds.add(m.geometry.uuid);
    const pos = m.geometry.getAttribute('position');
    tris += m.geometry.index ? m.geometry.index.count / 3 : pos.count / 3;
  }
  return { calls: all.length, tris: Math.round(tris), geoIds };
}

describe('3D Performance Cache & Merged Prototypes', () => {
  it('builds valid merged prototypes for all 20 units, shares references across duplicates & preserves animated sub-groups', () => {
    const allUnits = [...ALL_FACTION_UNIT_IDS, ...ELEMENTAL_IDS];
    expect(allUnits.length).toBe(20);

    for (const id of allUnits) {
      const proto = getPiecePrototype(id, false);
      expect(proto.staticMeshes.length).toBeGreaterThan(0);
      for (const m of proto.staticMeshes) {
        expect(m.geometry.getAttribute('position').count).toBeGreaterThan(0);
        expect(m.geometry.getAttribute('normal').count).toBeGreaterThan(0);
        expect(m.geometry.getAttribute('uv').count).toBeGreaterThan(0);
        expect(m.geometry.getAttribute('color').count).toBeGreaterThan(0);
      }
    }

    // All 7 Knights share the exact same prototype & geometry references
    const k1 = getPiecePrototype('knight', false);
    const k2 = getPiecePrototype('knight', false);
    expect(k1).toBe(k2);
    expect(k1.weapon).toBeDefined();
    expect(k1.cape).toBeDefined();
    expect(countProtoMeshes(k1).calls).toBeLessThanOrEqual(10);

    // Animated sub-groups preserved on winged, rune, and elemental units
    expect(getPiecePrototype('dragon').leftWing).toBeDefined();
    expect(getPiecePrototype('dragon').rightWing).toBeDefined();
    expect(getPiecePrototype('phoenix').rune).toBeDefined();
    expect(getPiecePrototype('wizard').rune).toBeDefined();
    expect(getPiecePrototype('sorceress').weapon).toBeDefined();
    expect(getPiecePrototype('elem_air').spin).toBeDefined();

    // Shapeshifter mimic shimmer shares distinct cached prototype cleanly
    const mimicUnicorn1 = getPiecePrototype('unicorn', true);
    const mimicUnicorn2 = getPiecePrototype('unicorn', true);
    expect(mimicUnicorn1).toBe(mimicUnicorn2);
  });

  it('caches all 15 projectiles, board frame, arena biomes & traps with zero growth across repeated mounts', () => {
    const projKinds: ProjectileVisualKind[] = [
      'arrow',
      'magic_spear',
      'boulder_light',
      'boulder_dark',
      'fireball',
      'lightning_bolt',
      'whirlwind',
      'energy_bolt',
      'fiery_breath',
      'eye_beam',
      'tail_quills',
      'elem_air',
      'elem_water',
      'elem_earth',
      'elem_fire',
    ];
    for (const kind of projKinds) {
      const a = getProjectilePrototype(kind);
      const b = getProjectilePrototype(kind);
      expect(a).toBe(b);
      expect(a.length).toBeGreaterThan(0);
      expect(a.length).toBeLessThanOrEqual(4);
    }

    // Repeated board <-> arena mounts return exact same cached references (no memory leak!)
    expect(getBoardFrameMeshes()).toBe(getBoardFrameMeshes());
    expect(getArenaBiomeMeshes('light')).toBe(getArenaBiomeMeshes('light'));
    expect(getArenaBiomeMeshes('mid')).toBe(getArenaBiomeMeshes('mid'));
    expect(getArenaBiomeMeshes('dark')).toBe(getArenaBiomeMeshes('dark'));
    expect(getTrapSharedResources()).toBe(getTrapSharedResources());

    // Measure exact Start Board (36 pieces) + Active Combat Arena After metrics
    const initial = createInitialPieces();
    let pieceCalls = 0;
    let pieceTris = 0;
    const uniqueBoardGeos = new Set<string>();
    const lightPed = getPedestalPrototype('light');
    const darkPed = getPedestalPrototype('dark');
    lightPed.baseMeshes.forEach((m) => uniqueBoardGeos.add(m.geometry.uuid));
    darkPed.baseMeshes.forEach((m) => uniqueBoardGeos.add(m.geometry.uuid));
    uniqueBoardGeos.add(lightPed.rimGeometry.uuid);
    uniqueBoardGeos.add(darkPed.rimGeometry.uuid);

    for (const p of initial) {
      const stats = countProtoMeshes(getPiecePrototype(p.unitId, false, true));
      pieceCalls += stats.calls + 4; // + pedestal base + rim + HP ring + shadow disc
      pieceTris += stats.tris;
      stats.geoIds.forEach((g) => uniqueBoardGeos.add(g));
    }

    const boardFrame = getBoardFrameMeshes();
    boardFrame.forEach((m) => uniqueBoardGeos.add(m.geometry.uuid));
    // 3 InstancedMesh tiles + 5 PP runes + 1 InstancedMesh prisms + 4 coord strips + frame + 1 ambient Points
    const totalBoardCalls = pieceCalls + 3 + 5 + 1 + 4 + boardFrame.length + 1;

    // Active Enhanced Arena (Wizard vs Dragon + 6 barriers + traps + 4 crystals + 2 projectiles + 1 InstancedMesh sparks)
    const wiz = countProtoMeshes(getPiecePrototype('wizard', false));
    const drg = countProtoMeshes(getPiecePrototype('dragon', false));
    const darkArena = getArenaBiomeMeshes('dark');
    const fireProj = getProjectilePrototype('fireball');
    const breathProj = getProjectilePrototype('fiery_breath');
    const totalArenaCalls =
      wiz.calls +
      drg.calls +
      2 + // 2 cooldown rings
      2 + // floor + moat
      darkArena.length +
      18 + // 6 barriers (socket + column + crown)
      10 + // 2 lava (rim+core+plume visible) + 2 spikes (grate+merged spikes) + 2 water
      4 + // 4 merged destructible crystals
      fireProj.length +
      breathProj.length +
      1; // 1 InstancedMesh for all 80 sparks

    console.info(
      `[ARCHON PERF AFTER] StartBoard: calls=${totalBoardCalls}, pieceTris=${pieceTris}, uniquePieceAndFrameGeos=${uniqueBoardGeos.size} | ActiveArena: calls=${totalArenaCalls}`
    );

    expect(totalBoardCalls).toBeLessThan(400);
    expect(uniqueBoardGeos.size).toBeLessThan(120);
    expect(totalArenaCalls).toBeLessThan(65);
  });
});

function makeMockGamepad(opts: {
  axes?: number[];
  pressed?: number[];
  values?: Record<number, number>;
}): Gamepad {
  const buttons: GamepadButton[] = Array.from({ length: 16 }, (_, idx) => {
    const isPressed = Boolean(opts.pressed?.includes(idx));
    const val = opts.values?.[idx] ?? (isPressed ? 1 : 0);
    return {
      pressed: isPressed || val > 0.5,
      touched: isPressed || val > 0,
      value: val,
    };
  });
  return {
    axes: opts.axes ?? [0, 0, 0, 0],
    buttons,
    connected: true,
    id: 'Mock Standard Gamepad',
    index: 0,
    mapping: 'standard',
    timestamp: 0,
    hapticActuators: [],
    vibrationActuator: null,
  } as unknown as Gamepad;
}

describe('Gamepad Magic-Circle Board Controls & Arena Twin-Stick Regression', () => {
  it('resolves strict active gamepad slots per turn and disables board cursor during combat', () => {
    // Never active during combat or arena transition
    expect(resolveActiveGamepadSlot('combat', '2p_local', 'light', false)).toBeNull();
    expect(resolveActiveGamepadSlot('combat', '1p_light', 'light', false)).toBeNull();
    expect(resolveActiveGamepadSlot('transition', '2p_local', 'dark', false)).toBeNull();

    // Menus & Game Over use GP1
    expect(resolveActiveGamepadSlot('menu', '1p_light', 'light', false)).toBe(0);
    expect(resolveActiveGamepadSlot('gameover', '2p_local', 'dark', false)).toBe(0);

    // 2P Local strictly assigns GP1 = Light, GP2 = Dark
    expect(resolveActiveGamepadSlot('board', '2p_local', 'light', false)).toBe(0);
    expect(resolveActiveGamepadSlot('board', '2p_local', 'dark', false)).toBe(1);
    expect(resolveActiveGamepadSlot('spell_target', '2p_local', 'dark', false)).toBe(1);

    // 1P vs AI only gives cursor to the human turn (except when Rules modal is open)
    expect(resolveActiveGamepadSlot('board', '1p_light', 'light', false)).toBe(0);
    expect(resolveActiveGamepadSlot('board', '1p_light', 'dark', false)).toBeNull();
    expect(resolveActiveGamepadSlot('board', '1p_light', 'dark', true)).toBe(0);
    expect(resolveActiveGamepadSlot('board', '1p_dark', 'dark', false)).toBe(0);
    expect(resolveActiveGamepadSlot('board', '1p_dark', 'light', false)).toBeNull();
  });

  it('polls left stick / D-pad cursor, right stick camera orbit, L1/L2 zoom and edge-triggered clicks cleanly', () => {
    const controller = new BoardGamepadController();

    // Inside deadzone -> zero movement
    expect(applyRadialDeadzone(0.1, -0.1, 0.18, 1.55)).toEqual({ x: 0, y: 0 });

    // Frame 1: Left stick + Right stick + L1 zoom in + A held on slot entry (no phantom click on slot change!)
    const f1 = controller.pollFromGamepad(
      makeMockGamepad({ axes: [0.8, 0, -1, 0.6], pressed: [0, 4] }),
      0
    );
    expect(f1.connected).toBe(true);
    expect(f1.usingDpad).toBe(false);
    expect(f1.cursorX).toBeGreaterThan(0.5);
    expect(f1.cursorY).toBe(0);
    expect(f1.camOrbitX).toBeCloseTo(-1 / Math.hypot(-1, 0.6), 3);
    expect(f1.camOrbitY).toBeCloseTo(0.6 / Math.hypot(-1, 0.6), 3);
    expect(f1.zoomIn).toBe(1);
    expect(f1.zoomOut).toBe(0);
    expect(f1.confirmPressed).toBe(false); // suppressed on initial slot entry

    // Frame 2: Release A, press D-pad diagonally (Up + Right) and pull analog L2 half-way
    const f2 = controller.pollFromGamepad(
      makeMockGamepad({ pressed: [12, 15], values: { 6: 0.54 } }),
      0
    );
    expect(f2.usingDpad).toBe(true);
    expect(Math.hypot(f2.cursorX, f2.cursorY)).toBeCloseTo(1, 5);
    expect(f2.cursorX).toBeGreaterThan(0);
    expect(f2.cursorY).toBeLessThan(0);
    expect(f2.zoomIn).toBe(0);
    expect(f2.zoomOut).toBeCloseTo(0.5, 2);
    expect(f2.confirmPressed).toBe(false);

    // Frame 3: Fresh press of A, B, Y triggers edges once
    const f3 = controller.pollFromGamepad(makeMockGamepad({ pressed: [0, 1, 3] }), 0);
    expect(f3.confirmPressed).toBe(true);
    expect(f3.cancelPressed).toBe(true);
    expect(f3.spellsPressed).toBe(true);

    // Frame 4: Still held -> edges do NOT re-fire
    const f4 = controller.pollFromGamepad(makeMockGamepad({ pressed: [0, 1, 3] }), 0);
    expect(f4.confirmPressed).toBe(false);
    expect(f4.cancelPressed).toBe(false);
    expect(f4.spellsPressed).toBe(false);
  });

  it('preserves twin-stick arena combat input (left move, right aim, fire buttons)', () => {
    const input = readGamepadCombatInput(
      makeMockGamepad({ axes: [0.6, -0.8, -0.9, 0.2], values: { 7: 0.7 } })
    );
    expect(input).not.toBeNull();
    expect(input!.moveX).toBeGreaterThan(0.3);
    expect(input!.moveZ).toBeLessThan(-0.5);
    expect(input!.aimX).toBeLessThan(-0.7);
    expect(input!.aimZ).toBeDefined();
    expect(input!.fire).toBe(true);
  });

  it('raycasts virtual cursor and mouse rays strictly onto 9x9 Y=0 board tiles without front-piece occlusion', () => {
    const pieces = createInitialPieces();
    const outHit = new THREE.Vector3();

    // 1. Straight down onto center tile E5 (col=4, row=4)
    const [cx, , cz] = boardToWorld(4, 4);
    const centerRay = new THREE.Ray(new THREE.Vector3(cx, 10, cz), new THREE.Vector3(0, -1, 0));
    expect(pickBoardTileFromRay(centerRay, pieces, outHit)).toEqual({ col: 4, row: 4 });

    // 2. Oblique camera ray passing directly through a foreground figure (col=1, row=4 at y=1.1)
    //    aimed at the back-row tile A5 (col=0, row=4) on Y=0 MUST select A5 (zero piece occlusion!)
    const [ax, , az] = boardToWorld(0, 4);
    const [bx, , bz] = boardToWorld(1, 4);
    const camOrigin = new THREE.Vector3(bx + (bx - ax), 2.2, bz);
    const dirToBackTile = new THREE.Vector3(ax - camOrigin.x, 0 - camOrigin.y, az - camOrigin.z).normalize();
    const obliqueRay = new THREE.Ray(camOrigin, dirToBackTile);
    expect(pickBoardTileFromRay(obliqueRay, pieces, outHit)).toEqual({ col: 0, row: 4 });

    // 3. Seamless mapping across all corners & tile mortar seams
    expect(worldToBoardTile(-4.85, -4.85)).toEqual({ col: 0, row: 0 });
    expect(worldToBoardTile(4.85, 4.85)).toEqual({ col: 8, row: 8 });
    expect(worldToBoardTile(0.53, 0)).toEqual({ col: 4, row: 4 });
    expect(worldToBoardTile(0.55, 0)).toEqual({ col: 5, row: 4 });

    // 4. Ray pointing completely outside the board -> null
    const offBoardRay = new THREE.Ray(new THREE.Vector3(12, 10, 12), new THREE.Vector3(0, -1, 0));
    expect(pickBoardTileFromRay(offBoardRay, pieces, outHit)).toBeNull();
  });

  it('resolves exact 3D piece meshes and instanced tiles for gamepad cursor without oversized hitbox occlusion', () => {
    const root = new THREE.Group();

    // Foreground short figure on B5 (col=1, row=4), real height ~0.70 (slim radius 0.16)
    const frontPieceGroup = new THREE.Group();
    const [fx, , fz] = boardToWorld(1, 4);
    frontPieceGroup.position.set(fx, 0, fz);
    frontPieceGroup.userData = { boardTile: { col: 1, row: 4 } };
    const frontMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, 0.16, 0.7, 10),
      new THREE.MeshBasicMaterial()
    );
    frontMesh.position.set(0, 0.35, 0);
    frontPieceGroup.add(frontMesh);

    // Decorative ground shadow marked ignoreBoardRaycast must never steal hits
    const shadowMesh = new THREE.Mesh(
      new THREE.CircleGeometry(0.45, 12),
      new THREE.MeshBasicMaterial()
    );
    shadowMesh.rotation.x = -Math.PI / 2;
    shadowMesh.position.set(0, 0.004, 0);
    shadowMesh.userData = { ignoreBoardRaycast: true };
    frontPieceGroup.add(shadowMesh);

    // Background tall figure on C5 (col=2, row=4), height 1.25
    const backPieceGroup = new THREE.Group();
    const [bx, , bz] = boardToWorld(2, 4);
    backPieceGroup.position.set(bx, 0, bz);
    backPieceGroup.userData = { boardTile: { col: 2, row: 4 } };
    const backMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.2, 0.2, 1.25, 10),
      new THREE.MeshBasicMaterial()
    );
    backMesh.position.set(0, 0.625, 0);
    backPieceGroup.add(backMesh);

    // Instanced board tile layer covering B5 (idx 0) and C5 (idx 1)
    const tileList = [getTile(1, 4), getTile(2, 4)];
    const tileInstanced = new THREE.InstancedMesh(
      new THREE.BoxGeometry(1.02, 0.2, 1.02),
      new THREE.MeshBasicMaterial(),
      tileList.length
    );
    tileInstanced.userData = { boardTiles: tileList };
    const dummy = new THREE.Object3D();
    tileList.forEach((t, idx) => {
      const [tx, , tz] = boardToWorld(t.col, t.row);
      dummy.position.set(tx, -0.1, tz);
      dummy.updateMatrix();
      tileInstanced.setMatrixAt(idx, dummy.matrix);
    });
    tileInstanced.instanceMatrix.needsUpdate = true;
    tileInstanced.computeBoundingSphere();

    root.add(frontPieceGroup, backPieceGroup, tileInstanced);
    root.updateMatrixWorld(true);

    const raycaster = new THREE.Raycaster();

    // 1. Ray passing at y=1.05 ABOVE the short foreground piece hits the tall background piece (col=2, row=4)!
    //    (Previously the old 1.45-tall fake box on col=1 would have wrongly intercepted this ray!)
    raycaster.set(new THREE.Vector3(fx - 2, 1.05, fz), new THREE.Vector3(1, 0, 0));
    const backHits = raycaster.intersectObjects([frontPieceGroup, backPieceGroup, tileInstanced], true);
    expect(resolveBoardTileFromIntersections(backHits)).toEqual({ col: 2, row: 4 });

    // 2. Ray hitting the foreground figure's real torso at y=0.4 resolves to col=1, row=4
    raycaster.set(new THREE.Vector3(fx - 2, 0.4, fz), new THREE.Vector3(1, 0, 0));
    const frontHits = raycaster.intersectObjects([frontPieceGroup, backPieceGroup, tileInstanced], true);
    expect(resolveBoardTileFromIntersections(frontHits)).toEqual({ col: 1, row: 4 });

    // 3. Ray hitting the edge of tile B5 (through ignored shadow disc, missing slim cylinder) resolves cleanly via InstancedMesh
    raycaster.set(new THREE.Vector3(fx + 0.35, 3, fz + 0.35), new THREE.Vector3(0, -1, 0));
    const tileHits = raycaster.intersectObjects([frontPieceGroup, backPieceGroup, tileInstanced], true);
    expect(resolveBoardTileFromIntersections(tileHits)).toEqual({ col: 1, row: 4 });

    // 4. Hidden mesh is skipped so ray falls through to the underlying tile
    frontMesh.visible = false;
    raycaster.set(new THREE.Vector3(fx, 3, fz), new THREE.Vector3(0, -1, 0));
    const hiddenHits = raycaster.intersectObjects([frontPieceGroup, tileInstanced], true);
    expect(resolveBoardTileFromIntersections(hiddenHits)).toEqual({ col: 1, row: 4 });

    // Cleanup test geometries/materials
    frontMesh.geometry.dispose();
    (frontMesh.material as THREE.Material).dispose();
    shadowMesh.geometry.dispose();
    (shadowMesh.material as THREE.Material).dispose();
    backMesh.geometry.dispose();
    (backMesh.material as THREE.Material).dispose();
    tileInstanced.geometry.dispose();
    (tileInstanced.material as THREE.Material).dispose();
  });

  it('supports configurable gamepad cursor deadzone (default 18%, down to 0%) & sensitivity with clamping and reset', () => {
    const controller = new BoardGamepadController();

    // At deadzone = 0%, tiny stick deflection produces smooth non-zero movement
    // while keeping anyActivity false below the wake threshold so idle drift doesn't hijack the mouse
    const tiny = controller.pollFromGamepad(makeMockGamepad({ axes: [0.08, 0, 0, 0] }), 0, 0);
    expect(tiny.cursorX).toBeGreaterThan(0);
    expect(tiny.anyActivity).toBe(false);

    // At deadzone = 0.30, deflection 0.25 is fully filtered to 0
    const filtered = controller.pollFromGamepad(
      makeMockGamepad({ axes: [0.25, 0, 0, 0] }),
      0,
      0.3
    );
    expect(filtered.cursorX).toBe(0);
    expect(filtered.cursorY).toBe(0);

    // Store defaults, clamping, and reset
    const store = useArchonStore.getState();
    store.resetGamepadSettings();
    expect(useArchonStore.getState().gamepadDeadzone).toBe(DEFAULT_GAMEPAD_DEADZONE);
    expect(useArchonStore.getState().gamepadCursorSensitivity).toBe(DEFAULT_GAMEPAD_SENSITIVITY);

    store.setGamepadDeadzone(-0.2);
    expect(useArchonStore.getState().gamepadDeadzone).toBe(0);
    store.setGamepadDeadzone(0.9);
    expect(useArchonStore.getState().gamepadDeadzone).toBe(0.45);

    store.setGamepadCursorSensitivity(0.1);
    expect(useArchonStore.getState().gamepadCursorSensitivity).toBe(0.3);
    store.setGamepadCursorSensitivity(5.0);
    expect(useArchonStore.getState().gamepadCursorSensitivity).toBe(2.5);

    store.resetGamepadSettings();
    expect(useArchonStore.getState().gamepadDeadzone).toBe(0.18);
    expect(useArchonStore.getState().gamepadCursorSensitivity).toBe(1.0);
  });
});

describe('Splash Auth Hash, Music Engine & Separate Audio Volume Controls', () => {
  it('computes standard FIPS 180-4 SHA-256 digests and rejects wrong or empty passphrases', () => {
    // Official NIST SHA-256 single-block & multi-block test vectors
    expect(sha256Hex('abc')).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'
    );
    expect(sha256Hex('abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq')).toBe(
      '248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1'
    );
    // Salted stretching is deterministic and salt-dependent
    const h1 = hashPassphrase('demo-pass', 'salt-a', 16);
    const h2 = hashPassphrase('demo-pass', 'salt-a', 16);
    const h3 = hashPassphrase('demo-pass', 'salt-b', 16);
    expect(h1).toBe(h2);
    expect(h1).not.toBe(h3);
    expect(h1).toHaveLength(64);

    // Wrong and empty passphrases must be rejected
    expect(verifySplashPassphrase('')).toBe(false);
    expect(verifySplashPassphrase('   ')).toBe(false);
    expect(verifySplashPassphrase('0000')).toBe(false);
    expect(verifySplashPassphrase('1234')).toBe(false);
    expect(verifySplashPassphrase('wrong-password')).toBe(false);
  });

  it('orchestrates menu, board, arena (pause/resume spiel), gameover (sieg once), and volume/mute cleanly', () => {
    const mockTracks: Record<string, AudioTrackLike & { playCount: number; pauseCount: number }> =
      {};
    const controller = new MusicController((id) => {
      const track: AudioTrackLike & { playCount: number; pauseCount: number } = {
        loop: false,
        volume: 1,
        currentTime: 0,
        paused: true,
        preload: 'auto',
        playCount: 0,
        pauseCount: 0,
        load() {},
        play() {
          this.paused = false;
          this.playCount += 1;
        },
        pause() {
          this.paused = true;
          this.pauseCount += 1;
        },
      };
      mockTracks[id] = track;
      return track;
    });

    // 1. Locked on Splash Screen -> silent
    controller.syncState(false, 'menu', 0);
    expect(controller.getCurrentTrack()).toBeNull();

    // 2. Unlocked -> Main Menu plays haupt.mp3 in loop
    controller.syncState(true, 'menu', 0);
    expect(controller.getCurrentTrack()).toBe('haupt');
    expect(mockTracks.haupt.paused).toBe(false);
    expect(mockTracks.haupt.loop).toBe(true);

    // 3. Start match -> spiel.mp3 plays in loop from 0:00
    controller.syncState(true, 'board', 1);
    expect(controller.getCurrentTrack()).toBe('spiel');
    expect(mockTracks.haupt.paused).toBe(true);
    expect(mockTracks.spiel.paused).toBe(false);
    expect(mockTracks.spiel.loop).toBe(true);

    // Simulate 42.5s of board gameplay before entering an Arena battle
    mockTracks.spiel.currentTime = 42.5;
    controller.syncState(true, 'transition', 1);
    expect(mockTracks.spiel.paused).toBe(true);
    expect(mockTracks.spiel.currentTime).toBe(42.5);

    // 4. Arena combat plays arena.mp3 in loop while spiel.mp3 stays paused at 42.5s
    controller.syncState(true, 'combat', 1);
    expect(controller.getCurrentTrack()).toBe('arena');
    expect(mockTracks.arena.paused).toBe(false);
    expect(mockTracks.arena.loop).toBe(true);
    expect(mockTracks.spiel.paused).toBe(true);
    expect(mockTracks.spiel.currentTime).toBe(42.5);

    // 5. Arena ends -> back to board resumes spiel.mp3 right at 42.5s!
    controller.syncState(true, 'board', 1);
    expect(controller.getCurrentTrack()).toBe('spiel');
    expect(mockTracks.arena.paused).toBe(true);
    expect(mockTracks.arena.currentTime).toBe(0);
    expect(mockTracks.spiel.paused).toBe(false);
    expect(mockTracks.spiel.currentTime).toBe(42.5);

    // 6. Game Over -> plays sieg.mp3 once (loop = false)
    controller.syncState(true, 'gameover', 1);
    expect(controller.getCurrentTrack()).toBe('sieg');
    expect(mockTracks.spiel.paused).toBe(true);
    expect(mockTracks.sieg.paused).toBe(false);
    expect(mockTracks.sieg.loop).toBe(false);

    // 7. Return to Main Menu -> haupt.mp3 loops again
    controller.syncState(true, 'menu', 1);
    expect(controller.getCurrentTrack()).toBe('haupt');
    expect(mockTracks.sieg.paused).toBe(true);
    expect(mockTracks.haupt.paused).toBe(false);

    // 8. Volume & Mute controls
    controller.setVolume(0.35);
    expect(mockTracks.haupt.volume).toBeCloseTo(0.35, 3);
    controller.setMuted(true);
    expect(mockTracks.haupt.volume).toBe(0);
    controller.setMuted(false);
    expect(mockTracks.haupt.volume).toBeCloseTo(0.35, 3);
  });

  it('stores, clamps, and resets separate music and sound volumes in Zustand store', () => {
    const store = useArchonStore.getState();
    store.resetAudioSettings();
    expect(useArchonStore.getState().musicVolume).toBe(DEFAULT_MUSIC_VOLUME);
    expect(useArchonStore.getState().soundVolume).toBe(DEFAULT_SOUND_VOLUME);

    store.setMusicVolume(1.5);
    expect(useArchonStore.getState().musicVolume).toBe(1);
    store.setMusicVolume(-0.4);
    expect(useArchonStore.getState().musicVolume).toBe(0);

    store.setSoundVolume(0.45);
    expect(useArchonStore.getState().soundVolume).toBe(0.45);
    expect(useArchonStore.getState().musicVolume).toBe(0); // completely independent!

    store.resetAudioSettings();
    expect(useArchonStore.getState().musicVolume).toBe(DEFAULT_MUSIC_VOLUME);
    expect(useArchonStore.getState().soundVolume).toBe(DEFAULT_SOUND_VOLUME);
  });
});

describe('Randomized Arena Layouts & Resume Game from Main Menu', () => {
  it('generates varied, 180° symmetric arena layouts that never block player spawn points or overlap', () => {
    const signatures = new Set<string>();
    const spawnPoints: Array<[number, number]> = [
      [-6.2, -0.4],
      [-6.2, 0.4],
      [6.2, -0.4],
      [6.2, 0.4],
    ];

    for (let seed = 1; seed <= 30; seed++) {
      const layout = generateArenaObstacles('enhanced', seed * 7919);
      expect(layout.barriers).toHaveLength(6);
      expect(layout.traps).toHaveLength(6);
      expect(layout.crystals).toHaveLength(4);

      const sig = layout.barriers.map((b) => `${b.x},${b.z}`).join('|');
      signatures.add(sig);

      // Verify 180° point-symmetry for every obstacle pair
      for (let i = 0; i < layout.barriers.length; i += 2) {
        expect(layout.barriers[i + 1].x).toBeCloseTo(-layout.barriers[i].x, 5);
        expect(layout.barriers[i + 1].z).toBeCloseTo(-layout.barriers[i].z, 5);
      }
      for (let i = 0; i < layout.crystals.length; i += 2) {
        expect(layout.crystals[i + 1].x).toBeCloseTo(-layout.crystals[i].x, 5);
        expect(layout.crystals[i + 1].z).toBeCloseTo(-layout.crystals[i].z, 5);
      }

      const all = [
        ...layout.barriers.map((b) => ({ x: b.x, z: b.z, r: b.radius })),
        ...layout.traps.map((t) => ({ x: t.x, z: t.z, r: t.radius })),
        ...layout.crystals.map((c) => ({ x: c.x, z: c.z, r: c.radius })),
      ];

      for (const obs of all) {
        // Strictly inside arena walls
        expect(Math.abs(obs.x) + obs.r).toBeLessThan(ARENA_HALF_SIZE);
        expect(Math.abs(obs.z) + obs.r).toBeLessThan(ARENA_HALF_SIZE);

        // Strictly clear of every player spawn point (fighter radius 0.62 + generous clearance)
        for (const [sx, sz] of spawnPoints) {
          expect(Math.hypot(obs.x - sx, obs.z - sz)).toBeGreaterThan(
            ARENA_SPAWN_SAFE_RADIUS - 0.45 + obs.r
          );
        }
      }

      // No overlapping obstacles
      for (let i = 0; i < all.length; i++) {
        for (let j = i + 1; j < all.length; j++) {
          const dist = Math.hypot(all[i].x - all[j].x, all[i].z - all[j].z);
          expect(dist).toBeGreaterThan(all[i].r + all[j].r);
        }
      }
    }

    // Must produce genuinely distinct layouts across seeds!
    expect(signatures.size).toBeGreaterThan(20);
  });

  it('allows returning to Main Menu and resuming an active board or combat match seamlessly', () => {
    const store = useArchonStore.getState();
    store.startNewGame({ gameMode: '2p_local', arenaMode: 'enhanced' });
    expect(useArchonStore.getState().canResumeGame).toBe(false);

    // Make a valid Light move so board state is mid-match
    const knight = useArchonStore
      .getState()
      .pieces.find((p) => p.faction === 'light' && p.unitId === 'knight')!;
    const reach = getReachableTiles(knight, useArchonStore.getState().pieces)[0];
    useArchonStore.getState().executeMove(knight.id, reach.col, reach.row);
    expect(useArchonStore.getState().currentTurn).toBe('dark');

    // Return to Menu -> match must remain resumable
    useArchonStore.getState().returnToMenu();
    expect(useArchonStore.getState().phase).toBe('menu');
    expect(useArchonStore.getState().canResumeGame).toBe(true);
    expect(useArchonStore.getState().resumePhase).toBe('board');

    // Resume -> restores exact turn & piece positions
    useArchonStore.getState().resumeGame();
    expect(useArchonStore.getState().phase).toBe('board');
    expect(useArchonStore.getState().canResumeGame).toBe(false);
    expect(useArchonStore.getState().currentTurn).toBe('dark');
    const movedKnight = useArchonStore.getState().pieces.find((p) => p.id === knight.id)!;
    expect(movedKnight.col).toBe(reach.col);
    expect(movedKnight.row).toBe(reach.row);

    // Returning to menu during an active combat preserves combatSetup & resumes into combat
    useArchonStore.setState({
      phase: 'combat',
      combatSetup: {
        tile: { col: 4, row: 4 },
        tileLabel: 'E5',
        tileLuminance: 2,
        attacker: {
          pieceId: 'light_knight_1',
          unitId: 'knight',
          side: 'light',
          originalFaction: 'light',
          startHp: 8,
          maxHp: 12,
          colorBonus: 3,
          isElemental: false,
        },
        defender: {
          pieceId: 'dark_goblin_1',
          unitId: 'goblin',
          side: 'dark',
          originalFaction: 'dark',
          startHp: 8,
          maxHp: 12,
          colorBonus: 3,
          isElemental: false,
        },
      },
    });
    useArchonStore.getState().returnToMenu();
    expect(useArchonStore.getState().phase).toBe('menu');
    expect(useArchonStore.getState().canResumeGame).toBe(true);
    expect(useArchonStore.getState().resumePhase).toBe('combat');
    expect(useArchonStore.getState().combatSetup?.tileLabel).toBe('E5');

    useArchonStore.getState().resumeGame();
    expect(useArchonStore.getState().phase).toBe('combat');
    expect(useArchonStore.getState().combatSetup?.tileLabel).toBe('E5');

    // Returning to menu after Game Over must NOT offer Resume
    useArchonStore.setState({ phase: 'gameover' });
    useArchonStore.getState().returnToMenu();
    expect(useArchonStore.getState().phase).toBe('menu');
    expect(useArchonStore.getState().canResumeGame).toBe(false);
    expect(useArchonStore.getState().resumePhase).toBeNull();
  });

  it('supports seamless 3D <-> 2D renderMode switching on the board and covers all 20 units in 2D art', () => {
    const allUnits = [...ALL_FACTION_UNIT_IDS, ...ELEMENTAL_IDS];
    expect(SUPPORTED_2D_UNIT_IDS.length).toBe(20);
    for (const id of allUnits) {
      expect(SUPPORTED_2D_UNIT_IDS).toContain(id);
    }

    useArchonStore.getState().setRenderMode('3d');
    useArchonStore.getState().startNewGame({ gameMode: '2p_local' });
    const knight = useArchonStore
      .getState()
      .pieces.find((p) => p.faction === 'light' && p.unitId === 'knight')!;
    const reach = getReachableTiles(knight, useArchonStore.getState().pieces)[0];
    useArchonStore.getState().executeMove(knight.id, reach.col, reach.row);

    // Toggle live from 3D -> 2D -> 3D mid-match without losing any board state
    useArchonStore.getState().setRenderMode('2d');
    expect(useArchonStore.getState().renderMode).toBe('2d');
    expect(useArchonStore.getState().phase).toBe('board');
    expect(useArchonStore.getState().currentTurn).toBe('dark');
    expect(useArchonStore.getState().pieces.find((p) => p.id === knight.id)?.col).toBe(reach.col);

    useArchonStore.getState().setRenderMode('3d');
    expect(useArchonStore.getState().renderMode).toBe('3d');
    expect(useArchonStore.getState().currentTurn).toBe('dark');
  });
});

describe('Upgraded Board AI & Phoenix-Mirror Combat AI', () => {
  it('captures the 5th Power Point with a FREE unit instead of ping-ponging a held-PP unit', () => {
    const pieces = [
      // 4 Light units occupying A5, E1, E5 (Phoenix can fly to I5!), E9
      { id: 'l_wiz', unitId: 'wizard' as const, faction: 'light' as const, col: 0, row: 4, wounds: 0, imprisoned: false, alive: true },
      { id: 'l_gol', unitId: 'golem' as const, faction: 'light' as const, col: 4, row: 0, wounds: 0, imprisoned: false, alive: true },
      { id: 'l_phx', unitId: 'phoenix' as const, faction: 'light' as const, col: 4, row: 4, wounds: 0, imprisoned: false, alive: true },
      { id: 'l_uni', unitId: 'unicorn' as const, faction: 'light' as const, col: 4, row: 8, wounds: 0, imprisoned: false, alive: true },
      // Free Light Knight right next to empty 5th Power Point I5 (8, 4)
      { id: 'l_kni', unitId: 'knight' as const, faction: 'light' as const, col: 7, row: 4, wounds: 0, imprisoned: false, alive: true },
      // Distant Dark pieces
      { id: 'd_sor', unitId: 'sorceress' as const, faction: 'dark' as const, col: 8, row: 0, wounds: 0, imprisoned: false, alive: true },
      { id: 'd_gob', unitId: 'goblin' as const, faction: 'dark' as const, col: 8, row: 8, wounds: 0, imprisoned: false, alive: true },
    ];
    const spells = createInitialSpellsUsed();
    // Mark spells used so AI must choose a board move
    (Object.keys(spells.light) as Array<keyof typeof spells.light>).forEach((k) => {
      spells.light[k] = true;
    });

    for (const diff of ['easy', 'medium', 'hard'] as const) {
      const action = chooseBoardAiAction('light', pieces, 2, 1, spells, { light: 0, dark: 0 }, diff);
      expect(action?.kind).toBe('move');
      if (action?.kind === 'move') {
        expect(action.pieceId).toBe('l_kni');
        expect(action.toCol).toBe(8);
        expect(action.toRow).toBe(4);
      }
    }

    // Even when the free Knight is 4 tiles away from I5 (cannot reach I5 this turn),
    // the Phoenix on E5 must NOT hop onto I5 and abandon E5!
    const farPieces = pieces.map((p) => (p.id === 'l_kni' ? { ...p, col: 3, row: 3 } : p));
    const holdAction = chooseBoardAiAction(
      'light',
      farPieces,
      2,
      1,
      spells,
      { light: 0, dark: 0 },
      'hard'
    );
    expect(holdAction?.kind).toBe('move');
    if (holdAction?.kind === 'move') {
      expect(holdAction.pieceId).not.toBe('l_phx');
    }
  });

  it('penalizes A -> B -> A ping-pong reversals using recentMoves history', () => {
    const pieces = [
      { id: 'l_uni', unitId: 'unicorn' as const, faction: 'light' as const, col: 3, row: 4, wounds: 0, imprisoned: false, alive: true },
      { id: 'l_kni', unitId: 'knight' as const, faction: 'light' as const, col: 1, row: 2, wounds: 0, imprisoned: false, alive: true },
      { id: 'd_sor', unitId: 'sorceress' as const, faction: 'dark' as const, col: 8, row: 4, wounds: 0, imprisoned: false, alive: true },
      { id: 'd_gob', unitId: 'goblin' as const, faction: 'dark' as const, col: 8, row: 8, wounds: 0, imprisoned: false, alive: true },
    ];
    const spells = createInitialSpellsUsed();
    (Object.keys(spells.light) as Array<keyof typeof spells.light>).forEach((k) => {
      spells.light[k] = true;
    });
    const recentMoves = [
      { faction: 'light' as const, pieceId: 'l_uni', from: { col: 2, row: 4 }, to: { col: 3, row: 4 } },
    ];

    const action = chooseBoardAiAction(
      'light',
      pieces,
      0,
      1,
      spells,
      { light: 0, dark: 0 },
      'hard',
      recentMoves
    );
    expect(action?.kind).toBe('move');
    if (action?.kind === 'move') {
      const reversedBack = action.pieceId === 'l_uni' && action.toCol === 2 && action.toRow === 4;
      expect(reversedBack).toBe(false);
    }
  });

  it('resolves AI-vs-AI Phoenix vs Shapeshifter (Phoenix mirror) decisively without a 0-damage deadlock', () => {
    for (const diff of ['medium', 'hard'] as const) {
      const sim = createCombatState(
        {
          tile: { col: 4, row: 4 },
          tileLabel: 'E5',
          tileLuminance: 2,
          attacker: {
            pieceId: 'light_phoenix',
            unitId: 'phoenix',
            side: 'light',
            originalFaction: 'light',
            startHp: 15.5,
            maxHp: 18.5,
            colorBonus: 4,
            isElemental: false,
          },
          defender: {
            pieceId: 'dark_shapeshifter',
            unitId: 'shapeshifter',
            side: 'dark',
            originalFaction: 'dark',
            copiedUnitId: 'phoenix',
            startHp: 15.5,
            maxHp: 18.5,
            colorBonus: 4,
            isElemental: false,
          },
        },
        'classic',
        12345
      );

      // Simulate up to 35 seconds of real-time AI vs AI combat at 60 FPS
      const stepDt = 1 / 60;
      for (let tick = 0; tick < 35 * 60 && !sim.finished; tick++) {
        const attIn = computeCombatAiInput(sim, 'attacker', diff);
        const defIn = computeCombatAiInput(sim, 'defender', diff);
        stepCombatSimulation(sim, attIn, defIn, stepDt);
      }

      // Must break symmetry, deal real damage, and conclude cleanly!
      expect(sim.attacker.hp < 15.5 || sim.defender.hp < 15.5).toBe(true);
      expect(sim.finished).toBe(true);
      expect(sim.outcome).not.toBeNull();
    }
  });

  it('centers Knight & Goblin melee slashes on the fighter and hits symmetrically across the 180-degree front semicircle', () => {
    const testMeleeAngle = (offsetAngleRad: number) => {
      const sim = createCombatState(
        {
          tile: { col: 4, row: 4 },
          tileLabel: 'E5',
          tileLuminance: 2,
          attacker: {
            pieceId: 'light_knight',
            unitId: 'knight',
            side: 'light',
            originalFaction: 'light',
            startHp: 12,
            maxHp: 12,
            colorBonus: 3,
            isElemental: false,
          },
          defender: {
            pieceId: 'dark_goblin',
            unitId: 'goblin',
            side: 'dark',
            originalFaction: 'dark',
            startHp: 12,
            maxHp: 12,
            colorBonus: 3,
            isElemental: false,
          },
        },
        'classic',
        99
      );
      sim.barriers = [];
      sim.attacker.cooldown = 0;
      sim.defender.cooldown = 5;
      sim.attacker.x = 0;
      sim.attacker.z = 0;
      // Attacker faces straight North (dirX=0, dirZ=-1 -> angle = -PI/2)
      const facingAngle = -Math.PI / 2;
      const targetAngle = facingAngle + offsetAngleRad;
      sim.defender.x = Math.cos(targetAngle) * 1.9;
      sim.defender.z = Math.sin(targetAngle) * 1.9;

      stepCombatSimulation(
        sim,
        { moveX: 0, moveZ: 0, aimX: 0, aimZ: -1, fire: true },
        { moveX: 0, moveZ: 0, fire: false },
        0.02
      );
      return {
        hit: sim.defender.hp < 12,
        slash: sim.meleeSlashes[0],
      };
    };

    // Dead-ahead (0°), 80° left (-80°), and 80° right (+80°) must ALL hit symmetrically
    const ahead = testMeleeAngle(0);
    const left80 = testMeleeAngle((-80 * Math.PI) / 180);
    const right80 = testMeleeAngle((80 * Math.PI) / 180);
    const behind115 = testMeleeAngle((115 * Math.PI) / 180);

    expect(ahead.hit).toBe(true);
    expect(left80.hit).toBe(true);
    expect(right80.hit).toBe(true);
    expect(behind115.hit).toBe(false);

    // Visual slash must be centered directly on the fighter (0, 0) aligned with facing angle (-PI/2)
    expect(ahead.slash.x).toBeCloseTo(0, 5);
    expect(ahead.slash.z).toBeCloseTo(0, 5);
    expect(ahead.slash.angle).toBeCloseTo(-Math.PI / 2, 5);
  });
});

describe('Arena Sudden Death (Encroaching Lava after 30s)', () => {
  const makeSuddenDeathSetup = () => ({
    tile: { col: 4, row: 4 },
    tileLabel: 'E5',
    tileLuminance: 2,
    attacker: {
      pieceId: 'light_knight',
      unitId: 'knight' as const,
      side: 'light' as const,
      originalFaction: 'light' as const,
      startHp: 20,
      maxHp: 20,
      colorBonus: 3,
      isElemental: false,
    },
    defender: {
      pieceId: 'dark_dragon',
      unitId: 'dragon' as const,
      side: 'dark' as const,
      originalFaction: 'dark' as const,
      startHp: 20,
      maxHp: 20,
      colorBonus: 3,
      isElemental: false,
    },
  });

  it('activates at 30s, shrinks safe zone linearly to 0 by 60s, and emits sudden_death_start once', () => {
    const sim = createCombatState(makeSuddenDeathSetup(), 'classic', 77, true);
    sim.barriers = [];
    // Keep both fighters safely in the center so they stay alive until 60s
    sim.attacker.x = -1.2;
    sim.attacker.z = 0;
    sim.defender.x = 1.2;
    sim.defender.z = 0;

    const idle = { moveX: 0, moveZ: 0, fire: false };
    const stepDt = 1 / 60;
    let startEventCount = 0;

    // 1. Advance to 29.5s -> Sudden Death not yet active
    for (let i = 0; i < 29.5 * 60; i++) {
      const evs = stepCombatSimulation(sim, idle, idle, stepDt);
      startEventCount += evs.filter((e) => e.type === 'sudden_death_start').length;
    }
    expect(sim.suddenDeathProgress).toBe(0);
    expect(sim.suddenDeathSafeHalfSize).toBeCloseTo(ARENA_HALF_SIZE, 4);
    expect(isInSuddenDeathLava(sim, 8.5, 0)).toBe(false);
    expect(startEventCount).toBe(0);

    // 2. Advance to 45s (halfway through 30s -> 60s)
    for (let i = 0; i < 15.5 * 60; i++) {
      const evs = stepCombatSimulation(sim, idle, idle, stepDt);
      startEventCount += evs.filter((e) => e.type === 'sudden_death_start').length;
    }
    expect(startEventCount).toBe(1);
    expect(sim.suddenDeathProgress).toBeCloseTo(
      (45 - SUDDEN_DEATH_START_SEC) / SUDDEN_DEATH_DURATION_SEC,
      2
    );
    expect(sim.suddenDeathSafeHalfSize).toBeCloseTo(ARENA_HALF_SIZE * 0.5, 1);
    expect(isInSuddenDeathLava(sim, 0, 0)).toBe(false);
    expect(isInSuddenDeathLava(sim, 6.0, 0)).toBe(true);
    expect(isInSuddenDeathLava(sim, 0, -6.0)).toBe(true);

    // 3. Advance to 60.5s -> 100% floor covered in lava
    for (let i = 0; i < 15.5 * 60 && !sim.finished; i++) {
      const evs = stepCombatSimulation(sim, idle, idle, stepDt);
      startEventCount += evs.filter((e) => e.type === 'sudden_death_start').length;
    }
    expect(startEventCount).toBe(1);
    expect(sim.suddenDeathProgress).toBe(1);
    expect(sim.suddenDeathSafeHalfSize).toBe(0);
    expect(isInSuddenDeathLava(sim, 0, 0)).toBe(true);
  });

  it('deals -1 HP/sec to BOTH ground and flying units on Sudden Death lava while sparing the safe center', () => {
    const sim = createCombatState(makeSuddenDeathSetup(), 'classic', 88, true);
    sim.barriers = [];
    // Jump directly to 45s (safeHalfSize = 4.6)
    sim.elapsed = 45;
    sim.suddenDeathAnnounced = true;
    sim.suddenDeathProgress = 0.5;
    sim.suddenDeathSafeHalfSize = ARENA_HALF_SIZE * 0.5;

    // Place ground unit (Knight) INSIDE safe zone (x = 0, z = 0)
    // and flying unit (Dragon) OUTSIDE in Sudden Death lava (x = 7.5, z = 0)
    sim.attacker.x = 0;
    sim.attacker.z = 0;
    sim.defender.x = 7.5;
    sim.defender.z = 0;
    expect(sim.attacker.isFlying).toBe(false);
    expect(sim.defender.isFlying).toBe(true);

    const idle = { moveX: 0, moveZ: 0, fire: false };
    const stepDt = 1 / 60;
    // Simulate exactly 4.0 seconds (safeHalfSize shrinks from 4.6 -> ~3.37, so (0,0) stays safe!)
    for (let i = 0; i < 4 * 60; i++) {
      stepCombatSimulation(sim, idle, idle, stepDt);
    }

    // Knight in safe center takes 0 damage; Flying Dragon on lava loses exactly 4.0 HP (-1 HP/s)
    expect(sim.attacker.hp).toBe(20);
    expect(sim.defender.hp).toBeCloseTo(16, 2);

    // Now move ground Knight onto lava too and simulate another 3.0 seconds
    sim.attacker.x = -7.5;
    for (let i = 0; i < 3 * 60; i++) {
      stepCombatSimulation(sim, idle, idle, stepDt);
    }
    expect(sim.attacker.hp).toBeCloseTo(17, 2);
    expect(sim.defender.hp).toBeCloseTo(13, 2);
  });

  it('defaults to enabled in store and can be toggled off to disable Sudden Death completely', () => {
    const store = useArchonStore.getState();
    expect(store.suddenDeathEnabled).toBe(true);
    store.setSuddenDeathEnabled(false);
    expect(useArchonStore.getState().suddenDeathEnabled).toBe(false);
    store.setSuddenDeathEnabled(true);
    expect(useArchonStore.getState().suddenDeathEnabled).toBe(true);

    // Simulation with suddenDeathEnabled = false never spawns lava or deals burn damage even at 65s
    const sim = createCombatState(makeSuddenDeathSetup(), 'classic', 99, false);
    sim.barriers = [];
    sim.elapsed = 62;
    sim.attacker.x = -8.0;
    sim.defender.x = 8.0;
    const idle = { moveX: 0, moveZ: 0, fire: false };
    for (let i = 0; i < 3 * 60; i++) {
      stepCombatSimulation(sim, idle, idle, 1 / 60);
    }
    expect(sim.suddenDeathProgress).toBe(0);
    expect(sim.suddenDeathSafeHalfSize).toBe(ARENA_HALF_SIZE);
    expect(isInSuddenDeathLava(sim, 8.0, 0)).toBe(false);
    expect(sim.attacker.hp).toBe(20);
    expect(sim.defender.hp).toBe(20);
  });
});

describe('Cinematic Combat Intro ("VS" Showdown) Transition', () => {
  it('progresses cleanly through approach -> ascend -> clash without snapping the attacker back', () => {
    const startMs = 1000;
    const moveAnim: PieceMoveAnimation = {
      pieceId: 'light_knight_1',
      path: [
        { col: 2, row: 4 },
        { col: 3, row: 4 },
        { col: 4, row: 4 },
        { col: 5, row: 4 },
      ],
      isTeleport: false,
      startedAt: startMs,
      durationMs: 480,
    };
    const transition = createCombatTransitionState(startMs, moveAnim, undefined, { col: 2, row: 4 });
    expect(transition.approachDurationMs).toBe(480);
    expect(transition.ascendDurationMs).toBe(ASCEND_DURATION_MS);
    expect(transition.clashHoldMs).toBe(CLASH_HOLD_MS);
    expect(transition.totalDurationMs).toBe(480 + ASCEND_DURATION_MS + CLASH_HOLD_MS);

    const setup: CombatSetup = {
      tile: { col: 5, row: 4 },
      tileLabel: 'F5',
      tileLuminance: 2,
      attacker: {
        pieceId: 'light_knight_1',
        unitId: 'knight',
        side: 'light',
        originalFaction: 'light',
        startHp: 9,
        maxHp: 12,
        colorBonus: 4,
        isElemental: false,
      },
      defender: {
        pieceId: 'dark_goblin_1',
        unitId: 'goblin',
        side: 'dark',
        originalFaction: 'dark',
        startHp: 8,
        maxHp: 12,
        colorBonus: 3,
        isElemental: false,
      },
    };

    const [startX] = boardToWorld(2, 4);
    const [targetX, , targetZ] = boardToWorld(5, 4);

    // Mid-approach: moving from start toward target
    const sApproach = sampleCombatTransition(transition, startMs + 240);
    expect(sApproach.stage).toBe('approach');
    expect(sApproach.approachT).toBeCloseTo(0.5, 2);

    // Just after approach ends -> ascend starts: attacker MUST NOT snap back to startX!
    const poseAscendStart = computeTransitionFighterPose3D(
      'attacker',
      setup,
      transition,
      moveAnim,
      startMs + 485,
      boardToWorld
    );
    expect(Math.abs(poseAscendStart.x - targetX)).toBeLessThan(Math.abs(poseAscendStart.x - startX));
    expect(poseAscendStart.z).toBeCloseTo(targetZ, 3);

    // End of ascend / start of clash: Light floats on left (targetX - sep), Dark on right (targetX + sep)
    const clashNow = startMs + transition.approachDurationMs + transition.ascendDurationMs + 10;
    const sClash = sampleCombatTransition(transition, clashNow);
    expect(sClash.stage).toBe('clash');

    const attClashPose = computeTransitionFighterPose3D(
      'attacker',
      setup,
      transition,
      moveAnim,
      clashNow,
      boardToWorld
    );
    const defClashPose = computeTransitionFighterPose3D(
      'defender',
      setup,
      transition,
      moveAnim,
      clashNow,
      boardToWorld
    );

    expect(attClashPose.x).toBeLessThan(targetX);
    expect(defClashPose.x).toBeGreaterThan(targetX);
    expect(attClashPose.y).toBeGreaterThan(COMBAT_DUEL_LIFT_Y - 0.12);
    expect(defClashPose.y).toBeGreaterThan(COMBAT_DUEL_LIFT_Y - 0.12);
    expect(attClashPose.facingY).toBeCloseTo(Math.PI / 2, 4);
    expect(defClashPose.facingY).toBeCloseTo(-Math.PI / 2, 4);

    // Late clash: still floating at full separation & flash ramps up at end
    const lateNow = startMs + transition.totalDurationMs - 50;
    const sLate = sampleCombatTransition(transition, lateNow);
    expect(sLate.flashT).toBeGreaterThan(0.5);
    expect(sLate.isComplete).toBe(false);

    const lateAttPose = computeTransitionFighterPose3D(
      'attacker',
      setup,
      transition,
      moveAnim,
      lateNow,
      boardToWorld
    );
    expect(lateAttPose.x).toBeCloseTo(targetX - COMBAT_DUEL_SEPARATION_X, 2);

    const sDone = sampleCombatTransition(transition, startMs + transition.totalDurationMs + 5);
    expect(sDone.isComplete).toBe(true);
  });

  it('materializes summoned elementals cleanly and populates combatTransition across all store attack paths', () => {
    const startMs = 500;
    const summonTrans = createCombatTransitionState(startMs, null, 'summon_elemental', null);
    expect(summonTrans.approachDurationMs).toBe(SUMMON_APPROACH_MS);

    // 1. Standard move attack sets combatTransition & moveAnimation
    useArchonStore.getState().startNewGame({ gameMode: '2p_local' });
    const initial = useArchonStore.getState().pieces.map((p) => {
      if (p.id === 'knight_1') return { ...p, col: 4, row: 4, alive: true };
      if (p.id === 'goblin_1') return { ...p, col: 5, row: 4, alive: true };
      return p;
    });
    useArchonStore.setState({ pieces: initial, currentTurn: 'light', phase: 'board' });
    useArchonStore.getState().executeMove('knight_1', 5, 4);

    let st = useArchonStore.getState();
    expect(st.phase).toBe('transition');
    expect(st.combatTransition).not.toBeNull();
    expect(st.moveAnimation?.pieceId).toBe('knight_1');
    expect(st.combatTransition?.attackerStartCoord).toEqual({ col: 4, row: 4 });

    // enterCombatFromTransition clears combatTransition & moveAnimation cleanly
    st.enterCombatFromTransition();
    st = useArchonStore.getState();
    expect(st.phase).toBe('combat');
    expect(st.combatTransition).toBeNull();
    expect(st.moveAnimation).toBeNull();

    // 2. AI Teleport attack populates BOTH moveAnimation (isTeleport: true) and combatTransition
    useArchonStore.getState().startNewGame({ gameMode: '1p_dark' });
    const teleportPieces = useArchonStore.getState().pieces.map((p) => {
      if (p.id === 'knight_1') return { ...p, col: 1, row: 4, alive: true };
      if (p.id === 'goblin_1') return { ...p, col: 6, row: 4, alive: true };
      return p;
    });
    useArchonStore.setState({ pieces: teleportPieces, currentTurn: 'light', phase: 'board' });
    useArchonStore.getState().executeAiSpell('teleport', {
      firstPieceId: 'knight_1',
      targetCoord: { col: 6, row: 4 },
    });

    st = useArchonStore.getState();
    expect(st.phase).toBe('transition');
    expect(st.moveAnimation?.isTeleport).toBe(true);
    expect(st.combatTransition).not.toBeNull();

    // 3. Summon Elemental sets combatTransition with null moveAnimation
    useArchonStore.getState().startNewGame({ gameMode: '1p_dark' });
    useArchonStore.getState().executeAiSpell('summon_elemental', {
      firstPieceId: 'goblin_1',
    });

    st = useArchonStore.getState();
    expect(st.phase).toBe('transition');
    expect(st.combatSetup?.attacker.isElemental).toBe(true);
    expect(st.moveAnimation).toBeNull();
    expect(st.combatTransition?.approachDurationMs).toBe(SUMMON_APPROACH_MS);

    // 4. returnToMenu clears combatTransition cleanly
    st.returnToMenu();
    expect(useArchonStore.getState().combatTransition).toBeNull();

    // 5. SoundManager ascend & sword clash methods are safe in headless test environment
    expect(() => soundManager.playCombatAscend()).not.toThrow();
    expect(() => soundManager.playSwordClash()).not.toThrow();
  });

  it('samples post-swap Arcane Portal Arena Reveal stages monotonically and manages store lifecycle cleanly', () => {
    const startMs = 2000;
    expect(ARENA_REVEAL_TOTAL_MS).toBe(ARENA_REVEAL_HOLD_MS + ARENA_REVEAL_OPEN_MS);

    // 1. Covered Hold stage (0 .. ARENA_REVEAL_HOLD_MS - 1): screen remains sealed
    const sHoldStart = sampleArenaReveal(startMs, startMs);
    expect(sHoldStart.stage).toBe('hold');
    expect(sHoldStart.holdT).toBe(0);
    expect(sHoldStart.openT).toBe(0);
    expect(sHoldStart.irisProgress).toBe(0);
    expect(sHoldStart.arrivalT).toBe(0);
    expect(sHoldStart.isComplete).toBe(false);

    const sHoldMid = sampleArenaReveal(startMs, startMs + ARENA_REVEAL_HOLD_MS / 2);
    expect(sHoldMid.stage).toBe('hold');
    expect(sHoldMid.holdT).toBeCloseTo(0.5, 2);
    expect(sHoldMid.irisProgress).toBe(0);

    // 2. Opening Iris stage: monotonic iris expansion & fighter arrival
    const sOpenEarly = sampleArenaReveal(startMs, startMs + ARENA_REVEAL_HOLD_MS + 150);
    const sOpenMid = sampleArenaReveal(startMs, startMs + ARENA_REVEAL_HOLD_MS + ARENA_REVEAL_OPEN_MS / 2);
    const sOpenLate = sampleArenaReveal(startMs, startMs + ARENA_REVEAL_TOTAL_MS - 40);

    expect(sOpenEarly.stage).toBe('open');
    expect(sOpenMid.stage).toBe('open');
    expect(sOpenLate.stage).toBe('open');
    expect(sOpenEarly.irisProgress).toBeGreaterThan(0);
    expect(sOpenMid.irisProgress).toBeGreaterThan(sOpenEarly.irisProgress);
    expect(sOpenLate.irisProgress).toBeGreaterThan(sOpenMid.irisProgress);
    expect(sOpenMid.arrivalT).toBeGreaterThan(0);
    expect(sOpenLate.arrivalT).toBe(1);
    expect(sOpenLate.isComplete).toBe(false);

    // 3. Complete stage
    const sDone = sampleArenaReveal(startMs, startMs + ARENA_REVEAL_TOTAL_MS + 10);
    expect(sDone.stage).toBe('done');
    expect(sDone.irisProgress).toBe(1);
    expect(sDone.openEased).toBe(1);
    expect(sDone.arrivalT).toBe(1);
    expect(sDone.isComplete).toBe(true);

    // 4. Store lifecycle: enterCombatFromTransition sets arenaRevealStartedAt; clear/menu/resume/resolve clear it
    useArchonStore.getState().startNewGame({ gameMode: '2p_local' });
    const pieces = useArchonStore.getState().pieces.map((p) => {
      if (p.id === 'knight_1') return { ...p, col: 4, row: 4, alive: true };
      if (p.id === 'goblin_1') return { ...p, col: 5, row: 4, alive: true };
      return p;
    });
    useArchonStore.setState({ pieces, currentTurn: 'light', phase: 'board' });
    useArchonStore.getState().executeMove('knight_1', 5, 4);
    expect(useArchonStore.getState().arenaRevealStartedAt).toBeNull();

    useArchonStore.getState().enterCombatFromTransition();
    expect(useArchonStore.getState().phase).toBe('combat');
    expect(typeof useArchonStore.getState().arenaRevealStartedAt).toBe('number');

    // Returning to menu & resuming combat must NOT replay the portal reveal
    useArchonStore.getState().returnToMenu();
    expect(useArchonStore.getState().arenaRevealStartedAt).toBeNull();
    useArchonStore.getState().resumeGame();
    expect(useArchonStore.getState().phase).toBe('combat');
    expect(useArchonStore.getState().arenaRevealStartedAt).toBeNull();

    // Re-entering reveal and clearing explicitly works cleanly
    useArchonStore.setState({ arenaRevealStartedAt: 12345 });
    useArchonStore.getState().clearArenaReveal();
    expect(useArchonStore.getState().arenaRevealStartedAt).toBeNull();
  });
});

describe('Arena Aim Mode (Free 360° vs Classic 8-Way)', () => {
  it('snaps arbitrary vectors cleanly to the nearest 8 compass directions', () => {
    const east = snapDirectionTo8Way(Math.cos((12 * Math.PI) / 180), Math.sin((12 * Math.PI) / 180));
    expect(east.x).toBeCloseTo(1, 5);
    expect(east.z).toBeCloseTo(0, 5);

    const southEast = snapDirectionTo8Way(
      Math.cos((35 * Math.PI) / 180),
      Math.sin((35 * Math.PI) / 180)
    );
    expect(southEast.x).toBeCloseTo(Math.SQRT1_2, 5);
    expect(southEast.z).toBeCloseTo(Math.SQRT1_2, 5);

    const south = snapDirectionTo8Way(
      Math.cos((105 * Math.PI) / 180),
      Math.sin((105 * Math.PI) / 180)
    );
    expect(south.x).toBeCloseTo(0, 5);
    expect(south.z).toBeCloseTo(1, 5);

    const northWest = snapDirectionTo8Way(-0.8, -0.65);
    expect(northWest.x).toBeCloseTo(-Math.SQRT1_2, 5);
    expect(northWest.z).toBeCloseTo(-Math.SQRT1_2, 5);
  });

  it('fires free 360° shots by default, snaps shots to 8-way when enabled, and preserves smooth analog movement', () => {
    const setup: CombatSetup = {
      tile: { col: 4, row: 4 },
      tileLabel: 'E5',
      tileLuminance: 2,
      attacker: {
        pieceId: 'archer_1',
        unitId: 'archer',
        side: 'light',
        originalFaction: 'light',
        startHp: 12,
        maxHp: 12,
        colorBonus: 0,
        isElemental: false,
      },
      defender: {
        pieceId: 'manticore_1',
        unitId: 'manticore',
        side: 'dark',
        originalFaction: 'dark',
        startHp: 12,
        maxHp: 12,
        colorBonus: 0,
        isElemental: false,
      },
    };

    const aimAngle = (20 * Math.PI) / 180; // 20 degrees (between East 0° and SE 45°)
    const moveAngle = (15 * Math.PI) / 180; // 15 degrees smooth analog movement
    const idle = { moveX: 0, moveZ: 0, fire: false };

    // 1. Default 'free' mode: shot flies at exact 20° angle
    const freeSim = createCombatState(setup, 'classic', 11, false, 'free');
    freeSim.barriers = [];
    freeSim.attacker.cooldown = 0;
    stepCombatSimulation(
      freeSim,
      {
        moveX: Math.cos(moveAngle),
        moveZ: Math.sin(moveAngle),
        aimX: Math.cos(aimAngle),
        aimZ: Math.sin(aimAngle),
        fire: true,
      },
      idle,
      1 / 60
    );
    expect(freeSim.projectiles.length).toBe(1);
    const freeProj = freeSim.projectiles[0];
    expect(Math.atan2(freeProj.vz, freeProj.vx)).toBeCloseTo(aimAngle, 3);

    // 2. Classic 'eight_way' mode: 20° shot snaps cleanly to 0° (East), while movement stays smooth 15°
    const eightSim = createCombatState(setup, 'classic', 11, false, 'eight_way');
    eightSim.barriers = [];
    eightSim.attacker.cooldown = 0;
    const startX = eightSim.attacker.x;
    const startZ = eightSim.attacker.z;
    // Step 1: move smoothly without firing
    stepCombatSimulation(
      eightSim,
      {
        moveX: Math.cos(moveAngle),
        moveZ: Math.sin(moveAngle),
        fire: false,
      },
      idle,
      1 / 60
    );
    const actualMoveAngle = Math.atan2(eightSim.attacker.z - startZ, eightSim.attacker.x - startX);
    expect(actualMoveAngle).toBeCloseTo(moveAngle, 3);

    // Step 2: fire at 20° -> snaps to 0° (East)
    stepCombatSimulation(
      eightSim,
      {
        moveX: 0,
        moveZ: 0,
        aimX: Math.cos(aimAngle),
        aimZ: Math.sin(aimAngle),
        fire: true,
      },
      idle,
      1 / 60
    );
    expect(eightSim.projectiles.length).toBe(1);
    const eightProj = eightSim.projectiles[0];
    expect(Math.atan2(eightProj.vz, eightProj.vx)).toBeCloseTo(0, 4);

    // 3. AI in 'eight_way' mode also emits snapped 8-way aim vectors
    const aiInput = computeCombatAiInput(eightSim, 'defender', 'hard');
    if (aiInput.aimX !== undefined && aiInput.aimZ !== undefined) {
      const snappedAi = snapDirectionTo8Way(aiInput.aimX, aiInput.aimZ);
      expect(aiInput.aimX).toBeCloseTo(snappedAi.x, 4);
      expect(aiInput.aimZ).toBeCloseTo(snappedAi.z, 4);
    }

    // 4. Store defaults to 'free' and toggles cleanly
    expect(useArchonStore.getState().aimMode).toBe('free');
    useArchonStore.getState().setAimMode('eight_way');
    expect(useArchonStore.getState().aimMode).toBe('eight_way');
    useArchonStore.getState().setAimMode('free');
    expect(useArchonStore.getState().aimMode).toBe('free');
  });
});

describe('Turn Banner Sequencing & Audio Feedback', () => {
  it('increments turnBannerSeq on new game, moves, spells, and combat resolution — but never on cancel, resume, or gameover', () => {
    const store = useArchonStore;

    // 1. New game starts with Light's Turn banner
    const seqBeforeStart = store.getState().turnBannerSeq;
    store.getState().startNewGame({ gameMode: '2p_local' });
    let st = store.getState();
    expect(st.phase).toBe('board');
    expect(st.currentTurn).toBe('light');
    expect(st.turnBannerSeq).toBe(seqBeforeStart + 1);
    expect(st.turnBannerSource).toBe('new_game');
    expect(st.turnBannerPeak).toBeNull();

    // 2. Cancelling a spell must NOT re-trigger the turn banner
    const seqAfterStart = st.turnBannerSeq;
    store.getState().beginSpell('teleport');
    expect(store.getState().phase).toBe('spell_target');
    store.getState().ceaseConjuring();
    expect(store.getState().phase).toBe('board');
    expect(store.getState().turnBannerSeq).toBe(seqAfterStart);

    // 3. Returning to menu & resuming must NOT re-trigger the turn banner
    store.getState().returnToMenu();
    expect(store.getState().phase).toBe('menu');
    store.getState().resumeGame();
    expect(store.getState().phase).toBe('board');
    expect(store.getState().turnBannerSeq).toBe(seqAfterStart);

    // 4. Normal move increments turnBannerSeq with source 'move'
    const knight = store
      .getState()
      .pieces.find((p) => p.faction === 'light' && p.unitId === 'knight' && p.alive)!;
    const reachable = getReachableTiles(knight, store.getState().pieces);
    expect(reachable.length).toBeGreaterThan(0);
    store.getState().executeMove(knight.id, reachable[0].col, reachable[0].row, reachable[0].path);
    st = store.getState();
    expect(st.currentTurn).toBe('dark');
    expect(st.turnBannerSeq).toBe(seqAfterStart + 1);
    expect(st.turnBannerSource).toBe('move');

    // 5. Immediate board spell (Shift Time) increments turnBannerSeq with source 'spell' and clears stale moveAnimation
    const seqAfterMove = st.turnBannerSeq;
    store.getState().beginSpell('shift_time');
    st = store.getState();
    expect(st.currentTurn).toBe('light');
    expect(st.turnBannerSeq).toBe(seqAfterMove + 1);
    expect(st.turnBannerSource).toBe('spell');
    expect(st.moveAnimation).toBeNull();

    // 6. Resolving combat into a continuing board turn increments turnBannerSeq with source 'combat'
    const seqBeforeCombat = st.turnBannerSeq;
    const lightPhoenix = st.pieces.find((p) => p.faction === 'light' && p.unitId === 'phoenix')!;
    const darkGoblin = st.pieces.find((p) => p.faction === 'dark' && p.unitId === 'goblin')!;
    const setup: CombatSetup = {
      tile: { col: darkGoblin.col, row: darkGoblin.row },
      tileLabel: 'H1',
      tileLuminance: 2,
      attacker: {
        pieceId: lightPhoenix.id,
        unitId: lightPhoenix.unitId,
        side: 'light',
        originalFaction: 'light',
        startHp: 12,
        maxHp: 12,
        colorBonus: 0,
        isElemental: false,
      },
      defender: {
        pieceId: darkGoblin.id,
        unitId: darkGoblin.unitId,
        side: 'dark',
        originalFaction: 'dark',
        startHp: 5,
        maxHp: 5,
        colorBonus: 0,
        isElemental: false,
      },
    };
    store.setState({ phase: 'combat', combatSetup: setup });
    store.getState().resolveCombat({
      winner: 'attacker',
      attackerRemainingHp: 10,
      defenderRemainingHp: 0,
      durationSec: 4,
    });
    st = store.getState();
    expect(st.phase).toBe('board');
    expect(st.currentTurn).toBe('dark');
    expect(st.turnBannerSeq).toBe(seqBeforeCombat + 1);
    expect(st.turnBannerSource).toBe('combat');

    // 7. Winning move / combat reaching gameover must NOT trigger a turn banner
    const seqBeforeWin = st.turnBannerSeq;
    const remainingDark = st.pieces.filter((p) => p.faction === 'dark' && p.alive);
    const lastDark = remainingDark[0];
    const prunedPieces = st.pieces.map((p) =>
      p.faction === 'dark' && p.id !== lastDark.id ? { ...p, alive: false } : p
    );
    store.setState({
      pieces: prunedPieces,
      phase: 'combat',
      currentTurn: 'light',
      combatSetup: {
        ...setup,
        defender: { ...setup.defender, pieceId: lastDark.id, unitId: lastDark.unitId },
      },
    });
    store.getState().resolveCombat({
      winner: 'attacker',
      attackerRemainingHp: 9,
      defenderRemainingHp: 0,
      durationSec: 3,
    });
    st = store.getState();
    expect(st.phase).toBe('gameover');
    expect(st.victory?.winner).toBe('light');
    expect(st.turnBannerSeq).toBe(seqBeforeWin);
  });

  it('waits for piece landing before showing turn banner and waits for banner exit before AI moves', () => {
    const now = 10000;
    const shortMove: PieceMoveAnimation = {
      pieceId: 'light_knight_1',
      path: [
        { col: 1, row: 1 },
        { col: 2, row: 1 },
      ],
      isTeleport: false,
      startedAt: now,
      durationMs: 300,
    };
    const longFly: PieceMoveAnimation = {
      pieceId: 'light_phoenix',
      path: [
        { col: 0, row: 5 },
        { col: 5, row: 5 },
      ],
      isTeleport: false,
      startedAt: now,
      durationMs: 680,
    };
    const teleportAnim: PieceMoveAnimation = {
      pieceId: 'light_wizard',
      path: [
        { col: 0, row: 4 },
        { col: 4, row: 4 },
      ],
      isTeleport: true,
      startedAt: now,
      durationMs: 450,
    };

    // Banner never triggers before the piece has landed on its destination tile
    expect(computeTurnBannerDelayMs('move', shortMove, now)).toBe(300 + MOVE_LANDING_SETTLE_MS);
    expect(computeTurnBannerDelayMs('move', longFly, now)).toBe(680 + MOVE_LANDING_SETTLE_MS);
    expect(computeTurnBannerDelayMs('spell', teleportAnim, now)).toBe(450 + MOVE_LANDING_SETTLE_MS);
    expect(computeTurnBannerDelayMs('new_game', null, now)).toBeLessThan(
      computeTurnBannerDelayMs('spell', null, now)
    );

    // AI never executes its turn while the turn banner is still visible (hold + exit)
    for (const [mode, source, anim] of [
      ['1p_light', 'move', longFly],
      ['1p_dark', 'spell', teleportAnim],
      ['ai_vs_ai', 'move', shortMove],
      ['1p_light', 'combat', null],
    ] as const) {
      const bannerStart = computeTurnBannerDelayMs(source, anim, now);
      const bannerEnd = bannerStart + TURN_BANNER_HOLD_MS + TURN_BANNER_EXIT_MS;
      const aiDelay = computeAiTurnDelayMs(mode, source, anim, now);
      expect(aiDelay).toBeGreaterThan(bannerEnd);
    }

    // Procedural turn sounds execute cleanly in headless test env
    expect(() => soundManager.playTurnChange('light')).not.toThrow();
    expect(() => soundManager.playTurnChange('dark')).not.toThrow();
  });
});

describe('Full Project Audit Regression Suite (Packages 1-5)', () => {
  it('maintains exact full projectile speed for diagonal keyboard and partial analog stick free-aim', () => {
    const setup: CombatSetup = {
      tile: { col: 4, row: 4 },
      tileLabel: 'E5',
      tileLuminance: 2,
      attacker: {
        pieceId: 'light_archer_1',
        unitId: 'archer',
        side: 'light',
        originalFaction: 'light',
        startHp: 8,
        maxHp: 12,
        colorBonus: 3,
        isElemental: false,
      },
      defender: {
        pieceId: 'dark_goblin_1',
        unitId: 'goblin',
        side: 'dark',
        originalFaction: 'dark',
        startHp: 8,
        maxHp: 12,
        colorBonus: 3,
        isElemental: false,
      },
    };

    // 1. Diagonal keyboard move (moveX: 1, moveZ: 1) with no explicit aim
    const simDiag = createCombatState(setup, 'classic', 11, false, 'free');
    simDiag.attacker.cooldown = 0;
    stepCombatSimulation(
      simDiag,
      { moveX: 1, moveZ: 1, fire: true },
      { moveX: 0, moveZ: 0, fire: false },
      0.02
    );
    expect(simDiag.projectiles.length).toBe(1);
    const diagSpeed = Math.hypot(simDiag.projectiles[0].vx, simDiag.projectiles[0].vz);
    expect(diagSpeed).toBeCloseTo(simDiag.attacker.shotSpeed, 3);

    // 2. Partial analog stick tilt (moveX: 0.2, moveZ: 0) with no explicit aim
    const simTilt = createCombatState(setup, 'classic', 11, false, 'free');
    simTilt.attacker.cooldown = 0;
    stepCombatSimulation(
      simTilt,
      { moveX: 0.2, moveZ: 0, fire: true },
      { moveX: 0, moveZ: 0, fire: false },
      0.02
    );
    expect(simTilt.projectiles.length).toBe(1);
    const tiltSpeed = Math.hypot(simTilt.projectiles[0].vx, simTilt.projectiles[0].vz);
    expect(tiltSpeed).toBeCloseTo(simTilt.attacker.shotSpeed, 3);
  });

  it('caps Phoenix & Banshee AoE rings to exactly 4 ticks without exceeding max stated damage', () => {
    const setup: CombatSetup = {
      tile: { col: 4, row: 4 },
      tileLabel: 'E5',
      tileLuminance: 2,
      attacker: {
        pieceId: 'light_phoenix',
        unitId: 'phoenix',
        side: 'light',
        originalFaction: 'light',
        startHp: 18,
        maxHp: 18,
        colorBonus: 3,
        isElemental: false,
      },
      defender: {
        pieceId: 'dark_dragon',
        unitId: 'dragon',
        side: 'dark',
        originalFaction: 'dark',
        startHp: 24,
        maxHp: 24,
        colorBonus: 3,
        isElemental: false,
      },
    };

    const sim = createCombatState(setup, 'classic', 7, false, 'free');
    sim.attacker.cooldown = 0;
    sim.attacker.x = 0;
    sim.attacker.z = 0;
    sim.defender.x = 1.3;
    sim.defender.z = 0;

    let hitCount = 0;
    const idle = { moveX: 0, moveZ: 0, fire: false };
    stepCombatSimulation(sim, { moveX: 0, moveZ: 0, fire: true }, idle, 1 / 60);
    for (let i = 0; i < 65; i++) {
      const evs = stepCombatSimulation(sim, idle, idle, 1 / 60);
      hitCount += evs.filter((e) => e.type === 'hit').length;
    }

    const totalDamage = 24 - sim.defender.hp;
    expect(hitCount).toBe(4);
    expect(totalDamage).toBeGreaterThan(5);
    expect(totalDamage).toBeLessThanOrEqual(10);
  });

  it('prevents AI & store from illegally Teleport-attacking enemies on protected Power Points', () => {
    useArchonStore.getState().startNewGame({ gameMode: '1p_dark' });
    const pieces = useArchonStore.getState().pieces.map((p) => {
      if (p.id === 'knight_1') return { ...p, col: 2, row: 4, alive: true };
      if (p.id === 'goblin_1') return { ...p, col: 4, row: 4, alive: true }; // On Power Point E5!
      return p;
    });
    useArchonStore.setState({ pieces, currentTurn: 'light', phase: 'board' });

    // executeAiSpell must reject Teleport onto enemy on Power Point E5 (4, 4)
    useArchonStore.getState().executeAiSpell('teleport', {
      firstPieceId: 'knight_1',
      targetCoord: { col: 4, row: 4 },
    });
    expect(useArchonStore.getState().phase).toBe('board');
    expect(useArchonStore.getState().spellsUsed.light.teleport).toBe(false);
  });

  it('guards resolveCombat outside combat phase, tracks noCombatCycles accurately, and logs Peak Reverse cancellation', () => {
    useArchonStore.getState().startNewGame({ gameMode: '2p_local' });
    const pieces = useArchonStore.getState().pieces.map((p) => {
      if (p.id === 'knight_1') return { ...p, col: 4, row: 4, alive: true };
      if (p.id === 'goblin_1') return { ...p, col: 5, row: 4, alive: true };
      return p;
    });
    useArchonStore.setState({ pieces, currentTurn: 'light', phase: 'board' });

    // Enter combat, return to menu, then call resolveCombat -> MUST be ignored while in menu!
    useArchonStore.getState().executeMove('knight_1', 5, 4);
    useArchonStore.getState().enterCombatFromTransition();
    useArchonStore.getState().returnToMenu();
    useArchonStore.getState().resolveCombat({
      winner: 'attacker',
      attackerRemainingHp: 8,
      defenderRemainingHp: 0,
      durationSec: 4,
    });
    expect(useArchonStore.getState().phase).toBe('menu');

    // Resume combat and resolve cleanly -> Light fought this cycle, so after Dark moves non-combat, noCombatCycles stays 0!
    useArchonStore.getState().resumeGame();
    useArchonStore.getState().resolveCombat({
      winner: 'attacker',
      attackerRemainingHp: 8,
      defenderRemainingHp: 0,
      durationSec: 4,
    });
    expect(useArchonStore.getState().phase).toBe('board');
    expect(useArchonStore.getState().currentTurn).toBe('dark');

    const darkMover = useArchonStore
      .getState()
      .pieces.find((p) => p.alive && p.faction === 'dark' && p.unitId === 'goblin')!;
    const darkMove = getReachableTiles(darkMover, useArchonStore.getState().pieces).find(
      (r) => !r.isAttack
    )!;
    useArchonStore.getState().executeMove(darkMover.id, darkMove.col, darkMove.row);
    expect(useArchonStore.getState().noCombatCycles).toBe(0);

    // Double Shift Time at peak logs cancellation clearly
    useArchonStore.getState().startNewGame({ gameMode: '2p_local' });
    useArchonStore.setState({ luminancePhase: 0, luminanceDirection: 1, currentTurn: 'light' });
    useArchonStore.getState().beginSpell('shift_time');
    useArchonStore.getState().beginSpell('shift_time');
    expect(useArchonStore.getState().logs[0]?.text).toContain('hebt den ausstehenden Peak Reverse');
  });

  it('keeps Banshee AI pursuing during own active scream and makes opponents evade Banshee screams', () => {
    const setup: CombatSetup = {
      tile: { col: 4, row: 4 },
      tileLabel: 'E5',
      tileLuminance: 3,
      attacker: {
        pieceId: 'dark_banshee',
        unitId: 'banshee',
        side: 'dark',
        originalFaction: 'dark',
        startHp: 12,
        maxHp: 12,
        colorBonus: 4,
        isElemental: false,
      },
      defender: {
        pieceId: 'light_knight',
        unitId: 'knight',
        side: 'light',
        originalFaction: 'light',
        startHp: 12,
        maxHp: 12,
        colorBonus: 3,
        isElemental: false,
      },
    };
    const sim = createCombatState(setup, 'classic', 13, false, 'free');
    sim.attacker.cooldown = 0;
    sim.attacker.x = -1.2;
    sim.attacker.z = 0;
    sim.defender.x = 1.2;
    sim.defender.z = 0;

    // Trigger Banshee scream
    stepCombatSimulation(
      sim,
      { moveX: 0, moveZ: 0, fire: true },
      { moveX: 0, moveZ: 0, fire: false },
      1 / 60
    );
    expect(sim.aoeRings.length).toBe(1);

    // Banshee must steer TOWARD Knight (+X) while screaming (not flee!), and Knight must steer AWAY (+X)!
    const bansheeInput = computeCombatAiInput(sim, 'attacker', 'hard');
    const knightInput = computeCombatAiInput(sim, 'defender', 'hard');
    expect(bansheeInput.moveX).toBeGreaterThan(0.2);
    expect(knightInput.moveX).toBeGreaterThan(0.2);
  });

  it('never fires Enhanced Arena traps on frame 1 without a telegraph', () => {
    const setup: CombatSetup = {
      tile: { col: 4, row: 4 },
      tileLabel: 'E5',
      tileLuminance: 3,
      attacker: {
        pieceId: 'light_knight',
        unitId: 'knight',
        side: 'light',
        originalFaction: 'light',
        startHp: 10,
        maxHp: 12,
        colorBonus: 3,
        isElemental: false,
      },
      defender: {
        pieceId: 'dark_goblin',
        unitId: 'goblin',
        side: 'dark',
        originalFaction: 'dark',
        startHp: 10,
        maxHp: 12,
        colorBonus: 3,
        isElemental: false,
      },
    };

    const idle = { moveX: 0, moveZ: 0, fire: false };
    for (let seed = 1; seed <= 30; seed++) {
      const sim = createCombatState(setup, 'enhanced', seed, false, 'free');
      const evs = stepCombatSimulation(sim, idle, idle, 1 / 60);
      expect(evs.some((e) => e.type === 'trap_trigger')).toBe(false);
    }
  });

  it('generates outward-facing triangle normals in getTaperedTubeGeo and preserves physical gamepad slots', () => {
    const geo = getTaperedTubeGeo(
      'test_outward_normals',
      [
        [0, 0, 0],
        [0, 0.5, 0],
        [0, 1.0, 0],
      ],
      0.2,
      0.1,
      8,
      8
    );
    const pos = geo.getAttribute('position');
    const idx = geo.getIndex()!;
    const a = new THREE.Vector3();
    const b = new THREE.Vector3();
    const c = new THREE.Vector3();
    const e1 = new THREE.Vector3();
    const e2 = new THREE.Vector3();
    const triNorm = new THREE.Vector3();
    const outward = new THREE.Vector3();

    let outwardDots = 0;
    let totalTris = 0;
    for (let i = 0; i < idx.count; i += 3) {
      a.fromBufferAttribute(pos, idx.getX(i));
      b.fromBufferAttribute(pos, idx.getX(i + 1));
      c.fromBufferAttribute(pos, idx.getX(i + 2));
      e1.subVectors(b, a);
      e2.subVectors(c, a);
      triNorm.crossVectors(e1, e2).normalize();
      outward.set((a.x + b.x + c.x) / 3, 0, (a.z + b.z + c.z) / 3).normalize();
      if (triNorm.dot(outward) > 0.5) outwardDots++;
      totalTris++;
    }
    expect(outwardDots).toBe(totalTris);

    // Physical slot stability: if GP1 (index 0) is null and GP2 (index 1) is connected, slot 0 must be null!
    const gp2 = makeMockGamepad({});
    (gp2 as unknown as { index: number }).index = 1;
    vi.stubGlobal('navigator', { getGamepads: () => [null, gp2] });
    try {
      expect(getGamepadBySlot(0)).toBeNull();
      expect(getGamepadBySlot(1)).toBe(gp2);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('prewarms arena fighter prototypes and projectile prototypes cleanly during transition', () => {
    const setup: CombatSetup = {
      tile: { col: 4, row: 4 },
      tileLabel: 'E5',
      tileLuminance: 2,
      attacker: {
        pieceId: 'dark_shapeshifter',
        unitId: 'shapeshifter',
        side: 'dark',
        originalFaction: 'dark',
        copiedUnitId: 'wizard',
        startHp: 14,
        maxHp: 17,
        colorBonus: 3,
        isElemental: false,
      },
      defender: {
        pieceId: 'light_wizard',
        unitId: 'wizard',
        side: 'light',
        originalFaction: 'light',
        startHp: 12,
        maxHp: 17,
        colorBonus: 4,
        isElemental: false,
      },
    };

    expect(() => prewarmCombatants3D(setup)).not.toThrow();
    // Subsequent prototype lookups must return the exact prewarmed cached references
    const cachedShapeshifter = getPiecePrototype('wizard', true, false);
    const cachedWizard = getPiecePrototype('wizard', false, false);
    const cachedFireball = getProjectilePrototype('fireball');
    prewarmCombatants3D(setup);
    expect(getPiecePrototype('wizard', true, false)).toBe(cachedShapeshifter);
    expect(getPiecePrototype('wizard', false, false)).toBe(cachedWizard);
    expect(getProjectilePrototype('fireball')).toBe(cachedFireball);
  });

  it('moves Combat AI smoothly near arena walls without rapid 60Hz back-and-forth jitter', () => {
    const setup: CombatSetup = {
      tile: { col: 4, row: 4 },
      tileLabel: 'E5',
      tileLuminance: 2,
      attacker: {
        pieceId: 'light_archer_1',
        unitId: 'archer',
        side: 'light',
        originalFaction: 'light',
        startHp: 12,
        maxHp: 12,
        colorBonus: 3,
        isElemental: false,
      },
      defender: {
        pieceId: 'dark_knight',
        unitId: 'goblin',
        side: 'dark',
        originalFaction: 'dark',
        startHp: 12,
        maxHp: 12,
        colorBonus: 3,
        isElemental: false,
      },
    };

    // Place ranged AI right against the left wall margin while kiting away from a close melee opponent
    const sim = createCombatState(setup, 'classic', 19, false, 'free');
    sim.attacker.x = -7.65;
    sim.attacker.z = 0;
    sim.attacker.cooldown = 1.2;
    sim.defender.x = -4.2;
    sim.defender.z = 0;

    let prevSignX = 0;
    let signFlipsX = 0;
    const idle = { moveX: 0, moveZ: 0, fire: false };

    for (let i = 0; i < 60; i++) {
      const aiIn = computeCombatAiInput(sim, 'attacker', 'hard');
      const signX = aiIn.moveX > 0.08 ? 1 : aiIn.moveX < -0.08 ? -1 : 0;
      if (signX !== 0 && prevSignX !== 0 && signX !== prevSignX) {
        signFlipsX++;
      }
      if (signX !== 0) prevSignX = signX;
      stepCombatSimulation(sim, { ...aiIn, fire: false }, idle, 1 / 60);
    }

    // Previously this oscillated 20-30 times/sec; smooth ramps + steering damping keep flips <= 2
    expect(signFlipsX).toBeLessThanOrEqual(2);
  });

  it('strictly forbids ALL targeted spells (including Teleport & Exchange) on every Power Point whether empty or occupied', () => {
    const pieces = createInitialPieces();
    // Wound Wizard on A5 (0,4) and a non-PP Knight, put a Dark unit on E5 (4,4), leave E1 (4,0) & E9 (4,8) empty
    const wizard = pieces.find((p) => p.unitId === 'wizard')!;
    const knight = pieces.find((p) => p.id === 'knight_1')!;
    const goblin = pieces.find((p) => p.id === 'goblin_1')!;
    wizard.wounds = 3;
    knight.wounds = 3;
    goblin.col = 4;
    goblin.row = 4; // occupies E5 Power Point
    // Move Wizard next to E1 to also verify Revive never targets a Power Point
    wizard.col = 3;
    wizard.row = 0;

    const isAnyPp = (coords: ReadonlyArray<{ col: number; row: number }>) =>
      coords.some((c) => POWER_POINTS.some((pp) => pp.col === c.col && pp.row === c.row));

    // Restore a Light unit on A5 (0,4) so we have all 3 states simultaneously: Light-occupied PP (A5), Dark-occupied PP (E5, I5), Empty PP (E1, E9)
    const archer = pieces.find((p) => p.unitId === 'archer')!;
    archer.col = 0;
    archer.row = 4;

    expect(isAnyPp(getValidSpellTargets('teleport', 1, 'light', pieces, 2))).toBe(false);
    expect(isAnyPp(getValidSpellTargets('teleport', 2, 'light', pieces, 2, knight.id))).toBe(false);
    expect(isAnyPp(getValidSpellTargets('exchange', 1, 'light', pieces, 2))).toBe(false);
    expect(isAnyPp(getValidSpellTargets('exchange', 2, 'light', pieces, 2, knight.id))).toBe(false);
    expect(isAnyPp(getValidSpellTargets('heal', 1, 'light', pieces, 2))).toBe(false);
    expect(isAnyPp(getValidSpellTargets('imprison', 1, 'light', pieces, 2))).toBe(false);
    expect(isAnyPp(getValidSpellTargets('summon_elemental', 1, 'light', pieces, 2))).toBe(false);
    expect(isAnyPp(getValidSpellTargets('revive', 2, 'light', pieces, 2))).toBe(false);

    // Store executeAiSpell must reject Teleport onto an EMPTY Power Point (E1 = 4,0) AND Teleport FROM a Power Point (A5 = 0,4)!
    useArchonStore.getState().startNewGame({ gameMode: '2p_local' });
    useArchonStore.setState({ pieces, currentTurn: 'light', phase: 'board' });
    useArchonStore.getState().executeAiSpell('teleport', {
      firstPieceId: knight.id,
      targetCoord: { col: 4, row: 0 }, // empty E1 Power Point
    });
    expect(useArchonStore.getState().spellsUsed.light.teleport).toBe(false);

    useArchonStore.getState().executeAiSpell('teleport', {
      firstPieceId: archer.id, // standing on A5 Power Point
      targetCoord: { col: 3, row: 3 },
    });
    expect(useArchonStore.getState().spellsUsed.light.teleport).toBe(false);
  });

  it('builds biome-matched low-profile 3D arena traps (below fighter rings) and cleanly rebuilds after disposeArenaCache', () => {
    const dark = getTrapSharedResources('dark');
    const mid = getTrapSharedResources('mid');
    const light = getTrapSharedResources('light');
    expect(getTrapSharedResources()).toBe(dark);
    expect(getTrapSharedResources('light')).toBe(light);
    expect(getTrapSharedResources('mid')).toBe(mid);
    expect(light).not.toBe(dark);
    expect(mid).not.toBe(dark);

    // Sculpted lava crater, forged 9-spike plate, mossy water basin & crystal base are merged into low draw calls
    for (const bundle of [light, mid, dark]) {
      expect(bundle.lavaCraterMeshes.length).toBeGreaterThanOrEqual(2);
      expect(bundle.lavaCraterMeshes.length).toBeLessThanOrEqual(4);
      expect(bundle.spikeBaseMeshes.length).toBeGreaterThanOrEqual(2);
      expect(bundle.spikeBaseMeshes.length).toBeLessThanOrEqual(4);
      expect(bundle.waterRimMeshes.length).toBeGreaterThanOrEqual(2);
      expect(bundle.waterRimMeshes.length).toBeLessThanOrEqual(6);
      expect(bundle.crystalBaseMeshes.length).toBeGreaterThanOrEqual(2);
      expect(bundle.crystalBaseMeshes.length).toBeLessThanOrEqual(4);
      expect(bundle.monolithRuneStrips.getAttribute('position').count).toBeGreaterThan(20);
    }

    // Verify floor trap bases stay strictly below fighter HP ring height (world Y ~ 0.127)
    const maxYOf = (meshes: MergedMeshEntry[]) => {
      let maxY = -Infinity;
      for (const m of meshes) {
        m.geometry.computeBoundingBox();
        if (m.geometry.boundingBox) {
          maxY = Math.max(maxY, m.geometry.boundingBox.max.y);
        }
      }
      return maxY;
    };
    const trapGroupY = 0.008;
    const fighterHpRingWorldY = 0.096 * 1.32; // ~0.1267
    expect(trapGroupY + maxYOf(light.lavaCraterMeshes)).toBeLessThan(fighterHpRingWorldY);
    expect(trapGroupY + maxYOf(light.spikeBaseMeshes)).toBeLessThan(fighterHpRingWorldY);
    expect(trapGroupY + maxYOf(dark.lavaCraterMeshes)).toBeLessThan(fighterHpRingWorldY);
    expect(trapGroupY + maxYOf(dark.spikeBaseMeshes)).toBeLessThan(fighterHpRingWorldY);

    // Verify Light Arena traps use brighter biome-matched stone/metal vertex colors than Dark Arena
    const avgLuminance = (geo: THREE.BufferGeometry) => {
      const col = geo.getAttribute('color');
      let sum = 0;
      for (let i = 0; i < col.count; i++) {
        sum += col.getX(i) * 0.3 + col.getY(i) * 0.59 + col.getZ(i) * 0.11;
      }
      return sum / Math.max(1, col.count);
    };
    expect(avgLuminance(light.lavaCraterMeshes[0].geometry)).toBeGreaterThan(
      avgLuminance(dark.lavaCraterMeshes[0].geometry) + 0.25
    );
    expect(avgLuminance(light.spikeBaseMeshes[0].geometry)).toBeGreaterThan(
      avgLuminance(dark.spikeBaseMeshes[0].geometry) + 0.25
    );

    // Verify all sculpted single-draw merged geometries have valid non-empty vertex data
    expect(dark.lavaPlumeOuter.getAttribute('position').count).toBeGreaterThan(60);
    expect(dark.lavaPlumeInner.getAttribute('position').count).toBeGreaterThan(40);
    expect(dark.spikeCluster.getAttribute('position').count).toBeGreaterThan(180);
    expect(dark.crystalCluster.getAttribute('position').count).toBeGreaterThan(100);
    expect(dark.socketRingInner.getAttribute('position').count).toBeGreaterThan(0);
    expect(dark.lavaWarnRing.getAttribute('position').count).toBeGreaterThan(0);
    expect(dark.spikeWarnRing.getAttribute('position').count).toBeGreaterThan(0);
    expect(dark.waterOverlayDisc.getAttribute('position').count).toBeGreaterThan(0);

    // Clean disposal & rebuild produces fresh valid instances across all 3 biomes without throwing
    disposeArenaCache();
    const rebuiltDark = getTrapSharedResources('dark');
    const rebuiltLight = getTrapSharedResources('light');
    expect(rebuiltDark).not.toBe(dark);
    expect(rebuiltLight).not.toBe(light);
    expect(rebuiltDark.lavaCraterMeshes.length).toBe(dark.lavaCraterMeshes.length);
    expect(rebuiltLight.spikeBaseMeshes.length).toBe(light.spikeBaseMeshes.length);
  });

  it('positions 2D and 3D arena aiming chevrons strictly outside the outer fighter rings along forward aim', () => {
    // 1. 2D Arena aiming chevron stays strictly outside HP & Cooldown rings across small, desktop, and retina radii
    for (const r of [12, 22.3, 44.6]) {
      const withBoth = computeFacingChevronLayout2D(r, true, true);
      const hpOuterEdge = r * 1.32 + Math.max(2.5, r * 0.11) * 0.5;
      expect(withBoth.outerRingEdge).toBeCloseTo(hpOuterEdge, 6);
      expect(withBoth.baseX).toBeGreaterThan(withBoth.outerRingEdge + 1.5);
      expect(withBoth.notchX).toBeGreaterThan(withBoth.baseX);
      expect(withBoth.tipX).toBeGreaterThan(withBoth.notchX);
      expect(withBoth.halfWidth).toBeGreaterThan(0);

      // With only cooldown ring (no HP ring)
      const cdOnly = computeFacingChevronLayout2D(r, false, true);
      const cdOuterEdge = r * 1.18 + Math.max(2.5, r * 0.12) * 0.5;
      expect(cdOnly.outerRingEdge).toBeCloseTo(cdOuterEdge, 6);
      expect(cdOnly.baseX).toBeGreaterThan(cdOnly.outerRingEdge + 1.5);
      expect(withBoth.baseX).toBeGreaterThan(cdOnly.baseX);
    }

    // 2. 3D Arena aiming chevron geometry lies flat in XZ (y=0), points strictly along +Z, and clears HP ring (outerR = 0.69)
    const rings = getSharedRingGeometries();
    rings.arenaHpRingGeo.computeBoundingBox();
    const hpRingOuterR = rings.arenaHpRingGeo.boundingBox!.max.x;
    expect(hpRingOuterR).toBeCloseTo(0.69, 2);

    const checkChevronGeo = (geo: THREE.BufferGeometry) => {
      const pos = geo.getAttribute('position');
      const norm = geo.getAttribute('normal');
      expect(pos.count).toBe(6);
      let minZ = Infinity;
      let maxZ = -Infinity;
      let tipX = NaN;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const y = pos.getY(i);
        const z = pos.getZ(i);
        expect(y).toBe(0);
        expect(z).toBeGreaterThan(hpRingOuterR + 0.02);
        expect(norm.getX(i)).toBe(0);
        expect(norm.getY(i)).toBe(1);
        expect(norm.getZ(i)).toBe(0);
        if (z < minZ) minZ = z;
        if (z > maxZ) {
          maxZ = z;
          tipX = x;
        }
      }
      expect(tipX).toBe(0);
      expect(maxZ).toBeGreaterThan(minZ + 0.18);
    };

    checkChevronGeo(rings.arenaAimChevronBorderGeo);
    checkChevronGeo(rings.arenaAimChevronGeo);

    // 3. Shot-height constants & 3D fading ranged aiming trail (strictly ahead of chevron along +Z, monotonic fade)
    expect(ARENA_PROJECTILE_AIM_WORLD_Y).toBeCloseTo(0.78, 4);
    expect(ARENA_MELEE_AIM_WORLD_Y).toBeCloseTo(0.72, 4);

    const checkTrailGeo = (geo: THREE.BufferGeometry) => {
      const pos = geo.getAttribute('position');
      const norm = geo.getAttribute('normal');
      const fade = geo.getAttribute('aFade');
      expect(pos.count).toBe(24); // 4 dashes * 6 verts
      expect(fade.count).toBe(24);
      let prevDashZ = 0.985;
      let prevDashFade = 1.0;
      for (let d = 0; d < 4; d++) {
        let minZ = Infinity;
        let maxZ = -Infinity;
        let maxFade = -Infinity;
        let minFade = Infinity;
        for (let k = 0; k < 6; k++) {
          const i = d * 6 + k;
          expect(pos.getY(i)).toBe(0);
          expect(norm.getX(i)).toBe(0);
          expect(norm.getY(i)).toBe(1);
          expect(norm.getZ(i)).toBe(0);
          const z = pos.getZ(i);
          const f = fade.getX(i);
          expect(f).toBeGreaterThan(0);
          expect(f).toBeLessThanOrEqual(1);
          if (z < minZ) minZ = z;
          if (z > maxZ) maxZ = z;
          if (f > maxFade) maxFade = f;
          if (f < minFade) minFade = f;
        }
        expect(minZ).toBeGreaterThan(prevDashZ);
        expect(maxZ).toBeGreaterThan(minZ);
        expect(maxFade).toBeLessThan(prevDashFade);
        expect(minFade).toBeLessThan(maxFade);
        prevDashZ = maxZ;
        prevDashFade = minFade;
      }
    };

    checkTrailGeo(rings.arenaAimTrailBorderGeo);
    checkTrailGeo(rings.arenaAimTrailGeo);

    // Caching & clean disposal / rebuild
    expect(getSharedRingGeometries().arenaAimChevronGeo).toBe(rings.arenaAimChevronGeo);
    expect(getSharedRingGeometries().arenaAimTrailGeo).toBe(rings.arenaAimTrailGeo);
    expect(rings.arenaAimChevronLightMat).toBeDefined();
    expect(rings.arenaAimChevronDarkMat).toBeDefined();
    expect(rings.arenaAimChevronElemMat).toBeDefined();
    expect(rings.arenaAimTrailLightMat).toBeDefined();
    expect(rings.arenaAimTrailDarkMat).toBeDefined();
    expect(rings.arenaAimTrailElemMat).toBeDefined();

    disposePieceCache();
    const rebuiltRings = getSharedRingGeometries();
    expect(rebuiltRings.arenaAimChevronGeo).not.toBe(rings.arenaAimChevronGeo);
    expect(rebuiltRings.arenaAimChevronBorderGeo).not.toBe(rings.arenaAimChevronBorderGeo);
    expect(rebuiltRings.arenaAimTrailGeo).not.toBe(rings.arenaAimTrailGeo);
    expect(rebuiltRings.arenaAimTrailBorderGeo).not.toBe(rings.arenaAimTrailBorderGeo);
    checkChevronGeo(rebuiltRings.arenaAimChevronGeo);
    checkTrailGeo(rebuiltRings.arenaAimTrailGeo);
  });

  it('morphs Phoenix into an exact-radius Fireball across all 4 damage ticks and reforms cleanly on rebirth', () => {
    const dur = PHOENIX_EXPLOSION_DURATION;
    expect(dur).toBeCloseTo(0.72, 4);

    // 1. Ignition (progress 0 -> 0.14): bird shrinks smoothly from 1 -> 0 with ignition flash
    const start = samplePhoenixFireball(0, dur, 0.8);
    expect(start.birdVisible).toBe(true);
    expect(start.birdScale).toBeCloseTo(1, 4);
    expect(start.fireballRadius).toBeCloseTo(0.8, 4);

    const midIgnite = samplePhoenixFireball(dur * 0.07, dur, 1.35);
    expect(midIgnite.birdScale).toBeGreaterThan(0.5);
    expect(midIgnite.birdScale).toBeLessThan(1);
    expect(midIgnite.morphFlash).toBeGreaterThan(0.9);
    expect(midIgnite.fireballRadius).toBeCloseTo(1.35, 4);

    // 2. Full Fireball phase (progress 0.14..0.86, covering all 4 damage ticks at 0.08, 0.26, 0.44, 0.62s)
    for (const tickSec of [0.11, 0.26, 0.44, 0.619]) {
      const s = samplePhoenixFireball(tickSec, dur, 3.4);
      expect(s.birdVisible).toBe(false);
      expect(s.birdScale).toBe(0);
      expect(s.fireballRadius).toBeCloseTo(3.4, 4);
      expect(s.fireballIntensity).toBe(1);
      expect(s.morphFlash).toBe(0);
    }

    // 3. Rebirth & Implosion (progress 0.86..1.0): fireball collapses inward while bird reforms to 1.0
    const midRebirth = samplePhoenixFireball(dur * 0.93, dur, 2.3);
    expect(midRebirth.birdVisible).toBe(true);
    expect(midRebirth.birdScale).toBeGreaterThan(0.5);
    expect(midRebirth.birdScale).toBeLessThan(1);
    expect(midRebirth.fireballRadius).toBeLessThan(2.3);
    expect(midRebirth.fireballRadius).toBeGreaterThan(0.45);
    expect(midRebirth.morphFlash).toBeGreaterThan(0.9);

    const end = samplePhoenixFireball(dur, dur, 2.09);
    expect(end.birdVisible).toBe(true);
    expect(end.birdScale).toBeCloseTo(1, 4);
    expect(end.fireballRadius).toBeCloseTo(0.45, 4);
    expect(end.fireballIntensity).toBeCloseTo(0, 4);
    expect(end.morphFlash).toBeCloseTo(0, 4);
  });

  it('remaps all Light and Elemental units copied by the Shapeshifter into unmistakable Dark-faction versions', () => {
    // 1. Direct palette remap invariants (white armor -> dark obsidian, gold trim -> dark crimson, blue -> violet)
    const hsl = { h: 0, s: 0, l: 0 };
    const whiteToDark = new THREE.Color(remapColorToDarkVersion('#f8fafc', false, 0.85));
    whiteToDark.getHSL(hsl, THREE.SRGBColorSpace);
    expect(hsl.l).toBeLessThan(0.35);

    const goldToCrimson = new THREE.Color(remapColorToDarkVersion('#e6b84c', false, 0.9));
    goldToCrimson.getHSL(hsl, THREE.SRGBColorSpace);
    expect(hsl.h > 0.9 || hsl.h < 0.05).toBe(true);
    expect(hsl.l).toBeLessThan(0.42);

    const blueToViolet = new THREE.Color(remapColorToDarkVersion('#1d4ed8', false, 0.1));
    blueToViolet.getHSL(hsl, THREE.SRGBColorSpace);
    expect(hsl.h).toBeGreaterThan(0.7);
    expect(hsl.h).toBeLessThan(0.88);
    expect(hsl.l).toBeLessThan(0.38);

    // 2. Every Light unit (8) and Elemental (4) gets a visibly darker, distinct Dark-mimic prototype
    const copiableUnits = [
      'wizard',
      'djinni',
      'phoenix',
      'unicorn',
      'golem',
      'valkyrie',
      'archer',
      'knight',
      ...ELEMENTAL_IDS,
    ] as const;

    const avgProtoLuminance = (proto: PiecePrototype) => {
      let sum = 0;
      let count = 0;
      const visit = (meshes?: MergedMeshEntry[]) => {
        if (!meshes) return;
        for (const m of meshes) {
          const col = m.geometry.getAttribute('color');
          if (!col) continue;
          for (let i = 0; i < col.count; i++) {
            sum += col.getX(i) * 0.3 + col.getY(i) * 0.59 + col.getZ(i) * 0.11;
            count++;
          }
        }
      };
      visit(proto.staticMeshes);
      visit(proto.leftWing?.meshes);
      visit(proto.rightWing?.meshes);
      visit(proto.weapon?.meshes);
      visit(proto.cape?.meshes);
      visit(proto.spin?.meshes);
      return sum / Math.max(1, count);
    };

    for (const id of copiableUnits) {
      const std = getPiecePrototype(id, false, false);
      const darkMimic = getPiecePrototype(id, true, false);
      expect(darkMimic).not.toBe(std);
      expect(getPiecePrototype(id, true, false)).toBe(darkMimic);
      expect(avgProtoLuminance(darkMimic)).toBeLessThan(avgProtoLuminance(std) * 0.78);
    }
  });

  it('drives symmetrical Arcane Portal return transition back to board and separates Mouse vs Gamepad aiming', () => {
    // 1. Symmetrical Board Return Portal timing & monotonic seal sampler
    expect(COMBAT_RETURN_PORTAL_START_MS + BOARD_RETURN_CLOSE_MS).toBe(COMBAT_FINISH_DELAY_MS);
    const s0 = sampleBoardReturnClose(1000, 1000);
    const sMid = sampleBoardReturnClose(1000, 1000 + BOARD_RETURN_CLOSE_MS * 0.5);
    const sEnd = sampleBoardReturnClose(1000, 1000 + BOARD_RETURN_CLOSE_MS);
    expect(s0.closeT).toBe(0);
    expect(s0.sealAlpha).toBe(0);
    expect(s0.isComplete).toBe(false);
    expect(sMid.sealAlpha).toBeGreaterThan(0.5);
    expect(sEnd.closeT).toBe(1);
    expect(sEnd.sealAlpha).toBe(1);
    expect(sEnd.isComplete).toBe(true);

    // 2. Store lifecycle: startBoardReturnClose -> resolveCombat sets boardRevealStartedAt -> clearBoardReveal
    const store = useArchonStore.getState();
    store.startNewGame({ gameMode: '2p_local' });
    const lightKnight = useArchonStore
      .getState()
      .pieces.find((p) => p.faction === 'light' && p.unitId === 'knight')!;
    const darkGoblin = useArchonStore
      .getState()
      .pieces.find((p) => p.faction === 'dark' && p.unitId === 'goblin')!;
    // Place them adjacent and initiate combat
    useArchonStore.setState({
      pieces: useArchonStore.getState().pieces.map((p) =>
        p.id === lightKnight.id
          ? { ...p, col: 3, row: 4 }
          : p.id === darkGoblin.id
          ? { ...p, col: 4, row: 4 }
          : p
      ),
    });
    useArchonStore.getState().executeMove(lightKnight.id, 4, 4);
    useArchonStore.getState().enterCombatFromTransition();
    expect(useArchonStore.getState().phase).toBe('combat');
    expect(useArchonStore.getState().boardReturnCloseStartedAt).toBeNull();

    useArchonStore.getState().startBoardReturnClose();
    expect(useArchonStore.getState().boardReturnCloseStartedAt).not.toBeNull();

    useArchonStore.getState().resolveCombat({
      winner: 'attacker',
      attackerRemainingHp: 6,
      defenderRemainingHp: 0,
      durationSec: 4.2,
    });
    expect(useArchonStore.getState().phase).toBe('board');
    expect(useArchonStore.getState().boardReturnCloseStartedAt).toBeNull();
    expect(useArchonStore.getState().boardRevealStartedAt).not.toBeNull();

    useArchonStore.getState().clearBoardReveal();
    expect(useArchonStore.getState().boardRevealStartedAt).toBeNull();

    // Turn banner waits for portal iris opening after combat
    expect(computeTurnBannerDelayMs('combat', null, 0)).toBeGreaterThanOrEqual(700);

    // 3. Mouse vs Gamepad continuous aiming switch
    markMouseInput(400, 300);
    expect(inputDeviceRuntime.lastDevice).toBe('mouse');
    expect(shouldUseMouseAim('1p_light', false, inputDeviceRuntime.lastDevice, inputDeviceRuntime.hasMousePos)).toBe(true);
    expect(shouldUseMouseAim('1p_dark', false, inputDeviceRuntime.lastDevice, inputDeviceRuntime.hasMousePos)).toBe(true);
    expect(shouldUseMouseAim('2p_local', false, inputDeviceRuntime.lastDevice, inputDeviceRuntime.hasMousePos)).toBe(false);
    expect(shouldUseMouseAim('1p_light', true, inputDeviceRuntime.lastDevice, inputDeviceRuntime.hasMousePos)).toBe(false);

    // Gamepad activity immediately disables mouse aiming
    expect(hasGamepadCombatActivity({ moveX: 0, moveZ: 0, fire: false })).toBe(false);
    expect(hasGamepadCombatActivity({ moveX: 0.5, moveZ: 0, fire: false })).toBe(true);
    expect(hasGamepadCombatActivity({ moveX: 0, moveZ: 0, aimX: 0.7, aimZ: 0.2, fire: false })).toBe(true);
    expect(hasGamepadCombatActivity({ moveX: 0, moveZ: 0, fire: true })).toBe(true);

    markGamepadInput();
    expect(inputDeviceRuntime.lastDevice).toBe('gamepad');
    expect(shouldUseMouseAim('1p_light', false, inputDeviceRuntime.lastDevice, inputDeviceRuntime.hasMousePos)).toBe(false);

    // Tiny 1-2px desk jitter must NOT wake mouse mode while on gamepad
    expect(updateMousePosition(401, 301)).toBe(false);
    expect(inputDeviceRuntime.lastDevice).toBe('gamepad');

    // Intentional mouse movement (> 4px) immediately re-enables mouse aiming
    expect(updateMousePosition(420, 300)).toBe(true);
    expect(inputDeviceRuntime.lastDevice).toBe('mouse');
    expect(shouldUseMouseAim('1p_light', false, inputDeviceRuntime.lastDevice, inputDeviceRuntime.hasMousePos)).toBe(true);
  });

  it('builds Arena GPU shader precompile scenes matching exact High/Performance light signatures and disposes cleanly', () => {
    const high = buildArenaShaderWarmupScene('high');
    expect(high.directionalLightCount).toBe(1);
    expect(high.pointLightCount).toBe(3);
    expect(high.scene.fog).not.toBeNull();
    expect(high.scene.children.length).toBeGreaterThanOrEqual(16);
    expect(() => high.dispose()).not.toThrow();

    const perf = buildArenaShaderWarmupScene('performance');
    expect(perf.directionalLightCount).toBe(1);
    expect(perf.pointLightCount).toBe(0);
    expect(() => perf.dispose()).not.toThrow();

    // Headless warmup scheduler returns a safe no-op cancel handle without throwing
    const cancel = scheduleArenaCacheWarmup(null, 'high');
    expect(typeof cancel).toBe('function');
    expect(() => cancel()).not.toThrow();
  });

  it('defaults 2D art style to illustrated figures, supports toggling Edel 2D, and renders all 20 2D figures including Dark Shapeshifter mimicry', () => {
    // 1. Default store value is 'figures' and toggles cleanly to 'noble' ("Edel 2D") and back
    const store = useArchonStore.getState();
    expect(store.twoDArtStyle).toBe('figures');
    store.setTwoDArtStyle('noble');
    expect(useArchonStore.getState().twoDArtStyle).toBe('noble');
    store.setTwoDArtStyle('figures');
    expect(useArchonStore.getState().twoDArtStyle).toBe('figures');

    // 2. Build a lightweight mock Canvas2D context to verify every draw call across all 20 units
    let drawOpCount = 0;
    const mockGrad = { addColorStop: () => {} };
    const mockCtx = {
      save: () => {},
      restore: () => {},
      translate: () => {},
      rotate: () => {},
      scale: () => {},
      beginPath: () => {},
      closePath: () => {},
      moveTo: () => {},
      lineTo: () => {},
      quadraticCurveTo: () => {},
      bezierCurveTo: () => {},
      arc: () => {},
      ellipse: () => {},
      rect: () => {},
      fillRect: () => {
        drawOpCount += 1;
      },
      strokeRect: () => {
        drawOpCount += 1;
      },
      fill: () => {
        drawOpCount += 1;
      },
      stroke: () => {
        drawOpCount += 1;
      },
      createRadialGradient: () => mockGrad,
      createLinearGradient: () => mockGrad,
      fillStyle: '',
      strokeStyle: '',
      lineWidth: 1,
      lineJoin: 'round',
      lineCap: 'round',
      globalAlpha: 1,
    } as unknown as CanvasRenderingContext2D;

    expect(SUPPORTED_2D_UNIT_IDS).toHaveLength(20);

    for (const unitId of SUPPORTED_2D_UNIT_IDS) {
      const side = getUnitDef(unitId).side;
      const normalPal = getFigurePalette(unitId, side, false, false);
      const mimicPal = getFigurePalette(unitId, side, true, false);
      expect(normalPal.isDarkMimic).toBe(false);
      expect(mimicPal.isDarkMimic).toBe(true);
      expect(mimicPal.primary).toBe('#2e103d');

      // Direct figure render (normal + flipped + mimicShimmer + hitFlash)
      expect(() =>
        drawUnitFigure2D(mockCtx, unitId, side, 48, {
          flipX: side === 'dark',
          timeSec: 1.25,
          animateIdle: true,
        })
      ).not.toThrow();

      // Full token render in both 'figures' (default) and 'noble' ("Edel 2D") modes
      expect(() =>
        drawUnitToken2D(mockCtx, unitId, side, 64, 64, 48, {
          artStyle: 'figures',
          flipX: true,
          facingAngle: Math.PI * 0.75,
          showFacingChevron: true,
          hpRatio: 0.72,
          cooldownRatio: 0.25,
          mimicShimmer: side !== 'dark',
          imprisoned: unitId === 'knight',
          timeSec: 2.0,
        })
      ).not.toThrow();

      expect(() =>
        drawUnitToken2D(mockCtx, unitId, side, 64, 64, 48, {
          artStyle: 'noble',
          facingAngle: 0.4,
          showFacingChevron: true,
          hpRatio: 0.9,
          cooldownRatio: 0,
          hitFlash: unitId === 'dragon',
          timeSec: 2.0,
        })
      ).not.toThrow();
    }

    expect(drawOpCount).toBeGreaterThan(200);
  });

  it('draws ring-free horizontal HP bar for standard 2D Arena figures while keeping circular rings for Edel 2D, and themes Dark hover diamond Turquoise -> Blue -> Purple', () => {
    const makeSpyCtx = () => {
      const arcRadii: number[] = [];
      const strokeRects: Array<{ x: number; y: number; w: number; h: number }> = [];
      const mockGrad = { addColorStop: () => {} };
      const ctx = {
        save: () => {},
        restore: () => {},
        translate: () => {},
        rotate: () => {},
        scale: () => {},
        beginPath: () => {},
        closePath: () => {},
        moveTo: () => {},
        lineTo: () => {},
        quadraticCurveTo: () => {},
        bezierCurveTo: () => {},
        arc: (_x: number, _y: number, radius: number) => {
          arcRadii.push(radius);
        },
        ellipse: () => {},
        rect: () => {},
        fillRect: () => {},
        strokeRect: (x: number, y: number, w: number, h: number) => {
          strokeRects.push({ x, y, w, h });
        },
        fill: () => {},
        stroke: () => {},
        createRadialGradient: () => mockGrad,
        createLinearGradient: () => mockGrad,
        fillStyle: '',
        strokeStyle: '',
        lineWidth: 1,
        lineJoin: 'round',
        lineCap: 'round',
        globalAlpha: 1,
      } as unknown as CanvasRenderingContext2D;
      return { ctx, arcRadii, strokeRects };
    };

    const r = 40;
    // Standard 2D figures in Arena: NO outer circular rings (radius > r), YES horizontal HP bar below figure (y > 0)
    const figSpy = makeSpyCtx();
    drawUnitToken2D(figSpy.ctx, 'knight', 'light', 64, 64, r, {
      artStyle: 'figures',
      hpRatio: 0.75,
      cooldownRatio: 0.3,
      mimicShimmer: true,
      showFacingChevron: true,
      facingAngle: 0,
    });
    expect(figSpy.arcRadii.filter((rad) => rad >= r * 1.1)).toHaveLength(0);
    expect(figSpy.strokeRects).toHaveLength(1);
    expect(figSpy.strokeRects[0].y).toBeGreaterThan(r * 0.7);
    expect(figSpy.strokeRects[0].w).toBeGreaterThan(figSpy.strokeRects[0].h * 4);

    // Edel 2D in Arena: KEEPS outer HP (1.32r), Cooldown (1.18r) and Shimmer (1.12r) circular rings, NO bar
    const nobleSpy = makeSpyCtx();
    drawUnitToken2D(nobleSpy.ctx, 'knight', 'light', 64, 64, r, {
      artStyle: 'noble',
      hpRatio: 0.75,
      cooldownRatio: 0.3,
      mimicShimmer: true,
      showFacingChevron: true,
      facingAngle: 0,
    });
    expect(nobleSpy.arcRadii.some((rad) => Math.abs(rad - r * 1.32) < 0.01)).toBe(true);
    expect(nobleSpy.arcRadii.some((rad) => Math.abs(rad - r * 1.18) < 0.01)).toBe(true);
    expect(nobleSpy.arcRadii.some((rad) => Math.abs(rad - r * 1.12) < 0.01)).toBe(true);
    expect(nobleSpy.strokeRects).toHaveLength(0);

    // Board Hover Diamond color cycling: Light (Yellow -> Orange -> Red), Dark (Turquoise -> Blue -> Purple)
    expect(sampleBoardHoverColor('light', 0).getHexString()).toBe('fde047');
    expect(sampleBoardHoverColor('light', 0.5).getHexString()).toBe('ff7a00');
    expect(sampleBoardHoverColor('light', 1).getHexString()).toBe('ff2424');

    expect(sampleBoardHoverColor('dark', 0).getHexString()).toBe('2dd4bf');
    expect(sampleBoardHoverColor('dark', 0.5).getHexString()).toBe('3b82f6');
    expect(sampleBoardHoverColor('dark', 1).getHexString()).toBe('a855f7');
  });
});

describe('Screen Wake Lock während des Spielens', () => {
  const flushMicrotasks = async () => {
    await Promise.resolve();
    await Promise.resolve();
  };

  const createMockEnv = () => {
    const docListeners = new Map<string, Set<() => void>>();
    const winListeners = new Map<string, Set<() => void>>();
    let visibilityState = 'visible';

    const doc: WakeLockDocumentLike = {
      get visibilityState() {
        return visibilityState;
      },
      addEventListener: (type, listener) => {
        const set = docListeners.get(type) ?? new Set();
        set.add(listener);
        docListeners.set(type, set);
      },
      removeEventListener: (type, listener) => {
        docListeners.get(type)?.delete(listener);
      },
    };

    const win: WakeLockWindowLike = {
      addEventListener: (type, listener) => {
        const set = winListeners.get(type) ?? new Set();
        set.add(listener);
        winListeners.set(type, set);
      },
      removeEventListener: (type, listener) => {
        winListeners.get(type)?.delete(listener);
      },
    };

    const createSentinel = () => {
      const releaseListeners = new Set<() => void>();
      let released = false;
      const releaseSpy = vi.fn(async () => {
        released = true;
      });
      const sentinel: WakeLockSentinelLike = {
        get released() {
          return released;
        },
        release: releaseSpy,
        addEventListener: (_type, listener) => {
          releaseListeners.add(listener);
        },
        removeEventListener: (_type, listener) => {
          releaseListeners.delete(listener);
        },
      };
      const triggerOsRelease = () => {
        released = true;
        releaseListeners.forEach((fn) => fn());
      };
      return { sentinel, releaseSpy, triggerOsRelease };
    };

    return {
      doc,
      win,
      setVisibility: (next: 'visible' | 'hidden') => {
        visibilityState = next;
        docListeners.get('visibilitychange')?.forEach((fn) => fn());
      },
      dispatchWindowEvent: (type: 'pointerdown' | 'keydown' | 'focus') => {
        winListeners.get(type)?.forEach((fn) => fn());
      },
      getDocListenerCount: (type: string) => docListeners.get(type)?.size ?? 0,
      getWinListenerCount: (type: string) => winListeners.get(type)?.size ?? 0,
      createSentinel,
    };
  };

  it('activates only during unlocked, unpaused gameplay phases and allows sleep on menu, gameover, or pause', () => {
    expect(isActiveGameplayPhase('menu')).toBe(false);
    expect(isActiveGameplayPhase('gameover')).toBe(false);
    expect(isActiveGameplayPhase('board')).toBe(true);
    expect(isActiveGameplayPhase('spell_target')).toBe(true);
    expect(isActiveGameplayPhase('transition')).toBe(true);
    expect(isActiveGameplayPhase('combat')).toBe(true);

    // Locked (SplashScreen) -> always false
    expect(shouldKeepScreenAwake(false, 'board', false)).toBe(false);
    expect(shouldKeepScreenAwake(false, 'combat', false)).toBe(false);

    // Unlocked non-gameplay phases -> false
    expect(shouldKeepScreenAwake(true, 'menu', false)).toBe(false);
    expect(shouldKeepScreenAwake(true, 'gameover', false)).toBe(false);

    // Active gameplay phases -> true
    expect(shouldKeepScreenAwake(true, 'board', false)).toBe(true);
    expect(shouldKeepScreenAwake(true, 'spell_target', false)).toBe(true);
    expect(shouldKeepScreenAwake(true, 'transition', false)).toBe(true);
    expect(shouldKeepScreenAwake(true, 'combat', false)).toBe(true);

    // Paused combat -> false (display may turn off during pause)
    expect(shouldKeepScreenAwake(true, 'combat', true)).toBe(false);
  });

  it('acquires wake lock once, deduplicates repeated calls, and releases cleanly on disable', async () => {
    const env = createMockEnv();
    const s1 = env.createSentinel();
    const request = vi.fn(async () => s1.sentinel);
    const wakeLock: WakeLockLike = { request };

    const controller = new ScreenWakeLockController({ wakeLock, doc: env.doc, win: env.win });
    expect(controller.isSupported()).toBe(true);
    expect(controller.isActive()).toBe(false);

    controller.setDesired(true);
    controller.setDesired(true);
    await flushMicrotasks();

    expect(request).toHaveBeenCalledTimes(1);
    expect(request).toHaveBeenCalledWith('screen');
    expect(controller.isActive()).toBe(true);
    expect(env.getDocListenerCount('visibilitychange')).toBe(1);

    controller.setDesired(false);
    await flushMicrotasks();

    expect(s1.releaseSpy).toHaveBeenCalledTimes(1);
    expect(controller.isActive()).toBe(false);
    expect(env.getDocListenerCount('visibilitychange')).toBe(0);
  });

  it('re-acquires wake lock automatically when returning to a visible tab while playing', async () => {
    const env = createMockEnv();
    const s1 = env.createSentinel();
    const s2 = env.createSentinel();
    const request = vi
      .fn<WakeLockLike['request']>()
      .mockResolvedValueOnce(s1.sentinel)
      .mockResolvedValueOnce(s2.sentinel);

    const controller = new ScreenWakeLockController({
      wakeLock: { request },
      doc: env.doc,
      win: env.win,
    });

    controller.setDesired(true);
    await flushMicrotasks();
    expect(controller.isActive()).toBe(true);

    // Browser hides tab and releases sentinel automatically
    env.setVisibility('hidden');
    s1.triggerOsRelease();
    expect(controller.isActive()).toBe(false);
    expect(request).toHaveBeenCalledTimes(1);

    // Returning to tab re-acquires wake lock
    env.setVisibility('visible');
    await flushMicrotasks();
    expect(request).toHaveBeenCalledTimes(2);
    expect(controller.isActive()).toBe(true);

    controller.dispose();
    expect(s2.releaseSpy).toHaveBeenCalledTimes(1);
  });

  it('immediately releases a late-resolving sentinel if disabled while request is still in-flight', async () => {
    const env = createMockEnv();
    const late = env.createSentinel();
    let resolvePending!: (sentinel: WakeLockSentinelLike) => void;
    const request = vi.fn(
      () =>
        new Promise<WakeLockSentinelLike>((resolve) => {
          resolvePending = resolve;
        })
    );

    const controller = new ScreenWakeLockController({
      wakeLock: { request },
      doc: env.doc,
      win: env.win,
    });

    controller.setDesired(true);
    expect(request).toHaveBeenCalledTimes(1);

    // User pauses or returns to menu before browser resolves wakeLock.request
    controller.setDesired(false);
    resolvePending(late.sentinel);
    await flushMicrotasks();

    expect(late.releaseSpy).toHaveBeenCalledTimes(1);
    expect(controller.isActive()).toBe(false);
  });

  it('handles unsupported browsers safely and retries once on next user gesture after temporary rejection', async () => {
    const env = createMockEnv();

    // Unsupported environment -> silent no-op
    const unsupported = new ScreenWakeLockController({ wakeLock: null, doc: env.doc, win: env.win });
    expect(unsupported.isSupported()).toBe(false);
    expect(() => unsupported.setDesired(true)).not.toThrow();
    expect(unsupported.isActive()).toBe(false);
    unsupported.dispose();

    // Temporary rejection (e.g. NotAllowedError) -> retries on next pointerdown/keydown/focus
    const s1 = env.createSentinel();
    const request = vi
      .fn<WakeLockLike['request']>()
      .mockRejectedValueOnce(new Error('NotAllowedError'))
      .mockResolvedValueOnce(s1.sentinel);

    const controller = new ScreenWakeLockController({
      wakeLock: { request },
      doc: env.doc,
      win: env.win,
    });

    controller.setDesired(true);
    await flushMicrotasks();
    expect(controller.isActive()).toBe(false);
    expect(env.getWinListenerCount('pointerdown')).toBe(1);
    expect(env.getWinListenerCount('keydown')).toBe(1);
    expect(env.getWinListenerCount('focus')).toBe(1);

    env.dispatchWindowEvent('pointerdown');
    await flushMicrotasks();
    expect(request).toHaveBeenCalledTimes(2);
    expect(controller.isActive()).toBe(true);
    expect(env.getWinListenerCount('pointerdown')).toBe(0);

    controller.dispose();
  });
});
