import {
  BOARD_SIZE,
  BoardPiece,
  BoardTileData,
  COL_LABELS,
  Coord,
  DARK_BONUS_BY_LUMINANCE,
  Faction,
  LIGHT_BONUS_BY_LUMINANCE,
  LUMINANCE_MAX,
  ReachableTile,
  Side,
  STALEMATE_CYCLE_LIMIT,
  TileType,
  VictoryState,
} from './types';
import { getUnitDef } from './units';

/**
 * Symmetric 9x9 Archon board pattern (rows 1..9, cols A..I; index 0 = Row 1, index 8 = Row 9).
 * L = permanent light, D = permanent dark, S = shifting.
 * Horizontally color-mirrored (L <-> D, S <-> S) and vertically mirrored.
 * Power Points: A5 (L), I5 (D), E1 (S), E5 (S), E9 (S).
 */
const BOARD_LAYOUT_CODES: readonly string[] = [
  'DLDSSSLDL', // Row 1 (index 0) — E1 is Shifting PP
  'LDSLSDSLD', // Row 2 (index 1)
  'DSLDSLDSL', // Row 3 (index 2)
  'SLDLSDLDS', // Row 4 (index 3)
  'LSSSSSSSD', // Row 5 (index 4) — A5 (L PP), E5 (S PP), I5 (D PP)
  'SLDLSDLDS', // Row 6 (index 5)
  'DSLDSLDSL', // Row 7 (index 6)
  'LDSLSDSLD', // Row 8 (index 7)
  'DLDSSSLDL', // Row 9 (index 8) — E9 is Shifting PP
];

export const POWER_POINTS: readonly Coord[] = [
  { col: 0, row: 4 }, // A5 (Light Home PP)
  { col: 4, row: 0 }, // E1 (Shifting PP)
  { col: 4, row: 4 }, // E5 (Shifting PP)
  { col: 4, row: 8 }, // E9 (Shifting PP)
  { col: 8, row: 4 }, // I5 (Dark Home PP)
];

export function coordToLabel(col: number, row: number): string {
  return `${COL_LABELS[col]}${row + 1}`;
}

export function isSameCoord(a: Coord, b: Coord): boolean {
  return a.col === b.col && a.row === b.row;
}

export function isValidCoord(col: number, row: number): boolean {
  return col >= 0 && col < BOARD_SIZE && row >= 0 && row < BOARD_SIZE;
}

export function isPowerPoint(col: number, row: number): boolean {
  return POWER_POINTS.some((pp) => pp.col === col && pp.row === row);
}

export function createBoardMatrix(): BoardTileData[][] {
  const matrix: BoardTileData[][] = [];
  for (let row = 0; row < BOARD_SIZE; row++) {
    const rowArr: BoardTileData[] = [];
    const codeRow = BOARD_LAYOUT_CODES[row];
    for (let col = 0; col < BOARD_SIZE; col++) {
      const ch = codeRow[col];
      const type: TileType = ch === 'L' ? 'light' : ch === 'D' ? 'dark' : 'shifting';
      const pp = isPowerPoint(col, row);
      let homePowerPointOf: Faction | undefined;
      if (col === 0 && row === 4) homePowerPointOf = 'light';
      if (col === 8 && row === 4) homePowerPointOf = 'dark';

      rowArr.push({
        col,
        row,
        label: coordToLabel(col, row),
        type,
        isPowerPoint: pp,
        homePowerPointOf,
      });
    }
    matrix.push(rowArr);
  }
  return matrix;
}

export const BOARD_MATRIX: BoardTileData[][] = createBoardMatrix();

export function getTile(col: number, row: number): BoardTileData {
  return BOARD_MATRIX[row][col];
}

export function getTileLuminance(tile: BoardTileData, luminancePhase: number): number {
  if (tile.type === 'light') return 0;
  if (tile.type === 'dark') return LUMINANCE_MAX;
  return luminancePhase;
}

