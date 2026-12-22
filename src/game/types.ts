export type Faction = 'light' | 'dark';
export type Side = Faction | 'elemental';
export type TurnBannerSource = 'new_game' | 'move' | 'spell' | 'combat';

export type GamePhase =
  | 'menu'
  | 'board'
  | 'spell_target'
  | 'transition'
  | 'combat'
  | 'gameover';

export type GameMode = '1p_light' | '1p_dark' | '2p_local' | 'ai_vs_ai';
export type ArenaMode = 'enhanced' | 'classic';
export type AimMode = 'free' | 'eight_way';
export type Difficulty = 'easy' | 'medium' | 'hard';
export type GraphicsQuality = 'high' | 'performance';
export type RenderMode = '3d' | '2d';
export type TwoDArtStyle = 'figures' | 'noble';
export type CameraPreset = 'light' | 'dark' | 'top';

export type TileType = 'light' | 'dark' | 'shifting';
export type MoveType = 'ground' | 'fly' | 'teleport';
export type AttackType = 'projectile' | 'melee' | 'aoe_phoenix' | 'aoe_banshee';

export type UnitTypeId =
  // Light
  | 'wizard'
  | 'djinni'
  | 'phoenix'
  | 'unicorn'
  | 'golem'
  | 'valkyrie'
  | 'archer'
  | 'knight'
  // Dark
  | 'sorceress'
  | 'dragon'
  | 'shapeshifter'
  | 'basilisk'
  | 'troll'
  | 'banshee'
  | 'manticore'
  | 'goblin'
  // Elementals
  | 'elem_air'
  | 'elem_water'
  | 'elem_earth'
  | 'elem_fire';

export type ElementalTypeId = 'elem_air' | 'elem_water' | 'elem_earth' | 'elem_fire';

export type SpellId =
  | 'teleport'
  | 'heal'
  | 'shift_time'
  | 'exchange'
  | 'summon_elemental'
  | 'revive'
  | 'imprison';

export interface Coord {
  col: number; // 0..8 (A..I)
  row: number; // 0..8 (1..9)
}

export interface UnitDefinition {
  id: UnitTypeId;
  name: string;
  side: Side;
  moveType: MoveType;
  moveRange: number;
  speedFactor: number; // 1.0 normal, 0.75 slow (Golem, Troll, Earth)
  baseHp: number;
  maxHp: number; // baseHp + 7 for faction units, baseHp for elementals
  weaponName: string;
  attackType: AttackType;
  damage: number;
  minDamage?: number; // for AoE ticks (Phoenix 2-10, Banshee 1-8)
  shotSpeedPercent: number; // 50..100 (0 for melee/AoE)
  fireRate: number; // attacks per second
  isCaster?: boolean;
  isShapeshifter?: boolean;
  canMoveWhileAttacking?: boolean; // Banshee
  invulnerableWhileAttacking?: boolean; // Phoenix
  projectileColor: string;
  accentColor: string;
  description: string;
}

export interface BoardTileData {
  col: number;
  row: number;
  label: string; // e.g. "A5"
  type: TileType;
  isPowerPoint: boolean;
  homePowerPointOf?: Faction;
}

export interface BoardPiece {
  id: string;
  unitId: UnitTypeId;
  faction: Faction;
  col: number;
  row: number;
  wounds: number; // accumulated damage >= 0
  imprisoned: boolean;
  alive: boolean;
}

export interface ReachableTile {
  col: number;
  row: number;
  path: Coord[];
  isAttack: boolean;
}

export interface PieceMoveAnimation {
  pieceId: string;
  path: Coord[];
  isTeleport: boolean;
  startedAt: number;
  durationMs: number;
}

export interface CombatTransitionState {
  startedAt: number;
  approachDurationMs: number;
  ascendDurationMs: number;
  clashHoldMs: number;
  totalDurationMs: number;
  attackerStartCoord: Coord | null;
}

export interface BoardMoveRecord {
  faction: Faction;
  pieceId: string;
  from: Coord;
  to: Coord;
}

export interface SpellDefinition {
  id: SpellId;
  name: string;
  shortDesc: string;
  detail: string;
  steps: number; // 0 = immediate, 1 = 1 target, 2 = 2 targets
}

export interface SpellTargetState {
  spellId: SpellId;
  casterFaction: Faction;
  step: 1 | 2;
  firstPieceId?: string;
  revivePieceId?: string;
}

export interface CombatParticipant {
  pieceId: string; // 'elemental_temp' for summoned elemental
  unitId: UnitTypeId;
  side: Side;
  originalFaction: Faction; // faction controlling this combatant (even if elemental)
  copiedUnitId?: UnitTypeId; // Shapeshifter copies opponent
  startHp: number;
  maxHp: number;
  colorBonus: number;
  isElemental: boolean;
}

export interface CombatSetup {
  tile: Coord;
  tileLabel: string;
  tileLuminance: number; // 0..5
  attacker: CombatParticipant;
  defender: CombatParticipant;
  initiatedBySpell?: SpellId;
}

export interface CombatOutcome {
  winner: 'attacker' | 'defender' | 'double_ko';
  attackerRemainingHp: number;
  defenderRemainingHp: number;
  durationSec: number;
}

export type VictoryReason =
  | 'power_points'
  | 'annihilation'
  | 'last_imprisoned'
  | 'double_ko_tie'
  | 'stalemate';

export interface VictoryState {
  winner: Faction | 'tie';
  reason: VictoryReason;
  message: string;
}

export interface GameLogEntry {
  id: number;
  cycleTurn: number;
  text: string;
  tone: 'light' | 'dark' | 'neutral' | 'combat' | 'spell';
}

export interface MatchStats {
  cycleTurns: number;
  totalMoves: number;
  battlesFought: number;
  lightBattlesWon: number;
  darkBattlesWon: number;
  lightSpellsCast: number;
  darkSpellsCast: number;
}

export const BOARD_SIZE = 9;
export const COL_LABELS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I'] as const;
export const LUMINANCE_MAX = 5;
export const STALEMATE_CYCLE_LIMIT = 12;

/**
 * Symmetric color bonus per luminance level (0 = Full Light .. 5 = Full Dark).
 * Matches Archon's +0 to +7 HP scaling with .5 precision.
 */
export const LIGHT_BONUS_BY_LUMINANCE = [7, 5.5, 4, 3, 1.5, 0] as const;
export const DARK_BONUS_BY_LUMINANCE = [0, 1.5, 3, 4, 5.5, 7] as const;
