import {
  CombatSetup,
  CombatTransitionState,
  Coord,
  Faction,
  PieceMoveAnimation,
  SpellId,
} from './types';

export const ASCEND_DURATION_MS = 580;
export const CLASH_HOLD_MS = 1050;
export const SUMMON_APPROACH_MS = 260;
export const ARENA_FLASH_MS = 380;

export const ARENA_REVEAL_HOLD_MS = 120;
export const ARENA_REVEAL_OPEN_MS = 780;
export const ARENA_REVEAL_TOTAL_MS = ARENA_REVEAL_HOLD_MS + ARENA_REVEAL_OPEN_MS;
export const ARENA_COUNTDOWN_DELAY_SEC = 0.85;

export const BOARD_RETURN_CLOSE_MS = ARENA_FLASH_MS;
export const COMBAT_FINISH_DELAY_MS = 1500;
export const COMBAT_RETURN_PORTAL_START_MS = COMBAT_FINISH_DELAY_MS - BOARD_RETURN_CLOSE_MS;

export interface BoardReturnCloseSample {
  elapsedMs: number;
  closeT: number; // 0..1 linear across BOARD_RETURN_CLOSE_MS
  sealAlpha: number; // 0..1 easeInOutQuad reaching full opaque seal before board swap
  easedClose: number; // 0..1 easeOutCubic for contracting rune mandala & bloom
  isComplete: boolean;
}

export const COMBAT_DUEL_SEPARATION_X = 1.15;
export const COMBAT_DUEL_APPROACH_OFFSET_X = 0.48;
export const COMBAT_DUEL_LIFT_Y = 1.45;

export type CombatTransitionStage = 'approach' | 'ascend' | 'clash';
export type ArenaRevealStage = 'hold' | 'open' | 'done';

export interface ArenaRevealSample {
  elapsedMs: number;
  stage: ArenaRevealStage;
  holdT: number; // 0..1 while portal stays 100% sealed over arena mount
  openT: number; // 0..1 linear during iris open
  openEased: number; // 0..1 easeOutCubic for camera swoop & zoom-out
  irisProgress: number; // 0..1 easeInOutCubic for expanding circular portal hole
  arrivalT: number; // 0..1 for fighter landing beam + drop-in on spawn runes
  isComplete: boolean;
}

export interface CombatTransitionSample {
  elapsedMs: number;
  stage: CombatTransitionStage;
  approachT: number; // 0..1
  ascendT: number; // 0..1 (linear)
  ascendEased: number; // 0..1 (easeOutCubic)
  clashT: number; // 0..1 (linear)
  flashT: number; // 0..1 in final ARENA_FLASH_MS before entering combat
  totalT: number; // 0..1 across entire transition
  isComplete: boolean;
}

export interface TransitionFighterPose3D {
  x: number;
  y: number;
  z: number;
  scaleX: number;
  scaleY: number;
  scaleZ: number;
  facingY: number;
}

export function easeOutCubic(t: number): number {
  const clamped = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - clamped, 3);
}

export function easeInOutQuad(t: number): number {
  const clamped = Math.max(0, Math.min(1, t));
  return clamped < 0.5 ? 2 * clamped * clamped : 1 - Math.pow(-2 * clamped + 2, 2) / 2;
}

export function easeInOutCubic(t: number): number {
  const clamped = Math.max(0, Math.min(1, t));
  return clamped < 0.5
    ? 4 * clamped * clamped * clamped
    : 1 - Math.pow(-2 * clamped + 2, 3) / 2;
}

/**
 * Samples the post-swap Arena Reveal sequence (covered hold -> expanding arcane iris -> done).
 * Synchronizes the SVG portal iris, 3D camera swoop, 2D zoom-out, and fighter arrival beams.
 */
export function sampleArenaReveal(startedAtMs: number, nowMs: number): ArenaRevealSample {
  const elapsedMs = Math.max(0, nowMs - startedAtMs);
  const holdT =
    ARENA_REVEAL_HOLD_MS > 0
      ? Math.max(0, Math.min(1, elapsedMs / ARENA_REVEAL_HOLD_MS))
      : 1;

  const openT =
    elapsedMs <= ARENA_REVEAL_HOLD_MS
      ? 0
      : Math.max(
          0,
          Math.min(1, (elapsedMs - ARENA_REVEAL_HOLD_MS) / Math.max(1, ARENA_REVEAL_OPEN_MS))
        );

  let stage: ArenaRevealStage;
  if (elapsedMs < ARENA_REVEAL_HOLD_MS) {
    stage = 'hold';
  } else if (elapsedMs < ARENA_REVEAL_TOTAL_MS) {
    stage = 'open';
  } else {
    stage = 'done';
  }

  // Fighters descend & materialize cleanly as the iris crosses their spawn runes (openT 0.08 -> 0.88)
  const rawArrival = (openT - 0.08) / 0.8;
  const arrivalT = Math.max(0, Math.min(1, rawArrival));

  return {
    elapsedMs,
    stage,
    holdT,
    openT,
    openEased: easeOutCubic(openT),
    irisProgress: easeInOutCubic(openT),
    arrivalT,
    isComplete: elapsedMs >= ARENA_REVEAL_TOTAL_MS,
  };
}

