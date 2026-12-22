import {
  AimMode,
  ArenaMode,
  AttackType,
  CombatOutcome,
  CombatSetup,
  Faction,
  Side,
  UnitTypeId,
} from './types';
import { getUnitDef } from './units';
import { CombatControlInput } from './gamepad';

export const ARENA_HALF_SIZE = 9.2;
export const FIXED_DT = 1 / 60;
export const PHOENIX_EXPLOSION_DURATION = 0.72;
export const SUDDEN_DEATH_START_SEC = 30;
export const SUDDEN_DEATH_DURATION_SEC = 30;
export const SUDDEN_DEATH_DPS = 1;
const SUDDEN_DEATH_TICK_INTERVAL = 0.5;
const BASE_MOVE_SPEED = 5.4;
const BASE_SHOT_SPEED = 14.2;

export type BarrierPhase = 'solid' | 'phasing' | 'sunken';
export type TrapKind = 'lava' | 'spikes' | 'water';
export type TrapState = 'idle' | 'telegraph' | 'active';

export type ProjectileVisualKind =
  | 'arrow'
  | 'magic_spear'
  | 'boulder_light'
  | 'boulder_dark'
  | 'fireball'
  | 'lightning_bolt'
  | 'whirlwind'
  | 'energy_bolt'
  | 'fiery_breath'
  | 'eye_beam'
  | 'tail_quills'
  | 'elem_air'
  | 'elem_water'
  | 'elem_earth'
  | 'elem_fire';

export function getProjectileVisualKind(unitId: UnitTypeId): ProjectileVisualKind {
  switch (unitId) {
    case 'archer':
      return 'arrow';
    case 'valkyrie':
      return 'magic_spear';
    case 'golem':
      return 'boulder_light';
    case 'troll':
      return 'boulder_dark';
    case 'wizard':
      return 'fireball';
    case 'sorceress':
      return 'lightning_bolt';
    case 'djinni':
      return 'whirlwind';
    case 'unicorn':
      return 'energy_bolt';
    case 'dragon':
      return 'fiery_breath';
    case 'basilisk':
      return 'eye_beam';
    case 'manticore':
      return 'tail_quills';
    case 'elem_air':
      return 'elem_air';
    case 'elem_water':
      return 'elem_water';
    case 'elem_earth':
      return 'elem_earth';
    case 'elem_fire':
      return 'elem_fire';
    default:
      return 'energy_bolt';
  }
}

export interface FighterState {
  role: 'attacker' | 'defender';
  pieceId: string;
  unitId: UnitTypeId;
  effectiveUnitId: UnitTypeId; // equals copiedUnitId for Shapeshifter
  side: Side;
  originalFaction: Faction;
  isElemental: boolean;
  isShapeshifter: boolean;
  isFlying: boolean;

  x: number;
  z: number;
  vx: number;
  vz: number;
  facingX: number;
  facingZ: number;
  radius: number;

  hp: number;
  maxHp: number;
  colorBonus: number;

  speed: number;
  attackType: AttackType;
  damage: number;
  minDamage: number;
  shotSpeed: number;
  cooldownDuration: number;
  cooldown: number;
  canMoveWhileAttacking: boolean;
  invulnerableWhileAttacking: boolean;
  projectileColor: string;

  attackAnimTimer: number;
  attackLockTimer: number;
  invulnerableTimer: number;
  hitFlashTimer: number;
  trapDamageCooldown: number;
  suddenDeathBurnAccum: number;
  slowedFactor: number;

  // Per-fighter AI steering smoothing memory (prevents 60Hz jitter/oscillation in place)
  aiSteerX: number;
  aiSteerZ: number;
  aiSteerLastTime: number;
}

export interface ProjectileState {
  id: number;
  ownerRole: 'attacker' | 'defender';
  ownerSide: Side;
  x: number;
  z: number;
  vx: number;
  vz: number;
  radius: number;
  damage: number;
  color: string;
  life: number;
  age: number;
  weaponName: string;
  visualKind: ProjectileVisualKind;
}

export interface AoeRingState {
  id: number;
  ownerRole: 'attacker' | 'defender';
  kind: 'phoenix' | 'banshee';
  x: number;
  z: number;
  radius: number;
  maxRadius: number;
  elapsed: number;
  duration: number;
  minDamage: number;
  maxDamage: number;
  tickTimer: number;
  color: string;
}

export interface MeleeSlashState {
  id: number;
  ownerRole: 'attacker' | 'defender';
  kind: 'sword' | 'club';
  x: number;
  z: number;
  angle: number;
  elapsed: number;
  duration: number;
  color: string;
}

export interface PhasingBarrierState {
  id: number;
  x: number;
  z: number;
  radius: number;
  cycleOffset: number;
  cyclePeriod: number;
  phaseValue: number; // 0..1 smooth wave
  state: BarrierPhase;
}

export interface ArenaTrapState {
  id: number;
  kind: TrapKind;
  x: number;
  z: number;
  radius: number;
  timer: number;
  period: number;
  state: TrapState;
}

export interface DestructibleCrystalState {
  id: number;
  x: number;
  z: number;
  radius: number;
  hp: number;
  maxHp: number;
  destroyed: boolean;
}

export interface SparkParticle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  color: string;
  life: number;
  maxLife: number;
  size: number;
}

export type CombatEvent =
  | { type: 'attack_ready'; side: Side; role: 'attacker' | 'defender' }
  | { type: 'fire'; attackType: AttackType; side: Side }
  | { type: 'hit'; x: number; z: number; damage: number; targetRole: 'attacker' | 'defender' }
  | { type: 'trap_trigger'; kind: TrapKind; x: number; z: number }
  | { type: 'crystal_crack'; x: number; z: number }
  | { type: 'crystal_shatter'; x: number; z: number }
  | { type: 'sudden_death_start' }
  | { type: 'ko'; outcome: CombatOutcome };

