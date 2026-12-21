import * as THREE from 'three';

interface TextureCache {
  marble?: THREE.CanvasTexture;
  marbleBump?: THREE.CanvasTexture;
  arenaStoneBump?: THREE.CanvasTexture;
  obsidian?: THREE.CanvasTexture;
  obsidianBump?: THREE.CanvasTexture;
  shifting?: THREE.CanvasTexture;
  powerPointRune?: THREE.CanvasTexture;
  arenaLight?: THREE.CanvasTexture;
  arenaMid?: THREE.CanvasTexture;
  arenaDark?: THREE.CanvasTexture;
  arenaMoats: Map<'light' | 'mid' | 'dark', THREE.CanvasTexture>;
  waterPools: Map<'light' | 'mid' | 'dark', THREE.CanvasTexture>;
  waterCaustic?: THREE.CanvasTexture;
  lavaTraps: Map<'light' | 'mid' | 'dark', THREE.CanvasTexture>;
  lavaFissure?: THREE.CanvasTexture;
  suddenDeathLava?: THREE.CanvasTexture;
  armorBump?: THREE.CanvasTexture;
  scaleBump?: THREE.CanvasTexture;
  rockBump?: THREE.CanvasTexture;
  coordStripCols?: THREE.CanvasTexture;
  coordStripRows?: THREE.CanvasTexture;
  labels: Map<string, THREE.CanvasTexture>;
}

const cache: TextureCache = {
  arenaMoats: new Map(),
  waterPools: new Map(),
  lavaTraps: new Map(),
  labels: new Map(),
};

function makeCanvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function seededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  repeat = 1,
  srgb = true
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

export function getMarbleTexture(): THREE.CanvasTexture {
  if (cache.marble) return cache.marble;
  const size = 256;
  const [canvas, ctx] = makeCanvas(size);
  const rand = seededRand(101);

  const grad = ctx.createLinearGradient(0, 0, size, size);
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(0.5, '#f8f5ef');
  grad.addColorStop(1, '#ffffff');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Subtle marble clouds
  for (let i = 0; i < 45; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 18 + rand() * 48;
    const rg = ctx.createRadialGradient(x, y, 2, x, y, r);
    rg.addColorStop(0, `rgba(218, 210, 198, ${0.05 + rand() * 0.06})`);
    rg.addColorStop(1, 'rgba(218, 210, 198, 0)');
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, size, size);
  }

  // Delicate golden-gray marble veins
  for (let v = 0; v < 14; v++) {
    ctx.beginPath();
    let x = rand() * size;
    let y = rand() * size;
    ctx.moveTo(x, y);
    for (let s = 0; s < 8; s++) {
      x += (rand() - 0.35) * 45;
      y += (rand() - 0.35) * 45;
      ctx.lineTo(x, y);
    }
    ctx.strokeStyle =
      v % 4 === 0 ? 'rgba(201, 164, 92, 0.22)' : 'rgba(130, 125, 118, 0.18)';
    ctx.lineWidth = 0.7 + rand() * 1.6;
    ctx.stroke();
  }

  // Subtle carved border
  ctx.strokeStyle = 'rgba(190, 160, 95, 0.35)';
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, size - 8, size - 8);

  cache.marble = finalizeTexture(canvas);
  return cache.marble;
}

export function getObsidianTexture(): THREE.CanvasTexture {
  if (cache.obsidian) return cache.obsidian;
  const size = 256;
  const [canvas, ctx] = makeCanvas(size);
  const rand = seededRand(202);

  const grad = ctx.createLinearGradient(0, 0, size, size);
  grad.addColorStop(0, '#191524');
  grad.addColorStop(0.5, '#110d1a');
  grad.addColorStop(1, '#1e162b');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Dark basalt grain & purple-crimson crystal veins
  for (let i = 0; i < 60; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 12 + rand() * 35;
    const rg = ctx.createRadialGradient(x, y, 1, x, y, r);
    rg.addColorStop(0, `rgba(60, 35, 85, ${0.1 + rand() * 0.12})`);
    rg.addColorStop(1, 'rgba(20, 12, 30, 0)');
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, size, size);
  }

  for (let v = 0; v < 12; v++) {
    ctx.beginPath();
    let x = rand() * size;
    let y = rand() * size;
    ctx.moveTo(x, y);
    for (let s = 0; s < 6; s++) {
      x += (rand() - 0.5) * 55;
      y += (rand() - 0.5) * 55;
      ctx.lineTo(x, y);
    }
    ctx.strokeStyle =
      v % 3 === 0 ? 'rgba(175, 48, 86, 0.25)' : 'rgba(120, 88, 175, 0.2)';
    ctx.lineWidth = 0.8 + rand() * 1.4;
    ctx.stroke();
  }

  ctx.strokeStyle = 'rgba(148, 64, 110, 0.32)';
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, size - 8, size - 8);

  cache.obsidian = finalizeTexture(canvas);
  return cache.obsidian;
}