/**
 * Samples the closing Arcane Portal Ornament played at the end of Combat Arena
 * right before returning to the strategy board (mirrors the late board->arena seal).
 */
export function sampleBoardReturnClose(
  startedAtMs: number,
  nowMs: number
): BoardReturnCloseSample {
  const elapsedMs = Math.max(0, nowMs - startedAtMs);
  const closeT = Math.max(0, Math.min(1, elapsedMs / Math.max(1, BOARD_RETURN_CLOSE_MS)));
  return {
    elapsedMs,
    closeT,
    sealAlpha: easeInOutQuad(Math.min(1, closeT / 0.78)),
    easedClose: easeOutCubic(closeT),
    isComplete: elapsedMs >= BOARD_RETURN_CLOSE_MS,
  };
}

/**
 * Consistent horizontal slot matching the board (Light left, Dark right),
 * Combat Arena spawn positions, and Combat HUD layout.
 */
export function getCombatantSideSlot(originalFaction: Faction): -1 | 1 {
  return originalFaction === 'light' ? -1 : 1;
}

export function createCombatTransitionState(
  startedAt: number,
  moveAnimation: PieceMoveAnimation | null,
  initiatedBySpell?: SpellId,
  attackerStartCoord: Coord | null = null
): CombatTransitionState {
  const approachDurationMs =
    initiatedBySpell === 'summon_elemental' || !moveAnimation
      ? SUMMON_APPROACH_MS
      : Math.max(260, Math.min(680, moveAnimation.durationMs));

  const ascendDurationMs = ASCEND_DURATION_MS;
  const clashHoldMs = CLASH_HOLD_MS;

  return {
    startedAt,
    approachDurationMs,
    ascendDurationMs,
    clashHoldMs,
    totalDurationMs: approachDurationMs + ascendDurationMs + clashHoldMs,
    attackerStartCoord,
  };
}

export function sampleCombatTransition(
  transition: CombatTransitionState,
  nowMs: number
): CombatTransitionSample {
  const elapsedMs = Math.max(0, nowMs - transition.startedAt);
  const ascendStart = transition.approachDurationMs;
  const clashStart = ascendStart + transition.ascendDurationMs;
  const total = Math.max(1, transition.totalDurationMs);

  const approachT =
    transition.approachDurationMs > 0
      ? Math.max(0, Math.min(1, elapsedMs / transition.approachDurationMs))
      : 1;

  const ascendT =
    elapsedMs <= ascendStart
      ? 0
      : Math.max(0, Math.min(1, (elapsedMs - ascendStart) / Math.max(1, transition.ascendDurationMs)));

  const clashT =
    elapsedMs <= clashStart
      ? 0
      : Math.max(0, Math.min(1, (elapsedMs - clashStart) / Math.max(1, transition.clashHoldMs)));

  let stage: CombatTransitionStage;
  if (elapsedMs < ascendStart) {
    stage = 'approach';
  } else if (elapsedMs < clashStart) {
    stage = 'ascend';
  } else {
    stage = 'clash';
  }

  const flashStart = Math.max(clashStart, total - ARENA_FLASH_MS);
  const flashT =
    elapsedMs <= flashStart
      ? 0
      : Math.max(0, Math.min(1, (elapsedMs - flashStart) / Math.max(1, total - flashStart)));

  return {
    elapsedMs,
    stage,
    approachT,
    ascendT,
    ascendEased: easeOutCubic(ascendT),
    clashT,
    flashT,
    totalT: Math.max(0, Math.min(1, elapsedMs / total)),
    isComplete: elapsedMs >= total,
  };
}

/**
 * Pure 3D pose solver for either the attacker or defender during combat transition.
 * Guarantees the attacker smoothly reaches the contested tile and NEVER snaps back
 * to its starting square while ascending and clashing.
 */
