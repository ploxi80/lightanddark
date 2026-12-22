import React, { useEffect, useRef } from 'react';
import { useArchonStore } from '../../game/store';
import {
  ARENA_HALF_SIZE,
  CombatEvent,
  CombatState,
  createCombatState,
  ProjectileState,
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
import { Faction } from '../../game/types';
import { soundManager } from '../../audio/sound';
import { CombatAiFn, CombatHudSnapshot } from '../three/CombatArenaScene';
import { drawUnitToken2D } from './unitArt2D';

interface CombatArena2DViewProps {
  onHudUpdate: (snapshot: CombatHudSnapshot) => void;
  onCombatEvents?: (events: CombatEvent[]) => void;
  aiController?: CombatAiFn;
  pausedExternal?: boolean;
}

const WORLD_SPAN = ARENA_HALF_SIZE * 2; // 18.4
const FRAME_PADDING_WORLD = 2.0; // extra world units around arena for outer walls, towers & moat
const TOTAL_WORLD_SPAN = WORLD_SPAN + FRAME_PADDING_WORLD * 2; // 22.4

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
  return {
    moveX: dist > desiredDist ? nx : -nx * 0.4,
    moveZ: dist > desiredDist ? nz : -nz * 0.4,
    aimX: nx,
    aimZ: nz,
    fire: dist < (self.attackType === 'melee' ? 2.1 : 12),
  };
}

function seededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * Renders the static biome floor, beveled flagstones, center medallion, spawn runes,
 * fortified perimeter walls, buttresses, North archway, and tower pedestals onto an offscreen canvas.
 */
