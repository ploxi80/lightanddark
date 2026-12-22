import { Side, UnitTypeId } from '../../game/types';

export interface FigurePalette {
  /** Base silhouette outline ink */
  ink: string;
  /** Main body / armor / robe / fur color */
  primary: string;
  /** Shaded / secondary body tone */
  secondary: string;
  /** Bright highlight / trim / metal / crest */
  accent: string;
  /** Magical energy / eyes / gem / weapon glow */
  glow: string;
  /** Skin / fur / inner detail tone */
  detail: string;
  /** Subtle pedestal disc fill */
  baseFill: string;
  /** Subtle pedestal disc rim */
  baseRim: string;
  /** Optional dark-mimic flag for special effects */
  isDarkMimic: boolean;
}

export interface DrawUnitFigure2DOptions {
  flipX?: boolean;
  hitFlash?: boolean;
  mimicShimmer?: boolean;
  defeated?: boolean;
  timeSec?: number;
  /** Subtle idle breathing bounce (typically enabled in Arena, disabled for static board cache) */
  animateIdle?: boolean;
}

/**
 * Returns a tailored color palette for each of the 20 Archon 2D figures.
 * When `mimicShimmer` is true (Shapeshifter copying a Light unit or Elemental),
 * colors are remapped into unmistakable Dark-faction obsidian/crimson/violet tones.
 */
export function getFigurePalette(
  unitId: UnitTypeId,
  side: Side,
  mimicShimmer = false,
  hitFlash = false
): FigurePalette {
  if (hitFlash) {
    return {
      ink: '#7f1d1d',
      primary: '#ffffff',
      secondary: '#fecaca',
      accent: '#fef08a',
      glow: '#ffffff',
      detail: '#fee2e2',
      baseFill: 'rgba(254, 202, 202, 0.55)',
      baseRim: '#ffffff',
      isDarkMimic: mimicShimmer,
    };
  }

  if (mimicShimmer) {
    return {
      ink: '#09030f',
      primary: '#2e103d',
      secondary: '#170821',
      accent: '#e11d48',
      glow: '#f0abfc',
      detail: '#6b21a8',
      baseFill: 'rgba(59, 7, 100, 0.52)',
      baseRim: '#f43f5e',
      isDarkMimic: true,
    };
  }

  switch (unitId) {
    // ── LIGHT FACTION ────────────────────────────────────────────────────────
    case 'wizard':
      return {
        ink: '#0f172a',
        primary: '#f8fafc',
        secondary: '#cbd5e1',
        accent: '#f59e0b',
        glow: '#38bdf8',
        detail: '#fde68a',
        baseFill: 'rgba(251, 191, 36, 0.24)',
        baseRim: '#fde68a',
        isDarkMimic: false,
      };
    case 'djinni':
      return {
        ink: '#0c1b33',
        primary: '#38bdf8',
        secondary: '#0284c7',
        accent: '#fbbf24',
        glow: '#fef08a',
        detail: '#e0f2fe',
        baseFill: 'rgba(56, 189, 248, 0.26)',
        baseRim: '#fde68a',
        isDarkMimic: false,
      };
    case 'phoenix':
      return {
        ink: '#450a0a',
        primary: '#f97316',
        secondary: '#dc2626',
        accent: '#facc15',
        glow: '#fef08a',
        detail: '#fb923c',
        baseFill: 'rgba(249, 115, 22, 0.28)',
        baseRim: '#fde047',
        isDarkMimic: false,
      };
    case 'unicorn':
      return {
        ink: '#1e293b',
        primary: '#f8fafc',
        secondary: '#cbd5e1',
        accent: '#fbbf24',
        glow: '#7dd3fc',
        detail: '#e2e8f0',
        baseFill: 'rgba(254, 240, 138, 0.24)',
        baseRim: '#f8fafc',
        isDarkMimic: false,
      };
    case 'golem':
      return {
        ink: '#1c1917',
        primary: '#a8a29e',
        secondary: '#78716c',
        accent: '#f59e0b',
        glow: '#fde047',
        detail: '#d6d3d1',
        baseFill: 'rgba(245, 158, 11, 0.24)',
        baseRim: '#fcd34d',
        isDarkMimic: false,
      };
    case 'valkyrie':
      return {
        ink: '#0f172a',
        primary: '#e2e8f0',
        secondary: '#94a3b8',
        accent: '#fbbf24',
        glow: '#fef9c3',
        detail: '#f8fafc',
        baseFill: 'rgba(251, 191, 36, 0.24)',
        baseRim: '#fef08a',
        isDarkMimic: false,
      };
    case 'archer':
      return {
        ink: '#0f172a',
        primary: '#16a34a',
        secondary: '#166534',
        accent: '#fbbf24',
        glow: '#fef08a',
        detail: '#fde68a',
        baseFill: 'rgba(251, 191, 36, 0.22)',
        baseRim: '#fde68a',
        isDarkMimic: false,
      };
    case 'knight':
      return {
        ink: '#0f172a',
        primary: '#e2e8f0',
        secondary: '#64748b',
        accent: '#fbbf24',
        glow: '#38bdf8',
        detail: '#2563eb',
        baseFill: 'rgba(251, 191, 36, 0.24)',
        baseRim: '#fde68a',
        isDarkMimic: false,
      };

    // ── DARK FACTION ─────────────────────────────────────────────────────────
    case 'sorceress':
      return {
        ink: '#09040e',
        primary: '#4c1d95',
        secondary: '#1e1b4b',
        accent: '#f43f5e',
        glow: '#e879f9',
        detail: '#e9d5ff',
        baseFill: 'rgba(159, 18, 57, 0.34)',
        baseRim: '#fb7185',
        isDarkMimic: false,
      };
    case 'dragon':
      return {
        ink: '#09040a',
        primary: '#991b1b',
        secondary: '#450a0a',
        accent: '#fb923c',
        glow: '#fde047',
        detail: '#27272a',
        baseFill: 'rgba(153, 27, 27, 0.36)',
        baseRim: '#fb7185',
        isDarkMimic: false,
      };
    case 'shapeshifter':
      return {
        ink: '#09030f',
        primary: '#7e22ce',
        secondary: '#3b0764',
        accent: '#f472b6',
        glow: '#f5d0fe',
        detail: '#c084fc',
        baseFill: 'rgba(126, 34, 206, 0.36)',
        baseRim: '#e879f9',
        isDarkMimic: false,
      };
    case 'basilisk':
      return {
        ink: '#052e16',
        primary: '#15803d',
        secondary: '#14532d',
        accent: '#a3e635',
        glow: '#facc15',
        detail: '#3f3f46',
        baseFill: 'rgba(159, 18, 57, 0.30)',
        baseRim: '#fb7185',
        isDarkMimic: false,
      };
    case 'troll':
      return {
        ink: '#0f172a',
        primary: '#475569',
        secondary: '#334155',
        accent: '#a16207',
        glow: '#f43f5e',
        detail: '#cbd5e1',
        baseFill: 'rgba(159, 18, 57, 0.30)',
        baseRim: '#fb7185',
        isDarkMimic: false,
      };
    case 'banshee':
      return {
        ink: '#0f172a',
        primary: '#6366f1',
        secondary: '#312e81',
        accent: '#a5f3fc',
        glow: '#c4b5fd',
        detail: '#e0e7ff',
        baseFill: 'rgba(99, 102, 241, 0.32)',
        baseRim: '#fb7185',
        isDarkMimic: false,
      };
    case 'manticore':
      return {
        ink: '#1c0a0a',
        primary: '#b45309',
        secondary: '#78350f',
        accent: '#e11d48',
        glow: '#fde047',
        detail: '#451a03',
        baseFill: 'rgba(159, 18, 57, 0.32)',
        baseRim: '#fb7185',
        isDarkMimic: false,
      };
    case 'goblin':
      return {
        ink: '#090e0a',
        primary: '#4d7c0f',
        secondary: '#365314',
        accent: '#94a3b8',
        glow: '#facc15',
        detail: '#7f1d1d',
        baseFill: 'rgba(159, 18, 57, 0.30)',
        baseRim: '#fb7185',
        isDarkMimic: false,
      };

    // ── ELEMENTALS ───────────────────────────────────────────────────────────
    case 'elem_air':
      return {
        ink: '#0c4a6e',
        primary: '#bae6fd',
        secondary: '#38bdf8',
        accent: '#f8fafc',
        glow: '#e0f2fe',
        detail: '#7dd3fc',
        baseFill: 'rgba(56, 189, 248, 0.28)',
        baseRim: '#7dd3fc',
        isDarkMimic: false,
      };
    case 'elem_water':
      return {
        ink: '#082f49',
        primary: '#0284c7',
        secondary: '#0369a1',
        accent: '#67e8f9',
        glow: '#cffafe',
        detail: '#38bdf8',
        baseFill: 'rgba(14, 165, 233, 0.30)',
        baseRim: '#67e8f9',
        isDarkMimic: false,
      };
    case 'elem_earth':
      return {
        ink: '#1c1917',
        primary: '#78716c',
        secondary: '#44403c',
        accent: '#65a30d',
        glow: '#f59e0b',
        detail: '#a8a29e',
        baseFill: 'rgba(180, 83, 9, 0.28)',
        baseRim: '#fbbf24',
        isDarkMimic: false,
      };
    case 'elem_fire':
      return {
        ink: '#450a0a',
        primary: '#ea580c',
        secondary: '#b91c1c',
        accent: '#facc15',
        glow: '#fef08a',
        detail: '#fb923c',
        baseFill: 'rgba(234, 88, 12, 0.30)',
        baseRim: '#fde047',
        isDarkMimic: false,
      };
  }

  // Unreachable fallback (keeps TypeScript exhaustive even if Side is queried dynamically)
  return side === 'light'
    ? {
        ink: '#0f172a',
        primary: '#f8fafc',
        secondary: '#cbd5e1',
        accent: '#fbbf24',
        glow: '#fef08a',
        detail: '#e2e8f0',
        baseFill: 'rgba(251, 191, 36, 0.24)',
        baseRim: '#fde68a',
        isDarkMimic: false,
      }
    : {
        ink: '#09040e',
        primary: '#334155',
        secondary: '#0f172a',
        accent: '#f43f5e',
        glow: '#e879f9',
        detail: '#64748b',
        baseFill: 'rgba(159, 18, 57, 0.32)',
        baseRim: '#fb7185',
        isDarkMimic: false,
      };
}