export function getShiftingTexture(): THREE.CanvasTexture {
  if (cache.shifting) return cache.shifting;
  const size = 256;
  const [canvas, ctx] = makeCanvas(size);
  const rand = seededRand(303);

  ctx.fillStyle = '#c8c4d2';
  ctx.fillRect(0, 0, size, size);

  // Subtle neutral stone texture (tinted dynamically by mesh material color!)
  for (let i = 0; i < 70; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 10 + rand() * 34;
    const rg = ctx.createRadialGradient(x, y, 1, x, y, r);
    const v = rand() > 0.5 ? 245 : 140;
    rg.addColorStop(0, `rgba(${v},${v},${v},0.16)`);
    rg.addColorStop(1, `rgba(${v},${v},${v},0)`);
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, size, size);
  }

  // Arcane geometric diamond inlay indicating shifting tile
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(10, 10, size - 20, size - 20);
  ctx.beginPath();
  ctx.moveTo(size / 2, 16);
  ctx.lineTo(size - 16, size / 2);
  ctx.lineTo(size / 2, size - 16);
  ctx.lineTo(16, size / 2);
  ctx.closePath();
  ctx.stroke();

  cache.shifting = finalizeTexture(canvas);
  return cache.shifting;
}

export function getStoneBumpTexture(): THREE.CanvasTexture {
  if (cache.marbleBump) return cache.marbleBump;
  const size = 128;
  const [canvas, ctx] = makeCanvas(size);
  const rand = seededRand(404);
  const img = ctx.createImageData(size, size);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = 110 + Math.floor(rand() * 45);
    img.data[i] = v;
    img.data[i + 1] = v;
    img.data[i + 2] = v;
    img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  cache.marbleBump = finalizeTexture(canvas, 1, false);
  return cache.marbleBump;
}

export function getArenaStoneBumpTexture(): THREE.CanvasTexture {
  if (cache.arenaStoneBump) return cache.arenaStoneBump;
  const size = 128;
  const [canvas, ctx] = makeCanvas(size);
  const rand = seededRand(405);
  const img = ctx.createImageData(size, size);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = 108 + Math.floor(rand() * 48);
    img.data[i] = v;
    img.data[i + 1] = v;
    img.data[i + 2] = v;
    img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  cache.arenaStoneBump = finalizeTexture(canvas, 6, false);
  return cache.arenaStoneBump;
}

export function getPowerPointRuneTexture(): THREE.CanvasTexture {
  if (cache.powerPointRune) return cache.powerPointRune;
  const size = 256;
  const [canvas, ctx] = makeCanvas(size);
  const cx = size / 2;
  const cy = size / 2;

  ctx.clearRect(0, 0, size, size);

  // Outer glow ring
  const rg = ctx.createRadialGradient(cx, cy, 42, cx, cy, 118);
  rg.addColorStop(0, 'rgba(255,255,255,0.0)');
  rg.addColorStop(0.68, 'rgba(255,255,255,0.12)');
  rg.addColorStop(0.84, 'rgba(255,255,255,0.85)');
  rg.addColorStop(0.95, 'rgba(255,255,255,0.18)');
  rg.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = rg;
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx, cy, 102, 0, Math.PI * 2);
  ctx.stroke();

  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, 80, 0, Math.PI * 2);
  ctx.stroke();

  // 8-pointed arcane star
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a1 = (i * Math.PI) / 4;
    const a2 = ((i + 3) * Math.PI) / 4;
    ctx.moveTo(cx + Math.cos(a1) * 78, cy + Math.sin(a1) * 78);
    ctx.lineTo(cx + Math.cos(a2) * 78, cy + Math.sin(a2) * 78);
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.65)';
  ctx.lineWidth = 1.8;
  ctx.stroke();

  // Rune ticks between rings
  for (let i = 0; i < 16; i++) {
    const a = (i * Math.PI) / 8;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * 84, cy + Math.sin(a) * 84);
    ctx.lineTo(cx + Math.cos(a) * 98, cy + Math.sin(a) * 98);
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 2.4;
    ctx.stroke();
  }

  cache.powerPointRune = finalizeTexture(canvas);
  return cache.powerPointRune;
}

export function getCoordinateLabelTexture(text: string): THREE.CanvasTexture {
  const existing = cache.labels.get(text);
  if (existing) return existing;

  const size = 128;
  const [canvas, ctx] = makeCanvas(size);
  ctx.clearRect(0, 0, size, size);

  ctx.font = 'bold 68px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#e5be67';
  ctx.shadowColor = 'rgba(0,0,0,0.8)';
  ctx.shadowBlur = 8;
  ctx.fillText(text, size / 2, size / 2 + 2);

  const tex = finalizeTexture(canvas);
  cache.labels.set(text, tex);
  return tex;
}

/**
 * Single wide strip CanvasTexture holding all 9 coordinate labels (A-I or 1-9).
 * Replaces 36 separate coordinate meshes & 18 textures with 4 meshes & 2 textures!
 */
