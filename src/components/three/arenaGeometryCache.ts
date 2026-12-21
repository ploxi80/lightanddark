import * as THREE from 'three';
import { ARENA_HALF_SIZE, ProjectileVisualKind } from '../../game/combatSim';
import { MergedMeshEntry, mergePartSpecs, PartSpec } from './pieceGeometryCache';
import {
  getLatheGeo,
  getLightningBoltGeo,
  getSculptedRockGeo,
  getSpearHeadGeo,
} from './models/geometryUtils';

let cachedBoardFrame: MergedMeshEntry[] | null = null;
const cachedArenaBiomes = new Map<'light' | 'mid' | 'dark', MergedMeshEntry[]>();
const cachedProjectiles = new Map<ProjectileVisualKind, MergedMeshEntry[]>();

export interface TrapSharedGeos {
  socketRing: THREE.RingGeometry;
  socketRingInner: THREE.RingGeometry;
  monolithColumn: THREE.CylinderGeometry;
  monolithCrown: THREE.OctahedronGeometry;
  lavaCraterMeshes: MergedMeshEntry[];
  lavaCore: THREE.CircleGeometry;
  lavaWarnRing: THREE.RingGeometry;
  lavaPlumeOuter: THREE.BufferGeometry;
  lavaPlumeOuterMat: THREE.MeshStandardMaterial;
  lavaPlumeInner: THREE.BufferGeometry;
  lavaPlumeInnerMat: THREE.MeshStandardMaterial;
  spikeBaseMeshes: MergedMeshEntry[];
  spikeWarnRing: THREE.RingGeometry;
  spikeCluster: THREE.BufferGeometry;
  spikeMat: THREE.MeshStandardMaterial;
  waterRimMeshes: MergedMeshEntry[];
  waterDisc: THREE.CircleGeometry;
  waterOverlayDisc: THREE.CircleGeometry;
  crystalBaseMeshes: MergedMeshEntry[];
  crystalCluster: THREE.BufferGeometry;
}

let cachedTrapGeos: TrapSharedGeos | null = null;

/**
 * Centrally cached merged Board Frame & Corner Pillars (built once, reused across all Board <-> Arena switches).
 */
export function getBoardFrameMeshes(): MergedMeshEntry[] {
  if (cachedBoardFrame) return cachedBoardFrame;
  const corners: Array<[number, number]> = [
    [-5.55, -5.55],
    [5.55, -5.55],
    [-5.55, 5.55],
    [5.55, 5.55],
  ];
  cachedBoardFrame = mergePartSpecs([
    {
      geometry: new THREE.BoxGeometry(11.6, 0.72, 11.6),
      disposeSource: true,
      position: [0, -0.45, 0],
      color: '#14111d',
      roughness: 0.42,
      metalness: 0.38,
      receiveShadow: true,
    },
    {
      geometry: new THREE.BoxGeometry(10.0, 0.09, 10.0),
      disposeSource: true,
      position: [0, -0.05, 0],
      color: '#0b0912',
      roughness: 0.42,
      metalness: 0.38,
      receiveShadow: true,
    },
    {
      geometry: new THREE.BoxGeometry(11.25, 0.08, 11.25),
      disposeSource: true,
      position: [0, -0.07, 0],
      color: '#8f6d2e',
      roughness: 0.32,
      metalness: 0.82,
    },
    ...corners.map(
      ([cx, cz]): PartSpec => ({
        geometry: new THREE.CylinderGeometry(0.24, 0.32, 0.38, 8),
        disposeSource: true,
        position: [cx, 0.01, cz],
        color: '#211a2e',
        roughness: 0.42,
        metalness: 0.38,
        castShadow: true,
      })
    ),
    ...corners.map(
      ([cx, cz]): PartSpec => ({
        geometry: new THREE.OctahedronGeometry(0.14, 0),
        disposeSource: true,
        position: [cx, 0.26, cz],
        color: cx < 0 ? '#fde047' : '#fb7185',
        emissive: cx < 0 ? '#f59e0b' : '#e11d48',
        emissiveIntensity: 1.6,
        toneMapped: false,
      })
    ),
  ]);
  return cachedBoardFrame;
}

/**
 * Centrally cached merged Arena Architecture per biome:
 * - Multi-tiered fortified perimeter walls (tall N/W/E walls + camera-friendly low S balustrade)
 * - 20 wall buttress pilasters, battlements/crenellations, stepped floor curbs & outer retaining apron
 * - Monumental North Archway Portal with keystone & flanking obelisks
 * - 8 ornate columns (4 tall corner watch-towers + 4 mid-wall pillars) with double collars, capitals & glowing braziers
 * - Recessed glowing wall energy veins & biome-specific flourishes (sunbeams / moss battlements / obsidian spikes)
 * All merged into only 4-5 draw calls!
 */