/** Helper to draw a rounded rectangle path without relying on ctx.roundRect */
function roundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  rad: number
): void {
  const cr = Math.min(rad, w / 2, h / 2);
  ctx.moveTo(x + cr, y);
  ctx.lineTo(x + w - cr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + cr);
  ctx.lineTo(x + w, y + h - cr);
  ctx.quadraticCurveTo(x + w, y + h, x + w - cr, y + h);
  ctx.lineTo(x + cr, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - cr);
  ctx.lineTo(x, y + cr);
  ctx.quadraticCurveTo(x, y, x + cr, y);
  ctx.closePath();
}

/** Helper to fill & stroke the current path cleanly with dark ink outline */
function fillStroke(
  ctx: CanvasRenderingContext2D,
  fill: string | CanvasGradient,
  stroke: string,
  lineWidth: number
): void {
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = stroke;
  ctx.lineWidth = lineWidth;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.stroke();
}

/**
 * Draws a rich, full-character 2D fantasy figure centered at (0, 0) within radius `r`.
 * Assumes the caller has already translated to the figure's center (cx, cy).
 */
export function drawUnitFigure2D(
  ctx: CanvasRenderingContext2D,
  unitId: UnitTypeId,
  side: Side,
  r: number,
  opts: DrawUnitFigure2DOptions = {}
): void {
  const pal = getFigurePalette(unitId, side, opts.mimicShimmer, opts.hitFlash);
  const t = opts.timeSec ?? 0;
  const lw = Math.max(1.25, r * 0.062);

  ctx.save();

  // Subtle grounded faction base ellipse under feet so team affiliation pops on every tile
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(0, r * 0.68, r * 0.72, r * 0.26, 0, 0, Math.PI * 2);
  ctx.fillStyle = pal.baseFill;
  ctx.fill();
  ctx.strokeStyle = pal.baseRim;
  ctx.lineWidth = Math.max(1.2, r * 0.055);
  ctx.stroke();
  ctx.restore();

  // Gentle upright breathing motion when live in Arena
  const bobY = opts.animateIdle && !opts.defeated ? Math.sin(t * 4.4) * r * 0.035 : 0;
  ctx.translate(0, bobY);

  // Horizontal mirror for left-facing figures (keeps characters upright!)
  if (opts.flipX) {
    ctx.scale(-1, 1);
  }

  switch (unitId) {
    case 'wizard':
      drawWizard(ctx, r, pal, lw);
      break;
    case 'djinni':
      drawDjinni(ctx, r, pal, lw);
      break;
    case 'phoenix':
      drawPhoenix(ctx, r, pal, lw);
      break;
    case 'unicorn':
      drawUnicorn(ctx, r, pal, lw);
      break;
    case 'golem':
      drawGolem(ctx, r, pal, lw);
      break;
    case 'valkyrie':
      drawValkyrie(ctx, r, pal, lw);
      break;
    case 'archer':
      drawArcher(ctx, r, pal, lw);
      break;
    case 'knight':
      drawKnight(ctx, r, pal, lw);
      break;
    case 'sorceress':
      drawSorceress(ctx, r, pal, lw);
      break;
    case 'dragon':
      drawDragon(ctx, r, pal, lw);
      break;
    case 'shapeshifter':
      drawShapeshifter(ctx, r, pal, lw);
      break;
    case 'basilisk':
      drawBasilisk(ctx, r, pal, lw);
      break;
    case 'troll':
      drawTroll(ctx, r, pal, lw);
      break;
    case 'banshee':
      drawBanshee(ctx, r, pal, lw);
      break;
    case 'manticore':
      drawManticore(ctx, r, pal, lw);
      break;
    case 'goblin':
      drawGoblin(ctx, r, pal, lw);
      break;
    case 'elem_air':
      drawAirElemental(ctx, r, pal, lw);
      break;
    case 'elem_water':
      drawWaterElemental(ctx, r, pal, lw);
      break;
    case 'elem_earth':
      drawEarthElemental(ctx, r, pal, lw);
      break;
    case 'elem_fire':
      drawFireElemental(ctx, r, pal, lw);
      break;
  }

  ctx.restore();
}

// =============================================================================
// LIGHT FACTION (8)
// =============================================================================

function drawWizard(
  ctx: CanvasRenderingContext2D,
  r: number,
  pal: FigurePalette,
  lw: number
): void {
  // Back cape
  ctx.beginPath();
  ctx.moveTo(-r * 0.16, -r * 0.2);
  ctx.quadraticCurveTo(-r * 0.72, r * 0.1, -r * 0.62, r * 0.66);
  ctx.lineTo(-r * 0.12, r * 0.68);
  ctx.closePath();
  fillStroke(ctx, pal.secondary, pal.ink, lw);

  // Flowing white-gold robe
  ctx.beginPath();
  ctx.moveTo(-r * 0.24, -r * 0.22);
  ctx.lineTo(r * 0.22, -r * 0.2);
  ctx.lineTo(r * 0.44, r * 0.68);
  ctx.lineTo(-r * 0.44, r * 0.68);
  ctx.closePath();
  fillStroke(ctx, pal.primary, pal.ink, lw);

  // Gold center stole & hem trim
  ctx.beginPath();
  ctx.moveTo(-r * 0.08, -r * 0.18);
  ctx.lineTo(r * 0.1, -r * 0.18);
  ctx.lineTo(r * 0.14, r * 0.66);
  ctx.lineTo(-r * 0.1, r * 0.66);
  ctx.closePath();
  ctx.fillStyle = pal.accent;
  ctx.fill();

  // Raised casting sleeve
  ctx.beginPath();
  ctx.moveTo(r * 0.12, -r * 0.12);
  ctx.lineTo(r * 0.56, -r * 0.02);
  ctx.lineTo(r * 0.48, r * 0.24);
  ctx.lineTo(r * 0.12, r * 0.14);
  ctx.closePath();
  fillStroke(ctx, pal.primary, pal.ink, lw);

  // Arcane staff
  ctx.beginPath();
  ctx.moveTo(r * 0.54, r * 0.72);
  ctx.lineTo(r * 0.62, -r * 0.52);
  ctx.strokeStyle = pal.ink;
  ctx.lineWidth = lw * 2.2;
  ctx.stroke();
  ctx.strokeStyle = pal.accent;
  ctx.lineWidth = lw * 1.15;
  ctx.stroke();

  // Glowing crystal orb atop staff
  const orb = ctx.createRadialGradient(r * 0.62, -r * 0.58, r * 0.02, r * 0.62, -r * 0.58, r * 0.24);
  orb.addColorStop(0, '#ffffff');
  orb.addColorStop(0.45, pal.glow);
  orb.addColorStop(1, 'rgba(56, 189, 248, 0)');
  ctx.fillStyle = orb;
  ctx.beginPath();
  ctx.arc(r * 0.62, -r * 0.58, r * 0.24, 0, Math.PI * 2);
  ctx.fill();

  ctx.beginPath();
  ctx.arc(r * 0.62, -r * 0.58, r * 0.12, 0, Math.PI * 2);
  fillStroke(ctx, pal.glow, pal.ink, lw * 0.8);

  // Face & flowing silver beard
  ctx.beginPath();
  ctx.arc(0, -r * 0.34, r * 0.19, 0, Math.PI * 2);
  fillStroke(ctx, pal.detail, pal.ink, lw);

  ctx.beginPath();
  ctx.moveTo(-r * 0.15, -r * 0.26);
  ctx.quadraticCurveTo(r * 0.04, r * 0.18, r * 0.16, -r * 0.26);
  ctx.closePath();
  fillStroke(ctx, pal.primary, pal.ink, lw * 0.85);

  // Glowing arcane eyes
  ctx.fillStyle = pal.glow;
  ctx.beginPath();
  ctx.arc(r * 0.08, -r * 0.36, r * 0.045, 0, Math.PI * 2);
  ctx.fill();

  // Pointed Wizard Hat
  ctx.beginPath();
  ctx.moveTo(-r * 0.44, -r * 0.42);
  ctx.quadraticCurveTo(0, -r * 0.54, r * 0.42, -r * 0.42);
  ctx.quadraticCurveTo(0, -r * 0.34, -r * 0.44, -r * 0.42);
  ctx.closePath();
  fillStroke(ctx, pal.secondary, pal.ink, lw);

  ctx.beginPath();
  ctx.moveTo(-r * 0.26, -r * 0.44);
  ctx.quadraticCurveTo(-r * 0.16, -r * 0.82, -r * 0.34, -r * 0.94);
  ctx.quadraticCurveTo(r * 0.1, -r * 0.82, r * 0.24, -r * 0.44);
  ctx.closePath();
  fillStroke(ctx, pal.primary, pal.ink, lw);

  // Gold hatband
  ctx.beginPath();
  ctx.moveTo(-r * 0.23, -r * 0.46);
  ctx.lineTo(r * 0.22, -r * 0.46);
  ctx.strokeStyle = pal.accent;
  ctx.lineWidth = lw * 1.5;
  ctx.stroke();
}