export interface PhoenixFireballSample {
  /** Normalized 0..1 progress across the Fiery Explosion duration */
  progress: number;
  /** 0..1 visual scale of the Phoenix bird body (0 = fully transformed into fireball) */
  birdScale: number;
  /** False while the bird body is completely hidden inside the blazing fireball */
  birdVisible: boolean;
  /** Visual fireball radius: exact 1:1 ringRadius across all 4 damage ticks, then imploding */
  fireballRadius: number;
  /** 0..1 fireball intensity / opacity envelope */
  fireballIntensity: number;
  /** 0..1 bright golden flash during ignition (0..0.14) and rebirth (0.86..1.0) */
  morphFlash: number;
}

const PHOENIX_IGNITE_END = 0.14;
const PHOENIX_REBIRTH_START = 0.86;
const PHOENIX_IMPLODE_TARGET_RADIUS = 0.45;

/**
 * Pure visual morph sampler for Phoenix's authentic Fiery Explosion transformation:
 * - Ignition (0..0.14): bird collapses into incandescent fire with bright ignition flash
 * - Full Fireball (0.14..0.86, covering all 4 damage ticks): bird hidden; fireball matches exact ringRadius
 * - Rebirth (0.86..1.0): fireball implodes back to center while Phoenix rises out of the flames
 */
export function samplePhoenixFireball(
  elapsed: number,
  duration: number,
  ringRadius: number
): PhoenixFireballSample {
  const safeDur = Math.max(0.01, duration);
  const progress = Math.max(0, Math.min(1, elapsed / safeDur));

  if (progress < PHOENIX_IGNITE_END) {
    const t = progress / PHOENIX_IGNITE_END;
    const birdScale = Math.max(0, 1 - t * t);
    return {
      progress,
      birdScale,
      birdVisible: birdScale > 0.04,
      fireballRadius: ringRadius,
      fireballIntensity: Math.min(1, 0.45 + t * 0.55),
      morphFlash: Math.sin(t * Math.PI),
    };
  }

  if (progress <= PHOENIX_REBIRTH_START) {
    return {
      progress,
      birdScale: 0,
      birdVisible: false,
      fireballRadius: ringRadius,
      fireballIntensity: 1,
      morphFlash: 0,
    };
  }

  const t = (progress - PHOENIX_REBIRTH_START) / (1 - PHOENIX_REBIRTH_START);
  const eased = 1 - (1 - t) * (1 - t);
  const birdScale = Math.max(0, Math.min(1, eased));
  return {
    progress,
    birdScale,
    birdVisible: birdScale > 0.04,
    fireballRadius: ringRadius + (PHOENIX_IMPLODE_TARGET_RADIUS - ringRadius) * eased,
    fireballIntensity: Math.max(0, 1 - t * t),
    morphFlash: Math.sin(t * Math.PI),
  };
}

export function snapDirectionTo8Way(dirX: number, dirZ: number): { x: number; z: number } {
  const len = Math.hypot(dirX, dirZ);
  if (len <= 1e-6) return { x: 1, z: 0 };
  const angle = Math.atan2(dirZ, dirX);
  const snapped = Math.round(angle / (Math.PI / 4)) * (Math.PI / 4);
  const cx = Math.cos(snapped);
  const cz = Math.sin(snapped);
  return {
    x: Math.abs(cx) < 1e-12 ? 0 : cx,
    z: Math.abs(cz) < 1e-12 ? 0 : cz,
  };
}

export interface CombatState {
  setup: CombatSetup;
  arenaMode: ArenaMode;
  aimMode: AimMode;
  elapsed: number;
  suddenDeathEnabled: boolean;
  suddenDeathProgress: number; // 0..1 (0 before 30s, linear to 1 at 60s)
  suddenDeathSafeHalfSize: number; // shrinks evenly from ARENA_HALF_SIZE to 0
  suddenDeathAnnounced: boolean;
  hitstopTimer: number;
  shakeIntensity: number;
  paused: boolean;
  finished: boolean;
  outcome: CombatOutcome | null;

  attacker: FighterState;
  defender: FighterState;
  projectiles: ProjectileState[];
  aoeRings: AoeRingState[];
  meleeSlashes: MeleeSlashState[];
  barriers: PhasingBarrierState[];
  traps: ArenaTrapState[];
  crystals: DestructibleCrystalState[];
  sparks: SparkParticle[];
  events: CombatEvent[];

  nextEntityId: number;
  accumulator: number;
}

function createFighter(
  role: 'attacker' | 'defender',
  setup: CombatSetup
): FighterState {
  const part = role === 'attacker' ? setup.attacker : setup.defender;
  const baseDef = getUnitDef(part.unitId);
  const effectiveUnitId = part.copiedUnitId ?? part.unitId;
  const effDef = getUnitDef(effectiveUnitId);

  const isLightSpawn = part.originalFaction === 'light';
  const spawnX = isLightSpawn ? -6.2 : 6.2;
  const spawnZ = role === 'attacker' ? -0.4 : 0.4;

  return {
    role,
    pieceId: part.pieceId,
    unitId: part.unitId,
    effectiveUnitId,
    side: part.side,
    originalFaction: part.originalFaction,
    isElemental: part.isElemental,
    isShapeshifter: Boolean(baseDef.isShapeshifter),
    isFlying: effDef.moveType === 'fly',

    x: spawnX,
    z: spawnZ,
    vx: 0,
    vz: 0,
    facingX: isLightSpawn ? 1 : -1,
    facingZ: 0,
    radius: 0.62,

    hp: part.startHp,
    maxHp: part.maxHp,
    colorBonus: part.colorBonus,

    speed: BASE_MOVE_SPEED * effDef.speedFactor,
    attackType: effDef.attackType,
    damage: effDef.damage,
    minDamage: effDef.minDamage ?? effDef.damage,
    shotSpeed: BASE_SHOT_SPEED * ((effDef.shotSpeedPercent || 75) / 100),
    cooldownDuration: 1 / Math.max(0.25, effDef.fireRate),
    cooldown: 0.35, // short grace period at battle start
    canMoveWhileAttacking: Boolean(effDef.canMoveWhileAttacking),
    invulnerableWhileAttacking: Boolean(effDef.invulnerableWhileAttacking),
    projectileColor: baseDef.isShapeshifter ? '#f43f5e' : effDef.projectileColor,

    attackAnimTimer: 0,
    attackLockTimer: 0,
    invulnerableTimer: 0,
    hitFlashTimer: 0,
    trapDamageCooldown: 0,
    suddenDeathBurnAccum: 0,
    slowedFactor: 1,

    aiSteerX: 0,
    aiSteerZ: 0,
    aiSteerLastTime: -1,
  };
}

