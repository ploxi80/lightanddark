import { BoardPiece, ElementalTypeId, Faction, UnitDefinition, UnitTypeId } from './types';

export const UNIT_DEFINITIONS: Record<UnitTypeId, UnitDefinition> = {
  // ======================== LIGHT ========================
  wizard: {
    id: 'wizard',
    name: 'Wizard',
    side: 'light',
    moveType: 'teleport',
    moveRange: 3,
    speedFactor: 1.0,
    baseHp: 9.5,
    maxHp: 16.5,
    weaponName: 'Fireball',
    attackType: 'projectile',
    damage: 10,
    shotSpeedPercent: 80,
    fireRate: 0.75,
    isCaster: true,
    projectileColor: '#ff942e',
    accentColor: '#38bdf8',
    description: 'Meister der Lichtmagie. Teleportiert bis 3 Felder und wirkt 7 mächtige Zauber.',
  },
  djinni: {
    id: 'djinni',
    name: 'Djinni',
    side: 'light',
    moveType: 'fly',
    moveRange: 4,
    speedFactor: 1.0,
    baseHp: 14.5,
    maxHp: 21.5,
    weaponName: 'Whirlwind',
    attackType: 'projectile',
    damage: 6,
    shotSpeedPercent: 80,
    fireRate: 0.75,
    projectileColor: '#67e8f9',
    accentColor: '#06b6d4',
    description: 'Zäher Luftgeist mit hoher Lebensenergie und schnellen Wirbelwind-Geschossen.',
  },
  phoenix: {
    id: 'phoenix',
    name: 'Phoenix',
    side: 'light',
    moveType: 'fly',
    moveRange: 5,
    speedFactor: 1.08,
    baseHp: 11.5,
    maxHp: 18.5,
    weaponName: 'Fiery Explosion',
    attackType: 'aoe_phoenix',
    damage: 10,
    minDamage: 2,
    shotSpeedPercent: 0,
    fireRate: 0.6,
    invulnerableWhileAttacking: true,
    projectileColor: '#ff6b1a',
    accentColor: '#facc15',
    description: 'Fliegt bis 5 Felder. Während seiner Feuerexplosion vollständig unverwundbar!',
  },
  unicorn: {
    id: 'unicorn',
    name: 'Unicorn',
    side: 'light',
    moveType: 'ground',
    moveRange: 4,
    speedFactor: 1.12,
    baseHp: 8.5,
    maxHp: 15.5,
    weaponName: 'Energy Bolt',
    attackType: 'projectile',
    damage: 7,
    shotSpeedPercent: 100,
    fireRate: 1.0,
    projectileColor: '#e0f2fe',
    accentColor: '#93c5fd',
    description: 'Blitzschnelles Reittier mit 100%-Energieblitzen und höchster Feuerrate.',
  },
  golem: {
    id: 'golem',
    name: 'Golem',
    side: 'light',
    moveType: 'ground',
    moveRange: 3,
    speedFactor: 0.75,
    baseHp: 14.5,
    maxHp: 21.5,
    weaponName: 'Boulder',
    attackType: 'projectile',
    damage: 10,
    shotSpeedPercent: 50,
    fireRate: 0.6,
    projectileColor: '#d6c7a9',
    accentColor: '#eab308',
    description: 'Schwer gepanzerter Steinkoloss (75% Tempo), schleudert verheerende Felsbrocken.',
  },
  valkyrie: {
    id: 'valkyrie',
    name: 'Valkyrie',
    side: 'light',
    moveType: 'fly',
    moveRange: 3,
    speedFactor: 1.0,
    baseHp: 7.5,
    maxHp: 14.5,
    weaponName: 'Magic Spear',
    attackType: 'projectile',
    damage: 7,
    shotSpeedPercent: 50,
    fireRate: 0.75,
    projectileColor: '#fde047',
    accentColor: '#fbbf24',
    description: 'Geflügelte Kriegerin des Lichts mit magischem Wurfspeer.',
  },
  archer: {
    id: 'archer',
    name: 'Archer',
    side: 'light',
    moveType: 'ground',
    moveRange: 3,
    speedFactor: 1.0,
    baseHp: 4.5,
    maxHp: 11.5,
    weaponName: 'Arrow',
    attackType: 'projectile',
    damage: 5,
    shotSpeedPercent: 70,
    fireRate: 0.75,
    projectileColor: '#fef08a',
    accentColor: '#84cc16',
    description: 'Flinker Schütze mit präzisen, schnellen Pfeilen.',
  },
  knight: {
    id: 'knight',
    name: 'Knight',
    side: 'light',
    moveType: 'ground',
    moveRange: 3,
    speedFactor: 1.02,
    baseHp: 4.5,
    maxHp: 11.5,
    weaponName: 'Sword',
    attackType: 'melee',
    damage: 5,
    shotSpeedPercent: 0,
    fireRate: 1.35,
    projectileColor: '#f8fafc',
    accentColor: '#60a5fa',
    description: 'Tapferer Nahkämpfer mit Schwert und Schild – die Vorhut des Lichts.',
  },

  // ======================== DARK ========================
  sorceress: {
    id: 'sorceress',
    name: 'Sorceress',
    side: 'dark',
    moveType: 'teleport',
    moveRange: 3,
    speedFactor: 1.0,
    baseHp: 9.5,
    maxHp: 16.5,
    weaponName: 'Lightning Bolt',
    attackType: 'projectile',
    damage: 8,
    shotSpeedPercent: 90,
    fireRate: 0.75,
    isCaster: true,
    projectileColor: '#c084fc',
    accentColor: '#a855f7',
    description: 'Herrin der dunklen Künste. Teleportiert bis 3 Felder und wirkt 7 Zauber.',
  },
  dragon: {
    id: 'dragon',
    name: 'Dragon',
    side: 'dark',
    moveType: 'fly',
    moveRange: 4,
    speedFactor: 0.96,
    baseHp: 16.5,
    maxHp: 23.5,
    weaponName: 'Fiery Breath',
    attackType: 'projectile',
    damage: 11,
    shotSpeedPercent: 70,
    fireRate: 0.5,
    projectileColor: '#ef4444',
    accentColor: '#f97316',
    description: 'Mächtigste Kreatur im Spiel – enorme Lebenspunkte und tödlicher Feueratem.',
  },
  shapeshifter: {
    id: 'shapeshifter',
    name: 'Shapeshifter',
    side: 'dark',
    moveType: 'fly',
    moveRange: 5,
    speedFactor: 1.05,
    baseHp: 14.5,
    maxHp: 21.5,
    weaponName: 'Mimicry',
    attackType: 'projectile',
    damage: 7,
    shotSpeedPercent: 80,
    fireRate: 0.8,
    isShapeshifter: true,
    projectileColor: '#e879f9',
    accentColor: '#d946ef',
    description: 'Kopiert im Kampf Gestalt, Tempo & Waffe des Gegners und heilt danach komplett!',
  },
  basilisk: {
    id: 'basilisk',
    name: 'Basilisk',
    side: 'dark',
    moveType: 'ground',
    moveRange: 3,
    speedFactor: 1.08,
    baseHp: 5.5,
    maxHp: 12.5,
    weaponName: 'Eye Beam',
    attackType: 'projectile',
    damage: 9,
    shotSpeedPercent: 100,
    fireRate: 1.0,
    projectileColor: '#4ade80',
    accentColor: '#22c55e',
    description: 'Tödlicher Glaskanonen-Jäger mit 100%-Augenstrahl und extrem hohem Schaden.',
  },
  troll: {
    id: 'troll',
    name: 'Troll',
    side: 'dark',
    moveType: 'ground',
    moveRange: 3,
    speedFactor: 0.75,
    baseHp: 13.5,
    maxHp: 20.5,
    weaponName: 'Boulder',
    attackType: 'projectile',
    damage: 10,
    shotSpeedPercent: 50,
    fireRate: 0.6,
    projectileColor: '#78716c',
    accentColor: '#dc2626',
    description: 'Massiver Felswerfer der Dunkelheit (75% Tempo) mit enormer Widerstandskraft.',
  },
  banshee: {
    id: 'banshee',
    name: 'Banshee',
    side: 'dark',
    moveType: 'fly',
    moveRange: 3,
    speedFactor: 1.05,
    baseHp: 7.5,
    maxHp: 14.5,
    weaponName: 'Scream',
    attackType: 'aoe_banshee',
    damage: 8,
    minDamage: 1,
    shotSpeedPercent: 0,
    fireRate: 0.6,
    canMoveWhileAttacking: true,
    projectileColor: '#f43f5e',
    accentColor: '#fb7185',
    description: 'Schwebender Todesgeist – einzige Figur, die sich während des Angriffs bewegen kann!',
  },
  manticore: {
    id: 'manticore',
    name: 'Manticore',
    side: 'dark',
    moveType: 'ground',
    moveRange: 3,
    speedFactor: 1.0,
    baseHp: 7.5,
    maxHp: 14.5,
    weaponName: 'Tail Quills',
    attackType: 'projectile',
    damage: 4,
    shotSpeedPercent: 50,
    fireRate: 0.75,
    projectileColor: '#fb923c',
    accentColor: '#ea580c',
    description: 'Bestie mit giftigen Schwanzstacheln und soliden Lebenspunkten.',
  },
  goblin: {
    id: 'goblin',
    name: 'Goblin',
    side: 'dark',
    moveType: 'ground',
    moveRange: 3,
    speedFactor: 1.02,
    baseHp: 4.5,
    maxHp: 11.5,
    weaponName: 'Club',
    attackType: 'melee',
    damage: 5,
    shotSpeedPercent: 0,
    fireRate: 1.35,
    projectileColor: '#f87171',
    accentColor: '#ef4444',
    description: 'Flinker Nahkämpfer mit Stachelkeule – die Vorhut der Dunkelheit.',
  },

  // ======================== ELEMENTALS ========================
  elem_air: {
    id: 'elem_air',
    name: 'Air Elemental',
    side: 'elemental',
    moveType: 'fly',
    moveRange: 4,
    speedFactor: 1.0,
    baseHp: 11.5,
    maxHp: 11.5,
    weaponName: 'Tempest Gust',
    attackType: 'projectile',
    damage: 5,
    shotSpeedPercent: 70,
    fireRate: 0.86,
    projectileColor: '#bae6fd',
    accentColor: '#38bdf8',
    description: 'Beschworenes Luftelementar (neutral, verschwindet nach dem Kampf).',
  },
  elem_water: {
    id: 'elem_water',
    name: 'Water Elemental',
    side: 'elemental',
    moveType: 'ground',
    moveRange: 4,
    speedFactor: 1.0,
    baseHp: 13.5,
    maxHp: 13.5,
    weaponName: 'Ice Torrent',
    attackType: 'projectile',
    damage: 6,
    shotSpeedPercent: 50,
    fireRate: 0.6,
    projectileColor: '#38bdf8',
    accentColor: '#0284c7',
    description: 'Beschworenes Wasserelementar (neutral, verschwindet nach dem Kampf).',
  },
  elem_earth: {
    id: 'elem_earth',
    name: 'Earth Elemental',
    side: 'elemental',
    moveType: 'ground',
    moveRange: 3,
    speedFactor: 0.75,
    baseHp: 16.5,
    maxHp: 16.5,
    weaponName: 'Quake Stone',
    attackType: 'projectile',
    damage: 9,
    shotSpeedPercent: 50,
    fireRate: 0.6,
    projectileColor: '#d97706',
    accentColor: '#b45309',
    description: 'Beschworenes Erdelementar (langsam, sehr hohe HP, starker Felsen).',
  },
  elem_fire: {
    id: 'elem_fire',
    name: 'Fire Elemental',
    side: 'elemental',
    moveType: 'fly',
    moveRange: 4,
    speedFactor: 1.0,
    baseHp: 9.5,
    maxHp: 9.5,
    weaponName: 'Solar Flare',
    attackType: 'projectile',
    damage: 9,
    shotSpeedPercent: 80,
    fireRate: 1.0,
    projectileColor: '#fb923c',
    accentColor: '#ef4444',
    description: 'Beschworenes Feuerelementar (schnelle, hochschädliche Flammenstöße).',
  },
};

