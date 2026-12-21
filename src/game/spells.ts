import {
  BOARD_SIZE,
  BoardPiece,
  Coord,
  ElementalTypeId,
  Faction,
  LUMINANCE_MAX,
  SpellDefinition,
  SpellId,
} from './types';
import { getPieceAt, isPowerPoint, isValidCoord } from './board';
import { ELEMENTAL_IDS, getOppositeFaction, getUnitDef } from './units';

export const SPELL_DEFINITIONS: Record<SpellId, SpellDefinition> = {
  teleport: {
    id: 'teleport',
    name: 'Teleport',
    shortDesc: 'Eigene Figur beliebig versetzen',
    detail:
      'Versetzt eine eigene (nicht eingesperrte) Figur auf ein beliebiges freies oder feindliches Feld (löst Kampf aus). Power Points sind weder als Start- noch als Zielfeld wählbar (frei oder besetzt).',
    steps: 2,
  },
  heal: {
    id: 'heal',
    name: 'Heal',
    shortDesc: 'Verwundete Figur voll heilen',
    detail: 'Heilt eine verwundete eigene Figur (nicht auf einem Power Point) vollständig.',
    steps: 1,
  },
  shift_time: {
    id: 'shift_time',
    name: 'Shift Time',
    shortDesc: 'Luminanz-Zyklus umkehren',
    detail:
      'Kehrt die Zyklus-Richtung um. An einem Zenit (Ganz Hell/Ganz Dunkel) springt der Zyklus beim nächsten Wechsel sofort ins entgegengesetzte Extrem (Peak Reverse).',
    steps: 0,
  },
  exchange: {
    id: 'exchange',
    name: 'Exchange',
    shortDesc: 'Zwei Figuren vertauschen',
    detail:
      'Tauscht die Positionen zweier beliebiger Figuren (beider Seiten möglich). Keine Figur darf eingesperrt sein oder auf einem Power Point stehen.',
    steps: 2,
  },
  summon_elemental: {
    id: 'summon_elemental',
    name: 'Summon Elemental',
    shortDesc: 'Elementar greift Gegner an',
    detail:
      'Beschwört ein zufälliges neutrales Elementar (nie 2x dasselbe nacheinander), das sofort einen Gegner (nicht auf Power Point) angreift.',
    steps: 1,
  },
  revive: {
    id: 'revive',
    name: 'Revive',
    shortDesc: 'Besiegte Figur wiederbeleben',
    detail:
      'Belebt eine besiegte eigene Figur mit voller Gesundheit auf einem freien Nachbarfeld des Magiers (kein Power Point).',
    steps: 2,
  },
  imprison: {
    id: 'imprison',
    name: 'Imprison',
    shortDesc: 'Gegner einfrieren',
    detail:
      'Friert eine gegnerische Figur ein (nicht auf Power Point, nicht während ihres Befreiungs-Zenits). Eingesperrte Magier können nicht zaubern.',
    steps: 1,
  },
};

export const ALL_SPELL_IDS: SpellId[] = [
  'teleport',
  'heal',
  'shift_time',
  'exchange',
  'summon_elemental',
  'revive',
  'imprison',
];

export function createInitialSpellsUsed(): Record<Faction, Record<SpellId, boolean>> {
  const empty = (): Record<SpellId, boolean> => ({
    teleport: false,
    heal: false,
    shift_time: false,
    exchange: false,
    summon_elemental: false,
    revive: false,
    imprison: false,
  });
  return {
    light: empty(),
    dark: empty(),
  };
}

export function getFactionCaster(pieces: BoardPiece[], faction: Faction): BoardPiece | undefined {
  const casterUnit = faction === 'light' ? 'wizard' : 'sorceress';
  return pieces.find((p) => p.alive && p.faction === faction && p.unitId === casterUnit);
}

export function canFactionCastAnySpell(
  pieces: BoardPiece[],
  faction: Faction,
  spellsUsed: Record<Faction, Record<SpellId, boolean>>
): boolean {
  const caster = getFactionCaster(pieces, faction);
  if (!caster || caster.imprisoned) return false;
  return ALL_SPELL_IDS.some((id) => !spellsUsed[faction][id]);
}

/**
 * Returns valid Revive spawn tiles (empty 8-adjacent tiles around caster, excluding Power Points).
 */
export function getReviveSpawnTiles(pieces: BoardPiece[], faction: Faction): Coord[] {
  const caster = getFactionCaster(pieces, faction);
  if (!caster) return [];
  const tiles: Coord[] = [];
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      if (dr === 0 && dc === 0) continue;
      const col = caster.col + dc;
      const row = caster.row + dr;
      if (!isValidCoord(col, row)) continue;
      if (isPowerPoint(col, row)) continue;
      if (getPieceAt(pieces, col, row)) continue;
      tiles.push({ col, row });
    }
  }
  return tiles;
}

export function getFallenPieces(pieces: BoardPiece[], faction: Faction): BoardPiece[] {
  return pieces.filter((p) => !p.alive && p.faction === faction);
}

/**
 * Checks whether a specific spell is currently castable (with at least 1 valid target).
 */