function drawDjinni(
  ctx: CanvasRenderingContext2D,
  r: number,
  pal: FigurePalette,
  lw: number
): void {
  // Swirling magical vapor tail
  ctx.beginPath();
  ctx.moveTo(-r * 0.18, r * 0.18);
  ctx.bezierCurveTo(-r * 0.46, r * 0.42, r * 0.25, r * 0.52, -r * 0.22, r * 0.72);
  ctx.bezierCurveTo(r * 0.32, r * 0.72, r * 0.46, r * 0.42, r * 0.22, r * 0.18);
  ctx.closePath();
  fillStroke(ctx, pal.detail, pal.ink, lw);

  // Muscular torso
  ctx.beginPath();
  ctx.moveTo(-r * 0.42, -r * 0.24);
  ctx.lineTo(r * 0.42, -r * 0.24);
  ctx.lineTo(r * 0.22, r * 0.24);
  ctx.lineTo(-r * 0.22, r * 0.24);
  ctx.closePath();
  fillStroke(ctx, pal.primary, pal.ink, lw);

  // Golden sash belt
  ctx.beginPath();
  ctx.moveTo(-r * 0.26, r * 0.14);
  ctx.lineTo(r * 0.26, r * 0.14);
  ctx.lineTo(r * 0.22, r * 0.28);
  ctx.lineTo(-r * 0.22, r * 0.28);
  ctx.closePath();
  fillStroke(ctx, pal.accent, pal.ink, lw * 0.85);

  // Raised heroic arms + golden bracers
  ctx.beginPath();
  ctx.moveTo(-r * 0.36, -r * 0.2);
  ctx.lineTo(-r * 0.66, -r * 0.04);
  ctx.lineTo(-r * 0.54, -r * 0.36);
  ctx.lineTo(-r * 0.38, -r * 0.32);
  ctx.lineTo(-r * 0.46, -r * 0.14);
  ctx.lineTo(-r * 0.28, -r * 0.04);
  ctx.closePath();
  fillStroke(ctx, pal.secondary, pal.ink, lw);

  ctx.beginPath();
  ctx.moveTo(r * 0.34, -r * 0.2);
  ctx.lineTo(r * 0.66, -r * 0.06);
  ctx.lineTo(r * 0.62, -r * 0.42);
  ctx.lineTo(r * 0.46, -r * 0.4);
  ctx.lineTo(r * 0.48, -r * 0.14);
  ctx.lineTo(r * 0.26, -r * 0.04);
  ctx.closePath();
  fillStroke(ctx, pal.primary, pal.ink, lw);

  // Golden wrist bracers
  ctx.fillStyle = pal.accent;
  ctx.fillRect(-r * 0.56, -r * 0.34, r * 0.18, r * 0.11);
  ctx.fillRect(r * 0.46, -r * 0.38, r * 0.18, r * 0.11);

  // Head
  ctx.beginPath();
  ctx.arc(0, -r * 0.42, r * 0.19, 0, Math.PI * 2);
  fillStroke(ctx, pal.primary, pal.ink, lw);

  // Glowing eyes
  ctx.fillStyle = pal.glow;
  ctx.beginPath();
  ctx.arc(r * 0.06, -r * 0.43, r * 0.045, 0, Math.PI * 2);
  ctx.arc(-r * 0.06, -r * 0.43, r * 0.04, 0, Math.PI * 2);
  ctx.fill();

  // Ornate turban + jewel
  ctx.beginPath();
  ctx.ellipse(0, -r * 0.62, r * 0.28, r * 0.2, 0, 0, Math.PI * 2);
  fillStroke(ctx, pal.detail, pal.ink, lw);

  ctx.beginPath();
  ctx.moveTo(0, -r * 0.72);
  ctx.lineTo(r * 0.09, -r * 0.6);
  ctx.lineTo(0, -r * 0.48);
  ctx.lineTo(-r * 0.09, -r * 0.6);
  ctx.closePath();
  fillStroke(ctx, pal.accent, pal.ink, lw * 0.75);

  // Crackling lightning arc from right hand
  ctx.beginPath();
  ctx.moveTo(r * 0.56, -r * 0.48);
  ctx.lineTo(r * 0.72, -r * 0.64);
  ctx.lineTo(r * 0.58, -r * 0.7);
  ctx.lineTo(r * 0.78, -r * 0.88);
  ctx.strokeStyle = pal.glow;
  ctx.lineWidth = lw * 1.4;
  ctx.stroke();
}

function drawPhoenix(
  ctx: CanvasRenderingContext2D,
  r: number,
  pal: FigurePalette,
  lw: number
): void {
  // Sweeping flame tail feathers
  ctx.beginPath();
  ctx.moveTo(-r * 0.1, r * 0.18);
  ctx.quadraticCurveTo(-r * 0.46, r * 0.52, -r * 0.72, r * 0.72);
  ctx.quadraticCurveTo(-r * 0.22, r * 0.68, 0, r * 0.44);
  ctx.quadraticCurveTo(-r * 0.18, r * 0.78, -r * 0.36, r * 0.86);
  ctx.quadraticCurveTo(r * 0.12, r * 0.76, r * 0.2, r * 0.34);
  ctx.closePath();
  fillStroke(ctx, pal.secondary, pal.ink, lw);

  // Left (back) wing spread wide
  ctx.beginPath();
  ctx.moveTo(-r * 0.1, -r * 0.1);
  ctx.quadraticCurveTo(-r * 0.55, -r * 0.72, -r * 0.9, -r * 0.42);
  ctx.lineTo(-r * 0.68, -r * 0.24);
  ctx.lineTo(-r * 0.82, -r * 0.08);
  ctx.lineTo(-r * 0.56, 0);
  ctx.lineTo(-r * 0.68, r * 0.16);
  ctx.lineTo(-r * 0.22, r * 0.16);
  ctx.closePath();
  fillStroke(ctx, pal.secondary, pal.ink, lw);

  // Right (front) wing spread high
  ctx.beginPath();
  ctx.moveTo(r * 0.08, -r * 0.12);
  ctx.quadraticCurveTo(r * 0.48, -r * 0.78, r * 0.9, -r * 0.52);
  ctx.lineTo(r * 0.68, -r * 0.28);
  ctx.lineTo(r * 0.84, -r * 0.12);
  ctx.lineTo(r * 0.58, 0);
  ctx.lineTo(r * 0.72, r * 0.16);
  ctx.lineTo(r * 0.18, r * 0.18);
  ctx.closePath();
  fillStroke(ctx, pal.primary, pal.ink, lw);

  // Golden wing inner plumes
  ctx.beginPath();
  ctx.moveTo(r * 0.12, -r * 0.08);
  ctx.quadraticCurveTo(r * 0.42, -r * 0.54, r * 0.68, -r * 0.38);
  ctx.lineTo(r * 0.44, -r * 0.04);
  ctx.closePath();
  ctx.fillStyle = pal.accent;
  ctx.fill();

  // Fiery chest & arched neck
  ctx.beginPath();
  ctx.ellipse(0, r * 0.06, r * 0.24, r * 0.34, 0.12, 0, Math.PI * 2);
  fillStroke(ctx, pal.primary, pal.ink, lw);

  ctx.beginPath();
  ctx.ellipse(r * 0.04, r * 0.08, r * 0.13, r * 0.22, 0.12, 0, Math.PI * 2);
  ctx.fillStyle = pal.glow;
  ctx.fill();

  // Head & royal flame crest
  ctx.beginPath();
  ctx.arc(r * 0.14, -r * 0.38, r * 0.17, 0, Math.PI * 2);
  fillStroke(ctx, pal.accent, pal.ink, lw);

  ctx.beginPath();
  ctx.moveTo(r * 0.08, -r * 0.52);
  ctx.lineTo(-r * 0.14, -r * 0.86);
  ctx.lineTo(r * 0.08, -r * 0.68);
  ctx.lineTo(r * 0.06, -r * 0.9);
  ctx.lineTo(r * 0.22, -r * 0.54);
  ctx.closePath();
  fillStroke(ctx, pal.glow, pal.ink, lw * 0.85);

  // Sharp golden beak
  ctx.beginPath();
  ctx.moveTo(r * 0.28, -r * 0.42);
  ctx.lineTo(r * 0.52, -r * 0.34);
  ctx.lineTo(r * 0.26, -r * 0.28);
  ctx.closePath();
  fillStroke(ctx, pal.glow, pal.ink, lw * 0.8);

  // Eye
  ctx.fillStyle = pal.ink;
  ctx.beginPath();
  ctx.arc(r * 0.2, -r * 0.4, r * 0.04, 0, Math.PI * 2);
  ctx.fill();
}

