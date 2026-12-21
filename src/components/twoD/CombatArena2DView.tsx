import React, { useEffect, useRef } from 'react';
import { useArchonStore } from '../../game/store';
import {
  ARENA_HALF_SIZE,
  CombatEvent,
  CombatState,
  createCombatState,
  ProjectileState,
  stepCombatSimulation,
} from '../../game/combatSim';
import { CombatControlInput, pollGamepadCombatInput } from '../../game/gamepad';
import {
  ARENA_COUNTDOWN_DELAY_SEC,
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

  // 1. Outer Moat / Courtyard
  ctx.fillStyle =
    biome === 'light' ? '#cfc2a8' : biome === 'mid' ? '#18202b' : '#4a1106';
  ctx.fillRect(0, 0, sizePx, sizePx);

  if (biome === 'dark') {
    const magma = ctx.createRadialGradient(cx, cy, sizePx * 0.32, cx, cy, sizePx * 0.56);
    magma.addColorStop(0, '#9a2008');
    magma.addColorStop(0.6, '#5c1205');
    magma.addColorStop(1, '#260703');
    ctx.fillStyle = magma;
    ctx.fillRect(0, 0, sizePx, sizePx);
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

  // Engraved Center Battle Medallion
  const medColor =
    biome === 'light'
      ? 'rgba(202, 152, 54, 0.38)'
      : biome === 'mid'
      ? 'rgba(125, 211, 252, 0.3)'
      : 'rgba(244, 63, 94, 0.34)';
  ctx.strokeStyle = medColor;
  ctx.lineWidth = Math.max(1.5, scale * 0.08);
  ctx.beginPath();
  ctx.arc(cx, cy, 2.35 * scale, 0, Math.PI * 2);
  ctx.stroke();
  ctx.lineWidth = Math.max(1, scale * 0.05);
  ctx.beginPath();
  ctx.arc(cx, cy, 1.8 * scale, 0, Math.PI * 2);
  ctx.stroke();
  // 8-point center arcane star
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a1 = (i * Math.PI) / 4;
    const a2 = ((i + 3) * Math.PI) / 4;
    ctx.moveTo(cx + Math.cos(a1) * 1.75 * scale, cy + Math.sin(a1) * 1.75 * scale);
    ctx.lineTo(cx + Math.cos(a2) * 1.75 * scale, cy + Math.sin(a2) * 1.75 * scale);
  }
  ctx.stroke();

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
  }

  // Monumental North Archway Gate Header
  const gateW = 4.6 * scale;
  const gateH = 1.25 * scale;
  ctx.fillStyle = accentColor;
  ctx.strokeStyle = trimColor;
  ctx.lineWidth = 2;
  ctx.fillRect(cx - gateW / 2, outerTop - gateH * 0.35, gateW, gateH);
  ctx.strokeRect(cx - gateW / 2, outerTop - gateH * 0.35, gateW, gateH);
  // Glowing archway keystone diamond
  ctx.fillStyle = runeGlow;
  ctx.beginPath();
  ctx.moveTo(cx, outerTop - gateH * 0.12);
  ctx.lineTo(cx + 0.35 * scale, outerTop + gateH * 0.25);
  ctx.lineTo(cx, outerTop + gateH * 0.62);
  ctx.lineTo(cx - 0.35 * scale, outerTop + gateH * 0.25);
  ctx.closePath();
  ctx.fill();

  // 8 Ornate Perimeter Corner & Mid-Wall Tower Pedestals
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
    const tr = (isCorner ? 0.72 : 0.56) * scale;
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
    let mouseClientX = window.innerWidth / 2;
    let mouseClientY = window.innerHeight / 2;
    let wasPaused = pausedRef.current;

    const onKeyDown = (e: KeyboardEvent) => {
      keys.add(e.code);
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
        e.preventDefault();
      }
    };
    const onKeyUp = (e: KeyboardEvent) => keys.delete(e.code);
    const onMouseDown = (e: MouseEvent) => {
      if (e.button === 0 && e.target === canvasRef.current) {
        mouseClientX = e.clientX;
        mouseClientY = e.clientY;
        mouseFire = true;
      }
    };
    const onMouseUp = (e: MouseEvent) => {
      if (e.button === 0) mouseFire = false;
    };
    const onMouseMove = (e: MouseEvent) => {
      mouseClientX = e.clientX;
      mouseClientY = e.clientY;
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

      if (!isPlayer2) {
        if (keys.has('KeyA') || (!isTwoPlayer && keys.has('ArrowLeft'))) moveX -= 1;
        if (keys.has('KeyD') || (!isTwoPlayer && keys.has('ArrowRight'))) moveX += 1;
        if (keys.has('KeyW') || (!isTwoPlayer && keys.has('ArrowUp'))) moveZ -= 1;
        if (keys.has('KeyS') || (!isTwoPlayer && keys.has('ArrowDown'))) moveZ += 1;
        fire = keys.has('Space') || keys.has('KeyF') || (!isTwoPlayer && mouseFire);

        if (!isTwoPlayer && mouseFire) {
          const rect = canvas.getBoundingClientRect();
          if (rect.width > 0 && rect.height > 0) {
            const normX = (mouseClientX - rect.left) / rect.width - 0.5;
            const normZ = (mouseClientY - rect.top) / rect.height - 0.5;
            aimX = normX * TOTAL_WORLD_SPAN - fighterX;
            aimZ = normZ * TOTAL_WORLD_SPAN - fighterZ;
          }
        }
      } else {
        if (keys.has('ArrowLeft')) moveX -= 1;
        if (keys.has('ArrowRight')) moveX += 1;
        if (keys.has('ArrowUp')) moveZ -= 1;
        if (keys.has('ArrowDown')) moveZ += 1;
        fire = keys.has('Enter') || keys.has('KeyM') || keys.has('Numpad0');
      }

      const gpSlot: 0 | 1 = isPlayer2 ? 1 : 0;
      const gp = pollGamepadCombatInput(gpSlot, useArchonStore.getState().gamepadDeadzone);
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
        } else if (performance.now() - finishTimestamp >= 1500) {
          resolved = true;
          resolveCombat(sim.outcome);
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

        // 3. Floor Traps (Mossy Water Basin, Forged Iron Spike Plate, Volcanic Lava Crater)
        sim.traps.forEach((trap, trapIdx) => {
          const tx = toX(trap.x);
          const ty = toY(trap.z);
          const tr = trap.radius * scale;

          if (trap.kind === 'water') {
            ctx.save();
            ctx.translate(tx, ty);

            // Deep sapphire-to-turquoise radial basin
            const wg = ctx.createRadialGradient(0, 0, tr * 0.08, 0, 0, tr * 0.98);
            wg.addColorStop(0, 'rgba(6, 72, 106, 0.92)');
            wg.addColorStop(0.48, 'rgba(14, 116, 144, 0.86)');
            wg.addColorStop(0.82, 'rgba(24, 146, 154, 0.72)');
            wg.addColorStop(1, 'rgba(14, 116, 144, 0)');
            ctx.fillStyle = wg;
            ctx.beginPath();
            ctx.arc(0, 0, tr * 0.98, 0, Math.PI * 2);
            ctx.fill();

            // Slowly counter-drifting underwater caustic arcs
            ctx.save();
            ctx.rotate(-tSec * 0.22 * (trapIdx % 2 === 0 ? 1 : -1) + trapIdx);
            ctx.strokeStyle = 'rgba(165, 243, 252, 0.34)';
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

            // 10 Rounded mossy river stones framing the bank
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
              ctx.fillStyle = i % 2 === 0 ? '#475569' : '#5b6b7a';
              ctx.strokeStyle = '#1e293b';
              ctx.lineWidth = Math.max(1, scale * 0.035);
              ctx.beginPath();
              ctx.ellipse(0, 0, stoneR * 1.18, stoneR * 0.84, 0, 0, Math.PI * 2);
              ctx.fill();
              ctx.stroke();

              // Soft moss cushion on alternating stones
              if (i % 2 === 0) {
                ctx.fillStyle = i % 4 === 0 ? 'rgba(47, 128, 76, 0.88)' : 'rgba(66, 150, 88, 0.84)';
                ctx.beginPath();
                ctx.ellipse(-stoneR * 0.15, -stoneR * 0.1, stoneR * 0.62, stoneR * 0.45, 0.3, 0, Math.PI * 2);
                ctx.fill();
              }
              ctx.restore();
            }

            // 2 Notched floating lily pads + delicate blossom on the first pad
            const pads: Array<[number, number, number, number, boolean]> = [
              [Math.cos(baseRot + 0.5) * tr * 0.52, Math.sin(baseRot + 0.5) * tr * 0.52, tr * 0.16, baseRot + 0.9, true],
              [Math.cos(baseRot + 3.4) * tr * 0.56, Math.sin(baseRot + 3.4) * tr * 0.56, tr * 0.135, baseRot + 2.4, false],
            ];
            for (const [px, py, pr, prot, hasFlower] of pads) {
              ctx.save();
              ctx.translate(px, py);
              ctx.rotate(prot);
              ctx.fillStyle = hasFlower ? '#2e854b' : '#256f40';
              ctx.strokeStyle = '#14532d';
              ctx.lineWidth = Math.max(0.9, scale * 0.03);
              ctx.beginPath();
              ctx.moveTo(0, 0);
              ctx.arc(0, 0, pr, 0.25, Math.PI * 2 - 0.25);
              ctx.closePath();
              ctx.fill();
              ctx.stroke();
              if (hasFlower) {
                ctx.fillStyle = '#fbcfe8';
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
                ctx.fillStyle = '#fde047';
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

            // Outer beveled forged iron frame
            ctx.fillStyle = '#334155';
            ctx.strokeStyle = '#0f172a';
            ctx.lineWidth = Math.max(1.5, scale * 0.055);
            drawOctagon(tr * 0.98);
            ctx.fill();
            ctx.stroke();

            // Inner recessed iron deck
            ctx.fillStyle = '#1e293b';
            drawOctagon(tr * 0.82);
            ctx.fill();

            // Iron grate crossbars
            ctx.strokeStyle = '#475569';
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
                : 0.35;
            ctx.strokeStyle =
              trap.state === 'telegraph'
                ? `rgba(251, 191, 36, ${warnAlpha})`
                : trap.state === 'active'
                ? `rgba(239, 68, 68, ${warnAlpha})`
                : `rgba(180, 120, 40, ${warnAlpha})`;
            ctx.lineWidth = Math.max(2, scale * 0.075);
            drawOctagon(tr * 0.89);
            ctx.stroke();

            // 8 Polished brass/bronze rivets on the octagonal rim
            for (let i = 0; i < 8; i++) {
              const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
              const rx = Math.cos(a) * tr * 0.86;
              const ry = Math.sin(a) * tr * 0.86;
              ctx.fillStyle = '#d99b38';
              ctx.strokeStyle = '#451a03';
              ctx.lineWidth = Math.max(0.8, scale * 0.025);
              ctx.beginPath();
              ctx.arc(rx, ry, Math.max(1.8, tr * 0.052), 0, Math.PI * 2);
              ctx.fill();
              ctx.stroke();
            }

            // 9 Recessed bronze-bezel ports + 9 forged square-blade steel spikes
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

              // Dark recessed hole + bronze bezel
              ctx.fillStyle = '#090d14';
              ctx.strokeStyle = '#b47828';
              ctx.lineWidth = Math.max(1.1, scale * 0.036);
              ctx.beginPath();
              ctx.arc(sx, sy, holeR, 0, Math.PI * 2);
              ctx.fill();
              ctx.stroke();

              // Faceted diamond steel blade emerging from socket
              if (trap.state === 'active' || trap.state === 'telegraph') {
                const bladeR =
                  holeR * (trap.state === 'active' ? 1.55 : 0.78);
                const bx = sx + rattleX;
                const by = sy + rattleY;

                // Ground drop shadow for 3D depth when extended
                if (trap.state === 'active') {
                  ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
                  ctx.beginPath();
                  ctx.ellipse(bx + bladeR * 0.25, by + bladeR * 0.25, bladeR * 0.85, bladeR * 0.55, 0.4, 0, Math.PI * 2);
                  ctx.fill();
                }

                // 4-point forged blade silhouette
                ctx.fillStyle = trap.state === 'active' ? '#cbd5e1' : '#94a3b8';
                ctx.strokeStyle = '#334155';
                ctx.lineWidth = Math.max(0.9, scale * 0.028);
                ctx.beginPath();
                ctx.moveTo(bx, by - bladeR);
                ctx.lineTo(bx + bladeR * 0.72, by);
                ctx.lineTo(bx, by + bladeR);
                ctx.lineTo(bx - bladeR * 0.72, by);
                ctx.closePath();
                ctx.fill();
                ctx.stroke();

                // Bright honed steel apex glint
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

            // Scorched dark outer crater bed
            ctx.fillStyle = '#180d0b';
            ctx.beginPath();
            ctx.arc(0, 0, tr * 1.04, 0, Math.PI * 2);
            ctx.fill();

            // 10 Jagged sculpted basalt rock segments forming the crater rim
            for (let i = 0; i < 10; i++) {
              const a = craterRot + (i / 10) * Math.PI * 2;
              const dist = tr * (0.88 + (i % 3) * 0.04);
              const rSize = tr * (0.19 + (i % 2) * 0.045);
              ctx.save();
              ctx.translate(Math.cos(a) * dist, Math.sin(a) * dist);
              ctx.rotate(a + 0.4);
              ctx.fillStyle = i % 2 === 0 ? '#2b1b18' : '#3a241f';
              ctx.strokeStyle = '#140a08';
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

            // 6 Glowing radial magma cracks slicing through the basalt rim
            ctx.strokeStyle =
              trap.state === 'active'
                ? '#fef08a'
                : trap.state === 'telegraph'
                ? '#fb923c'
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
              coreGrad.addColorStop(1, 'rgba(127, 29, 29, 0.4)');
            } else {
              coreGrad.addColorStop(0, '#ea580c');
              coreGrad.addColorStop(0.5, '#9a240e');
              coreGrad.addColorStop(1, '#36110a');
            }
            ctx.fillStyle = coreGrad;
            ctx.beginPath();
            ctx.arc(0, 0, tr * 0.78, 0, Math.PI * 2);
            ctx.fill();

            // Cooled floating dark basalt crust spots & boiling magma bubbles
            ctx.save();
            ctx.rotate(tSec * (trap.state === 'active' ? 0.65 : 0.16) * (trapIdx % 2 === 0 ? 1 : -1));
            ctx.fillStyle = 'rgba(34, 15, 12, 0.7)';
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
            // Glowing magma blisters
            ctx.fillStyle =
              trap.state === 'idle' ? 'rgba(251, 146, 60, 0.72)' : 'rgba(254, 249, 195, 0.9)';
            for (let b = 0; b < 3; b++) {
              const ba = (b / 3) * Math.PI * 2;
              const br = tr * (0.08 + 0.03 * Math.sin(tSec * 6 + b * 2));
              ctx.beginPath();
              ctx.arc(Math.cos(ba) * tr * 0.24, Math.sin(ba) * tr * 0.24, br, 0, Math.PI * 2);
              ctx.fill();
            }
            ctx.restore();

            // Telegraph pulsing heat ring
            if (trap.state === 'telegraph') {
              const pulse = 0.48 + Math.sin(tSec * 22) * 0.42;
              ctx.strokeStyle = `rgba(251, 191, 36, ${pulse})`;
              ctx.lineWidth = Math.max(2, scale * 0.075);
              ctx.beginPath();
              ctx.arc(0, 0, tr * (0.82 + Math.sin(tSec * 14) * 0.05), 0, Math.PI * 2);
              ctx.stroke();
            }

            // Active multi-layered swirling flame corona + magma droplets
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

              // White-hot inner flame star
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

              // 4 Flying glowing magma droplets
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

            // Glowing central rune diamond crown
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

          // Sculpted stone pedestal & cyan rune collar beneath crystal
          ctx.fillStyle = '#1e293b';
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

        // 6. AoE Rings (Phoenix Fiery Explosion / Banshee Sonic Scream)
        for (const ring of sim.aoeRings) {
          const rx = toX(ring.x);
          const ry = toY(ring.z);
          const rr = Math.max(4, ring.radius * scale);
          const alpha = Math.max(0.12, 1 - ring.elapsed / Math.max(0.05, ring.duration));

          const grad = ctx.createRadialGradient(rx, ry, rr * 0.45, rx, ry, rr);
          if (ring.kind === 'phoenix') {
            grad.addColorStop(0, `rgba(254, 240, 138, ${alpha * 0.15})`);
            grad.addColorStop(0.7, `rgba(249, 115, 22, ${alpha * 0.72})`);
            grad.addColorStop(1, `rgba(254, 240, 138, ${alpha * 0.9})`);
          } else {
            grad.addColorStop(0, `rgba(192, 132, 252, ${alpha * 0.12})`);
            grad.addColorStop(0.75, `rgba(168, 85, 247, ${alpha * 0.65})`);
            grad.addColorStop(1, `rgba(245, 208, 254, ${alpha * 0.9})`);
          }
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
        for (const f of [sim.attacker, sim.defender]) {
          const fx = toX(f.x);
          const fy = toY(f.z);
          const fr = f.radius * scale * 1.06;

          if (f.hp <= 0) {
            // Keep defeated unit visibly downed/faded during the 1.5s victory banner window (3D parity!)
            ctx.save();
            ctx.globalAlpha = 0.36;
            ctx.translate(fx, fy);
            ctx.rotate(0.45);
            drawUnitToken2D(ctx, f.effectiveUnitId, f.side, 0, 0, fr * 0.92, {
              defeated: true,
              timeSec: tSec,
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