export function getColorBonus(
  side: Side,
  tile: BoardTileData,
  luminancePhase: number,
  homePpDrain: Record<Faction, number>
): number {
  if (side === 'elemental') return 0;
  const lum = getTileLuminance(tile, luminancePhase);
  let bonus: number = side === 'light' ? LIGHT_BONUS_BY_LUMINANCE[lum] : DARK_BONUS_BY_LUMINANCE[lum];
  if (tile.homePowerPointOf === side) {
    bonus = Math.max(0, bonus - homePpDrain[side]);
  }
  return bonus;
}

export function getPieceCombatHp(
  piece: BoardPiece,
  tile: BoardTileData,
  luminancePhase: number,
  homePpDrain: Record<Faction, number>
): { startHp: number; maxHp: number; bonus: number } {
  const def = getUnitDef(piece.unitId);
  const bonus = getColorBonus(piece.faction, tile, luminancePhase, homePpDrain);
  const maxHp = def.baseHp + bonus;
  const startHp = Math.max(1, Number((maxHp - piece.wounds).toFixed(1)));
  return { startHp, maxHp, bonus };
}

export function getPieceAt(pieces: BoardPiece[], col: number, row: number): BoardPiece | undefined {
  return pieces.find((p) => p.alive && p.col === col && p.row === row);
}

export function getLivingPieces(pieces: BoardPiece[], faction?: Faction): BoardPiece[] {
  return pieces.filter((p) => p.alive && (!faction || p.faction === faction));
}

export function getPowerPointCounts(pieces: BoardPiece[]): Record<Faction, number> {
  let light = 0;
  let dark = 0;
  for (const pp of POWER_POINTS) {
    const occupant = getPieceAt(pieces, pp.col, pp.row);
    if (occupant?.faction === 'light') light++;
    if (occupant?.faction === 'dark') dark++;
  }
  return { light, dark };
}

const DIRECTIONS_4: readonly Coord[] = [
  { col: 0, row: -1 },
  { col: 1, row: 0 },
  { col: 0, row: 1 },
  { col: -1, row: 0 },
];

/**
 * Computes all legal destination tiles for a board piece.
 * - Ground: 4-directional orthogonal BFS up to moveRange (original Archon rule: no diagonals, cannot pass through pieces).
 * - Fly / Teleport: Chebyshev distance <= moveRange (8-directional), passes over any pieces.
 * - Imprisoned pieces cannot move.
 */
export function getReachableTiles(piece: BoardPiece, pieces: BoardPiece[]): ReachableTile[] {
  if (!piece.alive || piece.imprisoned) return [];

  const def = getUnitDef(piece.unitId);
  const occupiedMap = new Map<string, BoardPiece>();
  for (const p of pieces) {
    if (p.alive) {
      occupiedMap.set(`${p.col},${p.row}`, p);
    }
  }

  if (def.moveType === 'fly' || def.moveType === 'teleport') {
    const results: ReachableTile[] = [];
    for (let row = 0; row < BOARD_SIZE; row++) {
      for (let col = 0; col < BOARD_SIZE; col++) {
        if (col === piece.col && row === piece.row) continue;
        const dist = Math.max(Math.abs(col - piece.col), Math.abs(row - piece.row));
        if (dist > def.moveRange) continue;
        const occ = occupiedMap.get(`${col},${row}`);
        if (occ && occ.faction === piece.faction) continue;
        results.push({
          col,
          row,
          path: [
            { col: piece.col, row: piece.row },
            { col, row },
          ],
          isAttack: Boolean(occ && occ.faction !== piece.faction),
        });
      }
    }
    return results;
  }

  // Ground movement: 4-way orthogonal BFS with full path reconstruction (no diagonal steps)
  const visitedDist = new Map<string, number>();
  const parentMap = new Map<string, Coord | null>();
  const startKey = `${piece.col},${piece.row}`;
  visitedDist.set(startKey, 0);
  parentMap.set(startKey, null);

  const queue: Array<{ col: number; row: number; dist: number }> = [
    { col: piece.col, row: piece.row, dist: 0 },
  ];
  const results: ReachableTile[] = [];

  while (queue.length > 0) {
    const current = queue.shift()!;
    if (current.dist >= def.moveRange) continue;

    for (const d of DIRECTIONS_4) {
      const nc = current.col + d.col;
      const nr = current.row + d.row;
      if (!isValidCoord(nc, nr)) continue;

      const key = `${nc},${nr}`;
      const nextDist = current.dist + 1;
      const prevDist = visitedDist.get(key);
      if (prevDist !== undefined && prevDist <= nextDist) continue;

      const occ = occupiedMap.get(key);
      // Cannot enter own piece
      if (occ && occ.faction === piece.faction) continue;

      visitedDist.set(key, nextDist);
      parentMap.set(key, { col: current.col, row: current.row });

      // Build path
      const path: Coord[] = [];
      let trace: Coord | null = { col: nc, row: nr };
      while (trace) {
        path.unshift(trace);
        trace = parentMap.get(`${trace.col},${trace.row}`) ?? null;
      }

      const isAttack = Boolean(occ && occ.faction !== piece.faction);
      results.push({ col: nc, row: nr, path, isAttack });

      // Can only continue walking THROUGH empty tiles
      if (!occ) {
        queue.push({ col: nc, row: nr, dist: nextDist });
      }
    }
  }

  return results;
}