export function getArenaBiomeMeshes(biome: 'light' | 'mid' | 'dark'): MergedMeshEntry[] {
  const existing = cachedArenaBiomes.get(biome);
  if (existing) return existing;

  const wallColor = biome === 'light' ? '#e3dac9' : biome === 'mid' ? '#666e7a' : '#40344c';
  const accentStoneColor =
    biome === 'light' ? '#c8baa0' : biome === 'mid' ? '#495452' : '#261c30';
  const trimColor = biome === 'light' ? '#dfa83c' : biome === 'mid' ? '#8c7a5b' : '#b91c1c';
  const capEmissive = biome === 'light' ? '#fde047' : biome === 'mid' ? '#38bdf8' : '#ff4500';
  const capIntensity = biome === 'mid' ? 1.55 : 2.35;

  const wallPos = ARENA_HALF_SIZE + 0.55; // 9.75
  const fullSpan = ARENA_HALF_SIZE * 2 + 1.8; // 20.2
  const innerCurbPos = ARENA_HALF_SIZE + 0.14;

  const stoneMat = {
    color: wallColor,
    roughness: biome === 'light' ? 0.36 : 0.56,
    metalness: biome === 'dark' ? 0.28 : 0.16,
    castShadow: true,
    receiveShadow: true,
  } as const;

  const accentMat = {
    color: accentStoneColor,
    roughness: 0.62,
    metalness: 0.24,
    castShadow: true,
    receiveShadow: true,
  } as const;

  const metalMat = {
    color: trimColor,
    roughness: 0.28,
    metalness: 0.84,
    castShadow: true,
    receiveShadow: true,
  } as const;

  const glowMat = {
    color: capEmissive,
    emissive: capEmissive,
    emissiveIntensity: capIntensity,
    toneMapped: false,
  } as const;

  const parts: PartSpec[] = [];

  // --- 1. Main Perimeter Walls (North/West/East tall fortified, South low for unobstructed camera view) ---
  // North Wall (-Z)
  parts.push(
    {
      geometry: new THREE.BoxGeometry(fullSpan, 1.65, 0.82),
      disposeSource: true,
      position: [0, 0.825, -wallPos],
      ...stoneMat,
    },
    // West Wall (-X)
    {
      geometry: new THREE.BoxGeometry(0.82, 1.5, fullSpan),
      disposeSource: true,
      position: [-wallPos, 0.75, 0],
      ...stoneMat,
    },
    // East Wall (+X)
    {
      geometry: new THREE.BoxGeometry(0.82, 1.5, fullSpan),
      disposeSource: true,
      position: [wallPos, 0.75, 0],
      ...stoneMat,
    },
    // South Low Balustrade (+Z) — keeps arena front completely visible
    {
      geometry: new THREE.BoxGeometry(fullSpan, 0.56, 0.72),
      disposeSource: true,
      position: [0, 0.28, wallPos],
      ...stoneMat,
    }
  );

  // --- 2. Inner Floor Curbs & Outer Stepped Aprons (all 4 sides) ---
  parts.push(
    // Inner curbs
    {
      geometry: new THREE.BoxGeometry(ARENA_HALF_SIZE * 2 + 0.6, 0.24, 0.36),
      disposeSource: true,
      position: [0, 0.12, -innerCurbPos],
      ...accentMat,
    },
    {
      geometry: new THREE.BoxGeometry(ARENA_HALF_SIZE * 2 + 0.6, 0.24, 0.36),
      disposeSource: true,
      position: [0, 0.12, innerCurbPos],
      ...accentMat,
    },
    {
      geometry: new THREE.BoxGeometry(0.36, 0.24, ARENA_HALF_SIZE * 2 + 0.6),
      disposeSource: true,
      position: [-innerCurbPos, 0.12, 0],
      ...accentMat,
    },
    {
      geometry: new THREE.BoxGeometry(0.36, 0.24, ARENA_HALF_SIZE * 2 + 0.6),
      disposeSource: true,
      position: [innerCurbPos, 0.12, 0],
      ...accentMat,
    },
    // Outer stepped retaining ledge descending to moat
    {
      geometry: new THREE.BoxGeometry(fullSpan + 2.0, 0.55, 1.35),
      disposeSource: true,
      position: [0, -0.1, -(wallPos + 0.9)],
      ...accentMat,
    },
    {
      geometry: new THREE.BoxGeometry(fullSpan + 2.0, 0.55, 1.35),
      disposeSource: true,
      position: [0, -0.1, wallPos + 0.9],
      ...accentMat,
    },
    {
      geometry: new THREE.BoxGeometry(1.35, 0.55, fullSpan + 2.0),
      disposeSource: true,
      position: [-(wallPos + 0.9), -0.1, 0],
      ...accentMat,
    },
    {
      geometry: new THREE.BoxGeometry(1.35, 0.55, fullSpan + 2.0),
      disposeSource: true,
      position: [wallPos + 0.9, -0.1, 0],
      ...accentMat,
    }
  );

  // --- 3. Metallic Wall Coping Trim & Glowing Recessed Inner Wall Runes ---
  parts.push(
    // Coping rails on wall crowns
    {
      geometry: new THREE.BoxGeometry(fullSpan + 0.12, 0.14, 0.94),
      disposeSource: true,
      position: [0, 1.68, -wallPos],
      ...metalMat,
    },
    {
      geometry: new THREE.BoxGeometry(0.94, 0.14, fullSpan + 0.12),
      disposeSource: true,
      position: [-wallPos, 1.53, 0],
      ...metalMat,
    },
    {
      geometry: new THREE.BoxGeometry(0.94, 0.14, fullSpan + 0.12),
      disposeSource: true,
      position: [wallPos, 1.53, 0],
      ...metalMat,
    },
    {
      geometry: new THREE.BoxGeometry(fullSpan + 0.12, 0.12, 0.82),
      disposeSource: true,
      position: [0, 0.59, wallPos],
      ...metalMat,
    },
    // Glowing recessed inner energy veins along N / W / E walls
    {
      geometry: new THREE.BoxGeometry(ARENA_HALF_SIZE * 2 - 1.2, 0.11, 0.08),
      disposeSource: true,
      position: [0, 0.88, -(wallPos - 0.43)],
      ...glowMat,
    },
    {
      geometry: new THREE.BoxGeometry(0.08, 0.11, ARENA_HALF_SIZE * 2 - 1.2),
      disposeSource: true,
      position: [-(wallPos - 0.43), 0.78, 0],
      ...glowMat,
    },
    {
      geometry: new THREE.BoxGeometry(0.08, 0.11, ARENA_HALF_SIZE * 2 - 1.2),
      disposeSource: true,
      position: [wallPos - 0.43, 0.78, 0],
      ...glowMat,
    }
  );

  // --- 4. Buttress Pilasters & Battlements / Biome Spikes along Walls ---
  const buttressOffsets = [-6.8, -3.5, 3.5, 6.8];
  for (const offset of buttressOffsets) {
    // North wall buttresses + merlon battlements
    parts.push(
      {
        geometry: new THREE.BoxGeometry(0.86, 1.95, 1.22),
        disposeSource: true,
        position: [offset, 0.975, -wallPos],
        ...stoneMat,
      },
      {
        geometry: new THREE.BoxGeometry(0.96, 0.14, 1.32),
        disposeSource: true,
        position: [offset, 1.98, -wallPos],
        ...metalMat,
      },
      // West & East wall buttresses
      {
        geometry: new THREE.BoxGeometry(1.22, 1.78, 0.86),
        disposeSource: true,
        position: [-wallPos, 0.89, offset],
        ...stoneMat,
      },
      {
        geometry: new THREE.BoxGeometry(1.32, 0.14, 0.96),
        disposeSource: true,
        position: [-wallPos, 1.81, offset],
        ...metalMat,
      },
      {
        geometry: new THREE.BoxGeometry(1.22, 1.78, 0.86),
        disposeSource: true,
        position: [wallPos, 0.89, offset],
        ...stoneMat,
      },
      {
        geometry: new THREE.BoxGeometry(1.32, 0.14, 0.96),
        disposeSource: true,
        position: [wallPos, 1.81, offset],
        ...metalMat,
      },
      // South low wall rhythmic decorative blocks
      {
        geometry: new THREE.BoxGeometry(0.82, 0.72, 1.0),
        disposeSource: true,
        position: [offset, 0.36, wallPos],
        ...accentMat,
      }
    );

    // Biome crown details on buttresses
    if (biome === 'dark') {
      parts.push(
        {
          geometry: new THREE.ConeGeometry(0.26, 0.92, 5),
          disposeSource: true,
          position: [offset, 2.48, -wallPos],
          ...accentMat,
        },
        {
          geometry: new THREE.ConeGeometry(0.24, 0.8, 5),
          disposeSource: true,
          position: [-wallPos, 2.24, offset],
          ...accentMat,
        },
        {
          geometry: new THREE.ConeGeometry(0.24, 0.8, 5),
          disposeSource: true,
          position: [wallPos, 2.24, offset],
          ...accentMat,
        }
      );
    } else if (biome === 'light') {
      parts.push(
        {
          geometry: new THREE.OctahedronGeometry(0.2, 0),
          disposeSource: true,
          position: [offset, 2.24, -wallPos],
          ...glowMat,
        }
      );
    } else {
      // Mid fortress battlements
      parts.push(
        {
          geometry: new THREE.BoxGeometry(0.68, 0.45, 0.72),
          disposeSource: true,
          position: [offset, 2.25, -wallPos],
          ...accentMat,
        },
        {
          geometry: new THREE.BoxGeometry(0.72, 0.4, 0.68),
          disposeSource: true,
          position: [-wallPos, 2.06, offset],
          ...accentMat,
        },
        {
          geometry: new THREE.BoxGeometry(0.72, 0.4, 0.68),
          disposeSource: true,
          position: [wallPos, 2.06, offset],
          ...accentMat,
        }
      );
    }
  }

  // --- 5. Grand Monumental North Archway Portal (centered at z = -wallPos) ---
  const gateHalfX = 2.05;
  parts.push(
    // Twin North Gate Obelisk Piers
    {
      geometry: new THREE.BoxGeometry(1.15, 0.48, 1.35),
      disposeSource: true,
      position: [-gateHalfX, 0.24, -wallPos],
      ...accentMat,
    },
    {
      geometry: new THREE.BoxGeometry(1.15, 0.48, 1.35),
      disposeSource: true,
      position: [gateHalfX, 0.24, -wallPos],
      ...accentMat,
    },
    {
      geometry: new THREE.BoxGeometry(0.92, 3.85, 1.05),
      disposeSource: true,
      position: [-gateHalfX, 2.25, -wallPos],
      ...stoneMat,
    },
    {
      geometry: new THREE.BoxGeometry(0.92, 3.85, 1.05),
      disposeSource: true,
      position: [gateHalfX, 2.25, -wallPos],
      ...stoneMat,
    },
    // Gate Lintel & Stepped Pediment
    {
      geometry: new THREE.BoxGeometry(gateHalfX * 2 + 1.45, 0.62, 1.18),
      disposeSource: true,
      position: [0, 4.35, -wallPos],
      ...stoneMat,
    },
    {
      geometry: new THREE.BoxGeometry(gateHalfX * 2 + 1.75, 0.16, 1.32),
      disposeSource: true,
      position: [0, 4.72, -wallPos],
      ...metalMat,
    },
    {
      geometry: new THREE.BoxGeometry(2.6, 0.46, 0.92),
      disposeSource: true,
      position: [0, 5.0, -wallPos],
      ...accentMat,
    },
    // Glowing Keystone Emblem in the center of the North Arch
    {
      geometry: new THREE.OctahedronGeometry(0.42, 0),
      disposeSource: true,
      position: [0, 4.38, -(wallPos - 0.62)],
      ...glowMat,
    },
    // Twin glowing gate sconces
    {
      geometry: new THREE.CylinderGeometry(0.28, 0.14, 0.28, 8),
      disposeSource: true,
      position: [-gateHalfX, 4.92, -wallPos],
      ...metalMat,
    },
    {
      geometry: new THREE.CylinderGeometry(0.28, 0.14, 0.28, 8),
      disposeSource: true,
      position: [gateHalfX, 4.92, -wallPos],
      ...metalMat,
    },
    {
      geometry: new THREE.OctahedronGeometry(0.24, 0),
      disposeSource: true,
      position: [-gateHalfX, 5.22, -wallPos],
      ...glowMat,
    },
    {
      geometry: new THREE.OctahedronGeometry(0.24, 0),
      disposeSource: true,
      position: [gateHalfX, 5.22, -wallPos],
      ...glowMat,
    }
  );

  // --- 6. 8 Ornate Perimeter Columns & Watch-Towers with Glowing Braziers ---
  const pillarDefs: Array<{ x: number; z: number; h: number; isCorner: boolean }> = [
    { x: -9.95, z: -9.95, h: 3.7, isCorner: true },
    { x: 9.95, z: -9.95, h: 3.7, isCorner: true },
    { x: -9.95, z: 9.95, h: 2.85, isCorner: true },
    { x: 9.95, z: 9.95, h: 2.85, isCorner: true },
    { x: -9.95, z: 0, h: 3.15, isCorner: false },
    { x: 9.95, z: 0, h: 3.15, isCorner: false },
    { x: 0, z: 9.95, h: 1.55, isCorner: false },
  ];

  const colSegments = biome === 'dark' ? 6 : 12;

  for (const p of pillarDefs) {
    const baseW = p.isCorner ? 1.48 : 1.18;
    const shaftTop = p.isCorner ? 0.44 : 0.36;
    const shaftBot = p.isCorner ? 0.56 : 0.46;

    parts.push(
      // Stepped pedestal base
      {
        geometry: new THREE.BoxGeometry(baseW, 0.44, baseW),
        disposeSource: true,
        position: [p.x, 0.22, p.z],
        ...accentMat,
      },
      // Column shaft
      {
        geometry: new THREE.CylinderGeometry(shaftTop, shaftBot, p.h, colSegments),
        disposeSource: true,
        position: [p.x, 0.44 + p.h * 0.5, p.z],
        ...stoneMat,
      },
      // Lower & upper metallic collar rings
      {
        geometry: new THREE.CylinderGeometry(shaftBot + 0.08, shaftBot + 0.1, 0.18, colSegments),
        disposeSource: true,
        position: [p.x, 0.56, p.z],
        ...metalMat,
      },
      {
        geometry: new THREE.CylinderGeometry(shaftTop + 0.14, shaftTop + 0.04, 0.24, colSegments),
        disposeSource: true,
        position: [p.x, 0.44 + p.h - 0.1, p.z],
        ...metalMat,
      },
      // Ornate square capital
      {
        geometry: new THREE.BoxGeometry(baseW * 0.86, 0.26, baseW * 0.86),
        disposeSource: true,
        position: [p.x, 0.44 + p.h + 0.12, p.z],
        ...stoneMat,
      },
      // Brazier bowl
      {
        geometry: new THREE.CylinderGeometry(0.42, 0.2, 0.32, 8),
        disposeSource: true,
        position: [p.x, 0.44 + p.h + 0.38, p.z],
        ...metalMat,
      },
      // Glowing fire / crystal core inside brazier
      {
        geometry: new THREE.OctahedronGeometry(p.isCorner ? 0.34 : 0.26, 0),
        disposeSource: true,
        position: [p.x, 0.44 + p.h + 0.68, p.z],
        ...glowMat,
      }
    );
  }

  // --- 7. Light Temple Volumetric Sun Beams (4 beams merged into 1 draw call!) ---
  if (biome === 'light') {
    const cornerBeams: Array<[number, number]> = [
      [-9.95, -9.95],
      [9.95, -9.95],
      [-9.95, 9.95],
      [9.95, 9.95],
    ];
    for (const [px, pz] of cornerBeams) {
      parts.push({
        geometry: new THREE.CylinderGeometry(0.52, 1.25, 8.8, 12, 1, true),
        disposeSource: true,
        position: [px, 5.2, pz],
        color: '#fef3c7',
        emissive: '#fef3c7',
        emissiveIntensity: 0.55,
        transparent: true,
        opacity: 0.075,
        side: THREE.DoubleSide,
      });
    }
  }

  const meshes = mergePartSpecs(parts);
  cachedArenaBiomes.set(biome, meshes);
  return meshes;
}