export function isSpellCastable(
  spellId: SpellId,
  faction: Faction,
  pieces: BoardPiece[],
  spellsUsed: Record<Faction, Record<SpellId, boolean>>,
  luminancePhase: number
): { ok: boolean; reason?: string } {
  const caster = getFactionCaster(pieces, faction);
  if (!caster) return { ok: false, reason: 'Magier besiegt' };
  if (caster.imprisoned) return { ok: false, reason: 'Magier eingesperrt' };
  if (spellsUsed[faction][spellId]) return { ok: false, reason: 'Bereits gewirkt' };

  const enemy = getOppositeFaction(faction);

  switch (spellId) {
    case 'teleport': {
      const movable = pieces.some(
        (p) => p.alive && p.faction === faction && !p.imprisoned && !isPowerPoint(p.col, p.row)
      );
      return movable
        ? { ok: true }
        : { ok: false, reason: 'Keine freie eigene Figur außerhalb von Power Points' };
    }
    case 'heal': {
      const targetable = pieces.some(
        (p) => p.alive && p.faction === faction && p.wounds > 0 && !isPowerPoint(p.col, p.row)
      );
      return targetable
        ? { ok: true }
        : { ok: false, reason: 'Keine verwundete Figur außerhalb von Power Points' };
    }
    case 'shift_time':
      return { ok: true };
    case 'exchange': {
      const eligible = pieces.filter((p) => p.alive && !p.imprisoned && !isPowerPoint(p.col, p.row));
      return eligible.length >= 2
        ? { ok: true }
        : { ok: false, reason: 'Weniger als 2 tauschbare Figuren' };
    }
    case 'summon_elemental': {
      const targets = pieces.filter(
        (p) => p.alive && p.faction === enemy && !isPowerPoint(p.col, p.row)
      );
      return targets.length > 0
        ? { ok: true }
        : { ok: false, reason: 'Kein Gegner außerhalb von Power Points' };
    }
    case 'revive': {
      const fallen = getFallenPieces(pieces, faction);
      if (fallen.length === 0) return { ok: false, reason: 'Keine besiegte eigene Figur' };
      const spawns = getReviveSpawnTiles(pieces, faction);
      if (spawns.length === 0) {
        return { ok: false, reason: 'Kein freies Nachbarfeld neben dem Magier' };
      }
      return { ok: true };
    }
    case 'imprison': {
      // Cannot imprison enemy while their freeing peak is active
      if (enemy === 'light' && luminancePhase === 0) {
        return { ok: false, reason: 'Licht-Zenit aktiv — Imprison unwirksam' };
      }
      if (enemy === 'dark' && luminancePhase === LUMINANCE_MAX) {
        return { ok: false, reason: 'Dunkelheits-Zenit aktiv — Imprison unwirksam' };
      }
      const targets = pieces.filter(
        (p) => p.alive && p.faction === enemy && !p.imprisoned && !isPowerPoint(p.col, p.row)
      );
      return targets.length > 0
        ? { ok: true }
        : { ok: false, reason: 'Kein einfrierbarer Gegner' };
    }
  }
}

/**
 * Returns all valid tile coordinates for the current step of a spell.
 */
export function getValidSpellTargets(
  spellId: SpellId,
  step: 1 | 2,
  faction: Faction,
  pieces: BoardPiece[],
  luminancePhase: number,
  firstPieceId?: string
): Coord[] {
  const enemy = getOppositeFaction(faction);

  if (spellId === 'teleport') {
    if (step === 1) {
      return pieces
        .filter(
          (p) => p.alive && p.faction === faction && !p.imprisoned && !isPowerPoint(p.col, p.row)
        )
        .map((p) => ({ col: p.col, row: p.row }));
    }
    // Step 2: any empty tile OR enemy tile — NEVER any Power Point (empty or occupied!)
    const source = pieces.find((p) => p.id === firstPieceId);
    const coords: Coord[] = [];
    for (let row = 0; row < BOARD_SIZE; row++) {
      for (let col = 0; col < BOARD_SIZE; col++) {
        if (isPowerPoint(col, row)) continue;
        if (source && source.col === col && source.row === row) continue;
        const occ = getPieceAt(pieces, col, row);
        if (!occ || occ.faction === enemy) {
          coords.push({ col, row });
        }
      }
    }
    return coords;
  }

  if (spellId === 'heal') {
    return pieces
      .filter(
        (p) => p.alive && p.faction === faction && p.wounds > 0 && !isPowerPoint(p.col, p.row)
      )
      .map((p) => ({ col: p.col, row: p.row }));
  }

  if (spellId === 'exchange') {
    return pieces
      .filter(
        (p) =>
          p.alive &&
          !p.imprisoned &&
          !isPowerPoint(p.col, p.row) &&
          (step === 1 || p.id !== firstPieceId)
      )
      .map((p) => ({ col: p.col, row: p.row }));
  }

  if (spellId === 'summon_elemental') {
    return pieces
      .filter((p) => p.alive && p.faction === enemy && !isPowerPoint(p.col, p.row))
      .map((p) => ({ col: p.col, row: p.row }));
  }

  if (spellId === 'revive') {
    if (step === 2) {
      return getReviveSpawnTiles(pieces, faction);
    }
    return [];
  }

  if (spellId === 'imprison') {
    if (enemy === 'light' && luminancePhase === 0) return [];
    if (enemy === 'dark' && luminancePhase === LUMINANCE_MAX) return [];
    return pieces
      .filter(
        (p) => p.alive && p.faction === enemy && !p.imprisoned && !isPowerPoint(p.col, p.row)
      )
      .map((p) => ({ col: p.col, row: p.row }));
  }

  return [];
}

/**
 * Picks a random elemental excluding the previously summoned elemental.
 */
export function pickRandomElemental(lastElemental: ElementalTypeId | null): ElementalTypeId {
  const pool = lastElemental
    ? ELEMENTAL_IDS.filter((id) => id !== lastElemental)
    : ELEMENTAL_IDS;
  const idx = Math.floor(Math.random() * pool.length);
  return pool[idx];
}

export function describePiece(piece: BoardPiece): string {
  return `${getUnitDef(piece.unitId).name}`;
}