function buildStaticArenaBackdrop(
  sizePx: number,
  biome: 'light' | 'mid' | 'dark'
): HTMLCanvasElement {
  const off = document.createElement('canvas');
  off.width = sizePx;
  off.height = sizePx;
  const ctx = off.getContext('2d');
  if (!ctx) return off;

  const scale = sizePx / TOTAL_WORLD_SPAN;
  const cx = sizePx / 2;
  const cy = sizePx / 2;
  const toX = (wx: number) => cx + wx * scale;
  const toY = (wz: number) => cy + wz * scale;

  // 1. Outer Moat / Courtyard Diorama
  ctx.fillStyle =
    biome === 'light' ? '#d4c6ab' : biome === 'mid' ? '#121d2b' : '#4a1106';
  ctx.fillRect(0, 0, sizePx, sizePx);

  const outerRand = seededRand(biome === 'light' ? 8101 : biome === 'mid' ? 8102 : 8103);
  if (biome === 'light') {
    // Sunlit travertine courtyard paving tiles
    const pStep = sizePx / 16;
    for (let r = 0; r < 16; r++) {
      for (let c = 0; c < 16; c++) {
        const s = (outerRand() - 0.5) * 14;
        ctx.fillStyle = `rgb(${222 + s}, ${210 + s}, ${186 + s})`;
        ctx.fillRect(c * pStep + 1, r * pStep + 1, pStep - 2, pStep - 2);
        ctx.strokeStyle = 'rgba(196, 154, 72, 0.22)';
        ctx.lineWidth = 1;
        ctx.strokeRect(c * pStep + 3, r * pStep + 3, pStep - 6, pStep - 6);
      }
    }
  } else if (biome === 'mid') {
    // Moonlit fortress water moat with subtle ripples & North/South stone causeways
    const moatGrad = ctx.createRadialGradient(cx, cy, sizePx * 0.34, cx, cy, sizePx * 0.62);
    moatGrad.addColorStop(0, '#182b3d');
    moatGrad.addColorStop(1, '#0c141f');
    ctx.fillStyle = moatGrad;
    ctx.fillRect(0, 0, sizePx, sizePx);

    ctx.strokeStyle = 'rgba(125, 211, 252, 0.16)';
    ctx.lineWidth = 1.2;
    for (let i = 0; i < 24; i++) {
      const rx = outerRand() * sizePx;
      const ry = outerRand() * sizePx;
      ctx.beginPath();
      ctx.arc(rx, ry, (0.3 + outerRand() * 0.5) * scale, outerRand() * 3, outerRand() * 3 + 1.4);
      ctx.stroke();
    }
    // North & South fortified bridge causeways
    const bridgeW = 3.8 * scale;
    ctx.fillStyle = '#47505c';
    ctx.strokeStyle = '#8c7a5b';
    ctx.lineWidth = 1.6;
    ctx.fillRect(cx - bridgeW / 2, 0, bridgeW, toY(-ARENA_HALF_SIZE));
    ctx.strokeRect(cx - bridgeW / 2, 0, bridgeW, toY(-ARENA_HALF_SIZE));
    ctx.fillRect(cx - bridgeW / 2, toY(ARENA_HALF_SIZE), bridgeW, sizePx - toY(ARENA_HALF_SIZE));
    ctx.strokeRect(cx - bridgeW / 2, toY(ARENA_HALF_SIZE), bridgeW, sizePx - toY(ARENA_HALF_SIZE));
  } else {
    // Glowing volcanic magma moat with molten veins & outer obsidian crags
    const magma = ctx.createRadialGradient(cx, cy, sizePx * 0.32, cx, cy, sizePx * 0.56);
    magma.addColorStop(0, '#b52408');
    magma.addColorStop(0.55, '#681406');
    magma.addColorStop(1, '#260703');
    ctx.fillStyle = magma;
    ctx.fillRect(0, 0, sizePx, sizePx);

    for (let i = 0; i < 18; i++) {
      const mx = outerRand() * sizePx;
      const my = outerRand() * sizePx;
      const mr = (0.45 + outerRand() * 0.75) * scale;
      const mg = ctx.createRadialGradient(mx, my, 1, mx, my, mr);
      mg.addColorStop(0, i % 2 === 0 ? 'rgba(254, 215, 102, 0.48)' : 'rgba(249, 115, 22, 0.42)');
      mg.addColorStop(1, 'rgba(185, 28, 28, 0)');
      ctx.fillStyle = mg;
      ctx.beginPath();
      ctx.arc(mx, my, mr, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 2. Playable Arena Floor + Beveled Flagstones
  const floorLeft = toX(-ARENA_HALF_SIZE);
  const floorTop = toY(-ARENA_HALF_SIZE);
  const floorPx = WORLD_SPAN * scale;

  ctx.save();
  ctx.beginPath();
  ctx.rect(floorLeft, floorTop, floorPx, floorPx);
  ctx.clip();

  ctx.fillStyle =
    biome === 'light' ? '#cfc4b2' : biome === 'mid' ? '#404650' : '#2e2738';
  ctx.fillRect(floorLeft, floorTop, floorPx, floorPx);

  const rand = seededRand(biome === 'light' ? 701 : biome === 'mid' ? 702 : 703);
  const gridN = 12;
  const cell = floorPx / gridN;
  for (let row = 0; row < gridN; row++) {
    for (let col = 0; col < gridN; col++) {
      const shade = (rand() - 0.5) * 18;
      if (biome === 'light') {
        ctx.fillStyle = `rgb(${232 + shade}, ${223 + shade}, ${204 + shade})`;
      } else if (biome === 'mid') {
        ctx.fillStyle = `rgb(${112 + shade}, ${118 + shade}, ${126 + shade})`;
      } else {
        ctx.fillStyle = `rgb(${76 + shade * 0.7}, ${68 + shade * 0.7}, ${88 + shade * 0.8})`;
      }
      const x = floorLeft + col * cell + 1.5;
      const y = floorTop + row * cell + 1.5;
      const w = cell - 3;
      ctx.fillRect(x, y, w, w);

      // Subtle bevel edge
      ctx.strokeStyle =
        biome === 'light'
          ? 'rgba(255,252,240,0.45)'
          : biome === 'mid'
          ? 'rgba(210,225,240,0.14)'
          : 'rgba(180,150,215,0.12)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x, y + w);
      ctx.lineTo(x, y);
      ctx.lineTo(x + w, y);
      ctx.stroke();

      if ((row + col) % 2 === 0) {
        ctx.strokeStyle =
          biome === 'light'
            ? 'rgba(202, 160, 74, 0.22)'
            : biome === 'mid'
            ? 'rgba(72, 128, 102, 0.2)'
            : 'rgba(220, 68, 52, 0.16)';
        ctx.strokeRect(x + 4, y + 4, w - 8, w - 8);
      }
    }
  }

  // Recessed Metallic Perimeter Floor Trim & 4 Corner Diamond Plaques
  const floorTrimMetal =
    biome === 'light'
      ? 'rgba(218, 168, 62, 0.55)'
      : biome === 'mid'
      ? 'rgba(148, 132, 102, 0.42)'
      : 'rgba(185, 28, 28, 0.48)';

  const insetPx = 0.52 * scale;
  ctx.strokeStyle = floorTrimMetal;
  ctx.lineWidth = Math.max(1.4, scale * 0.07);
  ctx.strokeRect(
    floorLeft + insetPx,
    floorTop + insetPx,
    floorPx - insetPx * 2,
    floorPx - insetPx * 2
  );
  ctx.fillStyle = floorTrimMetal;
  const cornerPts: Array<[number, number]> = [
    [floorLeft + insetPx, floorTop + insetPx],
    [floorLeft + floorPx - insetPx, floorTop + insetPx],
    [floorLeft + insetPx, floorTop + floorPx - insetPx],
    [floorLeft + floorPx - insetPx, floorTop + floorPx - insetPx],
  ];
  for (const [cpx, cpy] of cornerPts) {
    const cr = 0.24 * scale;
    ctx.beginPath();
    ctx.moveTo(cpx, cpy - cr);
    ctx.lineTo(cpx + cr, cpy);
    ctx.lineTo(cpx, cpy + cr);
    ctx.lineTo(cpx - cr, cpy);
    ctx.closePath();
    ctx.fill();
  }

  // Subtle Light & Dark Spawn Runes at (-6.2, 0) and (+6.2, 0)
  const drawSpawnRune = (wx: number, color: string) => {
    const sx = toX(wx);
    const sy = toY(0);
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(1.2, scale * 0.06);
    ctx.beginPath();
    ctx.arc(sx, sy, 1.15 * scale, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(sx, sy, 0.82 * scale, 0, Math.PI * 2);
    ctx.stroke();
  };
  drawSpawnRune(-6.2, 'rgba(251, 191, 36, 0.38)');
  drawSpawnRune(6.2, 'rgba(244, 63, 94, 0.38)');

  // Inner ambient wall vignette shadow
  const vig = ctx.createRadialGradient(cx, cy, floorPx * 0.34, cx, cy, floorPx * 0.72);
  vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
  vig.addColorStop(1, 'rgba(0, 0, 0, 0.34)');
  ctx.fillStyle = vig;
  ctx.fillRect(floorLeft, floorTop, floorPx, floorPx);
  ctx.restore();

  // 3. Fortified Perimeter Walls, Buttresses, Metal Coping & North Archway
  const wallColor = biome === 'light' ? '#dfd5c3' : biome === 'mid' ? '#5c6470' : '#3a2e46';
  const accentColor = biome === 'light' ? '#bfa986' : biome === 'mid' ? '#3d4748' : '#21172a';
  const trimColor = biome === 'light' ? '#e5b246' : biome === 'mid' ? '#968466' : '#c81e3a';
  const runeGlow = biome === 'light' ? '#fde047' : biome === 'mid' ? '#38bdf8' : '#ff5500';

  const wallThick = 0.85 * scale;
  const outerLeft = floorLeft - wallThick;
  const outerTop = floorTop - wallThick;
  const outerSpan = floorPx + wallThick * 2;

  // Main fortified wall band
  ctx.strokeStyle = wallColor;
  ctx.lineWidth = wallThick;
  ctx.strokeRect(
    floorLeft - wallThick / 2,
    floorTop - wallThick / 2,
    floorPx + wallThick,
    floorPx + wallThick
  );

  // Inner bevel trim & glowing wall rune vein
  ctx.strokeStyle = accentColor;
  ctx.lineWidth = Math.max(2, scale * 0.16);
  ctx.strokeRect(floorLeft, floorTop, floorPx, floorPx);

  ctx.strokeStyle = trimColor;
  ctx.lineWidth = Math.max(2, scale * 0.12);
  ctx.strokeRect(outerLeft, outerTop, outerSpan, outerSpan);

  ctx.strokeStyle = runeGlow;
  ctx.lineWidth = Math.max(1.2, scale * 0.06);
  ctx.globalAlpha = 0.75;
  ctx.strokeRect(
    floorLeft - wallThick * 0.22,
    floorTop - wallThick * 0.22,
    floorPx + wallThick * 0.44,
    floorPx + wallThick * 0.44
  );
  ctx.globalAlpha = 1;

  // Wall Buttress Pilasters along all 4 sides
  const buttresses = [-6.8, -3.5, 3.5, 6.8];
  const bw = 0.9 * scale;
  const bd = 1.15 * scale;
  for (const b of buttresses) {
    const bx = toX(b);
    const by = toY(b);
    ctx.fillStyle = wallColor;
    ctx.strokeStyle = trimColor;
    ctx.lineWidth = 1.4;
    // North & South
    ctx.fillRect(bx - bw / 2, outerTop - bd * 0.18, bw, bd);
    ctx.strokeRect(bx - bw / 2, outerTop - bd * 0.18, bw, bd);
    ctx.fillRect(bx - bw / 2, floorTop + floorPx - bd * 0.06, bw, bd * 0.88);
    ctx.strokeRect(bx - bw / 2, floorTop + floorPx - bd * 0.06, bw, bd * 0.88);
    // West & East
    ctx.fillRect(outerLeft - bd * 0.18, by - bw / 2, bd, bw);
    ctx.strokeRect(outerLeft - bd * 0.18, by - bw / 2, bd, bw);
    ctx.fillRect(floorLeft + floorPx - bd * 0.06, by - bw / 2, bd * 0.88, bw);
    ctx.strokeRect(floorLeft + floorPx - bd * 0.06, by - bw / 2, bd * 0.88, bw);
    // Glowing buttress torch sconce gems on N/W/E inner walls (separate beginPath per dot!)
    const sconceR = Math.max(2, scale * 0.12);
    ctx.fillStyle = runeGlow;
    for (const [sx, sy] of [
      [bx, floorTop - wallThick * 0.08],
      [floorLeft - wallThick * 0.08, by],
      [floorLeft + floorPx + wallThick * 0.08, by],
    ] as const) {
      ctx.beginPath();
      ctx.arc(sx, sy, sconceR, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Heraldic Wall Banner Accents draped along N / W / E wall bays
  const bannerFill =
    biome === 'light' ? '#f5ecd4' : biome === 'mid' ? '#2c4d4a' : '#7f1d1d';
  ctx.fillStyle = bannerFill;
  ctx.strokeStyle = trimColor;
  ctx.lineWidth = 1.2;
  for (const bxWorld of [-5.15, 5.15]) {
    const px = toX(bxWorld);
    ctx.fillRect(px - 0.34 * scale, floorTop - wallThick * 0.36, 0.68 * scale, 0.34 * scale);
    ctx.strokeRect(px - 0.34 * scale, floorTop - wallThick * 0.36, 0.68 * scale, 0.34 * scale);
  }
  for (const bzWorld of [-5.15, -1.75, 1.75, 5.15]) {
    const py = toY(bzWorld);
    ctx.fillRect(floorLeft - wallThick * 0.36, py - 0.32 * scale, 0.34 * scale, 0.64 * scale);
    ctx.strokeRect(floorLeft - wallThick * 0.36, py - 0.32 * scale, 0.34 * scale, 0.64 * scale);
    ctx.fillRect(floorLeft + floorPx + wallThick * 0.02, py - 0.32 * scale, 0.34 * scale, 0.64 * scale);
    ctx.strokeRect(floorLeft + floorPx + wallThick * 0.02, py - 0.32 * scale, 0.34 * scale, 0.64 * scale);
  }

  // Monumental North Archway Gate Header with Flanking Shields & Sconces
  const gateW = 4.9 * scale;
  const gateH = 1.32 * scale;
  ctx.fillStyle = accentColor;
  ctx.strokeStyle = trimColor;
  ctx.lineWidth = 2;
  ctx.fillRect(cx - gateW / 2, outerTop - gateH * 0.35, gateW, gateH);
  ctx.strokeRect(cx - gateW / 2, outerTop - gateH * 0.35, gateW, gateH);
  // Twin flanking heraldic shields
  for (const sxOff of [-2.05 * scale, 2.05 * scale]) {
    ctx.fillStyle = trimColor;
    ctx.beginPath();
    ctx.arc(cx + sxOff, outerTop + gateH * 0.25, 0.34 * scale, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = runeGlow;
    ctx.beginPath();
    ctx.arc(cx + sxOff, outerTop + gateH * 0.25, 0.14 * scale, 0, Math.PI * 2);
    ctx.fill();
  }
  // Glowing archway keystone diamond
  ctx.fillStyle = runeGlow;
  ctx.beginPath();
  ctx.moveTo(cx, outerTop - gateH * 0.14);
  ctx.lineTo(cx + 0.38 * scale, outerTop + gateH * 0.25);
  ctx.lineTo(cx, outerTop + gateH * 0.64);
  ctx.lineTo(cx - 0.38 * scale, outerTop + gateH * 0.25);
  ctx.closePath();
  ctx.fill();

  // 7 Ornate Perimeter Corner & Mid-Wall Tower Pedestals with Brazier Cage Ribs
  const towerCoords: Array<[number, number, boolean]> = [
    [-9.75, -9.75, true],
    [9.75, -9.75, true],
    [-9.75, 9.75, true],
    [9.75, 9.75, true],
    [-9.75, 0, false],
    [9.75, 0, false],
    [0, 9.75, false],
  ];
  for (const [tx, tz, isCorner] of towerCoords) {
    const px = toX(tx);
    const py = toY(tz);
    const tr = (isCorner ? 0.74 : 0.58) * scale;
    ctx.fillStyle = accentColor;
    ctx.strokeStyle = trimColor;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(px, py, tr, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = wallColor;
    ctx.beginPath();
    ctx.arc(px, py, tr * 0.72, 0, Math.PI * 2);
    ctx.fill();

    // Metallic brazier cage cross-ribs
    ctx.strokeStyle = trimColor;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(px - tr * 0.55, py - tr * 0.55);
    ctx.lineTo(px + tr * 0.55, py + tr * 0.55);
    ctx.moveTo(px + tr * 0.55, py - tr * 0.55);
    ctx.lineTo(px - tr * 0.55, py + tr * 0.55);
    ctx.stroke();
  }

  return off;
}

function drawProjectile2D(
  ctx: CanvasRenderingContext2D,
  p: ProjectileState,
  px: number,
  py: number,
  scale: number,
  t: number
): void {
  const angle = Math.atan2(p.vz, p.vx);
  const r = Math.max(4, p.radius * scale);

  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(angle);

  switch (p.visualKind) {
    case 'arrow':
    case 'magic_spear':
    case 'tail_quills': {
      const len = p.visualKind === 'magic_spear' ? r * 3.4 : r * 2.7;
      ctx.strokeStyle = p.color;
      ctx.lineWidth = Math.max(2, r * 0.35);
      ctx.beginPath();
      ctx.moveTo(-len * 0.55, 0);
      ctx.lineTo(len * 0.45, 0);
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(len * 0.7, 0);
      ctx.lineTo(len * 0.25, -r * 0.48);
      ctx.lineTo(len * 0.25, r * 0.48);
      ctx.closePath();
      ctx.fill();
      break;
    }

    case 'boulder_light':
    case 'boulder_dark':
    case 'elem_earth': {
      ctx.rotate(t * 7);
      ctx.fillStyle = p.visualKind === 'boulder_dark' ? '#64748b' : '#d6cfc2';
      ctx.strokeStyle = p.color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2;
        const rad = r * (i % 2 === 0 ? 1.12 : 0.85);
        if (i === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
        else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;
    }

    case 'lightning_bolt': {
      ctx.strokeStyle = '#e879f9';
      ctx.lineWidth = Math.max(3, r * 0.55);
      ctx.beginPath();
      ctx.moveTo(-r * 1.8, 0);
      ctx.lineTo(-r * 0.6, -r * 0.6);
      ctx.lineTo(r * 0.3, r * 0.55);
      ctx.lineTo(r * 1.8, 0);
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      break;
    }

    case 'whirlwind':
    case 'elem_air': {
      ctx.rotate(t * 12);
      ctx.strokeStyle = '#bae6fd';
      ctx.lineWidth = Math.max(2, r * 0.32);
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.15, 0, Math.PI * 1.4);
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.65, Math.PI * 0.5, Math.PI * 1.9);
      ctx.stroke();
      break;
    }

    case 'eye_beam': {
      const grad = ctx.createLinearGradient(-r * 2.2, 0, r * 2.0, 0);
      grad.addColorStop(0, 'rgba(244, 63, 94, 0)');
      grad.addColorStop(0.6, p.color);
      grad.addColorStop(1, '#ffffff');
      ctx.strokeStyle = grad;
      ctx.lineWidth = Math.max(3.5, r * 0.65);
      ctx.beginPath();
      ctx.moveTo(-r * 2.2, 0);
      ctx.lineTo(r * 2.0, 0);
      ctx.stroke();
      break;
    }

    default: {
      // Fireball, fiery breath, energy bolt, elem_fire, elem_water
      const glow = ctx.createRadialGradient(0, 0, r * 0.15, 0, 0, r * 1.85);
      glow.addColorStop(0, '#ffffff');
      glow.addColorStop(0.4, p.color);
      glow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.85, 0, Math.PI * 2);
      ctx.fill();
      // Trailing flame tail
      ctx.fillStyle = p.color;
      ctx.globalAlpha = 0.6;
      ctx.beginPath();
      ctx.moveTo(-r * 2.1, 0);
      ctx.lineTo(-r * 0.2, -r * 0.65);
      ctx.lineTo(-r * 0.2, r * 0.65);
      ctx.closePath();
      ctx.fill();
      break;
    }
  }

  ctx.restore();
}

export const CombatArena2DView: React.FC<CombatArena2DViewProps> = ({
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
  const resolveCombat = useArchonStore((s) => s.resolveCombat);
  const startBoardReturnClose = useArchonStore((s) => s.startBoardReturnClose);
  const isFactionAi = useArchonStore((s) => s.isFactionAi);

  const canvasRef = useRef<HTMLCanvasElement>(null);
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
  const pausedRef = useRef(pausedExternal);
  pausedRef.current = pausedExternal;
  const aimModeRef = useRef(aimMode);
  aimModeRef.current = aimMode;

  const biome: 'light' | 'mid' | 'dark' =
    combatSetup.tileLuminance <= 1 ? 'light' : combatSetup.tileLuminance <= 3 ? 'mid' : 'dark';

  useEffect(() => {
    const keys = new Set<string>();
    let mouseFire = false;
    let wasPaused = pausedRef.current;

    const onKeyDown = (e: KeyboardEvent) => {
      keys.add(e.code);
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
        e.preventDefault();
      }
    };
    const onKeyUp = (e: KeyboardEvent) => keys.delete(e.code);
    const onMouseDown = (e: MouseEvent) => {
      if (e.isTrusted && e.button === 0) {
        markMouseInput(e.clientX, e.clientY);
        if (e.target === canvasRef.current) {
          mouseFire = true;
        }
      }
    };
    const onMouseUp = (e: MouseEvent) => {
      if (e.button === 0) mouseFire = false;
    };
    const onMouseMove = (e: MouseEvent) => {
      if (e.isTrusted) {
        updateMousePosition(e.clientX, e.clientY);
      }
    };
    const onBlur = () => {
      keys.clear();
      mouseFire = false;
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mouseup', onMouseUp);
    window.addEventListener('mousemove', onMouseMove, { passive: true });
    window.addEventListener('blur', onBlur);

    // Pre-baked 64x64 radial glow sprites eliminate ~35 per-frame CanvasGradient allocations!
    const makeGlowStamp = (stops: Array<[number, string]>): HTMLCanvasElement => {
      const c = document.createElement('canvas');
      c.width = 64;
      c.height = 64;
      const gctx = c.getContext('2d');
      if (gctx) {
        const g = gctx.createRadialGradient(32, 32, 2, 32, 32, 32);
        for (const [offset, col] of stops) g.addColorStop(offset, col);
        gctx.fillStyle = g;
        gctx.fillRect(0, 0, 64, 64);
      }
      return c;
    };
    const brazierStamp = makeGlowStamp([
      [0, '#ffffff'],
      [
        0.32,
        biome === 'light'
          ? 'rgba(254, 240, 138, 0.72)'
          : biome === 'mid'
          ? 'rgba(56, 189, 248, 0.65)'
          : 'rgba(255, 85, 0, 0.85)',
      ],
      [1, 'rgba(0,0,0,0)'],
    ]);
    const yellowMagmaStamp = makeGlowStamp([
      [0, 'rgba(254, 240, 138, 0.78)'],
      [0.6, 'rgba(220, 38, 38, 0.25)'],
      [1, 'rgba(185, 28, 28, 0)'],
    ]);
    const orangeMagmaStamp = makeGlowStamp([
      [0, 'rgba(249, 115, 22, 0.65)'],
      [0.6, 'rgba(220, 38, 38, 0.25)'],
      [1, 'rgba(185, 28, 28, 0)'],
    ]);

    let cachedBackdrop: HTMLCanvasElement | null = null;
    let cachedBackdropSize = 0;

    let revealStartedAt: number | null = useArchonStore.getState().arenaRevealStartedAt;
    let revealDelay = revealStartedAt !== null ? ARENA_COUNTDOWN_DELAY_SEC : 0;
    let countdown = 3.0;
    let lastCountdownStep = 4;
    let fightBannerTimer = 0;
    let hudTimer = 0;
    let finishTimestamp: number | null = null;
    let returnPortalStarted = false;
    let resolved = false;
    let shake = 0;
    let lastNow = performance.now();
    let rafId = 0;

    const readHumanInput = (
      faction: Faction,
      fighterX: number,
      fighterZ: number,
      canvas: HTMLCanvasElement
    ): CombatControlInput => {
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
        fire = keys.has('Space') || keys.has('KeyF') || (!isTwoPlayer && mouseFire);

        // Continuous mouse-cursor aiming when using Mouse+Keyboard (never on Gamepad!)
        if (
          shouldUseMouseAim(
            gameMode,
            isPlayer2,
            inputDeviceRuntime.lastDevice,
            inputDeviceRuntime.hasMousePos
          )
        ) {
          const rect = canvas.getBoundingClientRect();
          if (rect.width > 0 && rect.height > 0) {
            const normX = (inputDeviceRuntime.mouseClientX - rect.left) / rect.width - 0.5;
            const normZ = (inputDeviceRuntime.mouseClientY - rect.top) / rect.height - 0.5;
            const dx = normX * TOTAL_WORLD_SPAN - fighterX;
            const dz = normZ * TOTAL_WORLD_SPAN - fighterZ;
            if (Math.hypot(dx, dz) > 0.15) {
              aimX = dx;
              aimZ = dz;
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

    const renderFrame = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastNow) / 1000));
      lastNow = now;
      const tSec = now / 1000;

      const sim = activeCombatRef.current;
      sim.paused = pausedRef.current;
      if (sim.paused && !wasPaused) {
        keys.clear();
        mouseFire = false;
      }
      wasPaused = sim.paused;
      sim.aimMode = aimModeRef.current;

      const canvas = canvasRef.current;
      if (!canvas) {
        rafId = window.requestAnimationFrame(renderFrame);
        return;
      }

      let forceHudPush = false;

      if (!sim.finished && !sim.paused) {
        if (revealDelay > 0) {
          revealDelay = Math.max(0, revealDelay - dt);
          if (revealDelay === 0) forceHudPush = true;
        } else if (countdown > 0) {
          const step = Math.ceil(countdown);
          if (step !== lastCountdownStep) {
            lastCountdownStep = step;
            soundManager.playCountdownTick(false);
            forceHudPush = true;
          }
          countdown = Math.max(0, countdown - dt);
          if (countdown === 0) {
            lastCountdownStep = 0;
            fightBannerTimer = 0.55;
            soundManager.playCountdownTick(true);
            forceHudPush = true;
          }
        } else {
          if (fightBannerTimer > 0) {
            fightBannerTimer = Math.max(0, fightBannerTimer - dt);
            if (fightBannerTimer === 0) forceHudPush = true;
          }

          const aiFn = aiController ?? defaultFallbackAi;
          const attInput = isFactionAi(sim.attacker.originalFaction)
            ? aiFn(sim, 'attacker', difficulty)
            : readHumanInput(sim.attacker.originalFaction, sim.attacker.x, sim.attacker.z, canvas);
          const defInput = isFactionAi(sim.defender.originalFaction)
            ? aiFn(sim, 'defender', difficulty)
            : readHumanInput(sim.defender.originalFaction, sim.defender.x, sim.defender.z, canvas);

          const events = stepCombatSimulation(sim, attInput, defInput, dt);

          if (sim.shakeIntensity > 0) {
            shake = Math.max(shake, sim.shakeIntensity);
          }

          if (events.length > 0) {
            onCombatEvents?.(events);
          }
        }
      }

      if (shake > 0) {
        shake = Math.max(0, shake - dt * 2.8);
      }

      // Push HUD snapshot at ~16 Hz
      hudTimer += dt;
      if (forceHudPush || hudTimer >= 0.06 || sim.finished) {
        hudTimer = 0;
        const a = sim.attacker;
        const d = sim.defender;
        onHudUpdate({
          attackerHp: a.hp,
          attackerMaxHp: a.maxHp,
          attackerCooldownRatio: Math.max(0, Math.min(1, a.cooldown / a.cooldownDuration)),
          attackerInvulnerable: a.invulnerableTimer > 0,
          defenderHp: d.hp,
          defenderMaxHp: d.maxHp,
          defenderCooldownRatio: Math.max(0, Math.min(1, d.cooldown / d.cooldownDuration)),
          defenderInvulnerable: d.invulnerableTimer > 0,
          elapsed: sim.elapsed,
          paused: sim.paused,
          outcome: sim.outcome,
          isRevealing: revealDelay > 0,
          countdownRemaining: countdown,
          showFightBanner: fightBannerTimer > 0,
          suddenDeathEnabled: sim.suddenDeathEnabled,
          suddenDeathActive: sim.suddenDeathEnabled && sim.suddenDeathProgress > 0,
          suddenDeathProgress: sim.suddenDeathProgress,
        });
      }

      if (sim.finished && sim.outcome && !resolved) {
        if (finishTimestamp === null) {
          finishTimestamp = performance.now();
        } else {
          const elapsedFinish = performance.now() - finishTimestamp;
          if (!returnPortalStarted && elapsedFinish >= COMBAT_RETURN_PORTAL_START_MS) {
            returnPortalStarted = true;
            startBoardReturnClose();
          }
          if (elapsedFinish >= COMBAT_FINISH_DELAY_MS) {
            resolved = true;
            resolveCombat(sim.outcome);
          }
        }
      }

      // --- Render High-DPI 2D Fantasy Arena ---
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const cssSize = Math.max(
        260,
        Math.min(window.innerWidth - 36, window.innerHeight - 196, 760)
      );
      const pixelSize = Math.round(cssSize * dpr);
      if (canvas.width !== pixelSize || canvas.height !== pixelSize) {
        canvas.width = pixelSize;
        canvas.height = pixelSize;
        canvas.style.width = `${cssSize}px`;
        canvas.style.height = `${cssSize}px`;
      }

      // Smooth post-portal 2D arena zoom-out (1.07 -> 1.0) & brightness settle
      let arrivalSample: ReturnType<typeof sampleArenaReveal> | null = null;
      if (revealStartedAt !== null) {
        const rev = sampleArenaReveal(revealStartedAt, performance.now());
        if (rev.isComplete) {
          revealStartedAt = null;
          canvas.style.transform = '';
          canvas.style.filter = '';
        } else {
          arrivalSample = rev;
          const zoom = 1.07 - rev.openEased * 0.07;
          const bright = 1.16 - rev.openEased * 0.16;
          canvas.style.transform = `scale(${zoom.toFixed(4)})`;
          canvas.style.filter = `brightness(${bright.toFixed(3)})`;
        }
      }

      if (!cachedBackdrop || cachedBackdropSize !== pixelSize) {
        cachedBackdrop = buildStaticArenaBackdrop(pixelSize, biome);
        cachedBackdropSize = pixelSize;
      }

      const ctx = canvas.getContext('2d');
      if (ctx) {
        const scale = pixelSize / TOTAL_WORLD_SPAN;
        const cx = pixelSize / 2;
        const cy = pixelSize / 2;
        const toX = (wx: number) => cx + wx * scale;
        const toY = (wz: number) => cy + wz * scale;

        ctx.save();
        if (shake > 0) {
          const mag = shake * scale * 0.45;
          ctx.translate((Math.random() - 0.5) * mag, (Math.random() - 0.5) * mag);
        }

        // 1. Static Biome Backdrop (Walls, Buttresses, North Archway, Flagstone Floor)
        ctx.drawImage(cachedBackdrop, 0, 0);

        // 2. Flickering Brazier Halos on Perimeter Towers (pre-baked radial stamp: 0 CanvasGradient allocs!)
        const towers: Array<[number, number]> = [
          [-9.75, -9.75],
          [9.75, -9.75],
          [-9.75, 9.75],
          [9.75, 9.75],
          [-9.75, 0],
          [9.75, 0],
          [0, 9.75],
        ];
        towers.forEach(([tx, tz], i) => {
          const px = toX(tx);
          const py = toY(tz);
          const pulse = 1 + Math.sin(tSec * 6.5 + i * 1.4) * 0.14;
          const gr = 0.78 * scale * pulse;
          ctx.drawImage(brazierStamp, px - gr, py - gr, gr * 2, gr * 2);
        });

        // 2.5. Arena Sudden Death Encroaching Lava Floor (starts at 30s, covers 100% by 60s)
        if (sim.suddenDeathEnabled && sim.suddenDeathProgress > 0) {
          const floorLeft = toX(-ARENA_HALF_SIZE);
          const floorTop = toY(-ARENA_HALF_SIZE);
          const floorPx = WORLD_SPAN * scale;
          const safeHalf = sim.suddenDeathSafeHalfSize;
          const safeLeft = toX(-safeHalf);
          const safeTop = toY(-safeHalf);
          const safeSpan = Math.max(0, safeHalf * 2 * scale);

          ctx.save();
          // Clip strictly to the lava ring (outer arena floor minus shrinking inner safe square)
          ctx.beginPath();
          ctx.rect(floorLeft, floorTop, floorPx, floorPx);
          if (safeHalf > 0.05) {
            ctx.rect(safeLeft, safeTop, safeSpan, safeSpan);
            ctx.clip('evenodd');
          } else {
            ctx.clip();
          }

          // Molten crimson-red volcanic base with breathing pulse
          const pulse = 0.8 + Math.sin(tSec * 4.2) * 0.08;
          const lavaBase = ctx.createRadialGradient(
            cx,
            cy,
            Math.max(4, safeHalf * scale * 0.7),
            cx,
            cy,
            floorPx * 0.74
          );
          lavaBase.addColorStop(0, `rgba(239, 68, 68, ${pulse})`);
          lavaBase.addColorStop(0.35, `rgba(185, 28, 28, ${pulse + 0.06})`);
          lavaBase.addColorStop(1, 'rgba(127, 29, 29, 0.94)');
          ctx.fillStyle = lavaBase;
          ctx.fillRect(floorLeft, floorTop, floorPx, floorPx);

          // Animated glowing orange-yellow magma bubbles & veins (stamped via pre-baked offscreen sprites!)
          const bubbleCount = 26;
          for (let i = 0; i < bubbleCount; i++) {
            const angle = i * 2.39996 + tSec * 0.12 * (i % 2 === 0 ? 1 : -1);
            const normR = 0.12 + ((i * 0.193 + tSec * 0.03) % 0.88);
            const bx = cx + Math.cos(angle) * (ARENA_HALF_SIZE * 1.15 * normR) * scale;
            const by = cy + Math.sin(angle) * (ARENA_HALF_SIZE * 1.15 * normR) * scale;
            const br = (0.75 + 0.55 * Math.sin(tSec * 2.8 + i * 1.7)) * scale;
            const stamp = i % 3 === 0 ? yellowMagmaStamp : orangeMagmaStamp;
            ctx.drawImage(stamp, bx - br, by - br, br * 2, br * 2);
          }

          ctx.restore();

          // Glowing fiery leading edge around the shrinking safe interior square
          if (safeHalf > 0.05) {
            ctx.save();
            ctx.strokeStyle = `rgba(249, 115, 22, ${0.72 + Math.sin(tSec * 8) * 0.2})`;
            ctx.lineWidth = Math.max(4, scale * 0.28);
            ctx.strokeRect(safeLeft, safeTop, safeSpan, safeSpan);

            ctx.strokeStyle = '#fef08a';
            ctx.lineWidth = Math.max(1.8, scale * 0.09);
            ctx.strokeRect(safeLeft, safeTop, safeSpan, safeSpan);
            ctx.restore();
          }
        }

        // 3. Biome-Matched Floor Traps (Water Basin, Forged Spike Plate, Volcanic / Sun-Temple Lava Crater)
        sim.traps.forEach((trap, trapIdx) => {
          const tx = toX(trap.x);
          const ty = toY(trap.z);
          const tr = trap.radius * scale;

          if (trap.kind === 'water') {
            ctx.save();
            ctx.translate(tx, ty);

            // Biome-tuned depth-graded basin
            const wg = ctx.createRadialGradient(0, 0, tr * 0.08, 0, 0, tr * 0.98);
            if (biome === 'light') {
              wg.addColorStop(0, 'rgba(14, 134, 168, 0.88)');
              wg.addColorStop(0.5, 'rgba(32, 166, 188, 0.82)');
              wg.addColorStop(0.84, 'rgba(72, 198, 198, 0.68)');
              wg.addColorStop(1, 'rgba(56, 189, 248, 0)');
            } else if (biome === 'mid') {
              wg.addColorStop(0, 'rgba(8, 84, 112, 0.92)');
              wg.addColorStop(0.48, 'rgba(16, 118, 140, 0.86)');
              wg.addColorStop(0.82, 'rgba(28, 148, 148, 0.72)');
              wg.addColorStop(1, 'rgba(14, 116, 144, 0)');
            } else {
              wg.addColorStop(0, 'rgba(14, 48, 88, 0.94)');
              wg.addColorStop(0.48, 'rgba(22, 78, 116, 0.88)');
              wg.addColorStop(0.82, 'rgba(26, 112, 132, 0.74)');
              wg.addColorStop(1, 'rgba(14, 72, 102, 0)');
            }
            ctx.fillStyle = wg;
            ctx.beginPath();
            ctx.arc(0, 0, tr * 0.98, 0, Math.PI * 2);
            ctx.fill();

            // Slowly counter-drifting underwater caustic arcs
            ctx.save();
            ctx.rotate(-tSec * 0.22 * (trapIdx % 2 === 0 ? 1 : -1) + trapIdx);
            ctx.strokeStyle =
              biome === 'light' ? 'rgba(224, 250, 255, 0.45)' : 'rgba(165, 243, 252, 0.34)';
            ctx.lineWidth = Math.max(1.1, scale * 0.045);
            for (let c = 0; c < 5; c++) {
              const ca = (c / 5) * Math.PI * 2;
              const cr = tr * (0.28 + (c % 2) * 0.24);
              ctx.beginPath();
              ctx.arc(Math.cos(ca) * tr * 0.16, Math.sin(ca) * tr * 0.16, cr, ca, ca + 1.05);
              ctx.stroke();
            }
            ctx.restore();

            // Expanding concentric surface ripples
            ctx.strokeStyle = 'rgba(186, 230, 253, 0.42)';
            ctx.lineWidth = Math.max(1.1, scale * 0.04);
            const ripple = ((tSec * 0.42 + trapIdx * 0.33) % 1) * tr * 0.72;
            ctx.beginPath();
            ctx.arc(0, 0, Math.max(3, ripple), 0, Math.PI * 2);
            ctx.stroke();
            ctx.beginPath();
            ctx.arc(0, 0, Math.max(3, (ripple + tr * 0.36) % (tr * 0.72)), 0, Math.PI * 2);
            ctx.stroke();

            // 10 Biome-matched rounded mossy bank stones
            const stoneA = biome === 'light' ? '#d9ceb8' : biome === 'mid' ? '#475569' : '#322a3d';
            const stoneB = biome === 'light' ? '#c7baa0' : biome === 'mid' ? '#5b6b7a' : '#251e30';
            const stoneStroke = biome === 'light' ? '#8c7a5b' : '#1e293b';
            const mossA =
              biome === 'light'
                ? 'rgba(61, 153, 96, 0.86)'
                : biome === 'mid'
                ? 'rgba(47, 128, 76, 0.88)'
                : 'rgba(31, 89, 70, 0.88)';
            const mossB =
              biome === 'light'
                ? 'rgba(78, 168, 109, 0.84)'
                : biome === 'mid'
                ? 'rgba(66, 150, 88, 0.84)'
                : 'rgba(41, 109, 86, 0.84)';
            const baseRot = trapIdx * 1.45;
            for (let i = 0; i < 10; i++) {
              const a = baseRot + (i / 10) * Math.PI * 2;
              const dist = tr * (0.9 + (i % 2) * 0.05);
              const rx = Math.cos(a) * dist;
              const ry = Math.sin(a) * dist;
              const stoneR = tr * (0.145 + (i % 3) * 0.025);

              ctx.save();
              ctx.translate(rx, ry);
              ctx.rotate(a + 0.5);
              ctx.fillStyle = i % 2 === 0 ? stoneA : stoneB;
              ctx.strokeStyle = stoneStroke;
              ctx.lineWidth = Math.max(1, scale * 0.035);
              ctx.beginPath();
              ctx.ellipse(0, 0, stoneR * 1.18, stoneR * 0.84, 0, 0, Math.PI * 2);
              ctx.fill();
              ctx.stroke();

              if (i % 2 === 0) {
                ctx.fillStyle = i % 4 === 0 ? mossA : mossB;
                ctx.beginPath();
                ctx.ellipse(-stoneR * 0.15, -stoneR * 0.1, stoneR * 0.62, stoneR * 0.45, 0.3, 0, Math.PI * 2);
                ctx.fill();
              }
              ctx.restore();
            }

            // 2 Notched floating lily pads + biome-matched blossom on the first pad
            const padA = biome === 'light' ? '#349658' : biome === 'mid' ? '#2e854b' : '#21634c';
            const padB = biome === 'light' ? '#2c824c' : biome === 'mid' ? '#256f40' : '#1a4f3d';
            const flowerPetal =
              biome === 'light' ? '#fffbeb' : biome === 'mid' ? '#fbcfe8' : '#e9d5ff';
            const flowerCore = biome === 'dark' ? '#d8b4fe' : '#fde047';
            const pads: Array<[number, number, number, number, boolean]> = [
              [Math.cos(baseRot + 0.5) * tr * 0.52, Math.sin(baseRot + 0.5) * tr * 0.52, tr * 0.16, baseRot + 0.9, true],
              [Math.cos(baseRot + 3.4) * tr * 0.56, Math.sin(baseRot + 3.4) * tr * 0.56, tr * 0.135, baseRot + 2.4, false],
            ];
            for (const [px, py, pr, prot, hasFlower] of pads) {
              ctx.save();
              ctx.translate(px, py);
              ctx.rotate(prot);
              ctx.fillStyle = hasFlower ? padA : padB;
              ctx.strokeStyle = '#14532d';
              ctx.lineWidth = Math.max(0.9, scale * 0.03);
              ctx.beginPath();
              ctx.moveTo(0, 0);
              ctx.arc(0, 0, pr, 0.25, Math.PI * 2 - 0.25);
              ctx.closePath();
              ctx.fill();
              ctx.stroke();
              if (hasFlower) {
                ctx.fillStyle = flowerPetal;
                for (let p = 0; p < 5; p++) {
                  const pa = (p / 5) * Math.PI * 2;
                  ctx.beginPath();
                  ctx.ellipse(
                    Math.cos(pa) * pr * 0.28,
                    Math.sin(pa) * pr * 0.28,
                    pr * 0.22,
                    pr * 0.11,
                    pa,
                    0,
                    Math.PI * 2
                  );
                  ctx.fill();
                }
                ctx.fillStyle = flowerCore;
                ctx.beginPath();
                ctx.arc(0, 0, pr * 0.16, 0, Math.PI * 2);
                ctx.fill();
              }
              ctx.restore();
            }

            ctx.restore();
          } else if (trap.kind === 'spikes') {
            ctx.save();
            ctx.translate(tx, ty);

            const drawOctagon = (rad: number) => {
              ctx.beginPath();
              for (let i = 0; i < 8; i++) {
                const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
                const ox = Math.cos(a) * rad;
                const oy = Math.sin(a) * rad;
                if (i === 0) ctx.moveTo(ox, oy);
                else ctx.lineTo(ox, oy);
              }
              ctx.closePath();
            };

            const plateOuter = biome === 'light' ? '#d8cfc0' : biome === 'mid' ? '#525d6b' : '#2a2236';
            const plateBorder = biome === 'light' ? '#9a7e4a' : '#0f172a';
            const plateInner = biome === 'light' ? '#bfb49f' : biome === 'mid' ? '#3e4754' : '#1d1726';
            const plateBar = biome === 'light' ? '#e5dfd0' : biome === 'mid' ? '#64748b' : '#3d324d';
            const rivetCol = biome === 'light' ? '#e5b246' : biome === 'mid' ? '#c98c32' : '#c26d2d';
            const holeCol = biome === 'light' ? '#544230' : biome === 'mid' ? '#141b26' : '#090d14';
            const bezelCol = biome === 'light' ? '#d49a2a' : biome === 'mid' ? '#b47828' : '#a85a24';

            // Outer beveled biome-matched octagonal frame
            ctx.fillStyle = plateOuter;
            ctx.strokeStyle = plateBorder;
            ctx.lineWidth = Math.max(1.5, scale * 0.055);
            drawOctagon(tr * 0.98);
            ctx.fill();
            ctx.stroke();

            // Inner recessed plate deck
            ctx.fillStyle = plateInner;
            drawOctagon(tr * 0.82);
            ctx.fill();

            // Grate crossbars
            ctx.strokeStyle = plateBar;
            ctx.lineWidth = Math.max(1.4, scale * 0.055);
            const barSpan = tr * 0.78;
            ctx.beginPath();
            ctx.moveTo(-barSpan, 0);
            ctx.lineTo(barSpan, 0);
            ctx.moveTo(0, -barSpan);
            ctx.lineTo(0, barSpan);
            ctx.moveTo(-barSpan * 0.72, -barSpan * 0.72);
            ctx.lineTo(barSpan * 0.72, barSpan * 0.72);
            ctx.moveTo(barSpan * 0.72, -barSpan * 0.72);
            ctx.lineTo(-barSpan * 0.72, barSpan * 0.72);
            ctx.stroke();

            // Glowing octagonal hazard border
            const warnAlpha =
              trap.state === 'telegraph'
                ? 0.55 + Math.sin(tSec * 24) * 0.4
                : trap.state === 'active'
                ? 0.92
                : biome === 'light'
                ? 0.52
                : 0.35;
            ctx.strokeStyle =
              trap.state === 'telegraph'
                ? `rgba(251, 191, 36, ${warnAlpha})`
                : trap.state === 'active'
                ? `rgba(239, 68, 68, ${warnAlpha})`
                : biome === 'light'
                ? `rgba(217, 155, 56, ${warnAlpha})`
                : `rgba(180, 120, 40, ${warnAlpha})`;
            ctx.lineWidth = Math.max(2, scale * 0.075);
            drawOctagon(tr * 0.89);
            ctx.stroke();

            // 8 Polished gold/bronze rivets on the octagonal rim
            for (let i = 0; i < 8; i++) {
              const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
              const rx = Math.cos(a) * tr * 0.86;
              const ry = Math.sin(a) * tr * 0.86;
              ctx.fillStyle = rivetCol;
              ctx.strokeStyle = biome === 'light' ? '#785216' : '#451a03';
              ctx.lineWidth = Math.max(0.8, scale * 0.025);
              ctx.beginPath();
              ctx.arc(rx, ry, Math.max(1.8, tr * 0.052), 0, Math.PI * 2);
              ctx.fill();
              ctx.stroke();
            }

            // 9 Recessed bezel ports + 9 forged square-blade spikes
            const spikeCoords: Array<[number, number, boolean]> = [
              [0, 0, true],
              [-0.37, -0.37, false],
              [0.37, -0.37, false],
              [-0.37, 0.37, false],
              [0.37, 0.37, false],
              [0, -0.64, false],
              [0, 0.64, false],
              [-0.64, 0, false],
              [0.64, 0, false],
            ];
            const rattleX =
              trap.state === 'telegraph' ? Math.sin(tSec * 60 + trapIdx) * scale * 0.025 : 0;
            const rattleY =
              trap.state === 'telegraph' ? Math.cos(tSec * 54 + trapIdx) * scale * 0.025 : 0;

            for (const [ox, oz, isCenter] of spikeCoords) {
              const sx = ox * tr;
              const sy = oz * tr;
              const holeR = tr * (isCenter ? 0.115 : 0.09);

              ctx.fillStyle = holeCol;
              ctx.strokeStyle = bezelCol;
              ctx.lineWidth = Math.max(1.1, scale * 0.036);
              ctx.beginPath();
              ctx.arc(sx, sy, holeR, 0, Math.PI * 2);
              ctx.fill();
              ctx.stroke();

              if (trap.state === 'active' || trap.state === 'telegraph') {
                const bladeR =
                  holeR * (trap.state === 'active' ? 1.55 : 0.78);
                const bx = sx + rattleX;
                const by = sy + rattleY;

                if (trap.state === 'active') {
                  ctx.fillStyle = 'rgba(0, 0, 0, 0.36)';
                  ctx.beginPath();
                  ctx.ellipse(bx + bladeR * 0.25, by + bladeR * 0.25, bladeR * 0.85, bladeR * 0.55, 0.4, 0, Math.PI * 2);
                  ctx.fill();
                }

                ctx.fillStyle =
                  trap.state === 'active'
                    ? biome === 'light'
                      ? '#f3ecd8'
                      : '#cbd5e1'
                    : '#94a3b8';
                ctx.strokeStyle = biome === 'light' ? '#785a28' : '#334155';
                ctx.lineWidth = Math.max(0.9, scale * 0.028);
                ctx.beginPath();
                ctx.moveTo(bx, by - bladeR);
                ctx.lineTo(bx + bladeR * 0.72, by);
                ctx.lineTo(bx, by + bladeR);
                ctx.lineTo(bx - bladeR * 0.72, by);
                ctx.closePath();
                ctx.fill();
                ctx.stroke();

                ctx.fillStyle = '#ffffff';
                ctx.beginPath();
                ctx.arc(bx, by, Math.max(1.4, bladeR * 0.26), 0, Math.PI * 2);
                ctx.fill();
              }
            }

            ctx.restore();
          } else if (trap.kind === 'lava') {
            ctx.save();
            ctx.translate(tx, ty);
            const craterRot = trapIdx * 1.15;

            const craterBed =
              biome === 'light' ? '#9a7846' : biome === 'mid' ? '#333b46' : '#180d0b';
            const rockA =
              biome === 'light' ? '#d6c7ae' : biome === 'mid' ? '#58606c' : '#2b1b18';
            const rockB =
              biome === 'light' ? '#c2ae8d' : biome === 'mid' ? '#49515c' : '#3a241f';
            const rockEdge =
              biome === 'light' ? '#8c7248' : biome === 'mid' ? '#252c36' : '#140a08';

            // Biome-matched outer crater bed
            ctx.fillStyle = craterBed;
            ctx.beginPath();
            ctx.arc(0, 0, tr * 1.04, 0, Math.PI * 2);
            ctx.fill();

            // 10 Sculpted crater rock segments forming the rim
            for (let i = 0; i < 10; i++) {
              const a = craterRot + (i / 10) * Math.PI * 2;
              const dist = tr * (0.88 + (i % 3) * 0.04);
              const rSize = tr * (0.19 + (i % 2) * 0.045);
              ctx.save();
              ctx.translate(Math.cos(a) * dist, Math.sin(a) * dist);
              ctx.rotate(a + 0.4);
              ctx.fillStyle = i % 2 === 0 ? rockA : rockB;
              ctx.strokeStyle = rockEdge;
              ctx.lineWidth = Math.max(1, scale * 0.035);
              ctx.beginPath();
              for (let v = 0; v < 5; v++) {
                const va = (v / 5) * Math.PI * 2;
                const vr = rSize * (v % 2 === 0 ? 1.1 : 0.76);
                if (v === 0) ctx.moveTo(Math.cos(va) * vr, Math.sin(va) * vr);
                else ctx.lineTo(Math.cos(va) * vr, Math.sin(va) * vr);
              }
              ctx.closePath();
              ctx.fill();
              ctx.stroke();
              ctx.restore();
            }

            // 6 Glowing radial magma cracks slicing through the rim
            ctx.strokeStyle =
              trap.state === 'active'
                ? '#fef08a'
                : trap.state === 'telegraph'
                ? '#fbbf24'
                : biome === 'light'
                ? '#f59e0b'
                : '#ea580c';
            ctx.lineWidth = Math.max(1.6, scale * 0.06);
            for (let i = 0; i < 6; i++) {
              const a = craterRot + (i / 6) * Math.PI * 2 + 0.26;
              ctx.beginPath();
              ctx.moveTo(Math.cos(a) * tr * 0.68, Math.sin(a) * tr * 0.68);
              ctx.lineTo(Math.cos(a) * tr * 1.02, Math.sin(a) * tr * 1.02);
              ctx.stroke();
            }

            // Boiling magma pool core
            const coreGrad = ctx.createRadialGradient(0, 0, tr * 0.08, 0, 0, tr * 0.8);
            if (trap.state === 'active') {
              coreGrad.addColorStop(0, '#fef9c3');
              coreGrad.addColorStop(0.45, '#ff6a00');
              coreGrad.addColorStop(0.85, '#dc2626');
              coreGrad.addColorStop(1, 'rgba(127, 29, 29, 0.35)');
            } else if (trap.state === 'telegraph') {
              const alpha = 0.68 + Math.sin(tSec * 22) * 0.28;
              coreGrad.addColorStop(0, `rgba(254, 240, 138, ${alpha})`);
              coreGrad.addColorStop(0.55, `rgba(249, 115, 22, ${alpha * 0.92})`);
              coreGrad.addColorStop(1, 'rgba(164, 72, 28, 0.4)');
            } else if (biome === 'light') {
              coreGrad.addColorStop(0, '#fbbf24');
              coreGrad.addColorStop(0.55, '#ea580c');
              coreGrad.addColorStop(1, '#9a4a1c');
            } else {
              coreGrad.addColorStop(0, '#ea580c');
              coreGrad.addColorStop(0.5, '#9a240e');
              coreGrad.addColorStop(1, '#36110a');
            }
            ctx.fillStyle = coreGrad;
            ctx.beginPath();
            ctx.arc(0, 0, tr * 0.78, 0, Math.PI * 2);
            ctx.fill();

            // Floating biome-matched cooled crust spots & boiling magma bubbles
            ctx.save();
            ctx.rotate(tSec * (trap.state === 'active' ? 0.65 : 0.16) * (trapIdx % 2 === 0 ? 1 : -1));
            ctx.fillStyle =
              biome === 'light'
                ? 'rgba(138, 98, 56, 0.65)'
                : biome === 'mid'
                ? 'rgba(64, 46, 42, 0.72)'
                : 'rgba(34, 15, 12, 0.7)';
            for (let b = 0; b < 4; b++) {
              const ba = (b / 4) * Math.PI * 2 + 0.4;
              ctx.beginPath();
              ctx.ellipse(
                Math.cos(ba) * tr * 0.42,
                Math.sin(ba) * tr * 0.42,
                tr * 0.13,
                tr * 0.085,
                ba,
                0,
                Math.PI * 2
              );
              ctx.fill();
            }
            ctx.fillStyle =
              trap.state === 'idle' ? 'rgba(254, 215, 102, 0.75)' : 'rgba(254, 249, 195, 0.92)';
            for (let b = 0; b < 3; b++) {
              const ba = (b / 3) * Math.PI * 2;
              const br = tr * (0.08 + 0.03 * Math.sin(tSec * 6 + b * 2));
              ctx.beginPath();
              ctx.arc(Math.cos(ba) * tr * 0.24, Math.sin(ba) * tr * 0.24, br, 0, Math.PI * 2);
              ctx.fill();
            }
            ctx.restore();

            if (trap.state === 'telegraph') {
              const pulse = 0.48 + Math.sin(tSec * 22) * 0.42;
              ctx.strokeStyle = `rgba(251, 191, 36, ${pulse})`;
              ctx.lineWidth = Math.max(2, scale * 0.075);
              ctx.beginPath();
              ctx.arc(0, 0, tr * (0.82 + Math.sin(tSec * 14) * 0.05), 0, Math.PI * 2);
              ctx.stroke();
            }

            if (trap.state === 'active') {
              ctx.save();
              ctx.rotate(tSec * 4.2);
              const flare = tr * (0.9 + Math.sin(tSec * 26) * 0.12);
              ctx.fillStyle = 'rgba(255, 110, 15, 0.55)';
              ctx.beginPath();
              for (let k = 0; k < 12; k++) {
                const ka = (k / 12) * Math.PI * 2;
                const kr = k % 2 === 0 ? flare : flare * 0.52;
                if (k === 0) ctx.moveTo(Math.cos(ka) * kr, Math.sin(ka) * kr);
                else ctx.lineTo(Math.cos(ka) * kr, Math.sin(ka) * kr);
              }
              ctx.closePath();
              ctx.fill();

              ctx.fillStyle = 'rgba(254, 249, 195, 0.88)';
              ctx.beginPath();
              for (let k = 0; k < 8; k++) {
                const ka = (k / 8) * Math.PI * 2 + 0.2;
                const kr = k % 2 === 0 ? flare * 0.55 : flare * 0.26;
                if (k === 0) ctx.moveTo(Math.cos(ka) * kr, Math.sin(ka) * kr);
                else ctx.lineTo(Math.cos(ka) * kr, Math.sin(ka) * kr);
              }
              ctx.closePath();
              ctx.fill();

              ctx.fillStyle = '#fef08a';
              for (let d = 0; d < 4; d++) {
                const da = (d / 4) * Math.PI * 2 + 0.5;
                const dd = flare * (0.82 + 0.16 * Math.sin(tSec * 18 + d));
                ctx.beginPath();
                ctx.arc(Math.cos(da) * dd, Math.sin(da) * dd, Math.max(2, tr * 0.08), 0, Math.PI * 2);
                ctx.fill();
              }
              ctx.restore();
            }

            ctx.restore();
          }
        });

        // 4. Phasing Monolith Barriers
        const runeColor =
          biome === 'light' ? '#38bdf8' : biome === 'mid' ? '#a855f7' : '#f43f5e';
        const monoStone =
          biome === 'light' ? '#dfd5c3' : biome === 'mid' ? '#64748b' : '#2f203d';

        for (const b of sim.barriers) {
          const bx = toX(b.x);
          const by = toY(b.z);
          const br = b.radius * scale;

          // Double geometric floor socket hexagons (3D parity)
          ctx.strokeStyle = runeColor;
          ctx.globalAlpha = b.state === 'sunken' ? 0.34 : 0.76;
          ctx.lineWidth = Math.max(1.5, scale * 0.06);
          ctx.beginPath();
          for (let i = 0; i < 6; i++) {
            const a = (i / 6) * Math.PI * 2;
            const hx = bx + Math.cos(a) * br * 1.06;
            const hy = by + Math.sin(a) * br * 1.06;
            if (i === 0) ctx.moveTo(hx, hy);
            else ctx.lineTo(hx, hy);
          }
          ctx.closePath();
          ctx.stroke();

          ctx.globalAlpha = b.state === 'sunken' ? 0.22 : 0.45;
          ctx.lineWidth = Math.max(1.1, scale * 0.04);
          ctx.beginPath();
          for (let i = 0; i < 6; i++) {
            const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
            const hx = bx + Math.cos(a) * br * 0.72;
            const hy = by + Math.sin(a) * br * 0.72;
            if (i === 0) ctx.moveTo(hx, hy);
            else ctx.lineTo(hx, hy);
          }
          ctx.closePath();
          ctx.stroke();

          if (b.state !== 'sunken') {
            ctx.globalAlpha =
              b.state === 'solid' ? 1 : 0.44 + Math.sin(tSec * 10 + b.id) * 0.16;
            // Shadow
            ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
            ctx.beginPath();
            ctx.arc(bx + scale * 0.1, by + scale * 0.14, br * 0.94, 0, Math.PI * 2);
            ctx.fill();

            // Hexagonal stone monolith body
            ctx.fillStyle = monoStone;
            ctx.strokeStyle = runeColor;
            ctx.lineWidth = Math.max(2, scale * 0.075);
            ctx.beginPath();
            for (let i = 0; i < 6; i++) {
              const a = (i / 6) * Math.PI * 2;
              const hx = bx + Math.cos(a) * br * 0.88;
              const hy = by + Math.sin(a) * br * 0.88;
              if (i === 0) ctx.moveTo(hx, hy);
              else ctx.lineTo(hx, hy);
            }
            ctx.closePath();
            ctx.fill();
            ctx.stroke();

            // 3 Glowing rune inlay spokes + central rune diamond crown (3D rune-obelisk parity)
            ctx.strokeStyle = runeColor;
            ctx.lineWidth = Math.max(1.3, scale * 0.045);
            for (let r = 0; r < 3; r++) {
              const ra = (r / 3) * Math.PI * 2 + Math.PI / 6;
              ctx.beginPath();
              ctx.moveTo(bx + Math.cos(ra) * br * 0.26, by + Math.sin(ra) * br * 0.26);
              ctx.lineTo(bx + Math.cos(ra) * br * 0.82, by + Math.sin(ra) * br * 0.82);
              ctx.stroke();
            }
            ctx.fillStyle = runeColor;
            ctx.beginPath();
            ctx.moveTo(bx, by - br * 0.34);
            ctx.lineTo(bx + br * 0.34, by);
            ctx.lineTo(bx, by + br * 0.34);
            ctx.lineTo(bx - br * 0.34, by);
            ctx.closePath();
            ctx.fill();
          }
          ctx.globalAlpha = 1;
        }

        // 5. Destructible Crystals
        for (const c of sim.crystals) {
          if (c.destroyed) continue;
          const kx = toX(c.x);
          const ky = toY(c.z);
          const kr = c.radius * scale;
          const ratio = c.hp / Math.max(1, c.maxHp);

          ctx.save();
          ctx.translate(kx, ky);
          ctx.rotate((c.x * 1.3 + c.z * 0.9) % (Math.PI * 2));

          // Biome-matched sculpted stone pedestal & cyan rune collar beneath crystal
          ctx.fillStyle =
            biome === 'light' ? '#d8cfc0' : biome === 'mid' ? '#334155' : '#1e1628';
          ctx.strokeStyle = 'rgba(56, 189, 248, 0.72)';
          ctx.lineWidth = Math.max(1.3, scale * 0.045);
          ctx.beginPath();
          ctx.arc(0, 0, kr * 0.94, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          // Cyan crystal glow halo
          const cg = ctx.createRadialGradient(0, 0, kr * 0.1, 0, 0, kr * 1.4);
          cg.addColorStop(0, 'rgba(125, 211, 252, 0.65)');
          cg.addColorStop(1, 'rgba(14, 165, 233, 0)');
          ctx.fillStyle = cg;
          ctx.beginPath();
          ctx.arc(0, 0, kr * 1.4, 0, Math.PI * 2);
          ctx.fill();

          // Faceted crystal cluster
          ctx.fillStyle = ratio < 0.5 ? '#bae6fd' : '#38bdf8';
          ctx.strokeStyle = '#e0f2fe';
          ctx.lineWidth = Math.max(1.5, scale * 0.055);
          ctx.beginPath();
          ctx.moveTo(0, -kr * 1.02);
          ctx.lineTo(kr * 0.86, -kr * 0.15);
          ctx.lineTo(kr * 0.52, kr * 0.88);
          ctx.lineTo(-kr * 0.62, kr * 0.78);
          ctx.lineTo(-kr * 0.88, -kr * 0.25);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();

          // Visible fracture lines when damaged
          if (ratio < 0.85) {
            ctx.strokeStyle = '#0f172a';
            ctx.lineWidth = Math.max(1.5, scale * 0.05);
            ctx.beginPath();
            ctx.moveTo(-kr * 0.45, -kr * 0.35);
            ctx.lineTo(0, 0);
            ctx.lineTo(kr * 0.48, kr * 0.32);
            if (ratio < 0.5) {
              ctx.moveTo(kr * 0.32, -kr * 0.5);
              ctx.lineTo(-kr * 0.38, kr * 0.44);
            }
            ctx.stroke();
          }
          ctx.restore();
        }

        // 6. AoE Effects (Authentic Phoenix Fireball Transformation & Banshee Sonic Scream)
        for (const ring of sim.aoeRings) {
          const rx = toX(ring.x);
          const ry = toY(ring.z);

          if (ring.kind === 'phoenix') {
            const owner = ring.ownerRole === 'attacker' ? sim.attacker : sim.defender;
            const isDarkMimic = owner.isShapeshifter;
            const sample = samplePhoenixFireball(ring.elapsed, ring.duration, ring.radius);
            const fbR = Math.max(6, sample.fireballRadius * scale);
            const intensity = sample.fireballIntensity;

            ctx.save();
            ctx.translate(rx, ry);

            // Outer warm heat halo
            const halo = ctx.createRadialGradient(0, 0, fbR * 0.55, 0, 0, fbR * 1.15);
            if (isDarkMimic) {
              halo.addColorStop(0, `rgba(225, 29, 72, ${(0.34 * intensity).toFixed(3)})`);
              halo.addColorStop(0.75, `rgba(136, 19, 55, ${(0.3 * intensity).toFixed(3)})`);
              halo.addColorStop(1, 'rgba(136, 19, 55, 0)');
            } else {
              halo.addColorStop(0, `rgba(249, 115, 22, ${(0.34 * intensity).toFixed(3)})`);
              halo.addColorStop(0.75, `rgba(220, 38, 38, ${(0.28 * intensity).toFixed(3)})`);
              halo.addColorStop(1, 'rgba(220, 38, 38, 0)');
            }
            ctx.fillStyle = halo;
            ctx.beginPath();
            ctx.arc(0, 0, fbR * 1.15, 0, Math.PI * 2);
            ctx.fill();

            // Swirling 16-lobe blazing fireball body (pure saturated gold -> orange -> crimson, no white!)
            ctx.save();
            ctx.rotate(tSec * 2.6);
            const bodyGrad = ctx.createRadialGradient(0, 0, fbR * 0.06, 0, 0, fbR);
            if (isDarkMimic) {
              bodyGrad.addColorStop(0, `rgba(251, 146, 60, ${(0.95 * intensity).toFixed(3)})`);
              bodyGrad.addColorStop(0.34, `rgba(244, 63, 94, ${(0.88 * intensity).toFixed(3)})`);
              bodyGrad.addColorStop(0.7, `rgba(190, 18, 60, ${(0.82 * intensity).toFixed(3)})`);
              bodyGrad.addColorStop(0.95, `rgba(112, 26, 117, ${(0.84 * intensity).toFixed(3)})`);
              bodyGrad.addColorStop(1, `rgba(74, 4, 78, ${(0.55 * intensity).toFixed(3)})`);
            } else {
              bodyGrad.addColorStop(0, `rgba(250, 204, 21, ${(0.96 * intensity).toFixed(3)})`);
              bodyGrad.addColorStop(0.32, `rgba(251, 146, 60, ${(0.9 * intensity).toFixed(3)})`);
              bodyGrad.addColorStop(0.68, `rgba(234, 88, 12, ${(0.84 * intensity).toFixed(3)})`);
              bodyGrad.addColorStop(0.94, `rgba(220, 38, 38, ${(0.86 * intensity).toFixed(3)})`);
              bodyGrad.addColorStop(1, `rgba(153, 27, 27, ${(0.55 * intensity).toFixed(3)})`);
            }
            ctx.fillStyle = bodyGrad;
            ctx.beginPath();
            const lobes = 16;
            for (let k = 0; k < lobes * 2; k++) {
              const a = (k / (lobes * 2)) * Math.PI * 2;
              const wobble = 1 + Math.sin(tSec * 22 + k * 1.7) * 0.045;
              const rad = fbR * (k % 2 === 0 ? 1.03 : 0.87) * wobble;
              const px = Math.cos(a) * rad;
              const py = Math.sin(a) * rad;
              if (k === 0) ctx.moveTo(px, py);
              else ctx.lineTo(px, py);
            }
            ctx.closePath();
            ctx.fill();
            ctx.restore();

            // Counter-rotating golden-orange inner flame star (no stark white center!)
            ctx.save();
            ctx.rotate(-tSec * 4.2);
            const coreR = fbR * (0.56 + sample.morphFlash * 0.22);
            const coreGrad = ctx.createRadialGradient(0, 0, coreR * 0.08, 0, 0, coreR);
            if (isDarkMimic) {
              coreGrad.addColorStop(0, `rgba(251, 146, 60, ${(0.92 * intensity).toFixed(3)})`);
              coreGrad.addColorStop(0.55, `rgba(225, 29, 72, ${(0.72 * intensity).toFixed(3)})`);
              coreGrad.addColorStop(1, 'rgba(136, 19, 55, 0)');
            } else {
              coreGrad.addColorStop(0, `rgba(253, 224, 71, ${(0.92 * intensity).toFixed(3)})`);
              coreGrad.addColorStop(0.55, `rgba(249, 115, 22, ${(0.74 * intensity).toFixed(3)})`);
              coreGrad.addColorStop(1, 'rgba(220, 38, 38, 0)');
            }
            ctx.fillStyle = coreGrad;
            ctx.beginPath();
            const coreLobes = 10;
            for (let k = 0; k < coreLobes * 2; k++) {
              const a = (k / (coreLobes * 2)) * Math.PI * 2;
              const rad = coreR * (k % 2 === 0 ? 1.0 : 0.68);
              const px = Math.cos(a) * rad;
              const py = Math.sin(a) * rad;
              if (k === 0) ctx.moveTo(px, py);
              else ctx.lineTo(px, py);
            }
            ctx.closePath();
            ctx.fill();
            ctx.restore();

            // Crisp exact damage-radius ember ring
            ctx.strokeStyle = isDarkMimic
              ? `rgba(244, 63, 94, ${(0.9 * intensity).toFixed(3)})`
              : `rgba(250, 204, 21, ${(0.9 * intensity).toFixed(3)})`;
            ctx.lineWidth = Math.max(2, scale * 0.095);
            ctx.beginPath();
            ctx.arc(0, 0, fbR, 0, Math.PI * 2);
            ctx.stroke();

            // Ignition & Rebirth golden-orange flash burst (no white)
            if (sample.morphFlash > 0.02) {
              const flashR = fbR * (0.65 + sample.morphFlash * 0.42);
              const flashGrad = ctx.createRadialGradient(0, 0, 2, 0, 0, flashR);
              if (isDarkMimic) {
                flashGrad.addColorStop(0, `rgba(251, 113, 133, ${(0.82 * sample.morphFlash).toFixed(3)})`);
                flashGrad.addColorStop(0.5, `rgba(225, 29, 72, ${(0.52 * sample.morphFlash).toFixed(3)})`);
                flashGrad.addColorStop(1, 'rgba(136, 19, 55, 0)');
              } else {
                flashGrad.addColorStop(0, `rgba(250, 204, 21, ${(0.84 * sample.morphFlash).toFixed(3)})`);
                flashGrad.addColorStop(0.5, `rgba(249, 115, 22, ${(0.54 * sample.morphFlash).toFixed(3)})`);
                flashGrad.addColorStop(1, 'rgba(220, 38, 38, 0)');
              }
              ctx.fillStyle = flashGrad;
              ctx.beginPath();
              ctx.arc(0, 0, flashR, 0, Math.PI * 2);
              ctx.fill();
            }

            ctx.restore();
            continue;
          }

          // Banshee Sonic Scream ring
          const rr = Math.max(4, ring.radius * scale);
          const alpha = Math.max(0.12, 1 - ring.elapsed / Math.max(0.05, ring.duration));
          const grad = ctx.createRadialGradient(rx, ry, rr * 0.45, rx, ry, rr);
          grad.addColorStop(0, `rgba(192, 132, 252, ${alpha * 0.12})`);
          grad.addColorStop(0.75, `rgba(168, 85, 247, ${alpha * 0.65})`);
          grad.addColorStop(1, `rgba(245, 208, 254, ${alpha * 0.9})`);
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(rx, ry, rr, 0, Math.PI * 2);
          ctx.fill();
        }

        // 7. Melee Slash Arcs (centered on fighter, exact 180-degree front semicircle!)
        for (const sl of sim.meleeSlashes) {
          const sx = toX(sl.x);
          const sy = toY(sl.z);
          const progress = sl.elapsed / Math.max(0.05, sl.duration);
          const alpha = Math.max(0, 1 - progress);
          const sr = (1.2 + progress * 0.85) * scale;
          const sweepOffset = (progress - 0.5) * (sl.kind === 'sword' ? 0.32 : 0.24);
          ctx.save();
          ctx.translate(sx, sy);
          ctx.strokeStyle = sl.kind === 'sword' ? '#bae6fd' : '#f87171';
          ctx.globalAlpha = alpha * 0.92;
          ctx.lineWidth = Math.max(4, scale * (sl.kind === 'club' ? 0.36 : 0.24));
          ctx.beginPath();
          ctx.arc(
            0,
            0,
            sr,
            sl.angle - Math.PI * 0.48 + sweepOffset,
            sl.angle + Math.PI * 0.48 + sweepOffset
          );
          ctx.stroke();
          ctx.restore();
        }

        // 8. Fighters (Attacker & Defender) + Post-Portal Arrival Light Beams, HP Ring & Defeated KO Token
        const activeArtStyle = useArchonStore.getState().twoDArtStyle;
        for (const f of [sim.attacker, sim.defender]) {
          const fx = toX(f.x);
          const fy = toY(f.z);
          const fr = f.radius * scale * 1.06;
          const flipX = f.facingX < -0.1;

          if (f.hp <= 0) {
            // Keep defeated unit visibly downed/faded during the 1.5s victory banner window (3D parity!)
            ctx.save();
            ctx.globalAlpha = 0.36;
            ctx.translate(fx, fy);
            ctx.rotate(0.45);
            drawUnitToken2D(ctx, f.effectiveUnitId, f.side, 0, 0, fr * 0.92, {
              defeated: true,
              timeSec: tSec,
              artStyle: activeArtStyle,
              flipX,
            });
            ctx.strokeStyle = 'rgba(248, 113, 113, 0.85)';
            ctx.lineWidth = Math.max(2, scale * 0.09);
            ctx.beginPath();
            ctx.moveTo(-fr * 0.55, -fr * 0.55);
            ctx.lineTo(fr * 0.55, fr * 0.55);
            ctx.moveTo(fr * 0.55, -fr * 0.55);
            ctx.lineTo(-fr * 0.55, fr * 0.55);
            ctx.stroke();
            ctx.restore();
            continue;
          }

          let drawY = fy;
          let drawR = fr;
          let drawAlpha = 1;

          if (arrivalSample && !arrivalSample.isComplete) {
            const arr = arrivalSample.arrivalT;
            const arrEased = easeOutCubic(arr);
            const beamRgb =
              f.side === 'light'
                ? '251, 191, 36'
                : f.side === 'dark'
                ? '244, 63, 94'
                : '56, 189, 248';

            // Vertical arrival light beam onto spawn rune
            const beamAlpha =
              arr <= 0
                ? 0.22 * arrivalSample.openT
                : arr < 0.72
                ? 0.36 + Math.sin((arr / 0.72) * Math.PI) * 0.28
                : Math.max(0, (1 - (arr - 0.72) / 0.28) * 0.36);

            if (beamAlpha > 0.01) {
              const beamHalfW = fr * (0.85 + (1 - arrEased) * 0.65);
              const beamH = scale * 4.4;
              const beamGrad = ctx.createLinearGradient(fx, fy - beamH, fx, fy + fr * 0.6);
              beamGrad.addColorStop(0, `rgba(${beamRgb}, 0)`);
              beamGrad.addColorStop(0.55, `rgba(${beamRgb}, ${(beamAlpha * 0.65).toFixed(3)})`);
              beamGrad.addColorStop(1, `rgba(${beamRgb}, ${beamAlpha.toFixed(3)})`);
              ctx.save();
              ctx.fillStyle = beamGrad;
              ctx.fillRect(fx - beamHalfW, fy - beamH, beamHalfW * 2, beamH + fr * 0.6);
              ctx.restore();
            }

            // Expanding touchdown energy ring on spawn rune
            const ringP = Math.max(0, Math.min(1, (arr - 0.32) / 0.68));
            const ringR = fr * (0.9 + easeOutCubic(ringP) * 2.1);
            const ringAlpha = ringP > 0 ? Math.max(0, (1 - ringP) * 0.85) : arr * 0.45;
            if (ringAlpha > 0.01) {
              ctx.save();
              ctx.strokeStyle = `rgba(${beamRgb}, ${ringAlpha.toFixed(3)})`;
              ctx.lineWidth = Math.max(2, scale * 0.12 * (1 - ringP * 0.55));
              ctx.beginPath();
              ctx.arc(fx, fy, ringR, 0, Math.PI * 2);
              ctx.stroke();
              ctx.restore();
            }

            const settleBounce =
              arr > 0.72 ? Math.sin(((arr - 0.72) / 0.28) * Math.PI) * 0.08 : 0;
            drawY = fy - (1 - arrEased) * scale * 2.2;
            drawR = fr * (0.68 + arrEased * 0.32 + settleBounce);
            drawAlpha = Math.max(0.12, Math.min(1, arr * 1.45 + 0.15));
          }

          const phoenixRing = sim.aoeRings.find(
            (r) => r.kind === 'phoenix' && r.ownerRole === f.role
          );
          if (phoenixRing) {
            const pSample = samplePhoenixFireball(
              phoenixRing.elapsed,
              phoenixRing.duration,
              phoenixRing.radius
            );
            // Hide Phoenix medallion, rings & chevron completely while transformed into the Fireball
            if (!pSample.birdVisible) {
              continue;
            }
            // Brief ignition / rebirth morph edge without rings or chevron
            ctx.save();
            ctx.globalAlpha = drawAlpha * Math.min(1, pSample.birdScale * 1.25);
            drawUnitToken2D(ctx, f.effectiveUnitId, f.side, fx, drawY, drawR * pSample.birdScale, {
              facingAngle: Math.atan2(f.facingZ, f.facingX),
              showFacingChevron: false,
              hitFlash: false,
              mimicShimmer: f.isShapeshifter,
              timeSec: tSec,
              artStyle: activeArtStyle,
              flipX,
            });
            ctx.restore();
            continue;
          }

          ctx.save();
          ctx.globalAlpha = drawAlpha;
          drawUnitToken2D(ctx, f.effectiveUnitId, f.side, fx, drawY, drawR, {
            facingAngle: Math.atan2(f.facingZ, f.facingX),
            showFacingChevron: true,
            hitFlash: f.hitFlashTimer > 0,
            invulnerable: f.invulnerableTimer > 0,
            mimicShimmer: f.isShapeshifter,
            hpRatio: Math.max(0, f.hp / Math.max(1, f.maxHp)),
            cooldownRatio: Math.max(0, Math.min(1, f.cooldown / f.cooldownDuration)),
            timeSec: tSec,
            artStyle: activeArtStyle,
            flipX,
          });
          ctx.restore();
        }

        // 9. Projectiles (all 15 bespoke unit visuals)
        for (const p of sim.projectiles) {
          drawProjectile2D(ctx, p, toX(p.x), toY(p.z), scale, tSec);
        }

        // 10. Spark Particles
        for (const sp of sim.sparks) {
          const alpha = Math.max(0, 1 - sp.life / Math.max(0.05, sp.maxLife));
          ctx.fillStyle = sp.color;
          ctx.globalAlpha = alpha;
          const sr = Math.max(1.8, sp.size * scale * (0.6 + alpha * 0.6));
          ctx.beginPath();
          ctx.arc(toX(sp.x), toY(sp.z) - sp.y * scale * 0.35, sr, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
        ctx.restore();
      }

      rafId = window.requestAnimationFrame(renderFrame);
    };

    rafId = window.requestAnimationFrame(renderFrame);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mouseup', onMouseUp);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('blur', onBlur);
    };
  }, [
    arenaMode,
    biome,
    combatSetup,
    difficulty,
    gameMode,
    isFactionAi,
    aiController,
    onCombatEvents,
    onHudUpdate,
    resolveCombat,
    startBoardReturnClose,
  ]);

  const bgGradient =
    biome === 'light'
      ? 'radial-gradient(circle at 50% 45%, #344466 0%, #161d2e 78%)'
      : biome === 'mid'
      ? 'radial-gradient(circle at 50% 45%, #232a36 0%, #0e1218 78%)'
      : 'radial-gradient(circle at 50% 45%, #2b1116 0%, #0c050a 78%)';

  return (
    <div
      className="fixed inset-0 flex items-center justify-center overflow-hidden select-none"
      style={{ background: bgGradient }}
    >
      <canvas
        ref={canvasRef}
        className="rounded-2xl shadow-[0_24px_65px_rgba(0,0,0,0.78)] border border-amber-400/35"
      />
    </div>
  );
};
