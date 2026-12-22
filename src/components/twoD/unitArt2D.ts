import { Side, TwoDArtStyle, UnitTypeId } from '../../game/types';
import { drawUnitFigure2D } from './unitFigures2D';

export interface UnitTokenDrawOptions {
  facingAngle?: number; // radians (used in Combat Arena to orient directional chevron)
  showFacingChevron?: boolean;
  hitFlash?: boolean;
  invulnerable?: boolean;
  mimicShimmer?: boolean;
  cooldownRatio?: number; // 0 = ready, 1 = full cooldown
  hpRatio?: number; // 0..1 live combat HP ring around fighter
  defeated?: boolean;
  selected?: boolean;
  imprisoned?: boolean;
  timeSec?: number;
  artStyle?: TwoDArtStyle;
  flipX?: boolean;
}

export const SUPPORTED_2D_UNIT_IDS: readonly UnitTypeId[] = [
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
  'elem_air',
  'elem_water',
  'elem_earth',
  'elem_fire',
] as const;

interface SidePalette {
  bgInner: string;
  bgOuter: string;
  rimLight: string;
  rimDark: string;
  iconPrimary: string;
  iconAccent: string;
  glow: string;
}

function getPalette(unitId: UnitTypeId, side: Side, mimicShimmer = false): SidePalette {
  if (mimicShimmer) {
    return {
      bgInner: '#2e1038',
      bgOuter: '#100516',
      rimLight: '#f0abfc',
      rimDark: '#881337',
      iconPrimary: '#f5d0fe',
      iconAccent: '#f43f5e',
      glow: 'rgba(216, 180, 254, 0.8)',
    };
  }
  if (unitId === 'elem_air') {
    return {
      bgInner: '#1e3a5f',
      bgOuter: '#0b192c',
      rimLight: '#e0f2fe',
      rimDark: '#38bdf8',
      iconPrimary: '#f0f9ff',
      iconAccent: '#7dd3fc',
      glow: 'rgba(125, 211, 252, 0.75)',
    };
  }
  if (unitId === 'elem_water') {
    return {
      bgInner: '#0e4a5c',
      bgOuter: '#061c26',
      rimLight: '#67e8f9',
      rimDark: '#0284c7',
      iconPrimary: '#cffafe',
      iconAccent: '#22d3ee',
      glow: 'rgba(34, 211, 238, 0.75)',
    };
  }
  if (unitId === 'elem_earth') {
    return {
      bgInner: '#473624',
      bgOuter: '#1c140c',
      rimLight: '#fcd34d',
      rimDark: '#92400e',
      iconPrimary: '#e7d5b8',
      iconAccent: '#f59e0b',
      glow: 'rgba(245, 158, 11, 0.65)',
    };
  }
  if (unitId === 'elem_fire') {
    return {
      bgInner: '#6b1c0c',
      bgOuter: '#240804',
      rimLight: '#fde047',
      rimDark: '#dc2626',
      iconPrimary: '#fef08a',
      iconAccent: '#ff5500',
      glow: 'rgba(255, 85, 0, 0.85)',
    };
  }

  if (side === 'light') {
    return {
      bgInner: '#36324d',
      bgOuter: '#161426',
      rimLight: '#fef08a',
      rimDark: '#b47b21',
      iconPrimary: '#fffbeb',
      iconAccent: '#fbbf24',
      glow: 'rgba(251, 191, 36, 0.7)',
    };
  }

  return {
    bgInner: '#3b152a',
    bgOuter: '#140812',
    rimLight: '#fda4af',
    rimDark: '#881337',
    iconPrimary: '#ffe4e6',
    iconAccent: '#f43f5e',
    glow: 'rgba(244, 63, 94, 0.72)',
  };
}

/**
 * Draws the distinctive modern-fantasy vector emblem for a single unit, centered at (0, 0)
 * scaled to radius `r` (approx emblem bounds: -0.68r .. +0.68r).
 */