function drawUnicorn(
  ctx: CanvasRenderingContext2D,
  r: number,
  pal: FigurePalette,
  lw: number
): void {
  // Flowing silver-gold tail
  ctx.beginPath();
  ctx.moveTo(-r * 0.44, r * 0.06);
  ctx.quadraticCurveTo(-r * 0.84, r * 0.08, -r * 0.78, r * 0.52);
  ctx.quadraticCurveTo(-r * 0.54, r * 0.38, -r * 0.42, r * 0.22);
  ctx.closePath();
  fillStroke(ctx, pal.accent, pal.ink, lw);

  // Hind legs
  ctx.beginPath();
  ctx.moveTo(-r * 0.46, r * 0.14);
  ctx.lineTo(-r * 0.56, r * 0.68);
  ctx.lineTo(-r * 0.38, r * 0.68);
  ctx.lineTo(-r * 0.26, r * 0.26);
  ctx.closePath();
  fillStroke(ctx, pal.secondary, pal.ink, lw);

  // Rearing muscular horse body
  ctx.beginPath();
  ctx.ellipse(-r * 0.08, r * 0.06, r * 0.42, r * 0.26, -0.35, 0, Math.PI * 2);
  fillStroke(ctx, pal.primary, pal.ink, lw);

  // Prancing front legs
  ctx.beginPath();
  ctx.moveTo(r * 0.14, r * 0.06);
  ctx.lineTo(r * 0.44, r * 0.26);
  ctx.lineTo(r * 0.36, r * 0.66);
  ctx.lineTo(r * 0.22, r * 0.64);
  ctx.lineTo(r * 0.26, r * 0.3);
  ctx.lineTo(r * 0.02, r * 0.18);
  ctx.closePath();
  fillStroke(ctx, pal.primary, pal.ink, lw);

  ctx.beginPath();
  ctx.moveTo(r * 0.24, -r * 0.02);
  ctx.lineTo(r * 0.62, r * 0.02);
  ctx.lineTo(r * 0.72, r * 0.3);
  ctx.lineTo(r * 0.56, r * 0.34);
  ctx.lineTo(r * 0.48, r * 0.14);
  ctx.lineTo(r * 0.18, r * 0.12);
  ctx.closePath();
  fillStroke(ctx, pal.primary, pal.ink, lw);

  // Golden hooves
  ctx.fillStyle = pal.accent;
  ctx.fillRect(-r * 0.56, r * 0.6, r * 0.18, r * 0.1);
  ctx.fillRect(r * 0.22, r * 0.58, r * 0.16, r * 0.1);

  // Arched neck & flowing mane
  ctx.beginPath();
  ctx.moveTo(r * 0.02, -r * 0.1);
  ctx.quadraticCurveTo(-r * 0.26, -r * 0.44, r * 0.08, -r * 0.62);
  ctx.lineTo(r * 0.2, -r * 0.44);
  ctx.lineTo(r * 0.06, -r * 0.14);
  ctx.closePath();
  fillStroke(ctx, pal.accent, pal.ink, lw);

  ctx.beginPath();
  ctx.moveTo(r * 0.02, -r * 0.08);
  ctx.lineTo(r * 0.18, -r * 0.56);
  ctx.lineTo(r * 0.4, -r * 0.46);
  ctx.lineTo(r * 0.32, 0);
  ctx.closePath();
  fillStroke(ctx, pal.primary, pal.ink, lw);

  // Equine head & muzzle
  ctx.beginPath();
  ctx.moveTo(r * 0.14, -r * 0.58);
  ctx.lineTo(r * 0.38, -r * 0.56);
  ctx.lineTo(r * 0.62, -r * 0.34);
  ctx.lineTo(r * 0.5, -r * 0.22);
  ctx.lineTo(r * 0.22, -r * 0.34);
  ctx.closePath();
  fillStroke(ctx, pal.primary, pal.ink, lw);

  // Gleaming spiral horn
  ctx.beginPath();
  ctx.moveTo(r * 0.34, -r * 0.56);
  ctx.lineTo(r * 0.78, -r * 0.92);
  ctx.lineTo(r * 0.44, -r * 0.46);
  ctx.closePath();
  fillStroke(ctx, pal.accent, pal.ink, lw * 0.85);

  // Bright eye
  ctx.fillStyle = pal.glow;
  ctx.beginPath();
  ctx.arc(r * 0.36, -r * 0.44, r * 0.05, 0, Math.PI * 2);
  ctx.fill();
}

function drawGolem(
  ctx: CanvasRenderingContext2D,
  r: number,
  pal: FigurePalette,
  lw: number
): void {
  // Heavy stone legs
  ctx.beginPath();
  roundedRectPath(ctx, -r * 0.42, r * 0.24, r * 0.32, r * 0.46, r * 0.08);
  roundedRectPath(ctx, r * 0.1, r * 0.24, r * 0.32, r * 0.46, r * 0.08);
  fillStroke(ctx, pal.secondary, pal.ink, lw);

  // Hulking stone torso
  ctx.beginPath();
  ctx.moveTo(-r * 0.58, -r * 0.36);
  ctx.lineTo(r * 0.58, -r * 0.36);
  ctx.lineTo(r * 0.42, r * 0.32);
  ctx.lineTo(-r * 0.42, r * 0.32);
  ctx.closePath();
  fillStroke(ctx, pal.primary, pal.ink, lw);

  // Massive boulder shoulders & fists
  ctx.beginPath();
  roundedRectPath(ctx, -r * 0.78, -r * 0.28, r * 0.32, r * 0.66, r * 0.12);
  roundedRectPath(ctx, r * 0.46, -r * 0.28, r * 0.32, r * 0.66, r * 0.12);
  fillStroke(ctx, pal.secondary, pal.ink, lw);

  // Granite block head
  ctx.beginPath();
  roundedRectPath(ctx, -r * 0.24, -r * 0.68, r * 0.48, r * 0.38, r * 0.1);
  fillStroke(ctx, pal.primary, pal.ink, lw);

  // Glowing amber rune on chest
  ctx.beginPath();
  ctx.moveTo(0, -r * 0.2);
  ctx.lineTo(r * 0.18, 0);
  ctx.lineTo(0, r * 0.2);
  ctx.lineTo(-r * 0.18, 0);
  ctx.closePath();
  fillStroke(ctx, pal.glow, pal.accent, lw * 0.85);

  // Glowing eyes
  ctx.fillStyle = pal.glow;
  ctx.fillRect(-r * 0.14, -r * 0.54, r * 0.1, r * 0.08);
  ctx.fillRect(r * 0.05, -r * 0.54, r * 0.1, r * 0.08);
}

function drawValkyrie(
  ctx: CanvasRenderingContext2D,
  r: number,
  pal: FigurePalette,
  lw: number
): void {
  // Feathered back wings
  ctx.beginPath();
  ctx.moveTo(-r * 0.06, -r * 0.18);
  ctx.quadraticCurveTo(-r * 0.62, -r * 0.76, -r * 0.86, -r * 0.38);
  ctx.lineTo(-r * 0.64, -r * 0.12);
  ctx.lineTo(-r * 0.76, r * 0.12);
  ctx.lineTo(-r * 0.18, r * 0.12);
  ctx.closePath();
  fillStroke(ctx, pal.detail, pal.ink, lw);

  ctx.beginPath();
  ctx.moveTo(r * 0.06, -r * 0.18);
  ctx.quadraticCurveTo(r * 0.56, -r * 0.72, r * 0.76, -r * 0.34);
  ctx.lineTo(r * 0.5, r * 0.04);
  ctx.lineTo(r * 0.16, r * 0.1);
  ctx.closePath();
  fillStroke(ctx, pal.detail, pal.ink, lw);

  // Armored tunic & skirt
  ctx.beginPath();
  ctx.moveTo(-r * 0.22, -r * 0.24);
  ctx.lineTo(r * 0.22, -r * 0.24);
  ctx.lineTo(r * 0.34, r * 0.66);
  ctx.lineTo(-r * 0.34, r * 0.66);
  ctx.closePath();
  fillStroke(ctx, pal.primary, pal.ink, lw);

  // Gold breastplate
  ctx.beginPath();
  ctx.moveTo(-r * 0.2, -r * 0.24);
  ctx.lineTo(r * 0.2, -r * 0.24);
  ctx.lineTo(r * 0.14, r * 0.12);
  ctx.lineTo(-r * 0.14, r * 0.12);
  ctx.closePath();
  fillStroke(ctx, pal.accent, pal.ink, lw * 0.85);

  // Gleaming long spear
  ctx.beginPath();
  ctx.moveTo(-r * 0.22, r * 0.52);
  ctx.lineTo(r * 0.66, -r * 0.56);
  ctx.strokeStyle = pal.ink;
  ctx.lineWidth = lw * 2;
  ctx.stroke();
  ctx.strokeStyle = pal.accent;
  ctx.lineWidth = lw;
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(r * 0.56, -r * 0.44);
  ctx.lineTo(r * 0.86, -r * 0.8);
  ctx.lineTo(r * 0.72, -r * 0.4);
  ctx.closePath();
  fillStroke(ctx, pal.glow, pal.ink, lw * 0.8);

  // Round gold-rimmed shield
  ctx.beginPath();
  ctx.ellipse(-r * 0.26, r * 0.1, r * 0.22, r * 0.32, 0.15, 0, Math.PI * 2);
  fillStroke(ctx, pal.accent, pal.ink, lw);
  ctx.beginPath();
  ctx.ellipse(-r * 0.26, r * 0.1, r * 0.12, r * 0.19, 0.15, 0, Math.PI * 2);
  ctx.fillStyle = pal.primary;
  ctx.fill();

  // Head & winged helm
  ctx.beginPath();
  ctx.arc(0, -r * 0.44, r * 0.18, 0, Math.PI * 2);
  fillStroke(ctx, pal.secondary, pal.ink, lw);

  // Helm wings
  ctx.beginPath();
  ctx.moveTo(-r * 0.16, -r * 0.48);
  ctx.lineTo(-r * 0.42, -r * 0.78);
  ctx.lineTo(-r * 0.1, -r * 0.62);
  ctx.closePath();
  fillStroke(ctx, pal.accent, pal.ink, lw * 0.8);

  ctx.beginPath();
  ctx.moveTo(r * 0.16, -r * 0.48);
  ctx.lineTo(r * 0.4, -r * 0.78);
  ctx.lineTo(r * 0.1, -r * 0.62);
  ctx.closePath();
  fillStroke(ctx, pal.accent, pal.ink, lw * 0.8);
}