const SPAWN_CENTERS: ReadonlyArray<[number, number]> = [
  [-6.2, 0],
  [6.2, 0],
];
export const ARENA_SPAWN_SAFE_RADIUS = 2.85;

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface PlacedCircle {
  x: number;
  z: number;
  radius: number;
  solid: boolean;
}

/**
 * Generates a fresh, fair (180° point-symmetric) Arena obstacle layout per combat.
 * Strictly protects both fighter spawn zones around (-6.2, ±0.4) and (+6.2, ±0.4)
 * and enforces walkable corridors between all solid obstacles.
 */
export function generateArenaObstacles(
  arenaMode: ArenaMode,
  seed?: number
): {
  barriers: PhasingBarrierState[];
  traps: ArenaTrapState[];
  crystals: DestructibleCrystalState[];
} {
  const effectiveSeed =
    seed !== undefined
      ? seed >>> 0
      : ((Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0) || 1;
  const rand = mulberry32(effectiveSeed);
  const placed: PlacedCircle[] = [];

  const isPointSafe = (
    x: number,
    z: number,
    radius: number,
    solid: boolean,
    gapScale = 1
  ): boolean => {
    const maxCoord = ARENA_HALF_SIZE - radius - 0.85;
    if (Math.abs(x) > maxCoord || Math.abs(z) > maxCoord) return false;

    // Must not overlap its own 180° point-symmetric twin (-x, -z)
    const mirrorGap = (solid ? 1.45 : 0.95) * gapScale;
    if (Math.hypot(2 * x, 2 * z) < 2 * radius + mirrorGap) return false;

    // Strict spawn exclusion around BOTH Light & Dark starting areas (never relaxed!)
    for (const [sx, sz] of SPAWN_CENTERS) {
      if (Math.hypot(x - sx, z - sz) < ARENA_SPAWN_SAFE_RADIUS + radius) return false;
      if (Math.hypot(-x - sx, -z - sz) < ARENA_SPAWN_SAFE_RADIUS + radius) return false;
    }

    // Clearance from all already-placed obstacles (both (x,z) and its twin (-x,-z))
    for (const other of placed) {
      const gap = (solid && other.solid ? 1.4 : 0.7) * gapScale;
      const minDist = radius + other.radius + gap;
      if (Math.hypot(x - other.x, z - other.z) < minDist) return false;
      if (Math.hypot(-x - other.x, -z - other.z) < minDist) return false;
    }

    return true;
  };

  const placeSymmetricPair = (
    radius: number,
    solid: boolean,
    fallback: [number, number],
    maxXRatio = 1,
    maxZRatio = 1
  ): [[number, number], [number, number]] => {
    const limitX = (ARENA_HALF_SIZE - radius - 0.88) * maxXRatio;
    const limitZ = (ARENA_HALF_SIZE - radius - 0.88) * maxZRatio;

    // Pass 1: generous spacing; Pass 2: tighter spacing (still strictly spawn-safe & non-overlapping)
    for (const gapScale of [1.0, 0.55, 0.25]) {
      for (let attempt = 0; attempt < 260; attempt++) {
        const x = (rand() * 2 - 1) * limitX;
        const z = (rand() * 2 - 1) * limitZ;
        if (isPointSafe(x, z, radius, solid, gapScale)) {
          const rx = Math.round(x * 100) / 100;
          const rz = Math.round(z * 100) / 100;
          placed.push({ x: rx, z: rz, radius, solid });
          placed.push({ x: -rx, z: -rz, radius, solid });
          return [
            [rx, rz],
            [-rx, -rz],
          ];
        }
      }
    }

    // Guaranteed spawn-safe fallback
    const flipZ = rand() > 0.5 ? 1 : -1;
    const fx = fallback[0];
    const fz = fallback[1] * flipZ;
    placed.push({ x: fx, z: fz, radius, solid });
    placed.push({ x: -fx, z: -fz, radius, solid });
    return [
      [fx, fz],
      [-fx, -fz],
    ];
  };

  // Place largest obstacles first (Water -> Lava -> Spikes -> Barriers -> Crystals)
  // so random rejection sampling succeeds cleanly without crowding.
  let traps: ArenaTrapState[] = [];
  let crystals: DestructibleCrystalState[] = [];

  let waterPair: [[number, number], [number, number]] | null = null;
  let lavaPair: [[number, number], [number, number]] | null = null;
  let spikePair: [[number, number], [number, number]] | null = null;

  if (arenaMode === 'enhanced') {
    waterPair = placeSymmetricPair(1.65, false, [-4.8, -5.8]);
    lavaPair = placeSymmetricPair(1.25, false, [0, -2.6], 0.85, 0.9);
    spikePair = placeSymmetricPair(1.15, false, [-2.2, 4.8], 0.9, 0.95);
  }

  const makeBarrierPair = (
    idA: number,
    idB: number,
    radius: number,
    period: number,
    offset: number,
    fallback: [number, number]
  ): [PhasingBarrierState, PhasingBarrierState] => {
    const [[ax, az], [bx, bz]] = placeSymmetricPair(radius, true, fallback);
    const wave = (Math.sin((offset / period) * Math.PI * 2) + 1) * 0.5;
    const state: BarrierPhase = wave > 0.62 ? 'solid' : wave > 0.28 ? 'phasing' : 'sunken';
    return [
      { id: idA, x: ax, z: az, radius, cycleOffset: offset, cyclePeriod: period, phaseValue: wave, state },
      { id: idB, x: bx, z: bz, radius, cycleOffset: offset, cyclePeriod: period, phaseValue: wave, state },
    ];
  };

  // 6 Phasing Monolith Barriers (3 randomized symmetric pairs with varied timing)
  const p1 = 8.8 + rand() * 1.8;
  const p2 = 8.8 + rand() * 1.8;
  const p3 = 9.4 + rand() * 2.0;
  const off1 = rand() * p1;
  const off2 = (off1 + p2 * 0.5) % p2;
  const off3 = rand() * p3;

  const barriers: PhasingBarrierState[] = [
    ...makeBarrierPair(1, 2, 0.85, p1, off1, [-2.5, -3.5]),
    ...makeBarrierPair(3, 4, 0.85, p2, off2, [-2.5, 3.5]),
    ...makeBarrierPair(5, 6, 0.8, p3, off3, [0, -6.2]),
  ];

  if (arenaMode === 'enhanced' && waterPair && lavaPair && spikePair) {
    const [crysA, crysB] = placeSymmetricPair(0.65, true, [-1.6, 0.2], 0.85, 0.9);
    const [crysC, crysD] = placeSymmetricPair(0.65, true, [-5.2, 5.2]);

    const lavaPeriod = 6.8 + rand() * 1.0;
    const lavaT0 = rand() * (lavaPeriod * 0.24);
    const lavaT1 = lavaT0 + lavaPeriod * 0.26;
    const spikePeriod = 6.0 + rand() * 1.0;
    const spikeT0 = rand() * (spikePeriod * 0.24);
    const spikeT1 = spikeT0 + spikePeriod * 0.26;

    traps = [
      { id: 1, kind: 'lava', x: lavaPair[0][0], z: lavaPair[0][1], radius: 1.25, timer: lavaT0, period: lavaPeriod, state: 'idle' },
      { id: 2, kind: 'lava', x: lavaPair[1][0], z: lavaPair[1][1], radius: 1.25, timer: lavaT1, period: lavaPeriod, state: 'idle' },
      { id: 3, kind: 'spikes', x: spikePair[0][0], z: spikePair[0][1], radius: 1.15, timer: spikeT0, period: spikePeriod, state: 'idle' },
      { id: 4, kind: 'spikes', x: spikePair[1][0], z: spikePair[1][1], radius: 1.15, timer: spikeT1, period: spikePeriod, state: 'idle' },
      { id: 5, kind: 'water', x: waterPair[0][0], z: waterPair[0][1], radius: 1.65, timer: 0, period: 1, state: 'active' },
      { id: 6, kind: 'water', x: waterPair[1][0], z: waterPair[1][1], radius: 1.65, timer: 0, period: 1, state: 'active' },
    ];

    crystals = [
      { id: 1, x: crysA[0], z: crysA[1], radius: 0.65, hp: 12, maxHp: 12, destroyed: false },
      { id: 2, x: crysB[0], z: crysB[1], radius: 0.65, hp: 12, maxHp: 12, destroyed: false },
      { id: 3, x: crysC[0], z: crysC[1], radius: 0.65, hp: 12, maxHp: 12, destroyed: false },
      { id: 4, x: crysD[0], z: crysD[1], radius: 0.65, hp: 12, maxHp: 12, destroyed: false },
    ];
  }

  return { barriers, traps, crystals };
}

export function createCombatState(
  setup: CombatSetup,
  arenaMode: ArenaMode,
  layoutSeed?: number,
  suddenDeathEnabled = true,
  aimMode: AimMode = 'free'
): CombatState {
  const { barriers, traps, crystals } = generateArenaObstacles(arenaMode, layoutSeed);
  return {
    setup,
    arenaMode,
    aimMode,
    elapsed: 0,
    suddenDeathEnabled,
    suddenDeathProgress: 0,
    suddenDeathSafeHalfSize: ARENA_HALF_SIZE,
    suddenDeathAnnounced: false,
    hitstopTimer: 0,
    shakeIntensity: 0,
    paused: false,
    finished: false,
    outcome: null,

    attacker: createFighter('attacker', setup),
    defender: createFighter('defender', setup),
    projectiles: [],
    aoeRings: [],
    meleeSlashes: [],
    barriers,
    traps,
    crystals,
    sparks: [],
    events: [],

    nextEntityId: 1,
    accumulator: 0,
  };
}

function spawnSparks(
  state: CombatState,
  x: number,
  z: number,
  color: string,
  count: number,
  speed = 4.5
): void {
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const spd = (0.35 + Math.random() * 0.65) * speed;
    state.sparks.push({
      x,
      y: 0.55 + Math.random() * 0.35,
      z,
      vx: Math.cos(angle) * spd,
      vy: 1.8 + Math.random() * 3.2,
      vz: Math.sin(angle) * spd,
      color,
      life: 0,
      maxLife: 0.28 + Math.random() * 0.28,
      size: 0.08 + Math.random() * 0.08,
    });
  }
}