export function getCoordinateStripTexture(
  labels: readonly string[],
  kind: 'cols' | 'rows'
): THREE.CanvasTexture {
  if (kind === 'cols' && cache.coordStripCols) return cache.coordStripCols;
  if (kind === 'rows' && cache.coordStripRows) return cache.coordStripRows;

  const width = 1024;
  const height = 128;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, width, height);

  ctx.font = 'bold 64px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#e5be67';
  ctx.shadowColor = 'rgba(0,0,0,0.85)';
  ctx.shadowBlur = 8;

  const step = width / labels.length;
  labels.forEach((lbl, idx) => {
    ctx.fillText(lbl, step * (idx + 0.5), height / 2 + 2);
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;

  if (kind === 'cols') cache.coordStripCols = tex;
  else cache.coordStripRows = tex;
  return tex;
}

export function getArenaFloorTexture(biome: 'light' | 'mid' | 'dark'): THREE.CanvasTexture {
  if (biome === 'light' && cache.arenaLight) return cache.arenaLight;
  if (biome === 'mid' && cache.arenaMid) return cache.arenaMid;
  if (biome === 'dark' && cache.arenaDark) return cache.arenaDark;

  const size = 512;
  const [canvas, ctx] = makeCanvas(size);
  const rand = seededRand(biome === 'light' ? 701 : biome === 'mid' ? 702 : 703);

  const baseColor = biome === 'light' ? '#cfc6b6' : biome === 'mid' ? '#484d56' : '#3a3844';
  ctx.fillStyle = baseColor;
  ctx.fillRect(0, 0, size, size);

  // Beveled flagstone grid with mortar grooves & subtle highlight edges
  const tiles = 8;
  const step = size / tiles;
  for (let y = 0; y < tiles; y++) {
    for (let x = 0; x < tiles; x++) {
      const shade = (rand() - 0.5) * 20;
      if (biome === 'light') {
        ctx.fillStyle = `rgb(${232 + shade}, ${224 + shade}, ${206 + shade})`;
      } else if (biome === 'mid') {
        ctx.fillStyle = `rgb(${136 + shade}, ${141 + shade}, ${148 + shade})`;
      } else {
        ctx.fillStyle = `rgb(${110 + shade * 0.75}, ${104 + shade * 0.75}, ${120 + shade * 0.8})`;
      }
      const px = x * step + 2.5;
      const py = y * step + 2.5;
      const w = step - 5;
      ctx.fillRect(px, py, w, w);

      // Crisp top/left bevel highlight & bottom/right chiseled shadow
      ctx.strokeStyle =
        biome === 'light'
          ? 'rgba(255, 252, 240, 0.42)'
          : biome === 'mid'
          ? 'rgba(210, 222, 232, 0.16)'
          : 'rgba(180, 155, 210, 0.14)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(px, py + w);
      ctx.lineTo(px, py);
      ctx.lineTo(px + w, py);
      ctx.stroke();

      ctx.strokeStyle =
        biome === 'light' ? 'rgba(130, 112, 82, 0.25)' : 'rgba(10, 8, 16, 0.42)';
      ctx.beginPath();
      ctx.moveTo(px + w, py);
      ctx.lineTo(px + w, py + w);
      ctx.lineTo(px, py + w);
      ctx.stroke();

      // Subtle stone ornament inlay on alternating tiles
      if ((x + y) % 2 === 0) {
        ctx.strokeStyle =
          biome === 'light'
            ? 'rgba(202, 160, 74, 0.24)'
            : biome === 'mid'
            ? 'rgba(84, 134, 112, 0.2)'
            : 'rgba(220, 68, 52, 0.18)';
        ctx.lineWidth = 1;
        ctx.strokeRect(px + 6, py + 6, w - 12, w - 12);
      }
    }
  }

  // Subtle carved cracks & veins across flagstones
  for (let c = 0; c < 14; c++) {
    let cx = rand() * size;
    let cy = rand() * size;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    for (let s = 0; s < 4; s++) {
      cx += (rand() - 0.5) * 44;
      cy += (rand() - 0.5) * 44;
      ctx.lineTo(cx, cy);
    }
    ctx.strokeStyle =
      biome === 'light'
        ? 'rgba(196, 162, 92, 0.22)'
        : biome === 'mid'
        ? 'rgba(54, 96, 62, 0.24)'
        : 'rgba(235, 76, 30, 0.22)';
    ctx.lineWidth = 0.9 + rand() * 1.2;
    ctx.stroke();
  }

  // Dark basalt/slate stone accents for mid & dark, plus biome details
  for (let i = 0; i < 36; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 10 + rand() * 34;
    const rg = ctx.createRadialGradient(x, y, 1, x, y, r);
    if (biome === 'light') {
      rg.addColorStop(0, 'rgba(212, 175, 92, 0.14)');
      rg.addColorStop(1, 'rgba(212, 175, 92, 0)');
    } else if (biome === 'mid') {
      if (i % 2 === 0) {
        rg.addColorStop(0, 'rgba(48, 54, 62, 0.30)');
        rg.addColorStop(1, 'rgba(48, 54, 62, 0)');
      } else {
        rg.addColorStop(0, 'rgba(72, 118, 72, 0.22)');
        rg.addColorStop(1, 'rgba(72, 118, 72, 0)');
      }
    } else {
      if (i % 3 !== 0) {
        rg.addColorStop(0, 'rgba(36, 30, 46, 0.34)');
        rg.addColorStop(1, 'rgba(36, 30, 46, 0)');
      } else {
        rg.addColorStop(0, 'rgba(220, 72, 34, 0.16)');
        rg.addColorStop(1, 'rgba(220, 72, 34, 0)');
      }
    }
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, size, size);
  }

  const tex = finalizeTexture(canvas, 3);
  if (biome === 'light') cache.arenaLight = tex;
  else if (biome === 'mid') cache.arenaMid = tex;
  else cache.arenaDark = tex;
  return tex;
}