function drawArcher(
  ctx: CanvasRenderingContext2D,
  r: number,
  pal: FigurePalette,
  lw: number
): void {
  // Fluttering ranger cloak
  ctx.beginPath();
  ctx.moveTo(-r * 0.2, -r * 0.28);
  ctx.quadraticCurveTo(-r * 0.76, r * 0.05, -r * 0.68, r * 0.56);
  ctx.lineTo(-r * 0.24, r * 0.48);
  ctx.closePath();
  fillStroke(ctx, pal.secondary, pal.ink, lw);

  // Agile legs
  ctx.beginPath();
  ctx.moveTo(-r * 0.22, r * 0.22);
  ctx.lineTo(-r * 0.36, r * 0.68);
  ctx.lineTo(-r * 0.18, r * 0.68);
  ctx.lineTo(-r * 0.06, r * 0.28);
  ctx.closePath();
  fillStroke(ctx, pal.secondary, pal.ink, lw);

  ctx.beginPath();
  ctx.moveTo(r * 0.06, r * 0.22);
  ctx.lineTo(r * 0.3, r * 0.68);
  ctx.lineTo(r * 0.12, r * 0.68);
  ctx.lineTo(-r * 0.04, r * 0.28);
  ctx.closePath();
  fillStroke(ctx, pal.secondary, pal.ink, lw);

  // Ranger tunic
  ctx.beginPath();
  ctx.moveTo(-r * 0.26, -r * 0.24);
  ctx.lineTo(r * 0.18, -r * 0.22);
  ctx.lineTo(r * 0.24, r * 0.32);
  ctx.lineTo(-r * 0.3, r * 0.32);
  ctx.closePath();
  fillStroke(ctx, pal.primary, pal.ink, lw);

  // Hooded head
  ctx.beginPath();
  ctx.moveTo(-r * 0.32, -r * 0.24);
  ctx.quadraticCurveTo(-r * 0.38, -r * 0.68, r * 0.02, -r * 0.72);
  ctx.quadraticCurveTo(r * 0.26, -r * 0.66, r * 0.22, -r * 0.32);
  ctx.closePath();
  fillStroke(ctx, pal.primary, pal.ink, lw);

  // Face inside hood
  ctx.beginPath();
  ctx.arc(r * 0.06, -r * 0.44, r * 0.13, 0, Math.PI * 2);
  fillStroke(ctx, pal.detail, pal.ink, lw * 0.75);

  // Drawn recurve bow
  ctx.beginPath();
  ctx.moveTo(r * 0.38, -r * 0.66);
  ctx.quadraticCurveTo(r * 0.76, -r * 0.06, r * 0.38, r * 0.5);
  ctx.strokeStyle = pal.ink;
  ctx.lineWidth = lw * 2.4;
  ctx.stroke();
  ctx.strokeStyle = pal.accent;
  ctx.lineWidth = lw * 1.25;
  ctx.stroke();

  // Bowstring pulled back
  ctx.beginPath();
  ctx.moveTo(r * 0.38, -r * 0.64);
  ctx.lineTo(r * 0.06, -r * 0.08);
  ctx.lineTo(r * 0.38, r * 0.48);
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = lw * 0.65;
  ctx.stroke();

  // Nocked glowing arrow
  ctx.beginPath();
  ctx.moveTo(r * 0.06, -r * 0.08);
  ctx.lineTo(r * 0.84, -r * 0.08);
  ctx.strokeStyle = pal.glow;
  ctx.lineWidth = lw * 1.3;
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(r * 0.92, -r * 0.08);
  ctx.lineTo(r * 0.72, -r * 0.18);
  ctx.lineTo(r * 0.72, r * 0.02);
  ctx.closePath();
  fillStroke(ctx, pal.glow, pal.ink, lw * 0.7);
}

function drawKnight(
  ctx: CanvasRenderingContext2D,
  r: number,
  pal: FigurePalette,
  lw: number
): void {
  // Raised broadsword (behind/right)
  ctx.beginPath();
  ctx.moveTo(r * 0.46, -r * 0.02);
  ctx.lineTo(r * 0.72, -r * 0.78);
  ctx.lineTo(r * 0.56, -r * 0.84);
  ctx.lineTo(r * 0.34, -r * 0.06);
  ctx.closePath();
  fillStroke(ctx, pal.primary, pal.ink, lw);

  // Sword crossguard
  ctx.beginPath();
  ctx.moveTo(r * 0.24, -r * 0.12);
  ctx.lineTo(r * 0.58, r * 0.02);
  ctx.strokeStyle = pal.accent;
  ctx.lineWidth = lw * 2;
  ctx.stroke();

  // Armored greaves
  ctx.beginPath();
  roundedRectPath(ctx, -r * 0.32, r * 0.26, r * 0.24, r * 0.44, r * 0.06);
  roundedRectPath(ctx, r * 0.08, r * 0.26, r * 0.24, r * 0.44, r * 0.06);
  fillStroke(ctx, pal.secondary, pal.ink, lw);

  // Plate cuirass & blue/gold tabard
  ctx.beginPath();
  roundedRectPath(ctx, -r * 0.34, -r * 0.26, r * 0.68, r * 0.58, r * 0.12);
  fillStroke(ctx, pal.primary, pal.ink, lw);

  ctx.fillStyle = pal.detail;
  ctx.fillRect(-r * 0.16, -r * 0.16, r * 0.32, r * 0.46);

  // Plumed Greathelm
  ctx.beginPath();
  ctx.moveTo(-r * 0.08, -r * 0.68);
  ctx.quadraticCurveTo(-r * 0.52, -r * 0.88, -r * 0.58, -r * 0.42);
  ctx.quadraticCurveTo(-r * 0.36, -r * 0.52, -r * 0.14, -r * 0.48);
  ctx.closePath();
  fillStroke(ctx, pal.accent, pal.ink, lw * 0.85);

  ctx.beginPath();
  roundedRectPath(ctx, -r * 0.24, -r * 0.68, r * 0.48, r * 0.44, r * 0.12);
  fillStroke(ctx, pal.primary, pal.ink, lw);

  // Visor slit
  ctx.fillStyle = pal.ink;
  ctx.fillRect(-r * 0.12, -r * 0.5, r * 0.3, r * 0.08);
  ctx.fillStyle = pal.accent;
  ctx.fillRect(-r * 0.04, -r * 0.66, r * 0.08, r * 0.38);

  // Heater shield with golden sun emblem (front left)
  ctx.beginPath();
  ctx.moveTo(-r * 0.62, -r * 0.14);
  ctx.lineTo(-r * 0.06, -r * 0.14);
  ctx.lineTo(-r * 0.08, r * 0.28);
  ctx.quadraticCurveTo(-r * 0.34, r * 0.58, -r * 0.6, r * 0.28);
  ctx.closePath();
  fillStroke(ctx, pal.detail, pal.ink, lw);

  ctx.strokeStyle = pal.accent;
  ctx.lineWidth = lw * 1.1;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(-r * 0.34, r * 0.14, r * 0.1, 0, Math.PI * 2);
  ctx.fillStyle = pal.accent;
  ctx.fill();
}

// =============================================================================
// DARK FACTION (8)
// =============================================================================

function drawSorceress(
  ctx: CanvasRenderingContext2D,
  r: number,
  pal: FigurePalette,
  lw: number
): void {
  // High collared dark mantle
  ctx.beginPath();
  ctx.moveTo(-r * 0.52, -r * 0.58);
  ctx.lineTo(0, -r * 0.26);
  ctx.lineTo(r * 0.42, -r * 0.54);
  ctx.lineTo(r * 0.5, r * 0.66);
  ctx.lineTo(-r * 0.56, r * 0.66);
  ctx.closePath();
  fillStroke(ctx, pal.secondary, pal.ink, lw);

  // Sleek dark-violet gown
  ctx.beginPath();
  ctx.moveTo(-r * 0.22, -r * 0.22);
  ctx.lineTo(r * 0.22, -r * 0.22);
  ctx.lineTo(r * 0.38, r * 0.68);
  ctx.lineTo(-r * 0.38, r * 0.68);
  ctx.closePath();
  fillStroke(ctx, pal.primary, pal.ink, lw);

  // Crimson chest & waist sash
  ctx.beginPath();
  ctx.moveTo(0, -r * 0.16);
  ctx.lineTo(r * 0.14, r * 0.08);
  ctx.lineTo(0, r * 0.56);
  ctx.lineTo(-r * 0.14, r * 0.08);
  ctx.closePath();
  ctx.fillStyle = pal.accent;
  ctx.fill();

  // Twisted dark staff with blazing amethyst-crimson orb
  ctx.beginPath();
  ctx.moveTo(r * 0.5, r * 0.7);
  ctx.quadraticCurveTo(r * 0.66, r * 0.12, r * 0.58, -r * 0.52);
  ctx.strokeStyle = pal.ink;
  ctx.lineWidth = lw * 2.2;
  ctx.stroke();
  ctx.strokeStyle = pal.accent;
  ctx.lineWidth = lw;
  ctx.stroke();

  // Crescent prongs around staff orb
  ctx.beginPath();
  ctx.arc(r * 0.58, -r * 0.6, r * 0.17, 0.25 * Math.PI, 0.75 * Math.PI, true);
  ctx.strokeStyle = pal.accent;
  ctx.lineWidth = lw * 1.2;
  ctx.stroke();

  const orb = ctx.createRadialGradient(r * 0.58, -r * 0.6, r * 0.02, r * 0.58, -r * 0.6, r * 0.24);
  orb.addColorStop(0, '#ffffff');
  orb.addColorStop(0.45, pal.glow);
  orb.addColorStop(1, 'rgba(232, 121, 249, 0)');
  ctx.fillStyle = orb;
  ctx.beginPath();
  ctx.arc(r * 0.58, -r * 0.6, r * 0.24, 0, Math.PI * 2);
  ctx.fill();

  // Pale face
  ctx.beginPath();
  ctx.arc(0, -r * 0.38, r * 0.18, 0, Math.PI * 2);
  fillStroke(ctx, pal.detail, pal.ink, lw);

  // Glowing magenta eyes
  ctx.fillStyle = pal.accent;
  ctx.beginPath();
  ctx.arc(r * 0.07, -r * 0.4, r * 0.04, 0, Math.PI * 2);
  ctx.arc(-r * 0.06, -r * 0.4, r * 0.04, 0, Math.PI * 2);
  ctx.fill();

  // Horned arcane diadem / crown
  ctx.beginPath();
  ctx.moveTo(-r * 0.22, -r * 0.48);
  ctx.lineTo(-r * 0.44, -r * 0.9);
  ctx.lineTo(-r * 0.1, -r * 0.64);
  ctx.lineTo(0, -r * 0.84);
  ctx.lineTo(r * 0.1, -r * 0.64);
  ctx.lineTo(r * 0.44, -r * 0.9);
  ctx.lineTo(r * 0.22, -r * 0.48);
  ctx.closePath();
  fillStroke(ctx, pal.accent, pal.ink, lw * 0.85);
}