function resolveCircleObstacle(
  f: FighterState,
  ox: number,
  oz: number,
  oradius: number
): void {
  const dx = f.x - ox;
  const dz = f.z - oz;
  const dist = Math.hypot(dx, dz);
  const minDist = f.radius + oradius;
  if (dist < minDist) {
    const nx = dist > 0.0001 ? dx / dist : 1;
    const nz = dist > 0.0001 ? dz / dist : 0;
    f.x = ox + nx * minDist;
    f.z = oz + nz * minDist;
  }
}

function applyDamage(
  state: CombatState,
  target: FighterState,
  amount: number,
  sparkColor: string,
  hitstopSec = 0.045
): void {
  if (target.invulnerableTimer > 0) {
    // Phoenix is invulnerable during Fiery Explosion!
    spawnSparks(state, target.x, target.z, '#fef08a', 6, 3.5);
    return;
  }
  target.hp = Math.max(0, Number((target.hp - amount).toFixed(2)));
  target.hitFlashTimer = 0.16;
  if (hitstopSec > 0) {
    state.hitstopTimer = Math.max(state.hitstopTimer, hitstopSec);
  }
  state.shakeIntensity = Math.min(1.0, state.shakeIntensity + Math.min(0.65, amount * 0.075));
  spawnSparks(state, target.x, target.z, sparkColor, 12, 5.2);
  state.events.push({
    type: 'hit',
    x: target.x,
    z: target.z,
    damage: amount,
    targetRole: target.role,
  });
}