/**
 * Shared geometries & materials for Phasing Barriers, Lava Craters, Forged Spike Plates,
 * Mossy River-Stone Water Pools & Destructible Crystal Clusters.
 * All intricate trap accents are pre-baked & merged into minimal draw calls via mergePartSpecs!
 */
export function getTrapSharedResources(): TrapSharedGeos {
  if (cachedTrapGeos) return cachedTrapGeos;

  // --- 1. Sculpted Volcanic Lava Crater (10 basalt boulders + beveled scorched collar + 6 glowing radial magma fissures) ---
  const lavaCraterParts: PartSpec[] = [
    {
      geometry: new THREE.CylinderGeometry(1.18, 1.32, 0.08, 16),
      disposeSource: true,
      position: [0, 0.025, 0],
      color: '#1b100e',
      roughness: 0.94,
      metalness: 0.08,
      bumpKind: 'rock',
      bumpScale: 0.04,
      receiveShadow: true,
    },
    {
      geometry: new THREE.TorusGeometry(1.06, 0.085, 7, 20),
      disposeSource: true,
      position: [0, 0.06, 0],
      rotation: [Math.PI / 2, 0, 0],
      color: '#281715',
      roughness: 0.94,
      metalness: 0.08,
      bumpKind: 'rock',
      bumpScale: 0.04,
      castShadow: true,
      receiveShadow: true,
    },
  ];
  const basaltPalette = ['#261816', '#33201c', '#1c1210', '#2d1c19'];
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + (i % 2 === 0 ? 0.08 : -0.06);
    const r = 1.07 + (i % 3) * 0.05;
    const size = 0.23 + (i % 3) * 0.045;
    lavaCraterParts.push({
      geometry: getSculptedRockGeo(311 + i * 13, size, 1),
      position: [Math.cos(a) * r, 0.09 + (i % 2) * 0.035, Math.sin(a) * r],
      rotation: [(i % 3) * 0.25, a + 0.5, ((i + 1) % 3) * 0.18],
      scale: [1.18, 0.58 + (i % 3) * 0.12, 0.92],
      color: basaltPalette[i % basaltPalette.length],
      roughness: 0.94,
      metalness: 0.08,
      bumpKind: 'rock',
      bumpScale: 0.04,
      castShadow: true,
      receiveShadow: true,
    });
  }
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.26;
    lavaCraterParts.push({
      geometry: new THREE.BoxGeometry(0.065, 0.032, 0.52),
      disposeSource: true,
      position: [Math.cos(a) * 1.03, 0.056, Math.sin(a) * 1.03],
      rotation: [0, -a + Math.PI / 2, 0],
      color: '#ff9d2e',
      emissive: '#ff4500',
      emissiveIntensity: 2.0,
      toneMapped: false,
    });
  }
  const lavaCraterMeshes = mergePartSpecs(lavaCraterParts);

  // Layered multi-tongue lava geyser (outer tongues + 4 flying magma droplets -> 1 geometry)
  const lavaPlumeOuterParts: PartSpec[] = [
    {
      geometry: new THREE.ConeGeometry(0.76, 1.95, 10, 1, true),
      disposeSource: true,
      position: [0, 0.98, 0],
      color: '#ff5e00',
      emissive: '#ff4500',
      emissiveIntensity: 2.4,
      transparent: true,
      opacity: 0.84,
      side: THREE.DoubleSide,
      toneMapped: false,
    },
    ...[0, 1, 2, 3].map((i): PartSpec => {
      const a = (i / 4) * Math.PI * 2 + 0.4;
      return {
        geometry: new THREE.ConeGeometry(0.28, 1.38, 7),
        disposeSource: true,
        position: [Math.cos(a) * 0.34, 0.72, Math.sin(a) * 0.34],
        rotation: [Math.sin(a) * 0.24, a, -Math.cos(a) * 0.24],
        color: i % 2 === 0 ? '#fb923c' : '#ff6b1a',
        emissive: '#ff4500',
        emissiveIntensity: 2.4,
        transparent: true,
        opacity: 0.84,
        side: THREE.DoubleSide,
        toneMapped: false,
      };
    }),
    ...[0, 1, 2, 3].map((i): PartSpec => {
      const a = (i / 4) * Math.PI * 2 + 0.95;
      const dist = 0.44 + (i % 2) * 0.14;
      return {
        geometry: new THREE.OctahedronGeometry(0.115, 0),
        disposeSource: true,
        position: [Math.cos(a) * dist, 1.38 + (i % 3) * 0.22, Math.sin(a) * dist],
        rotation: [i * 0.7, i * 1.1, 0.4],
        color: '#fef08a',
        emissive: '#ff4500',
        emissiveIntensity: 2.4,
        transparent: true,
        opacity: 0.84,
        side: THREE.DoubleSide,
        toneMapped: false,
      };
    }),
  ];
  const mergedLavaOuter = mergePartSpecs(lavaPlumeOuterParts)[0];
  const lavaPlumeOuterMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    vertexColors: true,
    emissive: '#ff4d00',
    emissiveIntensity: 2.4,
    transparent: true,
    opacity: 0.84,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false,
  });

  // White-hot inner geyser core + boiling cauldron dome
  const lavaPlumeInnerParts: PartSpec[] = [
    {
      geometry: new THREE.ConeGeometry(0.38, 1.62, 8),
      disposeSource: true,
      position: [0, 0.82, 0],
      color: '#fef9c3',
      emissive: '#facc15',
      emissiveIntensity: 3.1,
      transparent: true,
      opacity: 0.92,
      toneMapped: false,
    },
    {
      geometry: new THREE.SphereGeometry(0.48, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.55),
      disposeSource: true,
      position: [0, 0.04, 0],
      color: '#fef08a',
      emissive: '#facc15',
      emissiveIntensity: 3.1,
      transparent: true,
      opacity: 0.92,
      toneMapped: false,
    },
  ];
  const mergedLavaInner = mergePartSpecs(lavaPlumeInnerParts)[0];
  const lavaPlumeInnerMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    vertexColors: true,
    emissive: '#facc15',
    emissiveIntensity: 3.0,
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
    toneMapped: false,
  });

  // --- 2. Forged Iron & Brass Spike Plate (beveled octagon, 8 brass rivets, grate crossbars, 9 recessed sockets & 9 forged blades) ---
  const spikePositions: Array<[number, number, boolean]> = [
    [0, 0, true],
    [-0.42, -0.42, false],
    [0.42, -0.42, false],
    [-0.42, 0.42, false],
    [0.42, 0.42, false],
    [0, -0.74, false],
    [0, 0.74, false],
    [-0.74, 0, false],
    [0.74, 0, false],
  ];

  const spikeBaseParts: PartSpec[] = [
    // Beveled forged-iron octagonal main frame
    {
      geometry: new THREE.CylinderGeometry(1.07, 1.16, 0.075, 8),
      disposeSource: true,
      position: [0, 0.032, 0],
      rotation: [0, Math.PI / 8, 0],
      color: '#334155',
      metalness: 0.84,
      roughness: 0.34,
      bumpKind: 'armor',
      bumpScale: 0.025,
      receiveShadow: true,
    },
    // Recessed darker iron inner plate
    {
      geometry: new THREE.CylinderGeometry(0.92, 0.95, 0.026, 8),
      disposeSource: true,
      position: [0, 0.068, 0],
      rotation: [0, Math.PI / 8, 0],
      color: '#1e293b',
      metalness: 0.84,
      roughness: 0.34,
      bumpKind: 'armor',
      bumpScale: 0.025,
      receiveShadow: true,
    },
    // Crossed iron grate ribs
    ...[0, Math.PI / 2, Math.PI / 4, -Math.PI / 4].map(
      (rotY, i): PartSpec => ({
        geometry: new THREE.BoxGeometry(i < 2 ? 1.82 : 1.72, 0.022, 0.052),
        disposeSource: true,
        position: [0, 0.078, 0],
        rotation: [0, rotY, 0],
        color: '#475569',
        metalness: 0.84,
        roughness: 0.34,
        bumpKind: 'armor',
        bumpScale: 0.025,
        receiveShadow: true,
      })
    ),
  ];

  // 8 Antique bronze/brass rivets around octagonal rim
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    spikeBaseParts.push({
      geometry: new THREE.CylinderGeometry(0.048, 0.066, 0.042, 8),
      disposeSource: true,
      position: [Math.cos(a) * 0.98, 0.082, Math.sin(a) * 0.98],
      color: '#d99b38',
      metalness: 0.9,
      roughness: 0.24,
      castShadow: true,
      receiveShadow: true,
    });
  }

  // 9 Dark recessed spike ports with raised bronze bezels
  for (const [sx, sz, isCenter] of spikePositions) {
    const holeR = isCenter ? 0.135 : 0.105;
    spikeBaseParts.push(
      {
        geometry: new THREE.CylinderGeometry(holeR, holeR, 0.016, 8),
        disposeSource: true,
        position: [sx, 0.078, sz],
        color: '#090d14',
        metalness: 0.12,
        roughness: 0.95,
      },
      {
        geometry: new THREE.TorusGeometry(holeR + 0.018, 0.022, 6, 10),
        disposeSource: true,
        position: [sx, 0.084, sz],
        rotation: [Math.PI / 2, 0, 0],
        color: '#b47828',
        metalness: 0.9,
        roughness: 0.24,
        castShadow: true,
        receiveShadow: true,
      }
    );
  }
  const spikeBaseMeshes = mergePartSpecs(spikeBaseParts);

  // 9 Forged square-blade steel spikes (base collar + blade + honed bright tip) merged into 1 single draw call!
  const spikeParts: PartSpec[] = [];
  for (const [sx, sz, isCenter] of spikePositions) {
    const h = isCenter ? 1.06 : 0.88;
    const baseR = isCenter ? 0.122 : 0.098;
    spikeParts.push(
      {
        geometry: new THREE.CylinderGeometry(baseR * 0.86, baseR * 1.04, 0.15, 6),
        disposeSource: true,
        position: [sx, -h * 0.42, sz],
        color: '#64748b',
        metalness: 0.92,
        roughness: 0.18,
        castShadow: true,
      },
      {
        geometry: new THREE.ConeGeometry(baseR, h, 4),
        disposeSource: true,
        position: [sx, 0, sz],
        rotation: [0, Math.PI / 4, 0],
        color: '#cbd5e1',
        metalness: 0.92,
        roughness: 0.18,
        castShadow: true,
      },
      {
        geometry: new THREE.ConeGeometry(baseR * 0.48, h * 0.44, 4),
        disposeSource: true,
        position: [sx, h * 0.3, sz],
        rotation: [0, Math.PI / 4, 0],
        color: '#f8fafc',
        metalness: 0.92,
        roughness: 0.18,
        castShadow: true,
      }
    );
  }
  const mergedSpikes = mergePartSpecs(spikeParts)[0];

  // --- 3. Mossy River-Stone Water / Mire Basin (12 rounded stones + moss cushions + 3 notched lily pads + blossom + 4 reeds) ---
  const waterRimParts: PartSpec[] = [];
  const riverStonePalette = ['#4b5a69', '#5a6875', '#3e4d5a', '#64748b'];
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + (i % 2 === 0 ? 0.07 : -0.05);
    const r = 1.46 + (i % 3) * 0.07;
    const stoneSize = 0.23 + (i % 3) * 0.045;
    waterRimParts.push({
      geometry: getSculptedRockGeo(521 + i * 17, stoneSize, 1),
      position: [Math.cos(a) * r, 0.055 + (i % 2) * 0.02, Math.sin(a) * r],
      rotation: [0.1, a + 0.4, 0.08],
      scale: [1.3, 0.42 + (i % 2) * 0.1, 0.95],
      color: riverStonePalette[i % riverStonePalette.length],
      roughness: 0.86,
      metalness: 0.06,
      bumpKind: 'rock',
      bumpScale: 0.03,
      castShadow: true,
      receiveShadow: true,
    });

    // Organic moss cushions clinging to every second river stone
    if (i % 2 === 0) {
      waterRimParts.push({
        geometry: new THREE.SphereGeometry(0.14 + (i % 3) * 0.025, 7, 5),
        disposeSource: true,
        position: [Math.cos(a) * (r - 0.08), 0.115, Math.sin(a) * (r - 0.08)],
        scale: [1.25, 0.35, 1.0],
        color: i % 4 === 0 ? '#2f7a4a' : '#3f8f54',
        roughness: 0.92,
        metalness: 0.02,
        receiveShadow: true,
      });
    }
  }

  // 3 Floating notched lily pads on the water surface
  const lilyPads: Array<{ x: number; z: number; r: number; rot: number; hasFlower: boolean }> = [
    { x: 0.78, z: -0.62, r: 0.25, rot: 0.7, hasFlower: true },
    { x: -0.92, z: 0.46, r: 0.22, rot: 2.5, hasFlower: false },
    { x: 0.32, z: 1.02, r: 0.19, rot: 4.1, hasFlower: false },
  ];
  for (const pad of lilyPads) {
    waterRimParts.push({
      geometry: new THREE.CylinderGeometry(pad.r, pad.r, 0.016, 12, 1, false, 0.28, Math.PI * 1.84),
      disposeSource: true,
      position: [pad.x, 0.044, pad.z],
      rotation: [0, pad.rot, 0],
      color: pad.hasFlower ? '#2e854b' : '#256f40',
      roughness: 0.68,
      metalness: 0.04,
      receiveShadow: true,
    });
    if (pad.hasFlower) {
      for (let p = 0; p < 6; p++) {
        const pa = (p / 6) * Math.PI * 2;
        waterRimParts.push({
          geometry: new THREE.ConeGeometry(0.04, 0.12, 4),
          disposeSource: true,
          position: [pad.x + Math.cos(pa) * 0.045, 0.08, pad.z + Math.sin(pa) * 0.045],
          rotation: [Math.sin(pa) * 0.65, -pa, -Math.cos(pa) * 0.65],
          color: '#fbcfe8',
          roughness: 0.55,
          metalness: 0.02,
        });
      }
      waterRimParts.push({
        geometry: new THREE.SphereGeometry(0.036, 7, 6),
        disposeSource: true,
        position: [pad.x, 0.095, pad.z],
        color: '#fef08a',
        emissive: '#facc15',
        emissiveIntensity: 1.3,
        toneMapped: false,
      });
    }
  }

  // 4 Slender marsh reed stalks & cattails clustered at two bank points
  const reeds: Array<{ a: number; r: number; h: number; lean: number }> = [
    { a: -2.42, r: 1.48, h: 0.72, lean: 0.14 },
    { a: -2.26, r: 1.54, h: 0.58, lean: 0.2 },
    { a: 0.58, r: 1.52, h: 0.68, lean: 0.16 },
    { a: 0.74, r: 1.47, h: 0.52, lean: 0.12 },
  ];
  for (const reed of reeds) {
    const rx = Math.cos(reed.a) * reed.r;
    const rz = Math.sin(reed.a) * reed.r;
    waterRimParts.push(
      {
        geometry: new THREE.CylinderGeometry(0.015, 0.024, reed.h, 5),
        disposeSource: true,
        position: [rx, reed.h * 0.5, rz],
        rotation: [Math.sin(reed.a) * reed.lean, 0, -Math.cos(reed.a) * reed.lean],
        color: '#3f6e3a',
        roughness: 0.85,
        metalness: 0.02,
        castShadow: true,
      },
      {
        geometry: new THREE.CapsuleGeometry(0.032, 0.12, 4, 6),
        disposeSource: true,
        position: [
          rx + Math.cos(reed.a) * reed.lean * reed.h * 0.62,
          reed.h * 0.86,
          rz + Math.sin(reed.a) * reed.lean * reed.h * 0.62,
        ],
        rotation: [Math.sin(reed.a) * reed.lean, 0, -Math.cos(reed.a) * reed.lean],
        color: '#5c3a21',
        roughness: 0.92,
        metalness: 0.02,
        castShadow: true,
      }
    );
  }
  const waterRimMeshes = mergePartSpecs(waterRimParts);

  // --- 4. Destructible Crystal Pedestal & 5-Shard Faceted Cluster ---
  const crystalBaseParts: PartSpec[] = [
    {
      geometry: new THREE.CylinderGeometry(0.54, 0.66, 0.15, 7),
      disposeSource: true,
      position: [0, 0.075, 0],
      color: '#1e293b',
      roughness: 0.88,
      metalness: 0.15,
      bumpKind: 'rock',
      bumpScale: 0.03,
      castShadow: true,
      receiveShadow: true,
    },
    ...[0, 1, 2, 3, 4].map((i): PartSpec => {
      const a = (i / 5) * Math.PI * 2 + 0.3;
      return {
        geometry: getSculptedRockGeo(711 + i * 19, 0.19, 1),
        position: [Math.cos(a) * 0.44, 0.11, Math.sin(a) * 0.44],
        scale: [1.1, 0.72, 0.95],
        color: i % 2 === 0 ? '#334155' : '#475569',
        roughness: 0.88,
        metalness: 0.15,
        bumpKind: 'rock',
        bumpScale: 0.03,
        castShadow: true,
        receiveShadow: true,
      };
    }),
    {
      geometry: new THREE.TorusGeometry(0.49, 0.028, 6, 14),
      disposeSource: true,
      position: [0, 0.145, 0],
      rotation: [Math.PI / 2, 0, 0],
      color: '#7dd3fc',
      emissive: '#38bdf8',
      emissiveIntensity: 1.45,
      toneMapped: false,
    },
  ];
  const crystalBaseMeshes = mergePartSpecs(crystalBaseParts);

  const crystalParts: PartSpec[] = [
    {
      geometry: new THREE.CylinderGeometry(0.06, 0.34, 1.48, 6),
      disposeSource: true,
      position: [0, 0.84, 0],
      color: '#7dd3fc',
      emissive: '#0ea5e9',
      emissiveIntensity: 0.7,
      roughness: 0.16,
      metalness: 0.45,
      transparent: true,
      opacity: 0.88,
      castShadow: true,
    },
    {
      geometry: new THREE.OctahedronGeometry(0.48, 0),
      disposeSource: true,
      position: [0, 1.06, 0],
      scale: [0.85, 1.35, 0.85],
      color: '#e0f2fe',
      emissive: '#0ea5e9',
      emissiveIntensity: 0.7,
      roughness: 0.16,
      metalness: 0.45,
      transparent: true,
      opacity: 0.88,
      castShadow: true,
    },
    {
      geometry: new THREE.ConeGeometry(0.22, 0.98, 5),
      disposeSource: true,
      position: [0.34, 0.54, 0.22],
      rotation: [0.22, 0.4, -0.34],
      color: '#bae6fd',
      emissive: '#0ea5e9',
      emissiveIntensity: 0.7,
      roughness: 0.16,
      metalness: 0.45,
      transparent: true,
      opacity: 0.88,
      castShadow: true,
    },
    {
      geometry: new THREE.ConeGeometry(0.2, 0.86, 5),
      disposeSource: true,
      position: [-0.32, 0.48, -0.22],
      rotation: [-0.25, -0.2, 0.38],
      color: '#38bdf8',
      emissive: '#0ea5e9',
      emissiveIntensity: 0.7,
      roughness: 0.16,
      metalness: 0.45,
      transparent: true,
      opacity: 0.88,
      castShadow: true,
    },
    {
      geometry: new THREE.ConeGeometry(0.16, 0.72, 5),
      disposeSource: true,
      position: [-0.26, 0.42, 0.3],
      rotation: [0.32, 0.6, 0.28],
      color: '#e0f2fe',
      emissive: '#0ea5e9',
      emissiveIntensity: 0.7,
      roughness: 0.16,
      metalness: 0.45,
      transparent: true,
      opacity: 0.88,
      castShadow: true,
    },
    {
      geometry: new THREE.ConeGeometry(0.15, 0.66, 5),
      disposeSource: true,
      position: [0.28, 0.38, -0.28],
      rotation: [-0.3, -0.45, -0.32],
      color: '#7dd3fc',
      emissive: '#0ea5e9',
      emissiveIntensity: 0.7,
      roughness: 0.16,
      metalness: 0.45,
      transparent: true,
      opacity: 0.88,
      castShadow: true,
    },
  ];
  const mergedCrystal = mergePartSpecs(crystalParts)[0];

  cachedTrapGeos = {
    socketRing: new THREE.RingGeometry(0.74, 0.92, 6),
    socketRingInner: new THREE.RingGeometry(0.46, 0.56, 6),
    monolithColumn: new THREE.CylinderGeometry(0.61, 0.78, 2.1, 6),
    monolithCrown: new THREE.OctahedronGeometry(0.28, 0),
    lavaCraterMeshes,
    lavaCore: new THREE.CircleGeometry(1.04, 24),
    lavaWarnRing: new THREE.RingGeometry(0.88, 1.07, 24),
    lavaPlumeOuter: mergedLavaOuter.geometry,
    lavaPlumeOuterMat,
    lavaPlumeInner: mergedLavaInner.geometry,
    lavaPlumeInnerMat,
    spikeBaseMeshes,
    spikeWarnRing: new THREE.RingGeometry(0.95, 1.09, 8),
    spikeCluster: mergedSpikes.geometry,
    spikeMat: mergedSpikes.material,
    waterRimMeshes,
    waterDisc: new THREE.CircleGeometry(1.56, 28),
    waterOverlayDisc: new THREE.CircleGeometry(1.5, 28),
    crystalBaseMeshes,
    crystalCluster: mergedCrystal.geometry,
  };

  return cachedTrapGeos;
}