export function computeTransitionFighterPose3D(
  role: 'attacker' | 'defender',
  setup: CombatSetup,
  transition: CombatTransitionState,
  moveAnimation: PieceMoveAnimation | null,
  nowMs: number,
  tileToWorld: (col: number, row: number) => [number, number, number]
): TransitionFighterPose3D {
  const sample = sampleCombatTransition(transition, nowMs);
  const participant = role === 'attacker' ? setup.attacker : setup.defender;
  const sideSlot = getCombatantSideSlot(participant.originalFaction);
  const facingY = sideSlot < 0 ? Math.PI / 2 : -Math.PI / 2;

  const [tx, , tz] = tileToWorld(setup.tile.col, setup.tile.row);
  const arrivalX =
    role === 'attacker' ? tx + sideSlot * COMBAT_DUEL_APPROACH_OFFSET_X : tx;
  const duelX = tx + sideSlot * COMBAT_DUEL_SEPARATION_X;

  // Stage 1: Approach
  if (sample.stage === 'approach') {
    if (role === 'defender') {
      return {
        x: tx,
        y: 0,
        z: tz,
        scaleX: 1,
        scaleY: 1,
        scaleZ: 1,
        facingY,
      };
    }

    // Summoned Elemental materializes cleanly at the arrival offset on the target tile
    if (participant.isElemental || !moveAnimation || moveAnimation.path.length < 2) {
      const p = easeOutCubic(sample.approachT);
      const s = Math.max(0.06, p);
      return {
        x: arrivalX,
        y: (1 - p) * 0.45,
        z: tz,
        scaleX: s,
        scaleY: 0.7 + p * 0.3,
        scaleZ: s,
        facingY,
      };
    }

    // Teleport approach (Wizard, Sorceress, or Teleport Spell)
    if (moveAnimation.isTeleport) {
      const from = moveAnimation.path[0];
      const [fx, , fz] = tileToWorld(from.col, from.row);
      const t = sample.approachT;
      if (t < 0.5) {
        const p = t * 2;
        const s = Math.max(0.05, 1 - p);
        return {
          x: fx,
          y: p * 0.9,
          z: fz,
          scaleX: s,
          scaleY: 1 + p * 0.8,
          scaleZ: s,
          facingY,
        };
      }
      const p = (t - 0.5) * 2;
      const s = Math.max(0.05, p);
      return {
        x: arrivalX,
        y: (1 - p) * 0.9,
        z: tz,
        scaleX: s,
        scaleY: 1 + (1 - p) * 0.8,
        scaleZ: s,
        facingY,
      };
    }

    // Standard ground/fly path approach stopping cleanly beside defender
    const segs = moveAnimation.path.length - 1;
    const scaled = sample.approachT * segs;
    const segIdx = Math.min(segs - 1, Math.floor(scaled));
    const localT = scaled - segIdx;
    const a = moveAnimation.path[segIdx];
    const b = moveAnimation.path[segIdx + 1];
    const [ax, , az] = tileToWorld(a.col, a.row);
    const [rawBx, , bz] = tileToWorld(b.col, b.row);
    const bx = segIdx === segs - 1 ? arrivalX : rawBx;
    const x = ax + (bx - ax) * localT;
    const z = az + (bz - az) * localT;
    const arcY = Math.sin(localT * Math.PI) * 0.24;

    return {
      x,
      y: arcY,
      z,
      scaleX: 1,
      scaleY: 1,
      scaleZ: 1,
      facingY,
    };
  }

  // Stage 2: Ascend (separate cleanly Left/Right and levitate upward)
  if (sample.stage === 'ascend') {
    const e = sample.ascendEased;
    const x = arrivalX + (duelX - arrivalX) * e;
    const y = COMBAT_DUEL_LIFT_Y * e;
    const sc = 1 + 0.16 * e;
    return {
      x,
      y,
      z: tz,
      scaleX: sc,
      scaleY: sc,
      scaleZ: sc,
      facingY,
    };
  }

  // Stage 3: Clash ("VS" slam + subtle inward lunge & dramatic levitation bob)
  const lungePulse =
    sample.clashT < 0.24 ? Math.sin((sample.clashT / 0.24) * Math.PI) * 0.16 : 0;
  const hoverWave = Math.sin(sample.elapsedMs * 0.0065 + (sideSlot < 0 ? 0 : Math.PI)) * 0.06;
  const x = duelX - sideSlot * lungePulse;
  const y = COMBAT_DUEL_LIFT_Y + hoverWave;
  const sc = 1.16 + (sample.clashT < 0.18 ? Math.sin((sample.clashT / 0.18) * Math.PI) * 0.05 : 0);

  return {
    x,
    y,
    z: tz,
    scaleX: sc,
    scaleY: sc,
    scaleZ: sc,
    facingY,
  };
}