function drawUnitSilhouette(
  ctx: CanvasRenderingContext2D,
  unitId: UnitTypeId,
  r: number,
  primary: string,
  accent: string
): void {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  switch (unitId) {
    case 'wizard': {
      // Pointed arcane hat + glowing orb staff
      ctx.fillStyle = primary;
      ctx.beginPath();
      ctx.moveTo(-0.08 * r, -0.62 * r);
      ctx.lineTo(0.28 * r, 0.14 * r);
      ctx.lineTo(-0.42 * r, 0.14 * r);
      ctx.closePath();
      ctx.fill();
      // Hat brim
      ctx.strokeStyle = accent;
      ctx.lineWidth = r * 0.1;
      ctx.beginPath();
      ctx.ellipse(-0.07 * r, 0.16 * r, 0.44 * r, 0.11 * r, 0, 0, Math.PI * 2);
      ctx.stroke();
      // Staff + glowing crystal orb
      ctx.strokeStyle = accent;
      ctx.lineWidth = r * 0.08;
      ctx.beginPath();
      ctx.moveTo(0.36 * r, -0.35 * r);
      ctx.lineTo(0.36 * r, 0.54 * r);
      ctx.stroke();
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(0.36 * r, -0.44 * r, 0.14 * r, 0, Math.PI * 2);
      ctx.fill();
      // Beard / robe shimmer
      ctx.fillStyle = 'rgba(255,251,235,0.72)';
      ctx.beginPath();
      ctx.moveTo(-0.24 * r, 0.28 * r);
      ctx.lineTo(0.1 * r, 0.28 * r);
      ctx.lineTo(-0.07 * r, 0.56 * r);
      ctx.closePath();
      ctx.fill();
      break;
    }

    case 'djinni': {
      // Swirling mystic genie torso + golden crescent aura
      ctx.strokeStyle = accent;
      ctx.lineWidth = r * 0.08;
      ctx.beginPath();
      ctx.arc(0, -0.02 * r, 0.52 * r, Math.PI * 0.18, Math.PI * 0.82);
      ctx.stroke();
      // Swirling lower smoke tail
      ctx.fillStyle = primary;
      ctx.beginPath();
      ctx.moveTo(0, 0.56 * r);
      ctx.quadraticCurveTo(0.36 * r, 0.26 * r, 0.24 * r, -0.1 * r);
      ctx.lineTo(-0.24 * r, -0.1 * r);
      ctx.quadraticCurveTo(-0.36 * r, 0.26 * r, 0, 0.56 * r);
      ctx.fill();
      // Head + turban jewel
      ctx.beginPath();
      ctx.arc(0, -0.32 * r, 0.2 * r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.arc(0, -0.44 * r, 0.09 * r, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'phoenix': {
      // Sweeping solar wings & flame crest
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.moveTo(0, -0.58 * r);
      ctx.quadraticCurveTo(0.24 * r, -0.22 * r, 0.62 * r, -0.34 * r);
      ctx.quadraticCurveTo(0.46 * r, 0.14 * r, 0.18 * r, 0.22 * r);
      ctx.lineTo(0, 0.58 * r);
      ctx.lineTo(-0.18 * r, 0.22 * r);
      ctx.quadraticCurveTo(-0.46 * r, 0.14 * r, -0.62 * r, -0.34 * r);
      ctx.quadraticCurveTo(-0.24 * r, -0.22 * r, 0, -0.58 * r);
      ctx.fill();
      // Inner radiant gold core
      ctx.fillStyle = primary;
      ctx.beginPath();
      ctx.moveTo(0, -0.38 * r);
      ctx.lineTo(0.34 * r, -0.1 * r);
      ctx.lineTo(0, 0.36 * r);
      ctx.lineTo(-0.34 * r, -0.1 * r);
      ctx.closePath();
      ctx.fill();
      break;
    }

    case 'unicorn': {
      // Noble horned stallion head profile
      ctx.fillStyle = primary;
      ctx.beginPath();
      ctx.moveTo(-0.36 * r, 0.46 * r);
      ctx.quadraticCurveTo(-0.4 * r, -0.15 * r, -0.05 * r, -0.32 * r);
      ctx.lineTo(0.46 * r, -0.04 * r);
      ctx.lineTo(0.34 * r, 0.16 * r);
      ctx.lineTo(0.06 * r, 0.08 * r);
      ctx.lineTo(0.14 * r, 0.46 * r);
      ctx.closePath();
      ctx.fill();
      // Spiraled golden horn
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.moveTo(0.05 * r, -0.28 * r);
      ctx.lineTo(0.48 * r, -0.62 * r);
      ctx.lineTo(0.18 * r, -0.18 * r);
      ctx.closePath();
      ctx.fill();
      // Flowing mane accents
      ctx.strokeStyle = accent;
      ctx.lineWidth = r * 0.07;
      ctx.beginPath();
      ctx.moveTo(-0.24 * r, -0.18 * r);
      ctx.quadraticCurveTo(-0.52 * r, 0.06 * r, -0.36 * r, 0.36 * r);
      ctx.stroke();
      break;
    }

    case 'golem': {
      // Massive angular stone shoulders & glowing core rune
      ctx.fillStyle = primary;
      ctx.beginPath();
      ctx.moveTo(-0.48 * r, -0.18 * r);
      ctx.lineTo(-0.22 * r, -0.46 * r);
      ctx.lineTo(0.22 * r, -0.46 * r);
      ctx.lineTo(0.48 * r, -0.18 * r);
      ctx.lineTo(0.36 * r, 0.48 * r);
      ctx.lineTo(-0.36 * r, 0.48 * r);
      ctx.closePath();
      ctx.fill();
      // Stone fissure lines
      ctx.strokeStyle = 'rgba(20, 16, 30, 0.55)';
      ctx.lineWidth = r * 0.06;
      ctx.beginPath();
      ctx.moveTo(-0.46 * r, -0.12 * r);
      ctx.lineTo(0.46 * r, -0.12 * r);
      ctx.stroke();
      // Glowing amber heart rune
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.moveTo(0, -0.1 * r);
      ctx.lineTo(0.17 * r, 0.12 * r);
      ctx.lineTo(0, 0.34 * r);
      ctx.lineTo(-0.17 * r, 0.12 * r);
      ctx.closePath();
      ctx.fill();
      break;
    }

    case 'valkyrie': {
      // Winged helm + radiant spear
      ctx.fillStyle = accent;
      // Left & right helm wings
      ctx.beginPath();
      ctx.moveTo(-0.18 * r, 0.02 * r);
      ctx.lineTo(-0.58 * r, -0.46 * r);
      ctx.lineTo(-0.48 * r, 0.16 * r);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(0.18 * r, 0.02 * r);
      ctx.lineTo(0.58 * r, -0.46 * r);
      ctx.lineTo(0.48 * r, 0.16 * r);
      ctx.closePath();
      ctx.fill();
      // Helm dome
      ctx.fillStyle = primary;
      ctx.beginPath();
      ctx.arc(0, 0.06 * r, 0.27 * r, Math.PI, 0);
      ctx.lineTo(0.22 * r, 0.36 * r);
      ctx.lineTo(0, 0.52 * r);
      ctx.lineTo(-0.22 * r, 0.36 * r);
      ctx.closePath();
      ctx.fill();
      // Spear crest
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.moveTo(0, -0.62 * r);
      ctx.lineTo(0.11 * r, -0.24 * r);
      ctx.lineTo(-0.11 * r, -0.24 * r);
      ctx.closePath();
      ctx.fill();
      break;
    }

    case 'archer': {
      // Drawn crescent longbow + glowing arrow
      ctx.strokeStyle = accent;
      ctx.lineWidth = r * 0.1;
      ctx.beginPath();
      ctx.arc(-0.12 * r, 0, 0.48 * r, -Math.PI * 0.42, Math.PI * 0.42);
      ctx.stroke();
      // Bowstring
      ctx.strokeStyle = 'rgba(255,255,255,0.65)';
      ctx.lineWidth = r * 0.04;
      ctx.beginPath();
      ctx.moveTo(0.0 * r, -0.46 * r);
      ctx.lineTo(-0.42 * r, 0);
      ctx.lineTo(0.0 * r, 0.46 * r);
      ctx.stroke();
      // Arrow shaft + head
      ctx.strokeStyle = primary;
      ctx.lineWidth = r * 0.08;
      ctx.beginPath();
      ctx.moveTo(-0.46 * r, 0);
      ctx.lineTo(0.5 * r, 0);
      ctx.stroke();
      ctx.fillStyle = primary;
      ctx.beginPath();
      ctx.moveTo(0.6 * r, 0);
      ctx.lineTo(0.36 * r, -0.15 * r);
      ctx.lineTo(0.36 * r, 0.15 * r);
      ctx.closePath();
      ctx.fill();
      break;
    }

    case 'knight': {
      // Crusader kite shield + upright broadsword
      ctx.fillStyle = primary;
      ctx.beginPath();
      ctx.moveTo(-0.36 * r, -0.38 * r);
      ctx.lineTo(0.36 * r, -0.38 * r);
      ctx.lineTo(0.34 * r, 0.12 * r);
      ctx.quadraticCurveTo(0, 0.56 * r, 0, 0.56 * r);
      ctx.quadraticCurveTo(-0.34 * r, 0.12 * r, -0.36 * r, -0.38 * r);
      ctx.fill();
      // Gold cross emblem
      ctx.strokeStyle = accent;
      ctx.lineWidth = r * 0.11;
      ctx.beginPath();
      ctx.moveTo(0, -0.26 * r);
      ctx.lineTo(0, 0.36 * r);
      ctx.moveTo(-0.22 * r, -0.04 * r);
      ctx.lineTo(0.22 * r, -0.04 * r);
      ctx.stroke();
      break;
    }

    case 'sorceress': {
      // Horned obsidian diadem + violet lightning orb
      ctx.fillStyle = primary;
      ctx.beginPath();
      ctx.moveTo(-0.46 * r, -0.48 * r);
      ctx.lineTo(-0.18 * r, -0.08 * r);
      ctx.lineTo(0, -0.58 * r);
      ctx.lineTo(0.18 * r, -0.08 * r);
      ctx.lineTo(0.46 * r, -0.48 * r);
      ctx.lineTo(0.34 * r, 0.14 * r);
      ctx.lineTo(-0.34 * r, 0.14 * r);
      ctx.closePath();
      ctx.fill();
      // Arcane lightning orb beneath crown
      ctx.fillStyle = '#c084fc';
      ctx.beginPath();
      ctx.arc(0, 0.36 * r, 0.2 * r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = accent;
      ctx.lineWidth = r * 0.06;
      ctx.beginPath();
      ctx.moveTo(-0.08 * r, 0.24 * r);
      ctx.lineTo(0.06 * r, 0.36 * r);
      ctx.lineTo(-0.04 * r, 0.48 * r);
      ctx.stroke();
      break;
    }

    case 'dragon': {
      // Fierce horned dragon head & outstretched bat wings
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.moveTo(-0.12 * r, -0.1 * r);
      ctx.lineTo(-0.62 * r, -0.48 * r);
      ctx.lineTo(-0.48 * r, 0.26 * r);
      ctx.lineTo(-0.16 * r, 0.12 * r);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(0.12 * r, -0.1 * r);
      ctx.lineTo(0.62 * r, -0.48 * r);
      ctx.lineTo(0.48 * r, 0.26 * r);
      ctx.lineTo(0.16 * r, 0.12 * r);
      ctx.closePath();
      ctx.fill();
      // Snout & horns
      ctx.fillStyle = primary;
      ctx.beginPath();
      ctx.moveTo(-0.24 * r, -0.52 * r);
      ctx.lineTo(-0.1 * r, -0.16 * r);
      ctx.lineTo(0.1 * r, -0.16 * r);
      ctx.lineTo(0.24 * r, -0.52 * r);
      ctx.lineTo(0.22 * r, 0.14 * r);
      ctx.lineTo(0, 0.56 * r);
      ctx.lineTo(-0.22 * r, 0.14 * r);
      ctx.closePath();
      ctx.fill();
      // Glowing dragon eyes
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.arc(-0.09 * r, 0.08 * r, 0.055 * r, 0, Math.PI * 2);
      ctx.arc(0.09 * r, 0.08 * r, 0.055 * r, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'shapeshifter': {
      // Morphing arcane twin-crescent duality emblem
      ctx.strokeStyle = '#d8b4fe';
      ctx.lineWidth = r * 0.09;
      ctx.beginPath();
      ctx.arc(-0.12 * r, 0, 0.38 * r, Math.PI * 0.25, Math.PI * 1.75);
      ctx.stroke();
      ctx.strokeStyle = accent;
      ctx.beginPath();
      ctx.arc(0.12 * r, 0, 0.38 * r, -Math.PI * 0.75, Math.PI * 0.75);
      ctx.stroke();
      ctx.fillStyle = primary;
      ctx.beginPath();
      ctx.moveTo(0, -0.26 * r);
      ctx.lineTo(0.22 * r, 0);
      ctx.lineTo(0, 0.26 * r);
      ctx.lineTo(-0.22 * r, 0);
      ctx.closePath();
      ctx.fill();
      break;
    }

    case 'basilisk': {
      // Coiled crowned serpent with piercing ruby eyes
      ctx.strokeStyle = primary;
      ctx.lineWidth = r * 0.16;
      ctx.beginPath();
      ctx.moveTo(-0.34 * r, 0.44 * r);
      ctx.bezierCurveTo(-0.46 * r, 0.05 * r, 0.42 * r, 0.12 * r, 0.12 * r, -0.32 * r);
      ctx.stroke();
      // Serpent head
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.ellipse(0.08 * r, -0.34 * r, 0.22 * r, 0.15 * r, -0.2, 0, Math.PI * 2);
      ctx.fill();
      // Piercing eye beams
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.arc(0.16 * r, -0.36 * r, 0.06 * r, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'troll': {
      // Heavy spiked war-club & horned brow
      ctx.fillStyle = primary;
      ctx.beginPath();
      ctx.moveTo(-0.38 * r, 0.48 * r);
      ctx.lineTo(-0.24 * r, 0.24 * r);
      ctx.lineTo(0.18 * r, -0.44 * r);
      ctx.lineTo(0.46 * r, -0.24 * r);
      ctx.lineTo(-0.08 * r, 0.34 * r);
      ctx.closePath();
      ctx.fill();
      // Club spikes
      ctx.fillStyle = accent;
      const spikes: Array<[number, number]> = [
        [0.05, -0.48],
        [0.34, -0.48],
        [0.52, -0.18],
        [-0.08, -0.18],
      ];
      for (const [sx, sy] of spikes) {
        ctx.beginPath();
        ctx.arc(sx * r, sy * r, 0.09 * r, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }

    case 'banshee': {
      // Hooded spectral wraith + radiating sonic scream arcs
      ctx.strokeStyle = '#c084fc';
      ctx.lineWidth = r * 0.065;
      ctx.beginPath();
      ctx.arc(0, -0.06 * r, 0.48 * r, -Math.PI * 0.8, -Math.PI * 0.2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, -0.06 * r, 0.56 * r, Math.PI * 0.2, Math.PI * 0.8);
      ctx.stroke();
      // Ghostly cloak
      ctx.fillStyle = primary;
      ctx.beginPath();
      ctx.moveTo(0, -0.44 * r);
      ctx.quadraticCurveTo(0.34 * r, -0.12 * r, 0.28 * r, 0.44 * r);
      ctx.lineTo(0.08 * r, 0.32 * r);
      ctx.lineTo(0, 0.48 * r);
      ctx.lineTo(-0.08 * r, 0.32 * r);
      ctx.lineTo(-0.28 * r, 0.44 * r);
      ctx.quadraticCurveTo(-0.34 * r, -0.12 * r, 0, -0.44 * r);
      ctx.fill();
      // Glowing wraith eyes
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.arc(-0.09 * r, -0.12 * r, 0.055 * r, 0, Math.PI * 2);
      ctx.arc(0.09 * r, -0.12 * r, 0.055 * r, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'manticore': {
      // Spiked scorpion-tail arc + lion fangs
      ctx.strokeStyle = accent;
      ctx.lineWidth = r * 0.11;
      ctx.beginPath();
      ctx.arc(0.06 * r, 0.04 * r, 0.44 * r, Math.PI * 0.5, -Math.PI * 0.45, true);
      ctx.stroke();
      // Stinger tip
      ctx.fillStyle = primary;
      ctx.beginPath();
      ctx.moveTo(0.28 * r, -0.52 * r);
      ctx.lineTo(0.02 * r, -0.34 * r);
      ctx.lineTo(0.22 * r, -0.22 * r);
      ctx.closePath();
      ctx.fill();
      // Lion head emblem
      ctx.fillStyle = primary;
      ctx.beginPath();
      ctx.arc(-0.14 * r, 0.12 * r, 0.26 * r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.arc(-0.22 * r, 0.06 * r, 0.05 * r, 0, Math.PI * 2);
      ctx.arc(-0.06 * r, 0.06 * r, 0.05 * r, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'goblin': {
      // Pointed ears & crossed jagged daggers
      ctx.strokeStyle = primary;
      ctx.lineWidth = r * 0.1;
      ctx.beginPath();
      ctx.moveTo(-0.42 * r, -0.42 * r);
      ctx.lineTo(0.42 * r, 0.42 * r);
      ctx.moveTo(0.42 * r, -0.42 * r);
      ctx.lineTo(-0.42 * r, 0.42 * r);
      ctx.stroke();
      // Spiked goblin buckler center
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.arc(0, 0, 0.24 * r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = primary;
      ctx.beginPath();
      ctx.arc(0, 0, 0.09 * r, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'elem_air': {
      // Swirling triple cyclone arcs
      ctx.strokeStyle = primary;
      ctx.lineWidth = r * 0.09;
      for (let i = 0; i < 3; i++) {
        const y = (-0.3 + i * 0.3) * r;
        const w = (0.48 - i * 0.11) * r;
        ctx.beginPath();
        ctx.moveTo(-w, y);
        ctx.quadraticCurveTo(0, y - 0.14 * r, w, y);
        ctx.stroke();
      }
      break;
    }

    case 'elem_water': {
      // Stylized cresting tidal droplet
      ctx.fillStyle = primary;
      ctx.beginPath();
      ctx.moveTo(0, -0.56 * r);
      ctx.bezierCurveTo(0.48 * r, 0.05 * r, 0.44 * r, 0.54 * r, 0, 0.54 * r);
      ctx.bezierCurveTo(-0.44 * r, 0.54 * r, -0.48 * r, 0.05 * r, 0, -0.56 * r);
      ctx.fill();
      ctx.strokeStyle = accent;
      ctx.lineWidth = r * 0.08;
      ctx.beginPath();
      ctx.arc(0, 0.16 * r, 0.2 * r, 0.2, Math.PI - 0.2);
      ctx.stroke();
      break;
    }

    case 'elem_earth': {
      // Jagged crystal rock monolith
      ctx.fillStyle = primary;
      ctx.beginPath();
      ctx.moveTo(0, -0.56 * r);
      ctx.lineTo(0.46 * r, -0.12 * r);
      ctx.lineTo(0.32 * r, 0.48 * r);
      ctx.lineTo(-0.32 * r, 0.48 * r);
      ctx.lineTo(-0.46 * r, -0.12 * r);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = accent;
      ctx.lineWidth = r * 0.07;
      ctx.beginPath();
      ctx.moveTo(0, -0.52 * r);
      ctx.lineTo(0, 0.46 * r);
      ctx.moveTo(-0.42 * r, -0.1 * r);
      ctx.lineTo(0.42 * r, -0.1 * r);
      ctx.stroke();
      break;
    }

    case 'elem_fire': {
      // Blazing twin-tongued flame spirit
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.moveTo(0, -0.6 * r);
      ctx.bezierCurveTo(0.5 * r, -0.12 * r, 0.5 * r, 0.52 * r, 0, 0.54 * r);
      ctx.bezierCurveTo(-0.5 * r, 0.52 * r, -0.5 * r, -0.12 * r, 0, -0.6 * r);
      ctx.fill();
      ctx.fillStyle = primary;
      ctx.beginPath();
      ctx.moveTo(0, -0.26 * r);
      ctx.bezierCurveTo(0.24 * r, 0.04 * r, 0.24 * r, 0.36 * r, 0, 0.4 * r);
      ctx.bezierCurveTo(-0.24 * r, 0.36 * r, -0.24 * r, 0.04 * r, 0, -0.26 * r);
      ctx.fill();
      break;
    }
  }

  ctx.restore();
}

export interface FacingChevronLayout2D {
  outerRingEdge: number;
  baseX: number;
  notchX: number;
  tipX: number;
  halfWidth: number;
}

/**
 * Computes the 2D Combat Arena aiming chevron geometry positioned strictly outside
 * the outermost active fighter ring (HP ring / Cooldown ring) with a clean visual gap.
 */
export function computeFacingChevronLayout2D(
  r: number,
  hasHpRing: boolean,
  hasCooldownRing: boolean
): FacingChevronLayout2D {
  const outerRingEdge = hasHpRing
    ? r * 1.32 + Math.max(2.5, r * 0.11) * 0.5
    : hasCooldownRing
    ? r * 1.18 + Math.max(2.5, r * 0.12) * 0.5
    : r;
  const gap = Math.max(1.8, r * 0.065);
  const baseX = outerRingEdge + gap;
  return {
    outerRingEdge,
    baseX,
    notchX: baseX + r * 0.09,
    tipX: baseX + r * 0.36,
    halfWidth: r * 0.24,
  };
}

/**
 * Renders a 2D unit at (cx, cy) with radius `r`.
 * Supports both the default illustrated 2D fantasy figures (`artStyle: 'figures'`)
 * and the classic noble medallion crests (`artStyle: 'noble'`, "Edel 2D").
 * Shared between Board 2D tokens (cached retina data URLs) and Combat Arena 2D fighters (live 60fps).
 */
export function drawUnitToken2D(
  ctx: CanvasRenderingContext2D,
  unitId: UnitTypeId,
  side: Side,
  cx: number,
  cy: number,
  r: number,
  opts: UnitTokenDrawOptions = {}
): void {
  const artStyle: TwoDArtStyle = opts.artStyle ?? 'figures';
  const pal = getPalette(unitId, side, opts.mimicShimmer);
  const t = opts.timeSec ?? 0;

  ctx.save();
  ctx.translate(cx, cy);

  // Soft drop shadow
  ctx.beginPath();
  if (artStyle === 'figures') {
    ctx.ellipse(0, r * 0.74, r * 0.76, r * 0.24, 0, 0, Math.PI * 2);
  } else {
    ctx.arc(0, r * 0.1, r * 1.04, 0, Math.PI * 2);
  }
  ctx.fillStyle = 'rgba(0, 0, 0, 0.48)';
  ctx.fill();

  // Phoenix invulnerability golden solar halo
  if (opts.invulnerable) {
    const pulse = 1.18 + Math.sin(t * 18) * 0.1;
    const halo = ctx.createRadialGradient(0, 0, r * 0.7, 0, 0, r * pulse * 1.25);
    halo.addColorStop(0, 'rgba(254, 240, 138, 0.85)');
    halo.addColorStop(0.6, 'rgba(249, 115, 22, 0.5)');
    halo.addColorStop(1, 'rgba(249, 115, 22, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(0, 0, r * pulse * 1.25, 0, Math.PI * 2);
    ctx.fill();
  }

  // Shapeshifter arcane violet shimmer halo
  if (opts.mimicShimmer) {
    if (artStyle === 'figures') {
      // Subtle grounded foot aura instead of a full circle around the character
      ctx.save();
      ctx.strokeStyle = `rgba(216, 180, 254, ${(0.55 + Math.sin(t * 8) * 0.25).toFixed(3)})`;
      ctx.fillStyle = `rgba(192, 132, 252, ${(0.18 + Math.sin(t * 8) * 0.08).toFixed(3)})`;
      ctx.lineWidth = Math.max(1.8, r * 0.08);
      ctx.beginPath();
      ctx.ellipse(0, r * 0.74, r * 0.88, r * 0.3, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    } else {
      ctx.strokeStyle = `rgba(216, 180, 254, ${0.55 + Math.sin(t * 8) * 0.25})`;
      ctx.lineWidth = Math.max(2, r * 0.1);
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.12, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  const showCircularRings = artStyle === 'noble';

  // Combat Arena HP progress outer ring ("Edel 2D" only; standard 2D figures use a clean bar below)
  if (showCircularRings && opts.hpRatio !== undefined && !opts.defeated) {
    const clampedHp = Math.max(0, Math.min(1, opts.hpRatio));
    const hpRingR = r * 1.32;
    ctx.lineWidth = Math.max(2.5, r * 0.11);
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.7)';
    ctx.beginPath();
    ctx.arc(0, 0, hpRingR, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle =
      clampedHp > 0.6 ? '#22c55e' : clampedHp > 0.3 ? '#f59e0b' : '#ef4444';
    ctx.beginPath();
    ctx.arc(0, 0, hpRingR, -Math.PI / 2, -Math.PI / 2 + clampedHp * Math.PI * 2);
    ctx.stroke();
  }

  // Combat Arena cooldown progress ring around the medallion ("Edel 2D" only)
  if (showCircularRings && opts.cooldownRatio !== undefined && !opts.defeated) {
    const ready = opts.cooldownRatio <= 0.02;
    const ringR = r * 1.18;
    ctx.lineWidth = Math.max(2.5, r * 0.12);
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.65)';
    ctx.beginPath();
    ctx.arc(0, 0, ringR, 0, Math.PI * 2);
    ctx.stroke();

    const fillRatio = 1 - Math.max(0, Math.min(1, opts.cooldownRatio));
    ctx.strokeStyle = ready
      ? side === 'light'
        ? '#fde047'
        : side === 'dark'
        ? '#fb7185'
        : '#38bdf8'
      : 'rgba(148, 163, 184, 0.55)';
    ctx.beginPath();
    ctx.arc(0, 0, ringR, -Math.PI / 2, -Math.PI / 2 + fillRatio * Math.PI * 2);
    ctx.stroke();
  }

  // Directional aiming chevron in Combat Arena (outside rings for Edel 2D, compact around figure for 2D-Figuren)
  if (opts.showFacingChevron && opts.facingAngle !== undefined && !opts.defeated) {
    const chev = computeFacingChevronLayout2D(
      r,
      showCircularRings && opts.hpRatio !== undefined,
      showCircularRings && opts.cooldownRatio !== undefined
    );
    const isOnCooldown =
      !showCircularRings && opts.cooldownRatio !== undefined && opts.cooldownRatio > 0.02;
    ctx.save();
    if (isOnCooldown) {
      ctx.globalAlpha *= 0.55;
    }
    ctx.rotate(opts.facingAngle);
    ctx.beginPath();
    ctx.moveTo(chev.tipX, 0);
    ctx.lineTo(chev.baseX, -chev.halfWidth);
    ctx.lineTo(chev.notchX, 0);
    ctx.lineTo(chev.baseX, chev.halfWidth);
    ctx.closePath();
    ctx.fillStyle = pal.rimLight;
    ctx.fill();
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.88)';
    ctx.lineWidth = Math.max(1.2, r * 0.045);
    ctx.lineJoin = 'round';
    ctx.stroke();
    ctx.restore();
  }

  if (artStyle === 'figures') {
    drawUnitFigure2D(ctx, unitId, side, r * 1.04, {
      flipX: opts.flipX,
      hitFlash: opts.hitFlash,
      mimicShimmer: opts.mimicShimmer,
      defeated: opts.defeated,
      timeSec: t,
      animateIdle: opts.hpRatio !== undefined || opts.cooldownRatio !== undefined,
    });

    // Clean horizontal HP bar directly beneath the figure in Combat Arena (matches Board 2D style!)
    if (opts.hpRatio !== undefined && !opts.defeated) {
      const clampedHp = Math.max(0, Math.min(1, opts.hpRatio));
      const barW = r * 1.56;
      const barH = Math.max(4.5, r * 0.16);
      const barX = -barW / 2;
      const barY = r * 0.84;
      const pad = Math.max(0.8, barH * 0.14);
      const hpColor =
        clampedHp > 0.6 ? '#4ade80' : clampedHp > 0.3 ? '#facc15' : '#f87171';

      ctx.save();
      ctx.fillStyle = 'rgba(0, 0, 0, 0.78)';
      ctx.fillRect(barX, barY, barW, barH);

      const innerW = Math.max(0, (barW - pad * 2) * clampedHp);
      if (innerW > 0) {
        ctx.fillStyle = hpColor;
        ctx.fillRect(barX + pad, barY + pad, innerW, barH - pad * 2);
      }

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.32)';
      ctx.lineWidth = Math.max(1, r * 0.032);
      ctx.strokeRect(barX, barY, barW, barH);
      ctx.restore();
    }
  } else {
    // Ornate medallion background disc ("Edel 2D")
    const bg = ctx.createRadialGradient(-r * 0.24, -r * 0.28, r * 0.08, 0, 0, r);
    bg.addColorStop(0, opts.hitFlash ? '#ffffff' : pal.bgInner);
    bg.addColorStop(1, opts.hitFlash ? '#fca5a5' : pal.bgOuter);
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.96, 0, Math.PI * 2);
    ctx.fill();

    // Metallic beveled double rim
    const rimGrad = ctx.createLinearGradient(-r, -r, r, r);
    rimGrad.addColorStop(0, pal.rimLight);
    rimGrad.addColorStop(0.5, pal.iconAccent);
    rimGrad.addColorStop(1, pal.rimDark);
    ctx.strokeStyle = rimGrad;
    ctx.lineWidth = Math.max(2, r * 0.13);
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.92, 0, Math.PI * 2);
    ctx.stroke();

    // Inner filigree hairline ring
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.lineWidth = Math.max(1, r * 0.035);
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.78, 0, Math.PI * 2);
    ctx.stroke();

    // Bespoke unit silhouette crest
    drawUnitSilhouette(ctx, unitId, r * 0.86, pal.iconPrimary, pal.iconAccent);

    // Subtle top glass specular highlight
    const spec = ctx.createLinearGradient(0, -r * 0.85, 0, 0);
    spec.addColorStop(0, 'rgba(255, 255, 255, 0.18)');
    spec.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = spec;
    ctx.beginPath();
    ctx.ellipse(0, -r * 0.36, r * 0.62, r * 0.34, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Imprisoned crystalline ice cage overlay
  if (opts.imprisoned) {
    ctx.strokeStyle = 'rgba(125, 211, 252, 0.92)';
    ctx.fillStyle = 'rgba(56, 189, 248, 0.22)';
    ctx.lineWidth = Math.max(1.8, r * 0.08);
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.98, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-r * 0.65, -r * 0.65);
    ctx.lineTo(r * 0.65, r * 0.65);
    ctx.moveTo(r * 0.65, -r * 0.65);
    ctx.lineTo(-r * 0.65, r * 0.65);
    ctx.stroke();
  }

  ctx.restore();
}

const tokenDataUrlCache = new Map<string, string>();

/**
 * Generates and caches a crisp 128x128 retina PNG data URL for any
 * (artStyle, unitId, side, imprisoned, flipX) combination so Board2DView
 * renders all 36 pieces with zero per-frame canvas overhead.
 */
export function getUnitTokenDataUrl(
  unitId: UnitTypeId,
  side: Side,
  imprisoned = false,
  artStyle: TwoDArtStyle = 'figures',
  flipX = false
): string {
  const effectiveFlip = artStyle === 'figures' ? flipX : false;
  const key = `${artStyle}_${unitId}_${side}_${imprisoned ? '1' : '0'}_${effectiveFlip ? 'L' : 'R'}`;
  const cached = tokenDataUrlCache.get(key);
  if (cached) return cached;

  if (typeof document === 'undefined') return '';
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const centerY = artStyle === 'figures' ? size * 0.53 : size / 2;
  const radius = artStyle === 'figures' ? size * 0.44 : size * 0.43;
  drawUnitToken2D(ctx, unitId, side, size / 2, centerY, radius, {
    imprisoned,
    artStyle,
    flipX: effectiveFlip,
  });
  const url = canvas.toDataURL('image/png');
  tokenDataUrlCache.set(key, url);
  return url;
}