function performAttack(
  state: CombatState,
  fighter: FighterState,
  opponent: FighterState,
  input: CombatControlInput
): void {
  if (fighter.cooldown > 0) return;

  // Determine firing direction (explicit aim > current facing), always strictly normalized
  let dirX = fighter.facingX;
  let dirZ = fighter.facingZ;
  if (input.aimX !== undefined && input.aimZ !== undefined) {
    const len = Math.hypot(input.aimX, input.aimZ);
    if (len > 0.05) {
      dirX = input.aimX / len;
      dirZ = input.aimZ / len;
    }
  }
  const dirLen = Math.hypot(dirX, dirZ);
  if (dirLen > 1e-6) {
    dirX /= dirLen;
    dirZ /= dirLen;
  } else {
    dirX = fighter.originalFaction === 'light' ? 1 : -1;
    dirZ = 0;
  }
  if (state.aimMode === 'eight_way') {
    const snapped = snapDirectionTo8Way(dirX, dirZ);
    dirX = snapped.x;
    dirZ = snapped.z;
  }
  fighter.facingX = dirX;
  fighter.facingZ = dirZ;

  fighter.cooldown = fighter.cooldownDuration;
  state.events.push({ type: 'fire', attackType: fighter.attackType, side: fighter.side });

  if (fighter.attackType === 'projectile') {
    fighter.attackAnimTimer = 0.2;
    fighter.attackLockTimer = fighter.canMoveWhileAttacking ? 0 : 0.14;
    const def = getUnitDef(fighter.effectiveUnitId);
    state.projectiles.push({
      id: state.nextEntityId++,
      ownerRole: fighter.role,
      ownerSide: fighter.side,
      x: fighter.x + dirX * 0.78,
      z: fighter.z + dirZ * 0.78,
      vx: dirX * fighter.shotSpeed,
      vz: dirZ * fighter.shotSpeed,
      radius:
        def.weaponName === 'Boulder' ||
        def.weaponName === 'Fiery Breath' ||
        def.weaponName === 'Quake Stone'
          ? 0.36
          : 0.25,
      damage: fighter.damage,
      color: fighter.projectileColor,
      life: 2.2,
      age: 0,
      weaponName: def.weaponName,
      visualKind: getProjectileVisualKind(fighter.effectiveUnitId),
    });
    return;
  }

  if (fighter.attackType === 'melee') {
    fighter.attackAnimTimer = 0.24;
    fighter.attackLockTimer = 0.18;
    const angle = Math.atan2(dirZ, dirX);
    state.meleeSlashes.push({
      id: state.nextEntityId++,
      ownerRole: fighter.role,
      kind: fighter.effectiveUnitId === 'goblin' ? 'club' : 'sword',
      x: fighter.x,
      z: fighter.z,
      angle,
      elapsed: 0,
      duration: 0.22,
      color: fighter.projectileColor,
    });

    // Symmetric 180-degree front semicircle hit check centered on facing direction (dirX, dirZ)
    const dx = opponent.x - fighter.x;
    const dz = opponent.z - fighter.z;
    const dist = Math.hypot(dx, dz);
    if (dist <= 2.15) {
      const dot = dist > 0.001 ? (dx * dirX + dz * dirZ) / dist : 1;
      if (dot >= 0 || dist < 1.15) {
        applyDamage(state, opponent, fighter.damage, fighter.projectileColor);
      }
    }

    // Melee also damages destructible crystals within the front semicircle
    for (const c of state.crystals) {
      if (c.destroyed) continue;
      const cdx = c.x - fighter.x;
      const cdz = c.z - fighter.z;
      const cdist = Math.hypot(cdx, cdz);
      if (cdist <= c.radius + 1.85) {
        const cdot = cdist > 0.001 ? (cdx * dirX + cdz * dirZ) / cdist : 1;
        if (cdot >= 0 || cdist < c.radius + 0.9) {
          damageCrystal(state, c, fighter.damage);
        }
      }
    }
    return;
  }

  if (fighter.attackType === 'aoe_phoenix') {
    const duration = PHOENIX_EXPLOSION_DURATION;
    fighter.attackAnimTimer = duration;
    fighter.attackLockTimer = duration;
    fighter.invulnerableTimer = duration; // Invulnerable during Fiery Explosion!
    spawnSparks(
      state,
      fighter.x,
      fighter.z,
      fighter.isShapeshifter ? '#f43f5e' : '#f97316',
      12,
      5.2
    );
    state.aoeRings.push({
      id: state.nextEntityId++,
      ownerRole: fighter.role,
      kind: 'phoenix',
      x: fighter.x,
      z: fighter.z,
      radius: 0.8,
      maxRadius: 3.65,
      elapsed: 0,
      duration,
      minDamage: fighter.minDamage,
      maxDamage: fighter.damage,
      tickTimer: 0.08,
      color: fighter.isShapeshifter ? '#e11d48' : '#ff6b1a',
    });
    return;
  }

  if (fighter.attackType === 'aoe_banshee') {
    const duration = 0.72;
    fighter.attackAnimTimer = duration;
    // Banshee is the ONLY unit that can move while attacking!
    fighter.attackLockTimer = 0;
    state.aoeRings.push({
      id: state.nextEntityId++,
      ownerRole: fighter.role,
      kind: 'banshee',
      x: fighter.x,
      z: fighter.z,
      radius: 0.8,
      maxRadius: 3.35,
      elapsed: 0,
      duration,
      minDamage: fighter.minDamage,
      maxDamage: fighter.damage,
      tickTimer: 0.08,
      color: '#f43f5e',
    });
  }
}