function drawDragon(
  ctx: CanvasRenderingContext2D,
  r: number,
  pal: FigurePalette,
  lw: number
): void {
  // Barbed curling tail
  ctx.beginPath();
  ctx.moveTo(-r * 0.28, r * 0.34);
  ctx.quadraticCurveTo(-r * 0.78, r * 0.54, -r * 0.74, r * 0.12);
  ctx.lineTo(-r * 0.88, r * 0.02);
  ctx.lineTo(-r * 0.6, r * 0.04);
  ctx.quadraticCurveTo(-r * 0.58, r * 0.34, -r * 0.18, r * 0.46);
  ctx.closePath();
  fillStroke(ctx, pal.secondary, pal.ink, lw);

  // Spread bat-like wyrm wings
  ctx.beginPath();
  ctx.moveTo(-r * 0.16, -r * 0.08);
  ctx.lineTo(-r * 0.86, -r * 0.76);
  ctx.quadraticCurveTo(-r * 0.64, -r * 0.3, -r * 0.84, -r * 0.06);
  ctx.quadraticCurveTo(-r * 0.54, -r * 0.1, -r * 0.54, r * 0.16);
  ctx.lineTo(-r * 0.14, r * 0.14);
  ctx.closePath();
  fillStroke(ctx, pal.secondary, pal.ink, lw);

  ctx.beginPath();
  ctx.moveTo(r * 0.04, -r * 0.12);
  ctx.lineTo(r * 0.52, -r * 0.82);
  ctx.quadraticCurveTo(r * 0.54, -r * 0.42, r * 0.72, -r * 0.22);
  ctx.lineTo(r * 0.22, r * 0.06);
  ctx.closePath();
  fillStroke(ctx, pal.primary, pal.ink, lw);

  // Scaled torso & plated belly
  ctx.beginPath();
  ctx.ellipse(-r * 0.06, r * 0.22, r * 0.34, r * 0.38, -0.25, 0, Math.PI * 2);
  fillStroke(ctx, pal.primary, pal.ink, lw);

  ctx.beginPath();
  ctx.ellipse(r * 0.04, r * 0.26, r * 0.16, r * 0.28, -0.2, 0, Math.PI * 2);
  ctx.fillStyle = pal.accent;
  ctx.fill();

  // Arched dragon neck & horned head
  ctx.beginPath();
  ctx.moveTo(-r * 0.12, -r * 0.06);
  ctx.quadraticCurveTo(-r * 0.06, -r * 0.44, r * 0.22, -r * 0.52);
  ctx.lineTo(r * 0.32, -r * 0.26);
  ctx.quadraticCurveTo(r * 0.18, -r * 0.1, r * 0.16, r * 0.06);
  ctx.closePath();
  fillStroke(ctx, pal.primary, pal.ink, lw);

  // Swept horns
  ctx.beginPath();
  ctx.moveTo(r * 0.18, -r * 0.5);
  ctx.lineTo(-r * 0.14, -r * 0.84);
  ctx.lineTo(r * 0.08, -r * 0.44);
  ctx.closePath();
  fillStroke(ctx, pal.detail, pal.ink, lw * 0.85);

  // Snout & fiery jaw
  ctx.beginPath();
  ctx.moveTo(r * 0.14, -r * 0.54);
  ctx.lineTo(r * 0.74, -r * 0.46);
  ctx.lineTo(r * 0.66, -r * 0.32);
  ctx.lineTo(r * 0.38, -r * 0.34);
  ctx.lineTo(r * 0.64, -r * 0.2);
  ctx.lineTo(r * 0.18, -r * 0.24);
  ctx.closePath();
  fillStroke(ctx, pal.primary, pal.ink, lw);

  // Ember flame breath flicker
  ctx.beginPath();
  ctx.moveTo(r * 0.58, -r * 0.32);
  ctx.lineTo(r * 0.88, -r * 0.28);
  ctx.lineTo(r * 0.64, -r * 0.2);
  ctx.closePath();
  ctx.fillStyle = pal.glow;
  ctx.fill();

  // Fierce glowing eye
  ctx.fillStyle = pal.glow;
  ctx.beginPath();
  ctx.arc(r * 0.32, -r * 0.44, r * 0.055, 0, Math.PI * 2);
  ctx.fill();
}

function drawShapeshifter(
  ctx: CanvasRenderingContext2D,
  r: number,
  pal: FigurePalette,
  lw: number
): void {
  // Swirling arcane aura ring
  ctx.beginPath();
  ctx.ellipse(0, r * 0.06, r * 0.68, r * 0.46, -0.35, 0, Math.PI * 2);
  ctx.strokeStyle = pal.accent;
  ctx.lineWidth = lw * 1.15;
  ctx.stroke();

  // Undulating shadow tentacles / morphing cloak
  ctx.beginPath();
  ctx.moveTo(-r * 0.24, -r * 0.36);
  ctx.quadraticCurveTo(-r * 0.74, -r * 0.1, -r * 0.62, r * 0.58);
  ctx.quadraticCurveTo(-r * 0.34, r * 0.44, -r * 0.24, r * 0.74);
  ctx.quadraticCurveTo(0, r * 0.52, r * 0.24, r * 0.74);
  ctx.quadraticCurveTo(r * 0.34, r * 0.42, r * 0.64, r * 0.56);
  ctx.quadraticCurveTo(r * 0.72, -r * 0.14, r * 0.24, -r * 0.36);
  ctx.closePath();
  fillStroke(ctx, pal.secondary, pal.ink, lw);

  // Spectral hooded torso
  ctx.beginPath();
  ctx.moveTo(0, -r * 0.8);
  ctx.quadraticCurveTo(r * 0.44, -r * 0.56, r * 0.36, r * 0.32);
  ctx.quadraticCurveTo(0, r * 0.54, -r * 0.36, r * 0.32);
  ctx.quadraticCurveTo(-r * 0.44, -r * 0.56, 0, -r * 0.8);
  ctx.closePath();
  fillStroke(ctx, pal.primary, pal.ink, lw);

  // Void face cavity
  ctx.beginPath();
  ctx.ellipse(0, -r * 0.36, r * 0.2, r * 0.22, 0, 0, Math.PI * 2);
  ctx.fillStyle = pal.ink;
  ctx.fill();

  // Glowing twin eyes
  ctx.fillStyle = pal.glow;
  ctx.beginPath();
  ctx.ellipse(-r * 0.08, -r * 0.38, r * 0.055, r * 0.035, 0.2, 0, Math.PI * 2);
  ctx.ellipse(r * 0.08, -r * 0.38, r * 0.055, r * 0.035, -0.2, 0, Math.PI * 2);
  ctx.fill();

  // Prismatic core diamond on chest
  ctx.beginPath();
  ctx.moveTo(0, -r * 0.04);
  ctx.lineTo(r * 0.18, r * 0.14);
  ctx.lineTo(0, r * 0.34);
  ctx.lineTo(-r * 0.18, r * 0.14);
  ctx.closePath();
  fillStroke(ctx, pal.glow, pal.accent, lw * 0.9);
}

function drawBasilisk(
  ctx: CanvasRenderingContext2D,
  r: number,
  pal: FigurePalette,
  lw: number
): void {
  // Coiled armored tail
  ctx.beginPath();
  ctx.moveTo(-r * 0.28, r * 0.2);
  ctx.quadraticCurveTo(-r * 0.84, r * 0.34, -r * 0.82, -r * 0.08);
  ctx.quadraticCurveTo(-r * 0.62, r * 0.14, -r * 0.3, r * 0.02);
  ctx.closePath();
  fillStroke(ctx, pal.secondary, pal.ink, lw);

  // Dorsal venom spikes
  ctx.beginPath();
  for (let i = 0; i < 4; i++) {
    const sx = -r * 0.44 + i * r * 0.2;
    const sy = r * 0.02 - i * r * 0.06;
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx - r * 0.04, sy - r * 0.28);
    ctx.lineTo(sx + r * 0.12, sy - r * 0.04);
  }
  ctx.closePath();
  fillStroke(ctx, pal.accent, pal.ink, lw * 0.8);

  // Heavy scaly reptile body
  ctx.beginPath();
  ctx.ellipse(-r * 0.08, r * 0.22, r * 0.48, r * 0.26, -0.1, 0, Math.PI * 2);
  fillStroke(ctx, pal.primary, pal.ink, lw);

  // Clawed legs
  ctx.beginPath();
  roundedRectPath(ctx, -r * 0.44, r * 0.32, r * 0.2, r * 0.36, r * 0.06);
  roundedRectPath(ctx, r * 0.08, r * 0.32, r * 0.22, r * 0.36, r * 0.06);
  fillStroke(ctx, pal.secondary, pal.ink, lw);

  // Armored head & crest
  ctx.beginPath();
  ctx.moveTo(r * 0.14, -r * 0.26);
  ctx.lineTo(r * 0.44, -r * 0.46);
  ctx.lineTo(r * 0.82, -r * 0.14);
  ctx.lineTo(r * 0.72, r * 0.06);
  ctx.lineTo(r * 0.2, r * 0.12);
  ctx.closePath();
  fillStroke(ctx, pal.primary, pal.ink, lw);

  // Toxic glowing eye & fangs
  ctx.fillStyle = pal.glow;
  ctx.beginPath();
  ctx.arc(r * 0.48, -r * 0.2, r * 0.075, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = pal.ink;
  ctx.fillRect(r * 0.47, -r * 0.25, r * 0.03, r * 0.1);

  // Forked tongue
  ctx.beginPath();
  ctx.moveTo(r * 0.76, -r * 0.04);
  ctx.lineTo(r * 0.94, -r * 0.06);
  ctx.moveTo(r * 0.88, -r * 0.05);
  ctx.lineTo(r * 0.96, r * 0.04);
  ctx.strokeStyle = '#f43f5e';
  ctx.lineWidth = lw * 0.85;
  ctx.stroke();
}