export const ELEMENTAL_IDS: ElementalTypeId[] = [
  'elem_air',
  'elem_water',
  'elem_earth',
  'elem_fire',
];

export const ALL_FACTION_UNIT_IDS: UnitTypeId[] = [
  'wizard',
  'djinni',
  'phoenix',
  'unicorn',
  'golem',
  'valkyrie',
  'archer',
  'knight',
  'sorceress',
  'dragon',
  'shapeshifter',
  'basilisk',
  'troll',
  'banshee',
  'manticore',
  'goblin',
];

interface StartPlacement {
  unitId: UnitTypeId;
  faction: Faction;
  col: number; // 0=A .. 8=I
  row: number; // 0=Row1 .. 8=Row9
}

/**
 * Exact 18 Light (cols A & B) + 18 Dark (cols H & I) starting layout.
 * Row index 0 = Row 1, Row index 8 = Row 9.
 */
const INITIAL_PLACEMENTS: StartPlacement[] = [
  // LIGHT Column A (col 0)
  { unitId: 'valkyrie', faction: 'light', col: 0, row: 0 }, // A1
  { unitId: 'golem', faction: 'light', col: 0, row: 1 }, // A2
  { unitId: 'unicorn', faction: 'light', col: 0, row: 2 }, // A3
  { unitId: 'djinni', faction: 'light', col: 0, row: 3 }, // A4
  { unitId: 'wizard', faction: 'light', col: 0, row: 4 }, // A5 (Home Power Point)
  { unitId: 'phoenix', faction: 'light', col: 0, row: 5 }, // A6
  { unitId: 'unicorn', faction: 'light', col: 0, row: 6 }, // A7
  { unitId: 'golem', faction: 'light', col: 0, row: 7 }, // A8
  { unitId: 'valkyrie', faction: 'light', col: 0, row: 8 }, // A9

  // LIGHT Column B (col 1)
  { unitId: 'archer', faction: 'light', col: 1, row: 0 }, // B1
  { unitId: 'knight', faction: 'light', col: 1, row: 1 }, // B2
  { unitId: 'knight', faction: 'light', col: 1, row: 2 }, // B3
  { unitId: 'knight', faction: 'light', col: 1, row: 3 }, // B4
  { unitId: 'knight', faction: 'light', col: 1, row: 4 }, // B5
  { unitId: 'knight', faction: 'light', col: 1, row: 5 }, // B6
  { unitId: 'knight', faction: 'light', col: 1, row: 6 }, // B7
  { unitId: 'knight', faction: 'light', col: 1, row: 7 }, // B8
  { unitId: 'archer', faction: 'light', col: 1, row: 8 }, // B9

  // DARK Column I (col 8)
  { unitId: 'banshee', faction: 'dark', col: 8, row: 0 }, // I1
  { unitId: 'troll', faction: 'dark', col: 8, row: 1 }, // I2
  { unitId: 'basilisk', faction: 'dark', col: 8, row: 2 }, // I3
  { unitId: 'shapeshifter', faction: 'dark', col: 8, row: 3 }, // I4
  { unitId: 'sorceress', faction: 'dark', col: 8, row: 4 }, // I5 (Home Power Point)
  { unitId: 'dragon', faction: 'dark', col: 8, row: 5 }, // I6
  { unitId: 'basilisk', faction: 'dark', col: 8, row: 6 }, // I7
  { unitId: 'troll', faction: 'dark', col: 8, row: 7 }, // I8
  { unitId: 'banshee', faction: 'dark', col: 8, row: 8 }, // I9

  // DARK Column H (col 7)
  { unitId: 'manticore', faction: 'dark', col: 7, row: 0 }, // H1
  { unitId: 'goblin', faction: 'dark', col: 7, row: 1 }, // H2
  { unitId: 'goblin', faction: 'dark', col: 7, row: 2 }, // H3
  { unitId: 'goblin', faction: 'dark', col: 7, row: 3 }, // H4
  { unitId: 'goblin', faction: 'dark', col: 7, row: 4 }, // H5
  { unitId: 'goblin', faction: 'dark', col: 7, row: 5 }, // H6
  { unitId: 'goblin', faction: 'dark', col: 7, row: 6 }, // H7
  { unitId: 'goblin', faction: 'dark', col: 7, row: 7 }, // H8
  { unitId: 'manticore', faction: 'dark', col: 7, row: 8 }, // H9
];

export function createInitialPieces(): BoardPiece[] {
  const counts: Record<string, number> = {};
  return INITIAL_PLACEMENTS.map((p) => {
    counts[p.unitId] = (counts[p.unitId] ?? 0) + 1;
    return {
      id: `${p.unitId}_${counts[p.unitId]}`,
      unitId: p.unitId,
      faction: p.faction,
      col: p.col,
      row: p.row,
      wounds: 0,
      imprisoned: false,
      alive: true,
    };
  });
}

export function getUnitDef(unitId: UnitTypeId): UnitDefinition {
  return UNIT_DEFINITIONS[unitId];
}

export function getOppositeFaction(faction: Faction): Faction {
  return faction === 'light' ? 'dark' : 'light';
}