/**
 * Centrally cached & merged 3D prototypes for ALL 15 bespoke unit-specific projectiles!
 * Zero geometry or material allocations during combat!
 */
export function getProjectilePrototype(visualKind: ProjectileVisualKind): MergedMeshEntry[] {
  const existing = cachedProjectiles.get(visualKind);
  if (existing) return existing;

  let parts: PartSpec[];

  switch (visualKind) {
    case 'arrow':
      parts = [
        {
          geometry: new THREE.CylinderGeometry(0.024, 0.022, 0.92, 8),
          disposeSource: true,
          rotation: [Math.PI / 2, 0, 0],
          scale: 1.15,
          color: '#b47b44',
          roughness: 0.65,
        },
        ...[0, (Math.PI * 2) / 3, (Math.PI * 4) / 3].map(
          (rot, idx): PartSpec => ({
            geometry: new THREE.BoxGeometry(0.008, 0.14, 0.22),
            disposeSource: true,
            position: [0, 0, -0.44],
            rotation: [0, 0, rot],
            scale: 1.15,
            color: idx === 0 ? '#84cc16' : '#f8fafc',
            roughness: 0.65,
          })
        ),
        {
          geometry: new THREE.ConeGeometry(0.068, 0.22, 4),
          disposeSource: true,
          position: [0, 0, 0.57],
          rotation: [Math.PI / 2, 0, 0],
          scale: 1.15,
          color: '#f8fafc',
          emissive: '#fef08a',
          emissiveIntensity: 1.1,
          metalness: 0.92,
          roughness: 0.14,
        },
        {
          geometry: new THREE.ConeGeometry(0.055, 0.36, 8),
          disposeSource: true,
          position: [0, 0, -0.66],
          rotation: [-Math.PI / 2, 0, 0],
          scale: 1.15,
          color: '#fef08a',
          emissive: '#fef08a',
          emissiveIntensity: 1.4,
          transparent: true,
          opacity: 0.36,
        },
      ];
      break;

    case 'magic_spear':
      parts = [
        {
          geometry: new THREE.CylinderGeometry(0.028, 0.024, 1.15, 8),
          disposeSource: true,
          rotation: [Math.PI / 2, 0, 0],
          scale: 1.15,
          color: '#e6b84c',
          metalness: 0.88,
          roughness: 0.2,
        },
        {
          geometry: getSpearHeadGeo(),
          position: [0, 0, 0.6],
          rotation: [Math.PI / 2, 0, 0],
          scale: 1.15,
          color: '#fef9c3',
          emissive: '#facc15',
          emissiveIntensity: 2.5,
          metalness: 0.75,
          roughness: 0.14,
          toneMapped: false,
        },
        {
          geometry: new THREE.BoxGeometry(0.24, 0.03, 0.06),
          disposeSource: true,
          position: [0, 0, 0.55],
          scale: 1.15,
          color: '#fef08a',
          emissive: '#facc15',
          emissiveIntensity: 2.5,
          metalness: 0.75,
          roughness: 0.14,
          toneMapped: false,
        },
        {
          geometry: new THREE.ConeGeometry(0.11, 0.72, 10),
          disposeSource: true,
          position: [0, 0, -0.52],
          rotation: [-Math.PI / 2, 0, 0],
          scale: 1.15,
          color: '#fde047',
          emissive: '#fde047',
          emissiveIntensity: 1.4,
          transparent: true,
          opacity: 0.35,
        },
      ];
      break;

    case 'boulder_light':
      parts = [
        {
          geometry: getSculptedRockGeo(31, 0.34, 2),
          color: '#b8aa92',
          bumpKind: 'rock',
          bumpScale: 0.045,
          roughness: 0.92,
          emissive: '#d97706',
          emissiveIntensity: 0.3,
        },
      ];
      break;

    case 'boulder_dark':
      parts = [
        {
          geometry: getSculptedRockGeo(53, 0.36, 2),
          color: '#44403c',
          bumpKind: 'rock',
          bumpScale: 0.05,
          roughness: 0.96,
          emissive: '#7f1d1d',
          emissiveIntensity: 0.25,
        },
      ];
      break;

    case 'fireball':
      parts = [
        {
          geometry: new THREE.SphereGeometry(0.24, 14, 12),
          disposeSource: true,
          color: '#fef9c3',
          emissive: '#facc15',
          emissiveIntensity: 3.2,
          toneMapped: false,
        },
        {
          geometry: new THREE.DodecahedronGeometry(0.34, 1),
          disposeSource: true,
          color: '#ff6b1a',
          emissive: '#ff4500',
          emissiveIntensity: 2.2,
          transparent: true,
          opacity: 0.72,
          toneMapped: false,
        },
        {
          geometry: new THREE.ConeGeometry(0.28, 0.85, 10),
          disposeSource: true,
          position: [0, 0, -0.45],
          rotation: [-Math.PI / 2, 0, 0],
          color: '#ff5500',
          emissive: '#ff4500',
          emissiveIntensity: 2.2,
          transparent: true,
          opacity: 0.72,
          toneMapped: false,
        },
      ];
      break;

    case 'lightning_bolt':
      parts = [
        {
          geometry: getLightningBoltGeo('proj_bolt_a', 1.15),
          color: '#ffffff',
          emissive: '#d8b4fe',
          emissiveIntensity: 3.4,
          toneMapped: false,
        },
        {
          geometry: getLightningBoltGeo('proj_bolt_b', 0.85),
          rotation: [0, 0, Math.PI / 2],
          scale: 0.75,
          color: '#e879f9',
          emissive: '#d8b4fe',
          emissiveIntensity: 3.4,
          toneMapped: false,
        },
        {
          geometry: new THREE.SphereGeometry(0.3, 10, 10),
          disposeSource: true,
          color: '#a855f7',
          emissive: '#a855f7',
          emissiveIntensity: 1.5,
          transparent: true,
          opacity: 0.28,
        },
      ];
      break;

    case 'whirlwind': {
      const miniFunnel = getLatheGeo('proj_whirlwind', [
        [0.04, -0.35],
        [0.14, -0.1],
        [0.24, 0.18],
        [0.32, 0.42],
      ]);
      parts = [
        {
          geometry: miniFunnel,
          color: '#e0f2fe',
          emissive: '#38bdf8',
          emissiveIntensity: 1.6,
          transparent: true,
          opacity: 0.75,
          side: THREE.DoubleSide,
          toneMapped: false,
        },
        {
          geometry: new THREE.TorusGeometry(0.28, 0.032, 8, 20),
          disposeSource: true,
          position: [0, 0.05, 0],
          rotation: [Math.PI / 2.2, 0, 0],
          color: '#bae6fd',
          emissive: '#38bdf8',
          emissiveIntensity: 1.6,
          transparent: true,
          opacity: 0.75,
          side: THREE.DoubleSide,
          toneMapped: false,
        },
        {
          geometry: new THREE.TorusGeometry(0.36, 0.025, 8, 20),
          disposeSource: true,
          position: [0, 0.28, 0],
          rotation: [Math.PI / 1.9, 0.3, 0],
          color: '#67e8f9',
          emissive: '#38bdf8',
          emissiveIntensity: 1.6,
          transparent: true,
          opacity: 0.75,
          side: THREE.DoubleSide,
          toneMapped: false,
        },
      ];
      break;
    }

    case 'energy_bolt':
      parts = [
        {
          geometry: new THREE.OctahedronGeometry(0.16, 1),
          disposeSource: true,
          rotation: [Math.PI / 2, 0, 0],
          color: '#ffffff',
          emissive: '#7dd3fc',
          emissiveIntensity: 3.0,
          toneMapped: false,
        },
        {
          geometry: new THREE.ConeGeometry(0.13, 0.78, 6),
          disposeSource: true,
          position: [0, 0, 0.12],
          rotation: [Math.PI / 2, 0, 0],
          color: '#e0f2fe',
          emissive: '#7dd3fc',
          emissiveIntensity: 3.0,
          toneMapped: false,
        },
        {
          geometry: new THREE.ConeGeometry(0.14, 0.75, 6),
          disposeSource: true,
          position: [0, 0, -0.25],
          rotation: [-Math.PI / 2, 0, 0],
          color: '#93c5fd',
          emissive: '#38bdf8',
          emissiveIntensity: 1.8,
          transparent: true,
          opacity: 0.45,
        },
      ];
      break;

    case 'fiery_breath':
      parts = [
        {
          geometry: new THREE.SphereGeometry(0.32, 12, 10),
          disposeSource: true,
          position: [0, 0, 0.16],
          color: '#fef08a',
          emissive: '#ff4500',
          emissiveIntensity: 3.0,
          toneMapped: false,
        },
        {
          geometry: new THREE.ConeGeometry(0.42, 1.25, 12),
          disposeSource: true,
          position: [0, 0, -0.35],
          rotation: [-Math.PI / 2, 0, 0],
          color: '#ef4444',
          emissive: '#dc2626',
          emissiveIntensity: 2.3,
          transparent: true,
          opacity: 0.75,
          toneMapped: false,
        },
        {
          geometry: new THREE.SphereGeometry(0.14, 8, 8),
          disposeSource: true,
          position: [0.16, 0.08, -0.55],
          color: '#fb923c',
          emissive: '#dc2626',
          emissiveIntensity: 2.3,
          transparent: true,
          opacity: 0.75,
          toneMapped: false,
        },
        {
          geometry: new THREE.SphereGeometry(0.12, 8, 8),
          disposeSource: true,
          position: [-0.14, -0.06, -0.7],
          color: '#facc15',
          emissive: '#dc2626',
          emissiveIntensity: 2.3,
          transparent: true,
          opacity: 0.75,
          toneMapped: false,
        },
      ];
      break;

    case 'eye_beam':
      parts = [-0.14, 0.14].flatMap((offsetX): PartSpec[] => [
        {
          geometry: new THREE.CapsuleGeometry(0.048, 0.85, 6, 8),
          disposeSource: true,
          position: [offsetX, 0, 0],
          rotation: [Math.PI / 2, 0, 0],
          color: '#dcfce7',
          emissive: '#22c55e',
          emissiveIntensity: 3.6,
          toneMapped: false,
        },
        {
          geometry: new THREE.CapsuleGeometry(0.1, 0.92, 6, 8),
          disposeSource: true,
          position: [offsetX, 0, 0],
          rotation: [Math.PI / 2, 0, 0],
          color: '#4ade80',
          emissive: '#22c55e',
          emissiveIntensity: 1.6,
          transparent: true,
          opacity: 0.32,
        },
      ]);
      break;

    case 'tail_quills':
      parts = [
        [-0.16, -0.1, 0.14],
        [0, 0.06, 0],
        [0.16, -0.1, -0.14],
      ].flatMap(([qx, qz, rotY]): PartSpec[] => [
        {
          geometry: new THREE.ConeGeometry(0.045, 0.62, 6),
          disposeSource: true,
          position: [qx, 0, qz],
          rotation: [Math.PI / 2, rotY, 0],
          color: '#431407',
          emissive: '#ea580c',
          emissiveIntensity: 1.2,
          roughness: 0.4,
        },
        {
          geometry: new THREE.ConeGeometry(0.032, 0.18, 6),
          disposeSource: true,
          position: [qx, 0, qz + 0.24],
          rotation: [Math.PI / 2, rotY, 0],
          color: '#fef08a',
          emissive: '#fb923c',
          emissiveIntensity: 2.6,
          toneMapped: false,
        },
      ]);
      break;

    case 'elem_air':
      parts = [
        {
          geometry: new THREE.TorusGeometry(0.3, 0.055, 8, 20, Math.PI * 1.35),
          disposeSource: true,
          rotation: [Math.PI / 2, 0, 0],
          color: '#ffffff',
          emissive: '#38bdf8',
          emissiveIntensity: 2.6,
          toneMapped: false,
        },
        {
          geometry: new THREE.TorusGeometry(0.2, 0.035, 6, 16, Math.PI),
          disposeSource: true,
          rotation: [Math.PI / 2, 0, Math.PI],
          color: '#bae6fd',
          emissive: '#38bdf8',
          emissiveIntensity: 2.6,
          toneMapped: false,
        },
      ];
      break;

    case 'elem_water':
      parts = [
        {
          geometry: new THREE.ConeGeometry(0.14, 0.95, 6),
          disposeSource: true,
          rotation: [Math.PI / 2, 0, 0],
          color: '#e0f2fe',
          emissive: '#0ea5e9',
          emissiveIntensity: 2.2,
          roughness: 0.08,
          metalness: 0.35,
          toneMapped: false,
        },
        {
          geometry: new THREE.TorusGeometry(0.22, 0.035, 8, 18),
          disposeSource: true,
          position: [0, 0, -0.22],
          color: '#38bdf8',
          emissive: '#0ea5e9',
          emissiveIntensity: 1.8,
          transparent: true,
          opacity: 0.65,
        },
      ];
      break;

    case 'elem_earth':
      parts = [
        {
          geometry: getSculptedRockGeo(79, 0.35, 2),
          color: '#6b4f35',
          bumpKind: 'rock',
          bumpScale: 0.05,
          roughness: 0.94,
          emissive: '#d97706',
          emissiveIntensity: 0.55,
        },
      ];
      break;

    case 'elem_fire':
    default:
      parts = [
        {
          geometry: new THREE.OctahedronGeometry(0.26, 1),
          disposeSource: true,
          color: '#fef9c3',
          emissive: '#ff5500',
          emissiveIntensity: 3.2,
          toneMapped: false,
        },
        {
          geometry: new THREE.ConeGeometry(0.26, 0.88, 9),
          disposeSource: true,
          position: [0, 0, -0.42],
          rotation: [-Math.PI / 2, 0, 0],
          color: '#fb923c',
          emissive: '#ff5500',
          emissiveIntensity: 2.0,
          transparent: true,
          opacity: 0.62,
          toneMapped: false,
        },
      ];
      break;
  }

  const meshes = mergePartSpecs(parts);
  cachedProjectiles.set(visualKind, meshes);
  return meshes;
}

export function disposeArenaCache(): void {
  cachedBoardFrame = null;
  cachedArenaBiomes.clear();
  cachedProjectiles.clear();
  if (cachedTrapGeos) {
    cachedTrapGeos.socketRing.dispose();
    cachedTrapGeos.socketRingInner.dispose();
    cachedTrapGeos.monolithColumn.dispose();
    cachedTrapGeos.monolithCrown.dispose();
    cachedTrapGeos.lavaCore.dispose();
    cachedTrapGeos.lavaWarnRing.dispose();
    cachedTrapGeos.lavaPlumeOuterMat.dispose();
    cachedTrapGeos.lavaPlumeInnerMat.dispose();
    cachedTrapGeos.spikeWarnRing.dispose();
    cachedTrapGeos.waterDisc.dispose();
    cachedTrapGeos.waterOverlayDisc.dispose();
    cachedTrapGeos = null;
  }
}