function drawTroll(
  ctx: CanvasRenderingContext2D,
  r: number,
  pal: FigurePalette,
  lw: number
): void {
  // Giant spiked war club raised high
  ctx.beginPath();
  ctx.moveTo(r * 0.32, r * 0.06);
  ctx.lineTo(r * 0.64, -r * 0.84);
  ctx.lineTo(r * 0.88, -r * 0.72);
  ctx.lineTo(r * 0.48, r * 0.12);
  ctx.closePath();
  fillStroke(ctx, pal.accent, pal.ink, lw);

  // Iron spikes on club
  ctx.fillStyle = pal.detail;
  ctx.beginPath();
  ctx.arc(r * 0.74, -r * 0.7, r * 0.06, 0, Math.PI * 2);
  ctx.arc(r * 0.64, -r * 0.5, r * 0.055, 0, Math.PI * 2);
  ctx.fill();

  // Thick legs
  ctx.beginPath();
  roundedRectPath(ctx, -r * 0.42, r * 0.26, r * 0.3, r * 0.44, r * 0.08);
  roundedRectPath(ctx, r * 0.06, r * 0.26, r * 0.3, r * 0.44, r * 0.08);
  fillStroke(ctx, pal.secondary, pal.ink, lw);

  // Hunched hulking torso
  ctx.beginPath();
  ctx.ellipse(-r * 0.06, -r * 0.02, r * 0.48, r * 0.44, -0.18, 0, Math.PI * 2);
  fillStroke(ctx, pal.primary, pal.ink, lw);

  // Heavy left arm
  ctx.beginPath();
  roundedRectPath(ctx, -r * 0.66, -r * 0.1, r * 0.28, r * 0.58, r * 0.12);
  fillStroke(ctx, pal.secondary, pal.ink, lw);

  // Low-set brute head
  ctx.beginPath();
  ctx.ellipse(r * 0.1, -r * 0.36, r * 0.26, r * 0.24, 0.1, 0, Math.PI * 2);
  fillStroke(ctx, pal.primary, pal.ink, lw);

  // Ivory tusks
  ctx.beginPath();
  ctx.moveTo(r * 0.12, -r * 0.22);
  ctx.lineTo(r * 0.06, -r * 0.4);
  ctx.lineTo(r * 0.2, -r * 0.24);
  ctx.moveTo(r * 0.28, -r * 0.22);
  ctx.lineTo(r * 0.36, -r * 0.4);
  ctx.lineTo(r * 0.22, -r * 0.24);
  ctx.closePath();
  fillStroke(ctx, pal.detail, pal.ink, lw * 0.75);

  // Angry glowing eyes
  ctx.fillStyle = pal.glow;
  ctx.beginPath();
  ctx.arc(r * 0.16, -r * 0.42, r * 0.048, 0, Math.PI * 2);
  ctx.arc(r * 0.28, -r * 0.42, r * 0.042, 0, Math.PI * 2);
  ctx.fill();
}

