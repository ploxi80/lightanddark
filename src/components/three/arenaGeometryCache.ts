import * as THREE from 'three';
import { ARENA_HALF_SIZE, ProjectileVisualKind } from '../../game/combatSim';
import { MergedMeshEntry, mergePartSpecs, PartSpec } from './pieceGeometryCache';
import {
  getLatheGeo,
  getLightningBoltGeo,
  getSculptedRockGeo,
  getSpearHeadGeo,
} from './models/geometryUtils';

export type ArenaBiome = 'light' | 'mid' | 'dark';

let cachedBoardFrame: MergedMeshEntry[] | null = null;
const cachedArenaBiomes = new Map<ArenaBiome, MergedMeshEntry[]>();
const cachedProjectiles = new Map<ProjectileVisualKind, MergedMeshEntry[]>();

export interface TrapSharedGeos {
  biome: ArenaBiome;
  socketRing: THREE.RingGeometry;
  socketRingInner: THREE.RingGeometry;
  monolithColumn: THREE.BufferGeometry;
  monolithRuneStrips: THREE.BufferGeometry;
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

const cachedTrapGeos = new Map<ArenaBiome, TrapSharedGeos>();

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

  const bannerColor =
    biome === 'light' ? '#f5ecd4' : biome === 'mid' ? '#2c4d4a' : '#7f1d1d';
  const bannerMat = {
    color: bannerColor,
    roughness: 0.78,
    metalness: 0.06,
    castShadow: true,
    receiveShadow: true,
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

  // --- 5. Grand Monumental North Archway Portal (vaulted arch voussoirs, rune inlays & heraldic shields) ---
  const gateHalfX = 2.05;
  parts.push(
    // Twin North Gate Stepped Obelisk Piers
    {
      geometry: new THREE.BoxGeometry(1.24, 0.5, 1.42),
      disposeSource: true,
      position: [-gateHalfX, 0.25, -wallPos],
      ...accentMat,
    },
    {
      geometry: new THREE.BoxGeometry(1.24, 0.5, 1.42),
      disposeSource: true,
      position: [gateHalfX, 0.25, -wallPos],
      ...accentMat,
    },
    {
      geometry: new THREE.BoxGeometry(0.94, 3.85, 1.08),
      disposeSource: true,
      position: [-gateHalfX, 2.25, -wallPos],
      ...stoneMat,
    },
    {
      geometry: new THREE.BoxGeometry(0.94, 3.85, 1.08),
      disposeSource: true,
      position: [gateHalfX, 2.25, -wallPos],
      ...stoneMat,
    },
    // Vertical glowing rune channels on the inner faces of both North Gate piers
    {
      geometry: new THREE.BoxGeometry(0.11, 2.8, 0.1),
      disposeSource: true,
      position: [-gateHalfX + 0.48, 2.15, -(wallPos - 0.54)],
      ...glowMat,
    },
    {
      geometry: new THREE.BoxGeometry(0.11, 2.8, 0.1),
      disposeSource: true,
      position: [gateHalfX - 0.48, 2.15, -(wallPos - 0.54)],
      ...glowMat,
    },
    // Flanking metallic heraldic shields mounted on the North Gate piers
    {
      geometry: new THREE.CylinderGeometry(0.36, 0.36, 0.08, 6),
      disposeSource: true,
      position: [-gateHalfX, 2.35, -(wallPos - 0.58)],
      rotation: [Math.PI / 2, 0, 0],
      ...metalMat,
    },
    {
      geometry: new THREE.CylinderGeometry(0.36, 0.36, 0.08, 6),
      disposeSource: true,
      position: [gateHalfX, 2.35, -(wallPos - 0.58)],
      rotation: [Math.PI / 2, 0, 0],
      ...metalMat,
    },
    {
      geometry: new THREE.OctahedronGeometry(0.14, 0),
      disposeSource: true,
      position: [-gateHalfX, 2.35, -(wallPos - 0.65)],
      ...glowMat,
    },
    {
      geometry: new THREE.OctahedronGeometry(0.14, 0),
      disposeSource: true,
      position: [gateHalfX, 2.35, -(wallPos - 0.65)],
      ...glowMat,
    },
    // Vaulted Arch Voussoirs curving smoothly above the gateway
    ...[-1.35, -0.7, 0, 0.7, 1.35].map((vx, vi): PartSpec => {
      const archLift = (1 - Math.abs(vx) / 1.85) * 0.42;
      const tilt = -vx * 0.22;
      return {
        geometry: new THREE.BoxGeometry(0.76, 0.52, 1.12),
        disposeSource: true,
        position: [vx, 3.92 + archLift, -wallPos],
        rotation: [0, 0, tilt],
        ...(vi === 2 ? accentMat : stoneMat),
      };
    }),
    // Stepped Gate Lintel & Ornate Gable Crown
    {
      geometry: new THREE.BoxGeometry(gateHalfX * 2 + 1.5, 0.46, 1.2),
      disposeSource: true,
      position: [0, 4.54, -wallPos],
      ...stoneMat,
    },
    {
      geometry: new THREE.BoxGeometry(gateHalfX * 2 + 1.82, 0.16, 1.36),
      disposeSource: true,
      position: [0, 4.86, -wallPos],
      ...metalMat,
    },
    {
      geometry: new THREE.BoxGeometry(2.7, 0.48, 0.94),
      disposeSource: true,
      position: [0, 5.18, -wallPos],
      ...accentMat,
    },
    // Biome Crown Finials atop the North Archway
    ...(biome === 'dark'
      ? [
          {
            geometry: new THREE.ConeGeometry(0.24, 1.15, 5),
            disposeSource: true,
            position: [-0.85, 5.82, -wallPos] as [number, number, number],
            rotation: [0, 0, 0.22] as [number, number, number],
            ...accentMat,
          },
          {
            geometry: new THREE.ConeGeometry(0.24, 1.15, 5),
            disposeSource: true,
            position: [0.85, 5.82, -wallPos] as [number, number, number],
            rotation: [0, 0, -0.22] as [number, number, number],
            ...accentMat,
          },
        ]
      : biome === 'light'
      ? [
          {
            geometry: new THREE.ConeGeometry(0.32, 1.08, 6),
            disposeSource: true,
            position: [0, 5.9, -wallPos] as [number, number, number],
            ...metalMat,
          },
        ]
      : [
          {
            geometry: new THREE.BoxGeometry(0.55, 0.45, 0.65),
            disposeSource: true,
            position: [-0.92, 5.62, -wallPos] as [number, number, number],
            ...stoneMat,
          },
          {
            geometry: new THREE.BoxGeometry(0.55, 0.45, 0.65),
            disposeSource: true,
            position: [0, 5.68, -wallPos] as [number, number, number],
            ...stoneMat,
          },
          {
            geometry: new THREE.BoxGeometry(0.55, 0.45, 0.65),
            disposeSource: true,
            position: [0.92, 5.62, -wallPos] as [number, number, number],
            ...stoneMat,
          },
        ]),
    // Glowing Keystone Emblem in the center of the North Arch
    {
      geometry: new THREE.OctahedronGeometry(0.42, 0),
      disposeSource: true,
      position: [0, 4.46, -(wallPos - 0.64)],
      ...glowMat,
    },
    // Twin glowing gate sconces
    {
      geometry: new THREE.CylinderGeometry(0.3, 0.14, 0.3, 8),
      disposeSource: true,
      position: [-gateHalfX, 5.06, -wallPos],
      ...metalMat,
    },
    {
      geometry: new THREE.CylinderGeometry(0.3, 0.14, 0.3, 8),
      disposeSource: true,
      position: [gateHalfX, 5.06, -wallPos],
      ...metalMat,
    },
    {
      geometry: new THREE.OctahedronGeometry(0.25, 0),
      disposeSource: true,
      position: [-gateHalfX, 5.38, -wallPos],
      ...glowMat,
    },
    {
      geometry: new THREE.OctahedronGeometry(0.25, 0),
      disposeSource: true,
      position: [gateHalfX, 5.38, -wallPos],
      ...glowMat,
    }
  );

  // --- 5.5. Inlaid Floor Battle Dais, Compass Spikes & Perimeter Floor Trim (all <= 0.025 Y!) ---
  parts.push(
    {
      geometry: new THREE.TorusGeometry(2.38, 0.036, 6, 36),
      disposeSource: true,
      position: [0, 0.009, 0],
      rotation: [Math.PI / 2, 0, 0],
      ...metalMat,
    },
    {
      geometry: new THREE.TorusGeometry(1.76, 0.024, 6, 32),
      disposeSource: true,
      position: [0, 0.009, 0],
      rotation: [Math.PI / 2, 0, 0],
      ...metalMat,
    },
    // 4 Cardinal compass floor inlays radiating from center medallion
    {
      geometry: new THREE.BoxGeometry(0.14, 0.012, 1.02),
      disposeSource: true,
      position: [0, 0.008, -2.86],
      ...metalMat,
    },
    {
      geometry: new THREE.BoxGeometry(0.14, 0.012, 1.02),
      disposeSource: true,
      position: [0, 0.008, 2.86],
      ...metalMat,
    },
    {
      geometry: new THREE.BoxGeometry(1.02, 0.012, 0.14),
      disposeSource: true,
      position: [-2.86, 0.008, 0],
      ...metalMat,
    },
    {
      geometry: new THREE.BoxGeometry(1.02, 0.012, 0.14),
      disposeSource: true,
      position: [2.86, 0.008, 0],
      ...metalMat,
    }
  );

  // Recessed metallic floor border frame & 4 corner diamond floor medallions
  const floorTrimPos = ARENA_HALF_SIZE - 0.52;
  const floorTrimSpan = floorTrimPos * 2;
  parts.push(
    {
      geometry: new THREE.BoxGeometry(floorTrimSpan, 0.012, 0.08),
      disposeSource: true,
      position: [0, 0.008, -floorTrimPos],
      ...metalMat,
    },
    {
      geometry: new THREE.BoxGeometry(floorTrimSpan, 0.012, 0.08),
      disposeSource: true,
      position: [0, 0.008, floorTrimPos],
      ...metalMat,
    },
    {
      geometry: new THREE.BoxGeometry(0.08, 0.012, floorTrimSpan),
      disposeSource: true,
      position: [-floorTrimPos, 0.008, 0],
      ...metalMat,
    },
    {
      geometry: new THREE.BoxGeometry(0.08, 0.012, floorTrimSpan),
      disposeSource: true,
      position: [floorTrimPos, 0.008, 0],
      ...metalMat,
    },
    ...[
      [-floorTrimPos, -floorTrimPos],
      [floorTrimPos, -floorTrimPos],
      [-floorTrimPos, floorTrimPos],
      [floorTrimPos, floorTrimPos],
    ].map(
      ([fx, fz]): PartSpec => ({
        geometry: new THREE.BoxGeometry(0.42, 0.014, 0.42),
        disposeSource: true,
        position: [fx, 0.009, fz],
        rotation: [0, Math.PI / 4, 0],
        ...metalMat,
      })
    )
  );

  // --- 5.6. Heraldic Wall Banners & Inner Buttress Torch Sconces ---
  const northBanners = [-5.15, 5.15];
  for (const bx of northBanners) {
    const bz = -(wallPos - 0.46);
    parts.push(
      {
        geometry: new THREE.CylinderGeometry(0.032, 0.032, 0.74, 6),
        disposeSource: true,
        position: [bx, 1.46, bz],
        rotation: [0, 0, Math.PI / 2],
        ...metalMat,
      },
      {
        geometry: new THREE.BoxGeometry(0.58, 0.86, 0.045),
        disposeSource: true,
        position: [bx, 1.0, bz],
        ...bannerMat,
      },
      {
        geometry: new THREE.ConeGeometry(0.29, 0.28, 4),
        disposeSource: true,
        position: [bx, 0.43, bz],
        rotation: [Math.PI, Math.PI / 4, 0],
        ...metalMat,
      }
    );
  }
  const sideBannerZ = [-5.15, -1.75, 1.75, 5.15];
  for (const bz of sideBannerZ) {
    for (const sideSign of [-1, 1]) {
      const bx = sideSign * (wallPos - 0.46);
      parts.push(
        {
          geometry: new THREE.CylinderGeometry(0.03, 0.03, 0.68, 6),
          disposeSource: true,
          position: [bx, 1.34, bz],
          rotation: [Math.PI / 2, 0, 0],
          ...metalMat,
        },
        {
          geometry: new THREE.BoxGeometry(0.045, 0.78, 0.54),
          disposeSource: true,
          position: [bx, 0.92, bz],
          ...bannerMat,
        },
        {
          geometry: new THREE.ConeGeometry(0.26, 0.24, 4),
          disposeSource: true,
          position: [bx, 0.41, bz],
          rotation: [Math.PI, Math.PI / 4, 0],
          ...metalMat,
        }
      );
    }
  }
  // Wall Torch Sconces mounted on inner buttress faces
  for (const offset of buttressOffsets) {
    // North wall buttress sconces
    parts.push(
      {
        geometry: new THREE.CylinderGeometry(0.11, 0.05, 0.22, 6),
        disposeSource: true,
        position: [offset, 1.28, -(wallPos - 0.68)],
        ...metalMat,
      },
      {
        geometry: new THREE.OctahedronGeometry(0.13, 0),
        disposeSource: true,
        position: [offset, 1.48, -(wallPos - 0.68)],
        ...glowMat,
      }
    );
    // West & East wall buttress sconces
    for (const s of [-1, 1]) {
      parts.push(
        {
          geometry: new THREE.CylinderGeometry(0.1, 0.05, 0.2, 6),
          disposeSource: true,
          position: [s * (wallPos - 0.68), 1.18, offset],
          ...metalMat,
        },
        {
          geometry: new THREE.OctahedronGeometry(0.12, 0),
          disposeSource: true,
          position: [s * (wallPos - 0.68), 1.36, offset],
          ...glowMat,
        }
      );
    }
  }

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
      // Brazier bowl + 4 metallic cage ribs cradling the glowing core
      {
        geometry: new THREE.CylinderGeometry(0.42, 0.2, 0.32, 8),
        disposeSource: true,
        position: [p.x, 0.44 + p.h + 0.38, p.z],
        ...metalMat,
      },
      ...[0, 1, 2, 3].map((rIdx): PartSpec => {
        const ra = (rIdx / 4) * Math.PI * 2 + Math.PI / 4;
        return {
          geometry: new THREE.BoxGeometry(0.055, 0.46, 0.055),
          disposeSource: true,
          position: [
            p.x + Math.cos(ra) * 0.34,
            0.44 + p.h + 0.66,
            p.z + Math.sin(ra) * 0.34,
          ],
          rotation: [Math.sin(ra) * 0.24, 0, -Math.cos(ra) * 0.24],
          ...metalMat,
        };
      }),
      // Glowing fire / crystal core inside brazier
      {
        geometry: new THREE.OctahedronGeometry(p.isCorner ? 0.34 : 0.26, 0),
        disposeSource: true,
        position: [p.x, 0.44 + p.h + 0.68, p.z],
        ...glowMat,
      }
    );
  }

  // --- 6.5. Atmospheric Outer Moat / Courtyard Diorama Scenery ---
  if (biome === 'light') {
    // Classical outer marble colonnade pillars, entablatures & twin golden North sun-obelisks
    const colonnadeZ = [-11.5, -5.0, 1.5, 8.0];
    for (const side of [-1, 1]) {
      const cx = side * 14.2;
      for (const cz of colonnadeZ) {
        parts.push(
          {
            geometry: new THREE.BoxGeometry(1.1, 0.42, 1.1),
            disposeSource: true,
            position: [cx, -0.17, cz],
            ...accentMat,
          },
          {
            geometry: new THREE.CylinderGeometry(0.32, 0.38, 4.2, 10),
            disposeSource: true,
            position: [cx, 2.1, cz],
            ...stoneMat,
          },
          {
            geometry: new THREE.BoxGeometry(0.95, 0.26, 0.95),
            disposeSource: true,
            position: [cx, 4.3, cz],
            ...metalMat,
          }
        );
      }
      // Continuous classical colonnade lintel tying the outer flank columns together
      parts.push({
        geometry: new THREE.BoxGeometry(0.86, 0.42, 20.6),
        disposeSource: true,
        position: [cx, 4.62, -1.75],
        ...stoneMat,
      });
    }
    // Twin golden Sun-Obelisks standing guard behind the North Archway
    for (const ox of [-5.6, 5.6]) {
      parts.push(
        {
          geometry: new THREE.BoxGeometry(1.3, 0.55, 1.3),
          disposeSource: true,
          position: [ox, -0.1, -14.0],
          ...accentMat,
        },
        {
          geometry: new THREE.CylinderGeometry(0.32, 0.52, 4.8, 4),
          disposeSource: true,
          position: [ox, 2.55, -14.0],
          rotation: [0, Math.PI / 4, 0],
          ...stoneMat,
        },
        {
          geometry: new THREE.ConeGeometry(0.34, 0.85, 4),
          disposeSource: true,
          position: [ox, 5.36, -14.0],
          rotation: [0, Math.PI / 4, 0],
          ...metalMat,
        },
        {
          geometry: new THREE.OctahedronGeometry(0.28, 0),
          disposeSource: true,
          position: [ox, 6.08, -14.0],
          ...glowMat,
        }
      );
    }
  } else if (biome === 'mid') {
    // North & South fortified stone bridge causeways over the moonlit moat + flanking rune menhirs
    for (const bz of [-13.6, 13.4]) {
      parts.push(
        {
          geometry: new THREE.BoxGeometry(4.2, 0.52, 5.6),
          disposeSource: true,
          position: [0, -0.12, bz],
          ...accentMat,
        },
        {
          geometry: new THREE.BoxGeometry(0.42, 0.82, 5.6),
          disposeSource: true,
          position: [-2.05, 0.35, bz],
          ...stoneMat,
        },
        {
          geometry: new THREE.BoxGeometry(0.42, 0.82, 5.6),
          disposeSource: true,
          position: [2.05, 0.35, bz],
          ...stoneMat,
        },
        {
          geometry: new THREE.OctahedronGeometry(0.2, 0),
          disposeSource: true,
          position: [-2.05, 1.02, bz + (bz < 0 ? -1.8 : 1.8)],
          ...glowMat,
        },
        {
          geometry: new THREE.OctahedronGeometry(0.2, 0),
          disposeSource: true,
          position: [2.05, 1.02, bz + (bz < 0 ? -1.8 : 1.8)],
          ...glowMat,
        }
      );
    }
    // Weathered standing rune-menhirs rising out of the dark outer water moat
    const menhirs: Array<[number, number, number, number]> = [
      [-13.8, -9.2, 3.6, 0.1],
      [-14.6, -2.5, 2.9, -0.08],
      [-13.5, 5.4, 3.2, 0.12],
      [13.8, -8.8, 3.5, -0.1],
      [14.5, -1.8, 2.8, 0.08],
      [13.6, 5.8, 3.1, -0.12],
      [-6.5, -14.2, 3.8, 0.06],
      [6.5, -14.2, 3.8, -0.06],
    ];
    for (const [mx, mz, mh, tilt] of menhirs) {
      parts.push(
        {
          geometry: new THREE.CylinderGeometry(0.32, 0.62, mh, 6),
          disposeSource: true,
          position: [mx, mh * 0.5 - 0.35, mz],
          rotation: [0, mx * 0.3, tilt],
          ...accentMat,
        },
        {
          geometry: new THREE.OctahedronGeometry(0.22, 0),
          disposeSource: true,
          position: [mx, mh - 0.15, mz],
          ...glowMat,
        }
      );
    }
  } else {
    // Dark Arena: 12 jagged obsidian crag spires erupting out of the glowing molten lava moat
    const crags: Array<[number, number, number, number]> = [
      [-13.6, -11.4, 4.6, 0.15],
      [-14.8, -5.2, 3.5, -0.12],
      [-13.8, 1.6, 4.1, 0.1],
      [-14.4, 8.4, 3.2, -0.14],
      [13.6, -11.4, 4.6, -0.15],
      [14.8, -5.2, 3.5, 0.12],
      [13.8, 1.6, 4.1, -0.1],
      [14.4, 8.4, 3.2, 0.14],
      [-7.8, -14.4, 5.2, 0.08],
      [-3.2, -15.4, 4.2, -0.1],
      [3.2, -15.4, 4.2, 0.1],
      [7.8, -14.4, 5.2, -0.08],
    ];
    crags.forEach(([cx, cz, ch, tilt], idx) => {
      parts.push(
        {
          geometry: new THREE.ConeGeometry(0.95 + (idx % 3) * 0.25, ch, 5),
          disposeSource: true,
          position: [cx, ch * 0.45 - 0.35, cz],
          rotation: [0.06, idx * 0.7, tilt],
          ...accentMat,
        },
        {
          geometry: new THREE.ConeGeometry(0.52, ch * 0.58, 5),
          disposeSource: true,
          position: [cx + (cx < 0 ? 0.65 : -0.65), ch * 0.25 - 0.35, cz + 0.5],
          rotation: [-0.1, idx * 1.1, -tilt * 1.2],
          ...stoneMat,
        }
      );
      if (idx % 2 === 0) {
        parts.push({
          geometry: new THREE.OctahedronGeometry(0.28, 0),
          disposeSource: true,
          position: [cx, ch * 0.92 - 0.2, cz],
          ...glowMat,
        });
      }
    });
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
 * Shared biome-matched geometries & materials for Phasing Rune-Obelisks, Lava Craters,
 * Forged Spike Plates, Mossy River-Stone Water Pools & Destructible Crystal Clusters.
 * All floor trap bases maintain a compact walkable profile (local max Y <= 0.095) so fighter
 * HP & cooldown rings remain 100% permanently visible above every trap!
 */
export function getTrapSharedResources(biome: ArenaBiome = 'dark'): TrapSharedGeos {
  const existing = cachedTrapGeos.get(biome);
  if (existing) return existing;

  // --- Biome Color Palettes (Light = Sun Temple Marble/Gold, Mid = Fortress Granite/Steel, Dark = Volcanic Obsidian) ---
  const lavaBaseColor =
    biome === 'light' ? '#a68754' : biome === 'mid' ? '#363d48' : '#1b100e';
  const lavaLipColor =
    biome === 'light' ? '#bfa372' : biome === 'mid' ? '#48515e' : '#281715';
  const basaltPalette =
    biome === 'light'
      ? ['#d6c7ae', '#c5b293', '#b8a07c', '#cfc0a4']
      : biome === 'mid'
      ? ['#58606c', '#49515c', '#68707d', '#3f4650']
      : ['#261816', '#33201c', '#1c1210', '#2d1c19'];
  const lavaCrackColor = biome === 'light' ? '#fde047' : '#ff9d2e';
  const lavaCrackEmissive = biome === 'light' ? '#f59e0b' : '#ff4500';

  const spikeOuterColor =
    biome === 'light' ? '#d8cfc0' : biome === 'mid' ? '#525d6b' : '#2a2236';
  const spikeInnerColor =
    biome === 'light' ? '#bfb49f' : biome === 'mid' ? '#3e4754' : '#1d1726';
  const spikeBarColor =
    biome === 'light' ? '#e5dfd0' : biome === 'mid' ? '#64748b' : '#3d324d';
  const spikeRivetColor =
    biome === 'light' ? '#e5b246' : biome === 'mid' ? '#c98c32' : '#c26d2d';
  const spikeBezelColor =
    biome === 'light' ? '#d49a2a' : biome === 'mid' ? '#b47828' : '#a85a24';
  const spikeHoleColor =
    biome === 'light' ? '#544230' : biome === 'mid' ? '#141b26' : '#090d14';

  const riverStonePalette =
    biome === 'light'
      ? ['#d9ceb8', '#c7baa0', '#e3dac8', '#bfb096']
      : biome === 'mid'
      ? ['#52606e', '#64748b', '#43505e', '#6b7a8a']
      : ['#322a3d', '#251e30', '#3d334a', '#2c2436'];
  const mossColors: [string, string] =
    biome === 'light'
      ? ['#3d9960', '#4ea86d']
      : biome === 'mid'
      ? ['#2f7a4a', '#3f8f54']
      : ['#1f5946', '#296d56'];
  const padColors: [string, string] =
    biome === 'light'
      ? ['#349658', '#2c824c']
      : biome === 'mid'
      ? ['#2e854b', '#256f40']
      : ['#21634c', '#1a4f3d'];
  const petalColor =
    biome === 'light' ? '#fffbeb' : biome === 'mid' ? '#fbcfe8' : '#e9d5ff';
  const stamenColor = biome === 'dark' ? '#d8b4fe' : '#fef08a';
  const stamenEmissive = biome === 'dark' ? '#a855f7' : '#facc15';

  const crystalPlinthColor =
    biome === 'light' ? '#d8cfc0' : biome === 'mid' ? '#334155' : '#1e1628';
  const crystalRockColors: [string, string] =
    biome === 'light'
      ? ['#c8baa0', '#dfd5c3']
      : biome === 'mid'
      ? ['#475569', '#64748b']
      : ['#2d213b', '#3d2e4f'];

  // --- 0. Carved Hexagonal Rune-Obelisk Monolith Geometry (tiered pedestal + tapered shaft + cornice cap) ---
  const monolithBodyParts: PartSpec[] = [
    {
      geometry: new THREE.CylinderGeometry(0.82, 0.88, 0.22, 6),
      disposeSource: true,
      position: [0, -0.94, 0],
      color: '#ffffff',
      roughness: 0.4,
      metalness: 0.35,
      castShadow: true,
      receiveShadow: true,
    },
    {
      geometry: new THREE.CylinderGeometry(0.56, 0.76, 1.72, 6),
      disposeSource: true,
      position: [0, 0.02, 0],
      color: '#ffffff',
      roughness: 0.4,
      metalness: 0.35,
      castShadow: true,
      receiveShadow: true,
    },
    {
      geometry: new THREE.CylinderGeometry(0.68, 0.56, 0.18, 6),
      disposeSource: true,
      position: [0, 0.94, 0],
      color: '#ffffff',
      roughness: 0.4,
      metalness: 0.35,
      castShadow: true,
      receiveShadow: true,
    },
  ];
  const mergedMonolithColumn = mergePartSpecs(monolithBodyParts)[0].geometry;

  // 3 Vertical recessed glowing rune inlay strips + top crown collar (1 draw call, shared crownMat)
  const monolithRuneParts: PartSpec[] = [
    ...[0, 1, 2].map((i): PartSpec => {
      const a = (i / 3) * Math.PI * 2 + Math.PI / 6;
      return {
        geometry: new THREE.BoxGeometry(0.085, 1.38, 0.06),
        disposeSource: true,
        position: [Math.cos(a) * 0.61, 0.02, Math.sin(a) * 0.61],
        rotation: [0, -a + Math.PI / 2, 0],
        color: '#ffffff',
        emissive: '#ffffff',
        emissiveIntensity: 1.5,
      };
    }),
    {
      geometry: new THREE.TorusGeometry(0.46, 0.045, 6, 6),
      disposeSource: true,
      position: [0, 1.02, 0],
      rotation: [Math.PI / 2, 0, 0],
      color: '#ffffff',
      emissive: '#ffffff',
      emissiveIntensity: 1.5,
    },
  ];
  const mergedMonolithRunes = mergePartSpecs(monolithRuneParts)[0].geometry;

  // --- 1. Sculpted Volcanic / Sun-Temple Lava Crater (compact <= 0.095 local Y!) ---
  const lavaCraterParts: PartSpec[] = [
    {
      geometry: new THREE.CylinderGeometry(1.18, 1.32, 0.042, 16),
      disposeSource: true,
      position: [0, 0.018, 0],
      color: lavaBaseColor,
      roughness: biome === 'light' ? 0.68 : 0.92,
      metalness: biome === 'light' ? 0.16 : 0.08,
      bumpKind: 'rock',
      bumpScale: 0.035,
      receiveShadow: true,
    },
    {
      geometry: new THREE.TorusGeometry(1.06, 0.044, 7, 20),
      disposeSource: true,
      position: [0, 0.038, 0],
      rotation: [Math.PI / 2, 0, 0],
      color: lavaLipColor,
      roughness: biome === 'light' ? 0.68 : 0.92,
      metalness: biome === 'light' ? 0.16 : 0.08,
      bumpKind: 'rock',
      bumpScale: 0.035,
      castShadow: true,
      receiveShadow: true,
    },
  ];
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + (i % 2 === 0 ? 0.08 : -0.06);
    const r = 1.07 + (i % 3) * 0.05;
    const size = 0.21 + (i % 3) * 0.035;
    lavaCraterParts.push({
      geometry: getSculptedRockGeo(311 + i * 13, size, 1),
      position: [Math.cos(a) * r, 0.026 + (i % 2) * 0.006, Math.sin(a) * r],
      rotation: [0, a + 0.5, 0],
      scale: [1.22, 0.2 + (i % 3) * 0.025, 0.96],
      color: basaltPalette[i % basaltPalette.length],
      roughness: biome === 'light' ? 0.68 : 0.92,
      metalness: biome === 'light' ? 0.16 : 0.08,
      bumpKind: 'rock',
      bumpScale: 0.035,
      castShadow: true,
      receiveShadow: true,
    });
  }
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.26;
    lavaCraterParts.push({
      geometry: new THREE.BoxGeometry(0.068, 0.022, 0.5),
      disposeSource: true,
      position: [Math.cos(a) * 1.03, 0.042, Math.sin(a) * 1.03],
      rotation: [0, -a + Math.PI / 2, 0],
      color: lavaCrackColor,
      emissive: lavaCrackEmissive,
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
      color: biome === 'light' ? '#fb923c' : '#ff5e00',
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

  // --- 2. Biome-Matched Forged Spike Plate (compact <= 0.072 local Y!) ---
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
    {
      geometry: new THREE.CylinderGeometry(1.07, 1.16, 0.044, 8),
      disposeSource: true,
      position: [0, 0.022, 0],
      rotation: [0, Math.PI / 8, 0],
      color: spikeOuterColor,
      metalness: biome === 'light' ? 0.62 : 0.84,
      roughness: 0.34,
      bumpKind: 'armor',
      bumpScale: 0.022,
      receiveShadow: true,
    },
    {
      geometry: new THREE.CylinderGeometry(0.92, 0.95, 0.016, 8),
      disposeSource: true,
      position: [0, 0.044, 0],
      rotation: [0, Math.PI / 8, 0],
      color: spikeInnerColor,
      metalness: biome === 'light' ? 0.62 : 0.84,
      roughness: 0.34,
      bumpKind: 'armor',
      bumpScale: 0.022,
      receiveShadow: true,
    },
    ...[0, Math.PI / 2, Math.PI / 4, -Math.PI / 4].map(
      (rotY, i): PartSpec => ({
        geometry: new THREE.BoxGeometry(i < 2 ? 1.82 : 1.72, 0.014, 0.052),
        disposeSource: true,
        position: [0, 0.051, 0],
        rotation: [0, rotY, 0],
        color: spikeBarColor,
        metalness: biome === 'light' ? 0.62 : 0.84,
        roughness: 0.34,
        bumpKind: 'armor',
        bumpScale: 0.022,
        receiveShadow: true,
      })
    ),
  ];

  // 8 Gold/Bronze rivets around octagonal rim
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    spikeBaseParts.push({
      geometry: new THREE.CylinderGeometry(0.048, 0.064, 0.026, 8),
      disposeSource: true,
      position: [Math.cos(a) * 0.98, 0.056, Math.sin(a) * 0.98],
      color: spikeRivetColor,
      metalness: 0.9,
      roughness: 0.24,
      castShadow: true,
      receiveShadow: true,
    });
  }

  // 9 Recessed spike ports with raised metallic bezels
  for (const [sx, sz, isCenter] of spikePositions) {
    const holeR = isCenter ? 0.135 : 0.105;
    spikeBaseParts.push(
      {
        geometry: new THREE.CylinderGeometry(holeR, holeR, 0.012, 8),
        disposeSource: true,
        position: [sx, 0.052, sz],
        color: spikeHoleColor,
        metalness: 0.16,
        roughness: 0.92,
      },
      {
        geometry: new THREE.TorusGeometry(holeR + 0.016, 0.016, 6, 10),
        disposeSource: true,
        position: [sx, 0.056, sz],
        rotation: [Math.PI / 2, 0, 0],
        color: spikeBezelColor,
        metalness: 0.9,
        roughness: 0.24,
        castShadow: true,
        receiveShadow: true,
      }
    );
  }
  const spikeBaseMeshes = mergePartSpecs(spikeBaseParts);

  // 9 Forged square-blade steel/gilded spikes merged into 1 draw call!
  const spikeCollarColor = biome === 'light' ? '#c99b42' : '#64748b';
  const spikeBladeColor = biome === 'light' ? '#f3ecd8' : '#cbd5e1';
  const spikeParts: PartSpec[] = [];
  for (const [sx, sz, isCenter] of spikePositions) {
    const h = isCenter ? 1.06 : 0.88;
    const baseR = isCenter ? 0.122 : 0.098;
    spikeParts.push(
      {
        geometry: new THREE.CylinderGeometry(baseR * 0.86, baseR * 1.04, 0.15, 6),
        disposeSource: true,
        position: [sx, -h * 0.42, sz],
        color: spikeCollarColor,
        metalness: 0.92,
        roughness: 0.18,
        castShadow: true,
      },
      {
        geometry: new THREE.ConeGeometry(baseR, h, 4),
        disposeSource: true,
        position: [sx, 0, sz],
        rotation: [0, Math.PI / 4, 0],
        color: spikeBladeColor,
        metalness: 0.92,
        roughness: 0.18,
        castShadow: true,
      },
      {
        geometry: new THREE.ConeGeometry(baseR * 0.48, h * 0.44, 4),
        disposeSource: true,
        position: [sx, h * 0.3, sz],
        rotation: [0, Math.PI / 4, 0],
        color: '#ffffff',
        metalness: 0.92,
        roughness: 0.18,
        castShadow: true,
      }
    );
  }
  const mergedSpikes = mergePartSpecs(spikeParts)[0];

  // --- 3. Biome-Matched River-Stone Water / Spring Basin (stones & pads <= 0.092 local Y!) ---
  const waterRimParts: PartSpec[] = [];
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + (i % 2 === 0 ? 0.07 : -0.05);
    const r = 1.46 + (i % 3) * 0.07;
    const stoneSize = 0.22 + (i % 3) * 0.035;
    waterRimParts.push({
      geometry: getSculptedRockGeo(521 + i * 17, stoneSize, 1),
      position: [Math.cos(a) * r, 0.024 + (i % 2) * 0.006, Math.sin(a) * r],
      rotation: [0, a + 0.4, 0],
      scale: [1.3, 0.19 + (i % 2) * 0.035, 0.96],
      color: riverStonePalette[i % riverStonePalette.length],
      roughness: biome === 'light' ? 0.62 : 0.86,
      metalness: 0.06,
      bumpKind: 'rock',
      bumpScale: 0.028,
      castShadow: true,
      receiveShadow: true,
    });

    if (i % 2 === 0) {
      waterRimParts.push({
        geometry: new THREE.SphereGeometry(0.13 + (i % 3) * 0.02, 7, 5),
        disposeSource: true,
        position: [Math.cos(a) * (r - 0.08), 0.062, Math.sin(a) * (r - 0.08)],
        scale: [1.22, 0.2, 0.98],
        color: i % 4 === 0 ? mossColors[0] : mossColors[1],
        roughness: 0.92,
        metalness: 0.02,
        receiveShadow: true,
      });
    }
  }

  // 3 Floating notched lily pads + delicate biome blossom
  const lilyPads: Array<{ x: number; z: number; r: number; rot: number; hasFlower: boolean }> = [
    { x: 0.78, z: -0.62, r: 0.25, rot: 0.7, hasFlower: true },
    { x: -0.92, z: 0.46, r: 0.22, rot: 2.5, hasFlower: false },
    { x: 0.32, z: 1.02, r: 0.19, rot: 4.1, hasFlower: false },
  ];
  for (const pad of lilyPads) {
    waterRimParts.push({
      geometry: new THREE.CylinderGeometry(pad.r, pad.r, 0.012, 12, 1, false, 0.28, Math.PI * 1.84),
      disposeSource: true,
      position: [pad.x, 0.036, pad.z],
      rotation: [0, pad.rot, 0],
      color: pad.hasFlower ? padColors[0] : padColors[1],
      roughness: 0.68,
      metalness: 0.04,
      receiveShadow: true,
    });
    if (pad.hasFlower) {
      for (let p = 0; p < 6; p++) {
        const pa = (p / 6) * Math.PI * 2;
        waterRimParts.push({
          geometry: new THREE.ConeGeometry(0.038, 0.095, 4),
          disposeSource: true,
          position: [pad.x + Math.cos(pa) * 0.042, 0.062, pad.z + Math.sin(pa) * 0.042],
          rotation: [Math.sin(pa) * 0.72, -pa, -Math.cos(pa) * 0.72],
          color: petalColor,
          roughness: 0.55,
          metalness: 0.02,
        });
      }
      waterRimParts.push({
        geometry: new THREE.SphereGeometry(0.032, 7, 6),
        disposeSource: true,
        position: [pad.x, 0.072, pad.z],
        color: stamenColor,
        emissive: stamenEmissive,
        emissiveIntensity: 1.3,
        toneMapped: false,
      });
    }
  }

  // 4 Slender marsh reed stalks & cattails on outer bank perimeter
  const reeds: Array<{ a: number; r: number; h: number; lean: number }> = [
    { a: -2.42, r: 1.54, h: 0.62, lean: 0.16 },
    { a: -2.26, r: 1.58, h: 0.5, lean: 0.22 },
    { a: 0.58, r: 1.56, h: 0.58, lean: 0.18 },
    { a: 0.74, r: 1.54, h: 0.46, lean: 0.14 },
  ];
  for (const reed of reeds) {
    const rx = Math.cos(reed.a) * reed.r;
    const rz = Math.sin(reed.a) * reed.r;
    waterRimParts.push(
      {
        geometry: new THREE.CylinderGeometry(0.015, 0.022, reed.h, 5),
        disposeSource: true,
        position: [rx, reed.h * 0.5, rz],
        rotation: [Math.sin(reed.a) * reed.lean, 0, -Math.cos(reed.a) * reed.lean],
        color: biome === 'dark' ? '#2c4f3d' : '#3f6e3a',
        roughness: 0.85,
        metalness: 0.02,
        castShadow: true,
      },
      {
        geometry: new THREE.CapsuleGeometry(0.03, 0.11, 4, 6),
        disposeSource: true,
        position: [
          rx + Math.cos(reed.a) * reed.lean * reed.h * 0.62,
          reed.h * 0.86,
          rz + Math.sin(reed.a) * reed.lean * reed.h * 0.62,
        ],
        rotation: [Math.sin(reed.a) * reed.lean, 0, -Math.cos(reed.a) * reed.lean],
        color: biome === 'light' ? '#7c5634' : '#5c3a21',
        roughness: 0.92,
        metalness: 0.02,
        castShadow: true,
      }
    );
  }
  const waterRimMeshes = mergePartSpecs(waterRimParts);

  // --- 4. Biome-Matched Destructible Crystal Pedestal & 5-Shard Faceted Cluster ---
  const crystalBaseParts: PartSpec[] = [
    {
      geometry: new THREE.CylinderGeometry(0.54, 0.66, 0.14, 7),
      disposeSource: true,
      position: [0, 0.07, 0],
      color: crystalPlinthColor,
      roughness: biome === 'light' ? 0.52 : 0.88,
      metalness: 0.15,
      bumpKind: 'rock',
      bumpScale: 0.028,
      castShadow: true,
      receiveShadow: true,
    },
    ...[0, 1, 2, 3, 4].map((i): PartSpec => {
      const a = (i / 5) * Math.PI * 2 + 0.3;
      return {
        geometry: getSculptedRockGeo(711 + i * 19, 0.18, 1),
        position: [Math.cos(a) * 0.44, 0.1, Math.sin(a) * 0.44],
        scale: [1.1, 0.68, 0.95],
        color: i % 2 === 0 ? crystalRockColors[0] : crystalRockColors[1],
        roughness: biome === 'light' ? 0.52 : 0.88,
        metalness: 0.15,
        bumpKind: 'rock',
        bumpScale: 0.028,
        castShadow: true,
        receiveShadow: true,
      };
    }),
    {
      geometry: new THREE.TorusGeometry(0.49, 0.028, 6, 14),
      disposeSource: true,
      position: [0, 0.14, 0],
      rotation: [Math.PI / 2, 0, 0],
      color: biome === 'light' ? '#bae6fd' : '#7dd3fc',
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

  const bundle: TrapSharedGeos = {
    biome,
    socketRing: new THREE.RingGeometry(0.74, 0.92, 6),
    socketRingInner: new THREE.RingGeometry(0.46, 0.56, 6),
    monolithColumn: mergedMonolithColumn,
    monolithRuneStrips: mergedMonolithRunes,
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

  cachedTrapGeos.set(biome, bundle);
  return bundle;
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
  cachedTrapGeos.forEach((trap) => {
    trap.socketRing.dispose();
    trap.socketRingInner.dispose();
    trap.monolithCrown.dispose();
    trap.lavaCore.dispose();
    trap.lavaWarnRing.dispose();
    trap.lavaPlumeOuterMat.dispose();
    trap.lavaPlumeInnerMat.dispose();
    trap.spikeWarnRing.dispose();
    trap.waterDisc.dispose();
    trap.waterOverlayDisc.dispose();
  });
  cachedTrapGeos.clear();
}