function damageCrystal(
  state: CombatState,
  crystal: DestructibleCrystalState,
  dmg: number
): void {
  if (crystal.destroyed) return;
  crystal.hp -= dmg;
  if (crystal.hp <= 0) {
    crystal.hp = 0;
    crystal.destroyed = true;
    spawnSparks(state, crystal.x, crystal.z, '#7dd3fc', 22, 6.8);
    state.shakeIntensity = Math.min(1, state.shakeIntensity + 0.35);
    state.events.push({ type: 'crystal_shatter', x: crystal.x, z: crystal.z });
  } else {
    spawnSparks(state, crystal.x, crystal.z, '#bae6fd', 8, 4.0);
    state.events.push({ type: 'crystal_crack', x: crystal.x, z: crystal.z });
  }
}

/**
 * Returns true if the given world coordinate (x, z) is currently covered by
 * the encroaching Arena Sudden Death lava ring.
 */
export function isInSuddenDeathLava(
  state: Pick<CombatState, 'suddenDeathEnabled' | 'suddenDeathProgress' | 'suddenDeathSafeHalfSize'>,
  x: number,
  z: number
): boolean {
  if (!state.suddenDeathEnabled || state.suddenDeathProgress <= 0) return false;
  if (state.suddenDeathSafeHalfSize <= 0.05) return true;
  return (
    Math.abs(x) > state.suddenDeathSafeHalfSize ||
    Math.abs(z) > state.suddenDeathSafeHalfSize
  );
}

function applySuddenDeathBurn(state: CombatState, target: FighterState, amount: number): void {
  target.hp = Math.max(0, Number((target.hp - amount).toFixed(2)));
  target.hitFlashTimer = Math.max(target.hitFlashTimer, 0.12);
  state.shakeIntensity = Math.min(1.0, Math.max(state.shakeIntensity, 0.05));
  spawnSparks(state, target.x, target.z, '#ff4500', 6, 3.4);
  state.events.push({
    type: 'hit',
    x: target.x,
    z: target.z,
    damage: amount,
    targetRole: target.role,
  });
}

