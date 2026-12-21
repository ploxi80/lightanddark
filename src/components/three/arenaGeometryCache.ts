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

interface TrapSharedGeos {
  socketRing: THREE.RingGeometry;
  monolithColumn: THREE.CylinderGeometry;
  monolithCrown: THREE.OctahedronGeometry;
  lavaRim: THREE.RingGeometry;
  lavaCore: THREE.CircleGeometry;
  lavaPlume: THREE.ConeGeometry;
  spikeGrate: THREE.CircleGeometry;
  spikeCluster: THREE.BufferGeometry;
  spikeMat: THREE.MeshStandardMaterial;
  waterDisc: THREE.CircleGeometry;
  crystalCluster: THREE.BufferGeometry;
  lavaRimMat: THREE.MeshStandardMaterial;
  lavaPlumeMat: THREE.MeshStandardMaterial;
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
 * Shared geometries & materials for Phasing Barriers, Lava, Spikes, Water & Destructible Crystals.
 * Merges 5 spikes -> 1 geometry and 3 crystal shards -> 1 geometry!
 */
export function getTrapSharedResources(): TrapSharedGeos {
  if (cachedTrapGeos) return cachedTrapGeos;

  const spikeParts: PartSpec[] = [
    [0, 0],
    [-0.48, -0.42],
    [0.48, -0.42],
    [-0.48, 0.42],
    [0.48, 0.42],
  ].map(([sx, sz]) => ({
    geometry: new THREE.ConeGeometry(0.13, 0.92, 6),
    disposeSource: true,
    position: [sx, 0, sz],
    color: '#e2e8f0',
    metalness: 0.92,
    roughness: 0.18,
    castShadow: true,
  }));
  const mergedSpikes = mergePartSpecs(spikeParts)[0];

  const crystalParts: PartSpec[] = [
    {
      geometry: new THREE.OctahedronGeometry(0.7, 0),
      disposeSource: true,
      position: [0, 0.9, 0],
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
      geometry: new THREE.ConeGeometry(0.22, 0.85, 5),
      disposeSource: true,
      position: [0.35, 0.42, 0.2],
      rotation: [0.2, 0.4, -0.35],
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
      geometry: new THREE.ConeGeometry(0.18, 0.72, 5),
      disposeSource: true,
      position: [-0.32, 0.36, -0.22],
      rotation: [-0.25, -0.2, 0.4],
      color: '#bae6fd',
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
    socketRing: new THREE.RingGeometry(0.72, 0.9, 6),
    monolithColumn: new THREE.CylinderGeometry(0.61, 0.78, 2.1, 6),
    monolithCrown: new THREE.OctahedronGeometry(0.28, 0),
    lavaRim: new THREE.RingGeometry(0.9, 1.25, 18),
    lavaCore: new THREE.CircleGeometry(0.95, 18),
    lavaPlume: new THREE.ConeGeometry(0.78, 1.9, 9),
    spikeGrate: new THREE.CircleGeometry(1.15, 8),
    spikeCluster: mergedSpikes.geometry,
    spikeMat: mergedSpikes.material,
    waterDisc: new THREE.CircleGeometry(1.65, 24),
    crystalCluster: mergedCrystal.geometry,
    lavaRimMat: new THREE.MeshStandardMaterial({ color: '#1f1210', roughness: 0.9 }),
    lavaPlumeMat: new THREE.MeshStandardMaterial({
      color: '#fef08a',
      emissive: '#ff5500',
      emissiveIntensity: 2.8,
      transparent: true,
      opacity: 0.86,
      depthWrite: false,
      toneMapped: false,
    }),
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
    cachedTrapGeos.monolithColumn.dispose();
    cachedTrapGeos.monolithCrown.dispose();
    cachedTrapGeos.lavaRim.dispose();
    cachedTrapGeos.lavaCore.dispose();
    cachedTrapGeos.lavaPlume.dispose();
    cachedTrapGeos.spikeGrate.dispose();
    cachedTrapGeos.waterDisc.dispose();
    cachedTrapGeos.lavaRimMat.dispose();
    cachedTrapGeos.lavaPlumeMat.dispose();
    cachedTrapGeos = null;
  }
}