function drawBanshee(
  ctx: CanvasRenderingContext2D,
  r: number,
  pal: FigurePalette,
  lw: number
): void {
  // Flowing spectral hair billowing behind
  ctx.beginPath();
  ctx.moveTo(0, -r * 0.68);
  ctx.quadraticCurveTo(-r * 0.72, -r * 0.76, -r * 0.8, -r * 0.12);
  ctx.quadraticCurveTo(-r * 0.46, -r * 0.22, -r * 0.62, r * 0.22);
  ctx.quadraticCurveTo(-r * 0.22, r * 0.08, -r * 0.14, -r * 0.22);
  ctx.closePath();
  fillStroke(ctx, pal.secondary, pal.ink, lw);

  // Tattered hovering wraith shroud
  ctx.beginPath();
  ctx.moveTo(-r * 0.24, -r * 0.24);
  ctx.lineTo(r * 0.24, -r * 0.24);
  ctx.quadraticCurveTo(r * 0.42, r * 0.3, r * 0.32, r * 0.68);
  ctx.lineTo(r * 0.12, r * 0.48);
  ctx.lineTo(-r * 0.02, r * 0.74);
  ctx.lineTo(-r * 0.18, r * 0.48);
  ctx.lineTo(-r * 0.44, r * 0.68);
  ctx.quadraticCurveTo(-r * 0.44, r * 0.26, -r * 0.24, -r * 0.24);
  ctx.closePath();
  fillStroke(ctx, pal.primary, pal.ink, lw);

  // Outstretched spectral claw arms
  ctx.beginPath();
  ctx.moveTo(r * 0.16, -r * 0.14);
  ctx.lineTo(r * 0.76, -r * 0.26);
  ctx.lineTo(r * 0.64, -r * 0.08);
  ctx.lineTo(r * 0.78, r * 0.02);
  ctx.lineTo(r * 0.16, r * 0.06);
  ctx.closePath();
  fillStroke(ctx, pal.accent, pal.ink, lw * 0.9);

  // Ghostly face
  ctx.beginPath();
  ctx.ellipse(r * 0.06, -r * 0.44, r * 0.2, r * 0.23, 0, 0, Math.PI * 2);
  fillStroke(ctx, pal.detail, pal.ink, lw);

  // Haunting glowing eyes & wailing mouth
  ctx.fillStyle = pal.ink;
  ctx.beginPath();
  ctx.ellipse(r * 0.1, -r * 0.32, r * 0.075, r * 0.095, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = pal.accent;
  ctx.beginPath();
  ctx.arc(r * 0.02, -r * 0.48, r * 0.048, 0, Math.PI * 2);
  ctx.arc(r * 0.15, -r * 0.48, r * 0.048, 0, Math.PI * 2);
  ctx.fill();
}

function drawManticore(
  ctx: CanvasRenderingContext2D,
  r: number,
  pal: FigurePalette,
  lw: number
): void {
  // Arched venomous scorpion tail overhead
  ctx.beginPath();
  ctx.moveTo(-r * 0.42, r * 0.1);
  ctx.bezierCurveTo(-r * 0.88, -r * 0.22, -r * 0.62, -r * 0.92, -r * 0.04, -r * 0.82);
  ctx.lineTo(r * 0.14, -r * 0.72);
  ctx.lineTo(-r * 0.1, -r * 0.66);
  ctx.bezierCurveTo(-r * 0.46, -r * 0.72, -r * 0.62, -r * 0.2, -r * 0.28, r * 0.16);
  ctx.closePath();
  fillStroke(ctx, pal.accent, pal.ink, lw);

  // Bat wings
  ctx.beginPath();
  ctx.moveTo(-r * 0.14, -r * 0.14);
  ctx.lineTo(-r * 0.72, -r * 0.52);
  ctx.lineTo(-r * 0.66, -r * 0.08);
  ctx.lineTo(-r * 0.22, r * 0.08);
  ctx.closePath();
  fillStroke(ctx, pal.detail, pal.ink, lw);

  // Tawny lion body
  ctx.beginPath();
  ctx.ellipse(-r * 0.04, r * 0.16, r * 0.44, r * 0.26, -0.1, 0, Math.PI * 2);
  fillStroke(ctx, pal.primary, pal.ink, lw);

  // Clawed legs
  ctx.beginPath();
  roundedRectPath(ctx, -r * 0.4, r * 0.26, r * 0.2, r * 0.4, r * 0.06);
  roundedRectPath(ctx, r * 0.16, r * 0.26, r * 0.2, r * 0.4, r * 0.06);
  fillStroke(ctx, pal.secondary, pal.ink, lw);

  // Shaggy dark mane
  ctx.beginPath();
  ctx.arc(r * 0.34, -r * 0.14, r * 0.3, 0, Math.PI * 2);
  fillStroke(ctx, pal.detail, pal.ink, lw);

  // Fierce horned lion head
  ctx.beginPath();
  ctx.arc(r * 0.42, -r * 0.16, r * 0.2, 0, Math.PI * 2);
  fillStroke(ctx, pal.primary, pal.ink, lw);

  ctx.beginPath();
  ctx.moveTo(r * 0.32, -r * 0.32);
  ctx.lineTo(r * 0.24, -r * 0.56);
  ctx.lineTo(r * 0.42, -r * 0.36);
  ctx.closePath();
  fillStroke(ctx, pal.accent, pal.ink, lw * 0.75);

  ctx.fillStyle = pal.glow;
  ctx.beginPath();
  ctx.arc(r * 0.48, -r * 0.2, r * 0.048, 0, Math.PI * 2);
  ctx.fill();
}

function drawGoblin(
  ctx: CanvasRenderingContext2D,
  r: number,
  pal: FigurePalette,
  lw: number
): void {
  // Jagged curved cleaver blade
  ctx.beginPath();
  ctx.moveTo(r * 0.36, r * 0.04);
  ctx.quadraticCurveTo(r * 0.78, -r * 0.24, r * 0.66, -r * 0.68);
  ctx.lineTo(r * 0.44, -r * 0.42);
  ctx.lineTo(r * 0.46, -r * 0.14);
  ctx.lineTo(r * 0.28, -r * 0.04);
  ctx.closePath();
  fillStroke(ctx, pal.accent, pal.ink, lw);

  // Crouching legs
  ctx.beginPath();
  roundedRectPath(ctx, -r * 0.34, r * 0.3, r * 0.22, r * 0.38, r * 0.06);
  roundedRectPath(ctx, r * 0.08, r * 0.3, r * 0.22, r * 0.38, r * 0.06);
  fillStroke(ctx, pal.secondary, pal.ink, lw);

  // Scrappy red-brown tunic
  ctx.beginPath();
  roundedRectPath(ctx, -r * 0.3, -r * 0.08, r * 0.6, r * 0.46, r * 0.12);
  fillStroke(ctx, pal.detail, pal.ink, lw);

  // Long pointed goblin ears
  ctx.beginPath();
  ctx.moveTo(-r * 0.18, -r * 0.32);
  ctx.lineTo(-r * 0.72, -r * 0.56);
  ctx.lineTo(-r * 0.16, -r * 0.16);
  ctx.closePath();
  fillStroke(ctx, pal.primary, pal.ink, lw);

  ctx.beginPath();
  ctx.moveTo(r * 0.18, -r * 0.32);
  ctx.lineTo(r * 0.56, -r * 0.54);
  ctx.lineTo(r * 0.2, -r * 0.16);
  ctx.closePath();
  fillStroke(ctx, pal.primary, pal.ink, lw);

  // Goblin head
  ctx.beginPath();
  ctx.ellipse(0, -r * 0.28, r * 0.26, r * 0.23, 0, 0, Math.PI * 2);
  fillStroke(ctx, pal.primary, pal.ink, lw);

  // Glowing yellow eyes & grin
  ctx.fillStyle = pal.glow;
  ctx.beginPath();
  ctx.arc(-r * 0.08, -r * 0.32, r * 0.055, 0, Math.PI * 2);
  ctx.arc(r * 0.1, -r * 0.32, r * 0.055, 0, Math.PI * 2);
  ctx.fill();

  // Spiked round buckler (front left)
  ctx.beginPath();
  ctx.arc(-r * 0.36, r * 0.16, r * 0.24, 0, Math.PI * 2);
  fillStroke(ctx, pal.accent, pal.ink, lw);
  ctx.beginPath();
  ctx.arc(-r * 0.36, r * 0.16, r * 0.07, 0, Math.PI * 2);
  ctx.fillStyle = pal.ink;
  ctx.fill();
}

// =============================================================================
// ELEMENTALS (4)
// =============================================================================

function drawAirElemental(
  ctx: CanvasRenderingContext2D,
  r: number,
  pal: FigurePalette,
  lw: number
): void {
  // Tornado funnel body
  ctx.beginPath();
  ctx.moveTo(-r * 0.52, -r * 0.32);
  ctx.quadraticCurveTo(r * 0.05, -r * 0.42, r * 0.52, -r * 0.32);
  ctx.quadraticCurveTo(r * 0.32, r * 0.24, 0, r * 0.72);
  ctx.quadraticCurveTo(-r * 0.32, r * 0.24, -r * 0.52, -r * 0.32);
  ctx.closePath();
  fillStroke(ctx, pal.primary, pal.ink, lw);

  // Swirling wind rings
  ctx.strokeStyle = pal.accent;
  ctx.lineWidth = lw * 1.3;
  for (const [ry, rw] of [
    [-r * 0.14, r * 0.52],
    [r * 0.14, r * 0.38],
    [r * 0.4, r * 0.24],
  ]) {
    ctx.beginPath();
    ctx.ellipse(0, ry, rw, r * 0.1, -0.1, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Cloud-storm head & sweeping wind arms
  ctx.beginPath();
  ctx.arc(-r * 0.28, -r * 0.4, r * 0.22, 0, Math.PI * 2);
  ctx.arc(r * 0.28, -r * 0.4, r * 0.22, 0, Math.PI * 2);
  ctx.arc(0, -r * 0.52, r * 0.28, 0, Math.PI * 2);
  fillStroke(ctx, pal.accent, pal.ink, lw);

  // Glowing storm eyes
  ctx.fillStyle = pal.secondary;
  ctx.beginPath();
  ctx.arc(-r * 0.1, -r * 0.48, r * 0.06, 0, Math.PI * 2);
  ctx.arc(r * 0.1, -r * 0.48, r * 0.06, 0, Math.PI * 2);
  ctx.fill();
}

function drawWaterElemental(
  ctx: CanvasRenderingContext2D,
  r: number,
  pal: FigurePalette,
  lw: number
): void {
  // Surging ocean-wave body
  ctx.beginPath();
  ctx.moveTo(-r * 0.54, r * 0.64);
  ctx.quadraticCurveTo(-r * 0.66, 0, -r * 0.34, -r * 0.44);
  ctx.quadraticCurveTo(0, -r * 0.86, r * 0.42, -r * 0.56);
  ctx.quadraticCurveTo(r * 0.18, -r * 0.42, r * 0.36, -r * 0.24);
  ctx.quadraticCurveTo(r * 0.72, -r * 0.04, r * 0.56, r * 0.64);
  ctx.closePath();
  fillStroke(ctx, pal.primary, pal.ink, lw);

  // Foaming wave crest & translucent aqua core
  ctx.beginPath();
  ctx.moveTo(-r * 0.3, -r * 0.46);
  ctx.quadraticCurveTo(0, -r * 0.82, r * 0.44, -r * 0.56);
  ctx.quadraticCurveTo(r * 0.16, -r * 0.5, -r * 0.16, -r * 0.36);
  ctx.closePath();
  fillStroke(ctx, pal.accent, pal.ink, lw * 0.8);

  // Splash arms
  ctx.beginPath();
  ctx.moveTo(r * 0.28, -r * 0.04);
  ctx.quadraticCurveTo(r * 0.78, -r * 0.22, r * 0.78, r * 0.12);
  ctx.quadraticCurveTo(r * 0.54, r * 0.1, r * 0.36, r * 0.22);
  ctx.closePath();
  fillStroke(ctx, pal.detail, pal.ink, lw * 0.85);

  // Glowing sea-foam eyes
  ctx.fillStyle = pal.glow;
  ctx.beginPath();
  ctx.arc(-r * 0.04, -r * 0.34, r * 0.06, 0, Math.PI * 2);
  ctx.arc(r * 0.16, -r * 0.34, r * 0.06, 0, Math.PI * 2);
  ctx.fill();
}

function drawEarthElemental(
  ctx: CanvasRenderingContext2D,
  r: number,
  pal: FigurePalette,
  lw: number
): void {
  // Craggy living boulder silhouette
  ctx.beginPath();
  ctx.moveTo(-r * 0.56, r * 0.68);
  ctx.lineTo(-r * 0.74, r * 0.06);
  ctx.lineTo(-r * 0.54, -r * 0.44);
  ctx.lineTo(-r * 0.14, -r * 0.74);
  ctx.lineTo(r * 0.36, -r * 0.58);
  ctx.lineTo(r * 0.74, -r * 0.08);
  ctx.lineTo(r * 0.58, r * 0.68);
  ctx.lineTo(r * 0.14, r * 0.56);
  ctx.lineTo(-r * 0.14, r * 0.68);
  ctx.closePath();
  fillStroke(ctx, pal.primary, pal.ink, lw);

  // Faceted rock shadow planes
  ctx.beginPath();
  ctx.moveTo(-r * 0.54, -r * 0.44);
  ctx.lineTo(0, -r * 0.16);
  ctx.lineTo(-r * 0.14, r * 0.68);
  ctx.lineTo(-r * 0.56, r * 0.68);
  ctx.lineTo(-r * 0.74, r * 0.06);
  ctx.closePath();
  ctx.fillStyle = pal.secondary;
  ctx.fill();

  // Emerald moss / crystal crown on shoulder
  ctx.beginPath();
  ctx.moveTo(-r * 0.48, -r * 0.42);
  ctx.lineTo(-r * 0.28, -r * 0.76);
  ctx.lineTo(-r * 0.08, -r * 0.46);
  ctx.closePath();
  fillStroke(ctx, pal.accent, pal.ink, lw * 0.85);

  // Glowing amber fissure eyes & core
  ctx.fillStyle = pal.glow;
  ctx.beginPath();
  ctx.moveTo(-r * 0.22, -r * 0.3);
  ctx.lineTo(-r * 0.04, -r * 0.22);
  ctx.lineTo(-r * 0.2, -r * 0.16);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(r * 0.26, -r * 0.3);
  ctx.lineTo(r * 0.08, -r * 0.22);
  ctx.lineTo(r * 0.24, -r * 0.16);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.arc(0, r * 0.14, r * 0.13, 0, Math.PI * 2);
  fillStroke(ctx, pal.glow, pal.ink, lw * 0.8);
}

function drawFireElemental(
  ctx: CanvasRenderingContext2D,
  r: number,
  pal: FigurePalette,
  lw: number
): void {
  // Roaring outer crimson-orange flame silhouette
  ctx.beginPath();
  ctx.moveTo(-r * 0.42, r * 0.68);
  ctx.quadraticCurveTo(-r * 0.78, r * 0.16, -r * 0.56, -r * 0.32);
  ctx.lineTo(-r * 0.36, -r * 0.18);
  ctx.quadraticCurveTo(-r * 0.36, -r * 0.66, -r * 0.04, -r * 0.88);
  ctx.quadraticCurveTo(r * 0.14, -r * 0.58, r * 0.26, -r * 0.74);
  ctx.quadraticCurveTo(r * 0.42, -r * 0.34, r * 0.68, -r * 0.24);
  ctx.quadraticCurveTo(r * 0.7, r * 0.22, r * 0.42, r * 0.68);
  ctx.closePath();
  fillStroke(ctx, pal.secondary, pal.ink, lw);

  // Inner bright orange flame body
  ctx.beginPath();
  ctx.moveTo(-r * 0.28, r * 0.62);
  ctx.quadraticCurveTo(-r * 0.52, r * 0.12, -r * 0.24, -r * 0.32);
  ctx.quadraticCurveTo(0, -r * 0.72, r * 0.22, -r * 0.3);
  ctx.quadraticCurveTo(r * 0.5, r * 0.12, r * 0.28, r * 0.62);
  ctx.closePath();
  ctx.fillStyle = pal.primary;
  ctx.fill();

  // Golden molten core
  ctx.beginPath();
  ctx.ellipse(0, r * 0.22, r * 0.22, r * 0.3, 0, 0, Math.PI * 2);
  ctx.fillStyle = pal.accent;
  ctx.fill();

  // Fierce glowing flame eyes
  ctx.fillStyle = pal.glow;
  ctx.beginPath();
  ctx.moveTo(-r * 0.22, -r * 0.24);
  ctx.lineTo(-r * 0.04, -r * 0.16);
  ctx.lineTo(-r * 0.18, -r * 0.1);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(r * 0.22, -r * 0.24);
  ctx.lineTo(r * 0.04, -r * 0.16);
  ctx.lineTo(r * 0.18, -r * 0.1);
  ctx.closePath();
  ctx.fill();
}