function stepFixed(
  state: CombatState,
  attackerInput: CombatControlInput,
  defenderInput: CombatControlInput,
  dt: number
): void {
  if (state.finished || state.paused) return;

  if (state.hitstopTimer > 0) {
    state.hitstopTimer = Math.max(0, state.hitstopTimer - dt);
    return;
  }

  state.elapsed += dt;
  state.shakeIntensity = Math.max(0, state.shakeIntensity - dt * 3.2);

  // 0. Update Arena Sudden Death encroaching lava (starts at 30s, covers 100% by 60s)
  if (state.suddenDeathEnabled && state.elapsed >= SUDDEN_DEATH_START_SEC) {
    if (!state.suddenDeathAnnounced) {
      state.suddenDeathAnnounced = true;
      state.shakeIntensity = Math.min(1.0, Math.max(state.shakeIntensity, 0.45));
      state.events.push({ type: 'sudden_death_start' });
    }
    const rawProgress = (state.elapsed - SUDDEN_DEATH_START_SEC) / SUDDEN_DEATH_DURATION_SEC;
    state.suddenDeathProgress = Math.max(0, Math.min(1, rawProgress));
    state.suddenDeathSafeHalfSize = Math.max(0, ARENA_HALF_SIZE * (1 - state.suddenDeathProgress));
  } else {
    state.suddenDeathProgress = 0;
    state.suddenDeathSafeHalfSize = ARENA_HALF_SIZE;
  }

  // 1. Update Phasing Barriers (solid -> phasing -> sunken)
  for (const b of state.barriers) {
    const wave =
      0.5 + 0.5 * Math.sin(((state.elapsed + b.cycleOffset) / b.cyclePeriod) * Math.PI * 2);
    b.phaseValue = wave;
    if (wave >= 0.62) b.state = 'solid';
    else if (wave >= 0.28) b.state = 'phasing';
    else b.state = 'sunken';
  }

  // 2. Update Arena Traps
  for (const trap of state.traps) {
    if (trap.kind === 'water') {
      trap.state = 'active';
      continue;
    }
    const prevState = trap.state;
    trap.timer = (trap.timer + dt) % trap.period;
    const tNorm = trap.timer / trap.period;
    if (tNorm < 0.52) trap.state = 'idle';
    else if (tNorm < 0.74) trap.state = 'telegraph';
    else trap.state = 'active';

    if (prevState !== 'active' && trap.state === 'active') {
      state.events.push({ type: 'trap_trigger', kind: trap.kind, x: trap.x, z: trap.z });
      spawnSparks(
        state,
        trap.x,
        trap.z,
        trap.kind === 'lava' ? '#ff5500' : '#cbd5e1',
        trap.kind === 'lava' ? 14 : 8,
        4.2
      );
    }
  }

  // 3. Update Fighters
  const pairs: Array<[FighterState, FighterState, CombatControlInput]> = [
    [state.attacker, state.defender, attackerInput],
    [state.defender, state.attacker, defenderInput],
  ];

  for (const [f, opp, inp] of pairs) {
    const prevCd = f.cooldown;
    f.cooldown = Math.max(0, f.cooldown - dt);
    if (prevCd > 0 && f.cooldown === 0) {
      state.events.push({ type: 'attack_ready', side: f.side, role: f.role });
    }

    f.attackAnimTimer = Math.max(0, f.attackAnimTimer - dt);
    f.attackLockTimer = Math.max(0, f.attackLockTimer - dt);
    f.invulnerableTimer = Math.max(0, f.invulnerableTimer - dt);
    f.hitFlashTimer = Math.max(0, f.hitFlashTimer - dt);
    f.trapDamageCooldown = Math.max(0, f.trapDamageCooldown - dt);

    // Check slowing surfaces (only affects ground units!)
    let slow = 1.0;
    if (!f.isFlying) {
      for (const b of state.barriers) {
        if (b.state === 'phasing' && Math.hypot(f.x - b.x, f.z - b.z) < b.radius + f.radius) {
          slow = Math.min(slow, 0.55);
        }
      }
      for (const trap of state.traps) {
        if (trap.kind === 'water' && Math.hypot(f.x - trap.x, f.z - trap.z) < trap.radius) {
          slow = Math.min(slow, 0.55);
        }
      }
    }
    f.slowedFactor = slow;

    // Movement
    let mx = inp.moveX;
    let mz = inp.moveZ;
    const mLen = Math.hypot(mx, mz);
    if (mLen > 1) {
      mx /= mLen;
      mz /= mLen;
    }

    if (mLen > 0.08) {
      const fx = inp.moveX / mLen;
      const fz = inp.moveZ / mLen;
      if (state.aimMode === 'eight_way') {
        const snapped = snapDirectionTo8Way(fx, fz);
        f.facingX = snapped.x;
        f.facingZ = snapped.z;
      } else {
        f.facingX = fx;
        f.facingZ = fz;
      }
    }
    if (inp.aimX !== undefined && inp.aimZ !== undefined) {
      const aLen = Math.hypot(inp.aimX, inp.aimZ);
      if (aLen > 0.1) {
        if (state.aimMode === 'eight_way') {
          const snapped = snapDirectionTo8Way(inp.aimX, inp.aimZ);
          f.facingX = snapped.x;
          f.facingZ = snapped.z;
        } else {
          f.facingX = inp.aimX / aLen;
          f.facingZ = inp.aimZ / aLen;
        }
      }
    }

    if (f.attackLockTimer <= 0) {
      const effSpeed = f.speed * slow;
      f.vx = mx * effSpeed;
      f.vz = mz * effSpeed;
      f.x += f.vx * dt;
      f.z += f.vz * dt;
    } else {
      f.vx = 0;
      f.vz = 0;
    }

    // Clamp to Arena walls
    const bound = ARENA_HALF_SIZE - f.radius;
    f.x = Math.max(-bound, Math.min(bound, f.x));
    f.z = Math.max(-bound, Math.min(bound, f.z));

    // Collide with Solid Phasing Barriers (tall monoliths block ground & flyers!)
    for (const b of state.barriers) {
      if (b.state === 'solid') {
        resolveCircleObstacle(f, b.x, b.z, b.radius);
      }
    }

    // Collide with intact Destructible Crystals
    for (const c of state.crystals) {
      if (!c.destroyed) {
        resolveCircleObstacle(f, c.x, c.z, c.radius);
      }
    }

    // Check Hazard Traps:
    // - Volcanic Lava geysers erupt high into the air -> damage BOTH ground AND flying units!
    // - Spike plates stay low to the ground -> damage GROUND units only (flyers ignore them).
    if (f.trapDamageCooldown <= 0) {
      for (const trap of state.traps) {
        if (trap.state !== 'active') continue;
        if (trap.kind !== 'lava' && trap.kind !== 'spikes') continue;
        if (trap.kind === 'spikes' && f.isFlying) continue;
        if (Math.hypot(f.x - trap.x, f.z - trap.z) < trap.radius + f.radius * 0.45) {
          const trapDmg = trap.kind === 'lava' ? 2.2 : 2.5;
          applyDamage(state, f, trapDmg, trap.kind === 'lava' ? '#ff6b00' : '#e2e8f0');
          f.trapDamageCooldown = 0.65;
          break;
        }
      }
    }

    // Check Arena Sudden Death Lava (affects ALL units — ground & flying — at -1 HP/sec)
    if (isInSuddenDeathLava(state, f.x, f.z)) {
      f.suddenDeathBurnAccum += dt;
      const tickDamage = SUDDEN_DEATH_DPS * SUDDEN_DEATH_TICK_INTERVAL;
      while (f.suddenDeathBurnAccum >= SUDDEN_DEATH_TICK_INTERVAL - 1e-6) {
        f.suddenDeathBurnAccum -= SUDDEN_DEATH_TICK_INTERVAL;
        applySuddenDeathBurn(state, f, tickDamage);
      }
    } else {
      f.suddenDeathBurnAccum = Math.max(0, f.suddenDeathBurnAccum - dt * 0.5);
    }

    // Trigger attack
    if (inp.fire) {
      performAttack(state, f, opp, inp);
    }
  }

  // Fighter-fighter soft separation followed by final obstacle + wall clamping
  {
    const dx = state.defender.x - state.attacker.x;
    const dz = state.defender.z - state.attacker.z;
    const dist = Math.hypot(dx, dz);
    const minDist = state.attacker.radius + state.defender.radius;
    if (dist < minDist) {
      const nx = dist > 0.001 ? dx / dist : 1;
      const nz = dist > 0.001 ? dz / dist : 0;
      const push = (minDist - dist) * 0.5;
      state.attacker.x -= nx * push;
      state.attacker.z -= nz * push;
      state.defender.x += nx * push;
      state.defender.z += nz * push;
    }

    for (const f of [state.attacker, state.defender]) {
      for (const b of state.barriers) {
        if (b.state === 'solid') {
          resolveCircleObstacle(f, b.x, b.z, b.radius);
        }
      }
      for (const c of state.crystals) {
        if (!c.destroyed) {
          resolveCircleObstacle(f, c.x, c.z, c.radius);
        }
      }
      const bound = ARENA_HALF_SIZE - f.radius;
      f.x = Math.max(-bound, Math.min(bound, f.x));
      f.z = Math.max(-bound, Math.min(bound, f.z));
    }
  }

  // 4. Update Projectiles
  for (let i = state.projectiles.length - 1; i >= 0; i--) {
    const p = state.projectiles[i];
    p.x += p.vx * dt;
    p.z += p.vz * dt;
    p.life -= dt;
    p.age += dt;

    let remove =
      p.life <= 0 ||
      Math.abs(p.x) > ARENA_HALF_SIZE ||
      Math.abs(p.z) > ARENA_HALF_SIZE;

    // Solid barriers block shots (phasing & sunken let shots pass!)
    if (!remove) {
      for (const b of state.barriers) {
        if (b.state === 'solid' && Math.hypot(p.x - b.x, p.z - b.z) < b.radius + p.radius) {
          spawnSparks(state, p.x, p.z, p.color, 7, 3.8);
          remove = true;
          break;
        }
      }
    }

    // Destructible crystals absorb shots and crack/shatter
    if (!remove) {
      for (const c of state.crystals) {
        if (!c.destroyed && Math.hypot(p.x - c.x, p.z - c.z) < c.radius + p.radius) {
          damageCrystal(state, c, p.damage);
          remove = true;
          break;
        }
      }
    }

    // Fighter collision
    if (!remove) {
      const target = p.ownerRole === 'attacker' ? state.defender : state.attacker;
      if (Math.hypot(p.x - target.x, p.z - target.z) < target.radius + p.radius) {
        applyDamage(state, target, p.damage, p.color);
        remove = true;
      }
    }

    if (remove) {
      state.projectiles.splice(i, 1);
    }
  }

  // 5. Update AoE Rings (Phoenix Fiery Explosion & Banshee Scream)
  for (let i = state.aoeRings.length - 1; i >= 0; i--) {
    const ring = state.aoeRings[i];
    ring.elapsed += dt;
    ring.tickTimer -= dt;

    const owner = ring.ownerRole === 'attacker' ? state.attacker : state.defender;
    const target = ring.ownerRole === 'attacker' ? state.defender : state.attacker;

    // Banshee ring follows Banshee as she moves!
    if (ring.kind === 'banshee') {
      ring.x = owner.x;
      ring.z = owner.z;
    }

    const progress = Math.min(1, ring.elapsed / ring.duration);
    ring.radius = 0.8 + (ring.maxRadius - 0.8) * Math.sin(progress * Math.PI * 0.85);

    if (ring.tickTimer <= 0) {
      ring.tickTimer += 0.18;
      const dist = Math.hypot(target.x - ring.x, target.z - ring.z);
      if (dist <= ring.radius + target.radius) {
        // Closer to center deals more damage (scaled smoothly between minDamage and maxDamage across 4 ticks)
        const proximity = Math.max(0, 1 - dist / (ring.maxRadius + 0.5));
        const tickDmg = Number(
          ((ring.minDamage + (ring.maxDamage - ring.minDamage) * proximity) * 0.25).toFixed(2)
        );
        applyDamage(state, target, Math.max(0.5, tickDmg), ring.color, 0.014);
      }

      // AoE can also chip nearby crystals
      for (const c of state.crystals) {
        if (!c.destroyed && Math.hypot(c.x - ring.x, c.z - ring.z) <= ring.radius + c.radius) {
          damageCrystal(state, c, 2.5);
        }
      }
    }

    if (ring.elapsed >= ring.duration) {
      state.aoeRings.splice(i, 1);
    }
  }

  // 6. Update Melee Slashes
  for (let i = state.meleeSlashes.length - 1; i >= 0; i--) {
    state.meleeSlashes[i].elapsed += dt;
    if (state.meleeSlashes[i].elapsed >= state.meleeSlashes[i].duration) {
      state.meleeSlashes.splice(i, 1);
    }
  }

  // 7. Update Sparks
  for (let i = state.sparks.length - 1; i >= 0; i--) {
    const s = state.sparks[i];
    s.life += dt;
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.z += s.vz * dt;
    s.vy -= 9.5 * dt;
    if (s.y < 0.05) {
      s.y = 0.05;
      s.vy *= -0.3;
    }
    if (s.life >= s.maxLife) {
      state.sparks.splice(i, 1);
    }
  }

  // 8. Check KO & Double-KO
  const attDead = state.attacker.hp <= 0;
  const defDead = state.defender.hp <= 0;
  if (attDead || defDead) {
    const winner: CombatOutcome['winner'] =
      attDead && defDead ? 'double_ko' : defDead ? 'attacker' : 'defender';
    const outcome: CombatOutcome = {
      winner,
      attackerRemainingHp: attDead ? 0 : Math.max(0.1, Number(state.attacker.hp.toFixed(1))),
      defenderRemainingHp: defDead ? 0 : Math.max(0.1, Number(state.defender.hp.toFixed(1))),
      durationSec: Number(state.elapsed.toFixed(1)),
    };
    state.finished = true;
    state.outcome = outcome;
    state.events.push({ type: 'ko', outcome });
  }
}

/**
 * Advances combat simulation using fixed timestep with dt clamp for frame-rate independence.
 */
export function stepCombatSimulation(
  state: CombatState,
  attackerInput: CombatControlInput,
  defenderInput: CombatControlInput,
  rawDt: number
): CombatEvent[] {
  const clampedDt = Number.isFinite(rawDt) ? Math.min(Math.max(0, rawDt), 0.05) : 0;
  state.accumulator += clampedDt;

  let steps = 0;
  while (state.accumulator >= FIXED_DT && steps < 4) {
    stepFixed(state, attackerInput, defenderInput, FIXED_DT);
    state.accumulator -= FIXED_DT;
    steps++;
  }

  if (state.events.length === 0) return [];
  const emitted = state.events.splice(0, state.events.length);
  return emitted;
}