export interface LuminanceAdvanceResult {
  luminancePhase: number;
  luminanceDirection: 1 | -1;
  pendingPeakReverse: boolean;
  pieces: BoardPiece[];
  events: string[];
  peakTriggered: Faction | null;
}

/**
 * Advances the luminance cycle at the end of a full Cycle Turn (after Dark's turn).
 * Handles:
 * - Power Point +1 HP healing for all occupants
 * - Peak Reverse (from Shift Time cast while on a peak)
 * - Normal oscillation 0 -> 1 -> 2 -> 3 -> 4 -> 5 -> 4 -> ... -> 0
 * - Peak effects: frees imprisoned faction units & heals all living units of that faction +1 HP
 */
export function advanceLuminanceCycle(
  currentPhase: number,
  currentDirection: 1 | -1,
  pendingPeakReverse: boolean,
  pieces: BoardPiece[]
): LuminanceAdvanceResult {
  const events: string[] = [];
  let nextPhase = currentPhase;
  let nextDir = currentDirection;
  let nextPending = false;

  if (pendingPeakReverse) {
    if (currentPhase === 0) {
      nextPhase = LUMINANCE_MAX;
      nextDir = -1;
      events.push('Shift Time (Peak Reverse): Zyklus springt sofort auf Ganz Dunkel!');
    } else if (currentPhase === LUMINANCE_MAX) {
      nextPhase = 0;
      nextDir = 1;
      events.push('Shift Time (Peak Reverse): Zyklus springt sofort auf Ganz Hell!');
    } else {
      nextPhase = Math.max(0, Math.min(LUMINANCE_MAX, currentPhase + currentDirection));
    }
  } else {
    nextPhase = currentPhase + currentDirection;
    if (nextPhase >= LUMINANCE_MAX) {
      nextPhase = LUMINANCE_MAX;
      nextDir = -1;
    } else if (nextPhase <= 0) {
      nextPhase = 0;
      nextDir = 1;
    }
  }

  const peakTriggered: Faction | null =
    nextPhase === 0 ? 'light' : nextPhase === LUMINANCE_MAX ? 'dark' : null;

  let freedNames: string[] = [];

  const updatedPieces = pieces.map((p) => {
    if (!p.alive) return p;
    let wounds = p.wounds;
    let imprisoned = p.imprisoned;

    // Power Point +1 HP regeneration per cycle turn
    if (isPowerPoint(p.col, p.row) && wounds > 0) {
      wounds = Math.max(0, Number((wounds - 1).toFixed(1)));
    }

    // Peak effect for the corresponding faction
    if (peakTriggered && p.faction === peakTriggered) {
      if (wounds > 0) {
        wounds = Math.max(0, Number((wounds - 1).toFixed(1)));
      }
      if (imprisoned) {
        imprisoned = false;
        freedNames.push(getUnitDef(p.unitId).name);
      }
    }

    return { ...p, wounds, imprisoned };
  });

  if (peakTriggered === 'light') {
    events.push('Licht-Zenit erreicht! Alle Licht-Einheiten heilen +1 HP.');
  } else if (peakTriggered === 'dark') {
    events.push('Dunkelheits-Zenit erreicht! Alle Dunkelheits-Einheiten heilen +1 HP.');
  }
  if (freedNames.length > 0) {
    events.push(`Aus Imprison befreit: ${freedNames.join(', ')}!`);
  }

  return {
    luminancePhase: nextPhase,
    luminanceDirection: nextDir,
    pendingPeakReverse: nextPending,
    pieces: updatedPieces,
    events,
    peakTriggered,
  };
}