export function getWaterPoolTexture(biome: 'light' | 'mid' | 'dark' = 'dark'): THREE.CanvasTexture {
  const existing = cache.waterPools.get(biome);
  if (existing) return existing;
  const size = 256;
  const [canvas, ctx] = makeCanvas(size);
  const rand = seededRand(biome === 'light' ? 5151 : biome === 'mid' ? 5152 : 5153);
  const cx = size / 2;
  const cy = size / 2;

  ctx.clearRect(0, 0, size, size);

  // Biome-matched depth-graded basin
  const rg = ctx.createRadialGradient(cx, cy, 8, cx, cy, 122);
  if (biome === 'light') {
    rg.addColorStop(0, 'rgba(14, 134, 168, 0.9)');
    rg.addColorStop(0.45, 'rgba(32, 166, 188, 0.86)');
    rg.addColorStop(0.76, 'rgba(72, 198, 198, 0.72)');
    rg.addColorStop(0.92, 'rgba(134, 226, 222, 0.36)');
    rg.addColorStop(1, 'rgba(56, 189, 248, 0)');
  } else if (biome === 'mid') {
    rg.addColorStop(0, 'rgba(8, 84, 112, 0.94)');
    rg.addColorStop(0.42, 'rgba(16, 118, 140, 0.88)');
    rg.addColorStop(0.74, 'rgba(28, 148, 148, 0.76)');
    rg.addColorStop(0.9, 'rgba(62, 178, 168, 0.4)');
    rg.addColorStop(1, 'rgba(14, 116, 144, 0)');
  } else {
    rg.addColorStop(0, 'rgba(14, 48, 88, 0.95)');
    rg.addColorStop(0.42, 'rgba(22, 78, 116, 0.9)');
    rg.addColorStop(0.74, 'rgba(26, 112, 132, 0.78)');
    rg.addColorStop(0.9, 'rgba(52, 140, 152, 0.42)');
    rg.addColorStop(1, 'rgba(14, 72, 102, 0)');
  }
  ctx.fillStyle = rg;
  ctx.fillRect(0, 0, size, size);

  // Subtle submerged river-bed depth mottling
  for (let i = 0; i < 24; i++) {
    const a = rand() * Math.PI * 2;
    const dist = 16 + rand() * 82;
    const px = cx + Math.cos(a) * dist;
    const py = cy + Math.sin(a) * dist;
    const pr = 10 + rand() * 20;
    const mg = ctx.createRadialGradient(px, py, 1, px, py, pr);
    if (i % 2 === 0) {
      mg.addColorStop(
        0,
        biome === 'light'
          ? 'rgba(165, 243, 252, 0.24)'
          : biome === 'mid'
          ? 'rgba(56, 212, 232, 0.16)'
          : 'rgba(99, 179, 237, 0.16)'
      );
      mg.addColorStop(1, 'rgba(56, 212, 232, 0)');
    } else {
      mg.addColorStop(
        0,
        biome === 'light' ? 'rgba(14, 96, 128, 0.16)' : 'rgba(7, 40, 68, 0.24)'
      );
      mg.addColorStop(1, 'rgba(7, 46, 68, 0)');
    }
    ctx.fillStyle = mg;
    ctx.beginPath();
    ctx.arc(px, py, pr, 0, Math.PI * 2);
    ctx.fill();
  }

  // Luminous underwater caustic light arcs
  for (let i = 0; i < 20; i++) {
    const a = rand() * Math.PI * 2;
    const dist = 18 + rand() * 72;
    const r = 12 + rand() * 24;
    const start = rand() * Math.PI * 2;
    const span = 0.75 + rand() * 1.35;
    ctx.strokeStyle =
      biome === 'light'
        ? i % 3 === 0
          ? 'rgba(255, 255, 255, 0.42)'
          : 'rgba(186, 248, 255, 0.34)'
        : i % 3 === 0
        ? 'rgba(186, 244, 255, 0.34)'
        : 'rgba(103, 232, 249, 0.24)';
    ctx.lineWidth = 1.2 + rand() * 1.4;
    ctx.beginPath();
    ctx.arc(cx + Math.cos(a) * dist, cy + Math.sin(a) * dist, r, start, start + span);
    ctx.stroke();
  }

  // Soft shoreline foam wisps near outer rim
  for (let i = 0; i < 14; i++) {
    const start = (i / 14) * Math.PI * 2 + rand() * 0.2;
    const span = 0.18 + rand() * 0.22;
    const rad = 98 + (rand() - 0.5) * 12;
    ctx.strokeStyle = `rgba(224, 248, 255, ${biome === 'light' ? 0.32 + rand() * 0.2 : 0.22 + rand() * 0.2})`;
    ctx.lineWidth = 1.6 + rand() * 1.8;
    ctx.beginPath();
    ctx.arc(cx, cy, rad, start, start + span);
    ctx.stroke();
  }

  const tex = finalizeTexture(canvas);
  cache.waterPools.set(biome, tex);
  return tex;
}

/**
 * Semi-transparent counter-rotating caustic & surface glint overlay for Enhanced Arena water pools.
 */
export function getWaterCausticOverlayTexture(): THREE.CanvasTexture {
  if (cache.waterCaustic) return cache.waterCaustic;
  const size = 256;
  const [canvas, ctx] = makeCanvas(size);
  const rand = seededRand(5252);
  const cx = size / 2;
  const cy = size / 2;

  ctx.clearRect(0, 0, size, size);

  // Soft circular clip so rotating overlay never reveals square edges
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, 114, 0, Math.PI * 2);
  ctx.clip();

  // Concentric broken surface ripple arcs
  const radii = [28, 52, 76, 98];
  for (const rad of radii) {
    for (let seg = 0; seg < 4; seg++) {
      const start = (seg / 4) * Math.PI * 2 + rand() * 0.55;
      const span = 0.55 + rand() * 0.65;
      ctx.strokeStyle = `rgba(207, 250, 254, ${0.24 + rand() * 0.18})`;
      ctx.lineWidth = 1.4 + rand() * 1.1;
      ctx.beginPath();
      ctx.arc(cx, cy, rad + (rand() - 0.5) * 5, start, start + span);
      ctx.stroke();
    }
  }

  // Intersecting bright caustic web streaks
  for (let i = 0; i < 18; i++) {
    const a = rand() * Math.PI * 2;
    const dist = 12 + rand() * 76;
    const px = cx + Math.cos(a) * dist;
    const py = cy + Math.sin(a) * dist;
    const rr = 10 + rand() * 18;
    const start = rand() * Math.PI * 2;
    ctx.strokeStyle = 'rgba(224, 242, 254, 0.32)';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.arc(px, py, rr, start, start + 1.0 + rand() * 0.9);
    ctx.stroke();
  }

  // Specular water glints
  for (let i = 0; i < 22; i++) {
    const a = rand() * Math.PI * 2;
    const dist = 8 + rand() * 88;
    const gx = cx + Math.cos(a) * dist;
    const gy = cy + Math.sin(a) * dist;
    const gr = 2.5 + rand() * 4.5;
    const sg = ctx.createRadialGradient(gx, gy, 0.4, gx, gy, gr);
    sg.addColorStop(0, 'rgba(255, 255, 255, 0.72)');
    sg.addColorStop(0.5, 'rgba(165, 243, 252, 0.35)');
    sg.addColorStop(1, 'rgba(165, 243, 252, 0)');
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.arc(gx, gy, gr, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();

  cache.waterCaustic = finalizeTexture(canvas);
  return cache.waterCaustic;
}

/**
 * Procedural boiling magma crater texture for Enhanced Arena lava traps,
 * biome-tuned so Light Arena features warm golden-amber sandstone crusts instead of pitch-black basalt.
 */
export function getLavaTrapTexture(biome: 'light' | 'mid' | 'dark' = 'dark'): THREE.CanvasTexture {
  const existing = cache.lavaTraps.get(biome);
  if (existing) return existing;
  const size = 256;
  const [canvas, ctx] = makeCanvas(size);
  const rand = seededRand(biome === 'light' ? 6161 : biome === 'mid' ? 6162 : 6163);
  const cx = size / 2;
  const cy = size / 2;

  ctx.clearRect(0, 0, size, size);

  // Glowing molten core base with smooth circular falloff
  const baseGrad = ctx.createRadialGradient(cx, cy, 8, cx, cy, 122);
  if (biome === 'light') {
    baseGrad.addColorStop(0, 'rgba(255, 251, 200, 0.98)');
    baseGrad.addColorStop(0.32, 'rgba(255, 166, 43, 0.96)');
    baseGrad.addColorStop(0.66, 'rgba(232, 92, 24, 0.94)');
    baseGrad.addColorStop(0.88, 'rgba(164, 72, 28, 0.85)');
    baseGrad.addColorStop(1, 'rgba(130, 68, 32, 0)');
  } else if (biome === 'mid') {
    baseGrad.addColorStop(0, 'rgba(254, 240, 138, 0.98)');
    baseGrad.addColorStop(0.3, 'rgba(255, 130, 22, 0.96)');
    baseGrad.addColorStop(0.64, 'rgba(218, 56, 16, 0.95)');
    baseGrad.addColorStop(0.86, 'rgba(128, 32, 16, 0.88)');
    baseGrad.addColorStop(1, 'rgba(62, 22, 14, 0)');
  } else {
    baseGrad.addColorStop(0, 'rgba(254, 240, 138, 0.98)');
    baseGrad.addColorStop(0.28, 'rgba(255, 118, 18, 0.96)');
    baseGrad.addColorStop(0.62, 'rgba(210, 42, 12, 0.95)');
    baseGrad.addColorStop(0.86, 'rgba(110, 18, 10, 0.88)');
    baseGrad.addColorStop(1, 'rgba(42, 10, 8, 0)');
  }
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, size, size);

  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, 118, 0, Math.PI * 2);
  ctx.clip();

  // Branching incandescent magma veins
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + (rand() - 0.5) * 0.28;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * 6, cy + Math.sin(a) * 6);
    let r = 10;
    let curA = a;
    for (let step = 0; step < 5; step++) {
      r += 18 + rand() * 8;
      curA += (rand() - 0.5) * 0.34;
      ctx.lineTo(cx + Math.cos(curA) * r, cy + Math.sin(curA) * r);
    }
    ctx.strokeStyle = 'rgba(255, 248, 178, 0.88)';
    ctx.lineWidth = 3.2 - i * 0.1;
    ctx.lineCap = 'round';
    ctx.stroke();

    ctx.strokeStyle =
      biome === 'light' ? 'rgba(255, 168, 42, 0.45)' : 'rgba(255, 130, 16, 0.45)';
    ctx.lineWidth = 7.5;
    ctx.stroke();
  }

  // Floating cooled crust plates tuned to each biome (warm bronze-sandstone in Light, dark basalt in Dark)
  const crustFill =
    biome === 'light'
      ? 'rgba(138, 98, 56, 0.72)'
      : biome === 'mid'
      ? 'rgba(64, 46, 42, 0.78)'
      : 'rgba(34, 15, 12, 0.82)';
  const crustStroke =
    biome === 'light' ? 'rgba(254, 215, 102, 0.72)' : 'rgba(255, 118, 22, 0.62)';

  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + 0.18 + (rand() - 0.5) * 0.25;
    const dist = 34 + rand() * 58;
    const px = cx + Math.cos(a) * dist;
    const py = cy + Math.sin(a) * dist;
    const rad = 11 + rand() * 14;

    ctx.beginPath();
    const sides = 6;
    for (let s = 0; s < sides; s++) {
      const sa = (s / sides) * Math.PI * 2 + rand() * 0.35;
      const sr = rad * (0.68 + rand() * 0.42);
      const vx = px + Math.cos(sa) * sr;
      const vy = py + Math.sin(sa) * sr;
      if (s === 0) ctx.moveTo(vx, vy);
      else ctx.lineTo(vx, vy);
    }
    ctx.closePath();
    ctx.fillStyle = crustFill;
    ctx.fill();
    ctx.strokeStyle = crustStroke;
    ctx.lineWidth = 1.6;
    ctx.stroke();
  }

  // Hot boiling magma blisters near the core
  for (let i = 0; i < 14; i++) {
    const a = rand() * Math.PI * 2;
    const dist = 6 + rand() * 74;
    const bx = cx + Math.cos(a) * dist;
    const by = cy + Math.sin(a) * dist;
    const br = 5 + rand() * 10;
    const bg = ctx.createRadialGradient(bx, by, 0.8, bx, by, br);
    bg.addColorStop(0, 'rgba(255, 253, 210, 0.92)');
    bg.addColorStop(0.55, 'rgba(255, 148, 24, 0.55)');
    bg.addColorStop(1, 'rgba(255, 80, 0, 0)');
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.arc(bx, by, br, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();

  const tex = finalizeTexture(canvas);
  cache.lavaTraps.set(biome, tex);
  return tex;
}

/**
 * Tileable procedural outer-moat / courtyard texture for each Arena biome:
 * - Light: grand sunlit travertine courtyard paving with golden filigree borders
 * - Mid: deep moonlit fortress moat water with rippling specular shimmer
 * - Dark: flowing volcanic magma moat with glowing orange-yellow veins & obsidian islands
 */
export function getArenaMoatTexture(biome: 'light' | 'mid' | 'dark'): THREE.CanvasTexture {
  const existing = cache.arenaMoats.get(biome);
  if (existing) return existing;

  const size = 256;
  const [canvas, ctx] = makeCanvas(size);
  const rand = seededRand(biome === 'light' ? 7401 : biome === 'mid' ? 7402 : 7403);

  if (biome === 'light') {
    ctx.fillStyle = '#d4c6ab';
    ctx.fillRect(0, 0, size, size);
    const step = size / 4;
    for (let row = 0; row < 4; row++) {
      for (let col = 0; col < 4; col++) {
        const shade = (rand() - 0.5) * 14;
        ctx.fillStyle = `rgb(${224 + shade}, ${212 + shade}, ${188 + shade})`;
        ctx.fillRect(col * step + 2, row * step + 2, step - 4, step - 4);
        ctx.strokeStyle = 'rgba(196, 154, 72, 0.24)';
        ctx.lineWidth = 1.4;
        ctx.strokeRect(col * step + 6, row * step + 6, step - 12, step - 12);
      }
    }
  } else if (biome === 'mid') {
    ctx.fillStyle = '#121d2b';
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 36; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const r = 14 + rand() * 34;
      const g = ctx.createRadialGradient(x, y, 2, x, y, r);
      g.addColorStop(0, i % 2 === 0 ? 'rgba(56, 138, 178, 0.2)' : 'rgba(12, 24, 38, 0.34)');
      g.addColorStop(1, 'rgba(18, 29, 43, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(148, 210, 238, 0.22)';
    ctx.lineWidth = 1.4;
    for (let i = 0; i < 22; i++) {
      const x = rand() * size;
      const y = rand() * size;
      ctx.beginPath();
      ctx.arc(x, y, 10 + rand() * 18, rand() * Math.PI, rand() * Math.PI + 1.3);
      ctx.stroke();
    }
  } else {
    // Flowing dark volcanic magma moat
    ctx.fillStyle = '#4c0f08';
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 34; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const r = 14 + rand() * 32;
      for (let ox = -size; ox <= size; ox += size) {
        for (let oy = -size; oy <= size; oy += size) {
          const cx = x + ox;
          const cy = y + oy;
          if (cx + r < 0 || cx - r > size || cy + r < 0 || cy - r > size) continue;
          const g = ctx.createRadialGradient(cx, cy, r * 0.1, cx, cy, r);
          if (i % 3 === 0) {
            g.addColorStop(0, 'rgba(254, 215, 102, 0.72)');
            g.addColorStop(0.45, 'rgba(249, 115, 22, 0.55)');
            g.addColorStop(1, 'rgba(127, 29, 29, 0)');
          } else {
            g.addColorStop(0, 'rgba(220, 38, 38, 0.62)');
            g.addColorStop(1, 'rgba(76, 15, 8, 0)');
          }
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(cx, cy, r, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
    // Cooled dark obsidian crust patches
    for (let i = 0; i < 22; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const r = 10 + rand() * 20;
      const g = ctx.createRadialGradient(x, y, 2, x, y, r);
      g.addColorStop(0, 'rgba(24, 10, 10, 0.78)');
      g.addColorStop(1, 'rgba(24, 10, 10, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = finalizeTexture(canvas, 6, true);
  cache.arenaMoats.set(biome, tex);
  return tex;
}

/**
 * Tileable procedural molten volcanic lava texture for Arena Sudden Death.
 * Features deep glowing crimson magma, bright orange-yellow molten veins,
 * and subtle dark basalt crust islands wrapped seamlessly across tile edges.
 */
export function getSuddenDeathLavaTexture(): THREE.CanvasTexture {
  if (cache.suddenDeathLava) return cache.suddenDeathLava;
  const size = 256;
  const [canvas, ctx] = makeCanvas(size);
  const rand = seededRand(6661);

  // Molten crimson-red base
  ctx.fillStyle = '#991b1b';
  ctx.fillRect(0, 0, size, size);

  const drawWrappedCircle = (
    x: number,
    y: number,
    r: number,
    innerColor: string,
    outerColor: string
  ) => {
    for (let ox = -size; ox <= size; ox += size) {
      for (let oy = -size; oy <= size; oy += size) {
        const cx = x + ox;
        const cy = y + oy;
        if (cx + r < 0 || cx - r > size || cy + r < 0 || cy - r > size) continue;
        const rg = ctx.createRadialGradient(cx, cy, r * 0.08, cx, cy, r);
        rg.addColorStop(0, innerColor);
        rg.addColorStop(1, outerColor);
        ctx.fillStyle = rg;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  };

  // Glowing bright red-orange magma pools
  for (let i = 0; i < 38; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 18 + rand() * 36;
    drawWrappedCircle(
      x,
      y,
      r,
      i % 3 === 0 ? 'rgba(254, 240, 138, 0.82)' : 'rgba(249, 115, 22, 0.78)',
      'rgba(185, 28, 28, 0)'
    );
  }

  // Cooled volcanic dark-red crust patches for rich lava texture contrast
  for (let i = 0; i < 28; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 10 + rand() * 22;
    drawWrappedCircle(x, y, r, 'rgba(69, 10, 10, 0.68)', 'rgba(69, 10, 10, 0)');
  }

  // Hot glowing magma blisters / cracks
  for (let i = 0; i < 24; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 6 + rand() * 14;
    drawWrappedCircle(x, y, r, 'rgba(255, 247, 173, 0.9)', 'rgba(255, 92, 0, 0)');
  }

  cache.suddenDeathLava = finalizeTexture(canvas, 1, true);
  return cache.suddenDeathLava;
}

export function getArmorMetalBumpTexture(): THREE.CanvasTexture {
  if (cache.armorBump) return cache.armorBump;
  const size = 128;
  const [canvas, ctx] = makeCanvas(size);
  const rand = seededRand(801);
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);

  // Fine brushed steel & hammered filigree lines
  for (let i = 0; i < 120; i++) {
    const y = rand() * size;
    const v = 105 + Math.floor(rand() * 45);
    ctx.strokeStyle = `rgb(${v},${v},${v})`;
    ctx.lineWidth = 0.8 + rand() * 1.1;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(size, y + (rand() - 0.5) * 6);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(220,220,220,0.45)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(8, 8, size - 16, size - 16);

  cache.armorBump = finalizeTexture(canvas, 2, false);
  return cache.armorBump;
}

export function getScaleBumpTexture(): THREE.CanvasTexture {
  if (cache.scaleBump) return cache.scaleBump;
  const size = 128;
  const [canvas, ctx] = makeCanvas(size);
  ctx.fillStyle = '#555555';
  ctx.fillRect(0, 0, size, size);

  // Overlapping reptilian/dragon scales
  const r = 10;
  for (let row = 0; row <= size / r + 1; row++) {
    for (let col = 0; col <= size / (r * 1.6) + 1; col++) {
      const cx = col * r * 1.6 + (row % 2 === 0 ? 0 : r * 0.8);
      const cy = row * r;
      const rg = ctx.createRadialGradient(cx, cy - 2, 1, cx, cy, r);
      rg.addColorStop(0, '#dcdcdc');
      rg.addColorStop(0.7, '#909090');
      rg.addColorStop(1, '#303030');
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  cache.scaleBump = finalizeTexture(canvas, 3, false);
  return cache.scaleBump;
}

export function getRockCragBumpTexture(): THREE.CanvasTexture {
  if (cache.rockBump) return cache.rockBump;
  const size = 128;
  const [canvas, ctx] = makeCanvas(size);
  const rand = seededRand(909);
  ctx.fillStyle = '#787878';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 95; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const rx = 5 + rand() * 18;
    const v = 50 + Math.floor(rand() * 150);
    ctx.fillStyle = `rgba(${v},${v},${v},0.42)`;
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2;
      ctx.lineTo(x + Math.cos(a) * rx * (0.6 + rand() * 0.6), y + Math.sin(a) * rx * (0.6 + rand() * 0.6));
    }
    ctx.closePath();
    ctx.fill();
  }

  // Deep chiseled cracks
  ctx.strokeStyle = '#202020';
  ctx.lineWidth = 1.6;
  for (let c = 0; c < 10; c++) {
    let x = rand() * size;
    let y = rand() * size;
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let s = 0; s < 5; s++) {
      x += (rand() - 0.5) * 32;
      y += (rand() - 0.5) * 32;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  cache.rockBump = finalizeTexture(canvas, 2, false);
  return cache.rockBump;
}

export function disposeCachedTextures(): void {
  cache.marble?.dispose();
  cache.marbleBump?.dispose();
  cache.arenaStoneBump?.dispose();
  cache.obsidian?.dispose();
  cache.obsidianBump?.dispose();
  cache.shifting?.dispose();
  cache.powerPointRune?.dispose();
  cache.arenaLight?.dispose();
  cache.arenaMid?.dispose();
  cache.arenaDark?.dispose();
  cache.arenaMoats.forEach((t) => t.dispose());
  cache.arenaMoats.clear();
  cache.waterPools.forEach((t) => t.dispose());
  cache.waterPools.clear();
  cache.waterCaustic?.dispose();
  cache.lavaTraps.forEach((t) => t.dispose());
  cache.lavaTraps.clear();
  cache.lavaFissure?.dispose();
  cache.suddenDeathLava?.dispose();
  cache.armorBump?.dispose();
  cache.scaleBump?.dispose();
  cache.rockBump?.dispose();
  cache.coordStripCols?.dispose();
  cache.coordStripRows?.dispose();
  cache.labels.forEach((t) => t.dispose());
  cache.labels.clear();
  cache.marble = undefined;
  cache.marbleBump = undefined;
  cache.arenaStoneBump = undefined;
  cache.obsidian = undefined;
  cache.obsidianBump = undefined;
  cache.shifting = undefined;
  cache.powerPointRune = undefined;
  cache.arenaLight = undefined;
  cache.arenaMid = undefined;
  cache.arenaDark = undefined;
  cache.waterCaustic = undefined;
  cache.lavaFissure = undefined;
  cache.suddenDeathLava = undefined;
  cache.armorBump = undefined;
  cache.scaleBump = undefined;
  cache.rockBump = undefined;
  cache.coordStripCols = undefined;
  cache.coordStripRows = undefined;
}