/**
 * Evaluates all Archon victory / tie / stalemate conditions.
 */
export function evaluateVictory(
  pieces: BoardPiece[],
  noCombatCycles: number,
  isVsAi: boolean
): VictoryState | null {
  const lightLiving = getLivingPieces(pieces, 'light');
  const darkLiving = getLivingPieces(pieces, 'dark');

  // Double-KO annihilation tie
  if (lightLiving.length === 0 && darkLiving.length === 0) {
    return {
      winner: 'tie',
      reason: 'double_ko_tie',
      message: 'Doppel-K.o. der letzten Figuren! Die Schlacht endet unentschieden.',
    };
  }

  // Annihilation
  if (darkLiving.length === 0) {
    return {
      winner: 'light',
      reason: 'annihilation',
      message: 'Das Licht hat alle Streitkräfte der Dunkelheit vernichtet!',
    };
  }
  if (lightLiving.length === 0) {
    return {
      winner: 'dark',
      reason: 'annihilation',
      message: 'Die Dunkelheit hat alle Streitkräfte des Lichts vernichtet!',
    };
  }

  // All 5 Power Points controlled
  const ppCounts = getPowerPointCounts(pieces);
  if (ppCounts.light === 5) {
    return {
      winner: 'light',
      reason: 'power_points',
      message: 'Das Licht kontrolliert alle 5 Power Points und siegt!',
    };
  }
  if (ppCounts.dark === 5) {
    return {
      winner: 'dark',
      reason: 'power_points',
      message: 'Die Dunkelheit kontrolliert alle 5 Power Points und siegt!',
    };
  }

  // Last enemy unit frozen via Imprison (no movable units left)
  if (darkLiving.every((p) => p.imprisoned)) {
    return {
      winner: 'light',
      reason: 'last_imprisoned',
      message: 'Die letzte Figur der Dunkelheit ist eingefroren — Sieg für das Licht!',
    };
  }
  if (lightLiving.every((p) => p.imprisoned)) {
    return {
      winner: 'dark',
      reason: 'last_imprisoned',
      message: 'Die letzte Figur des Lichts ist eingefroren — Sieg für die Dunkelheit!',
    };
  }

  // Stalemate vs AI: 12 cycle turns without combat while <= 2 pieces per side
  if (
    isVsAi &&
    noCombatCycles >= STALEMATE_CYCLE_LIMIT &&
    lightLiving.length <= 2 &&
    darkLiving.length <= 2
  ) {
    return {
      winner: 'tie',
      reason: 'stalemate',
      message: `Patt nach ${STALEMATE_CYCLE_LIMIT} Zyklen ohne Kampf bei höchstens 2 Figuren je Seite.`,
    };
  }

  return null;
}

export function getLuminanceLabel(phase: number): string {
  switch (phase) {
    case 0:
      return 'Ganz Hell (Zenit)';
    case 1:
      return 'Strahlend Hell';
    case 2:
      return 'Dämmernd Hell';
    case 3:
      return 'Dämmernd Dunkel';
    case 4:
      return 'Tief Dunkel';
    case 5:
    default:
      return 'Ganz Dunkel (Zenit)';
  }
}
