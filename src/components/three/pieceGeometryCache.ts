import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Side, UnitTypeId } from '../../game/types';
import {
  getArmorMetalBumpTexture,
  getRockCragBumpTexture,
  getScaleBumpTexture,
} from './textures';
import { buildLightUnitSpec } from './models/lightUnitSpecs';
import { buildDarkUnitSpec } from './models/darkUnitSpecs';
import { buildElementalUnitSpec } from './models/elementalUnitSpecs';

export type BumpKind = 'none' | 'armor' | 'scale' | 'rock';

export interface PartSpec {
  geometry: THREE.BufferGeometry;
  /** True for freshly instantiated primitive geometries that should be disposed after baking. */
  disposeSource?: boolean;
  position?: [number, number, number];
  rotation?: [number, number, number];
  scale?: [number, number, number] | number;
  color: string;
  metalness?: number;
  roughness?: number;
  emissive?: string;
  emissiveIntensity?: number;
  transparent?: boolean;
  opacity?: number;
  side?: THREE.Side;
  bumpKind?: BumpKind;
  bumpScale?: number;
  toneMapped?: boolean;
  castShadow?: boolean;
  receiveShadow?: boolean;
}

export interface SubGroupSpec {
  pivot: [number, number, number];
  rotation?: [number, number, number];
  parts: PartSpec[];
}

export interface UnitBlueprint {
  floats: boolean;
  staticParts: PartSpec[];
  leftWing?: SubGroupSpec;
  rightWing?: SubGroupSpec;
  leftLeg?: SubGroupSpec;
  rightLeg?: SubGroupSpec;
  backLeftLeg?: SubGroupSpec;
  backRightLeg?: SubGroupSpec;
  weapon?: SubGroupSpec;
  rune?: SubGroupSpec;
  rune2?: SubGroupSpec;
  cape?: SubGroupSpec;
  spin?: SubGroupSpec;
  outerSpin?: SubGroupSpec;
}

export interface MergedMeshEntry {
  geometry: THREE.BufferGeometry;
  material: THREE.MeshStandardMaterial;
  castShadow: boolean;
  receiveShadow: boolean;
}

export interface PieceSubGroup {
  pivot: [number, number, number];
  rotation?: [number, number, number];
  meshes: MergedMeshEntry[];
}

export interface PiecePrototype {
  unitId: UnitTypeId;
  floats: boolean;
  staticMeshes: MergedMeshEntry[];
  leftWing?: PieceSubGroup;
  rightWing?: PieceSubGroup;
  leftLeg?: PieceSubGroup;
  rightLeg?: PieceSubGroup;
  backLeftLeg?: PieceSubGroup;
  backRightLeg?: PieceSubGroup;
  weapon?: PieceSubGroup;
  rune?: PieceSubGroup;
  rune2?: PieceSubGroup;
  cape?: PieceSubGroup;
  spin?: PieceSubGroup;
  outerSpin?: PieceSubGroup;
}

export interface PedestalPrototype {
  baseMeshes: MergedMeshEntry[];
  rimGeometry: THREE.BufferGeometry;
  rimMaterial: THREE.MeshStandardMaterial;
  selectedRimMaterial: THREE.MeshStandardMaterial;
}

const prototypeCache = new Map<string, PiecePrototype>();
const materialCache = new Map<string, THREE.MeshStandardMaterial>();
const pedestalCache = new Map<string, PedestalPrototype>();
const ownedGeometries: THREE.BufferGeometry[] = [];
const ownedMaterials: THREE.Material[] = [];

export const ARENA_PROJECTILE_AIM_WORLD_Y = 0.78;
export const ARENA_MELEE_AIM_WORLD_Y = 0.72;

let sharedHpRingGeo: THREE.RingGeometry | null = null;
let sharedArenaHpRingGeo: THREE.RingGeometry | null = null;
let sharedArenaHpTrackMat: THREE.MeshBasicMaterial | null = null;
let sharedArenaAimChevronGeo: THREE.BufferGeometry | null = null;
let sharedArenaAimChevronBorderGeo: THREE.BufferGeometry | null = null;
let sharedArenaAimChevronBorderMat: THREE.MeshBasicMaterial | null = null;
let sharedArenaAimChevronLightMat: THREE.MeshBasicMaterial | null = null;
let sharedArenaAimChevronDarkMat: THREE.MeshBasicMaterial | null = null;
let sharedArenaAimChevronElemMat: THREE.MeshBasicMaterial | null = null;
let sharedArenaAimTrailGeo: THREE.BufferGeometry | null = null;
let sharedArenaAimTrailBorderGeo: THREE.BufferGeometry | null = null;
let sharedArenaAimTrailBorderMat: THREE.ShaderMaterial | null = null;
let sharedArenaAimTrailLightMat: THREE.ShaderMaterial | null = null;
let sharedArenaAimTrailDarkMat: THREE.ShaderMaterial | null = null;
let sharedArenaAimTrailElemMat: THREE.ShaderMaterial | null = null;
let sharedCdRingGeo: THREE.RingGeometry | null = null;
let sharedSelectionRingGeo: THREE.RingGeometry | null = null;
let sharedInvulnSphereGeo: THREE.SphereGeometry | null = null;
let sharedInvulnMat: THREE.MeshStandardMaterial | null = null;
let sharedCageGeo: THREE.BufferGeometry | null = null;
let sharedCageMat: THREE.MeshStandardMaterial | null = null;
let sharedShadowPlaneGeo: THREE.PlaneGeometry | null = null;
let sharedShadowMat: THREE.MeshBasicMaterial | null = null;
let sharedShadowTex: THREE.CanvasTexture | null = null;

function isHeadlessEnv(): boolean {
  return typeof document === 'undefined';
}

function getBumpTexture(kind: BumpKind): THREE.CanvasTexture | null {
  if (kind === 'none' || isHeadlessEnv()) return null;
  if (kind === 'armor') return getArmorMetalBumpTexture();
  if (kind === 'scale') return getScaleBumpTexture();
  if (kind === 'rock') return getRockCragBumpTexture();
  return null;
}

/**
 * Safely clones, bakes local transform, converts to non-indexed, harmonizes attributes
 * (position, normal, uv, color), and prepares a BufferGeometry for mergeGeometries.
 */
function bakeAndNormalizePart(part: PartSpec): THREE.BufferGeometry {
  const cloned = part.geometry.clone();
  if (part.disposeSource) {
    part.geometry.dispose();
  }

  const pos = part.position ?? [0, 0, 0];
  const rot = part.rotation ?? [0, 0, 0];
  const sc =
    typeof part.scale === 'number'
      ? ([part.scale, part.scale, part.scale] as [number, number, number])
      : part.scale ?? [1, 1, 1];

  const matrix = new THREE.Matrix4().compose(
    new THREE.Vector3(pos[0], pos[1], pos[2]),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(rot[0], rot[1], rot[2], 'XYZ')),
    new THREE.Vector3(sc[0], sc[1], sc[2])
  );
  cloned.applyMatrix4(matrix);

  // Convert indexed -> non-indexed so mixed primitives NEVER fail mergeGeometries
  const geo = cloned.index ? cloned.toNonIndexed() : cloned;
  if (geo !== cloned) {
    cloned.dispose();
  }

  // Negative determinant scale (e.g. mirrored scale: [-1, 1, 1]) inverts triangle winding; flip back!
  if (sc[0] * sc[1] * sc[2] < 0) {
    const posA = geo.getAttribute('position');
    const uvA = geo.getAttribute('uv');
    for (let i = 0; i + 2 < posA.count; i += 3) {
      const x1 = posA.getX(i + 1), y1 = posA.getY(i + 1), z1 = posA.getZ(i + 1);
      posA.setXYZ(i + 1, posA.getX(i + 2), posA.getY(i + 2), posA.getZ(i + 2));
      posA.setXYZ(i + 2, x1, y1, z1);
      if (uvA) {
        const u1 = uvA.getX(i + 1), v1 = uvA.getY(i + 1);
        uvA.setXY(i + 1, uvA.getX(i + 2), uvA.getY(i + 2));
        uvA.setXY(i + 2, u1, v1);
      }
    }
    posA.needsUpdate = true;
    if (uvA) uvA.needsUpdate = true;
    geo.computeVertexNormals();
  } else if (!geo.getAttribute('normal')) {
    geo.computeVertexNormals();
  }

  const posAttr = geo.getAttribute('position');
  const vertCount = posAttr.count;

  // Ensure uv attribute exists (some geometries lack UVs)
  if (!geo.getAttribute('uv')) {
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(vertCount * 2), 2));
  }

  // Strip any extra attributes that could cause mergeGeometries mismatch
  for (const attrName of Object.keys(geo.attributes)) {
    if (attrName !== 'position' && attrName !== 'normal' && attrName !== 'uv') {
      geo.deleteAttribute(attrName);
    }
  }

  // Bake linear RGB vertex color matching Three.js standard color handling
  const col = new THREE.Color(part.color);
  const colors = new Float32Array(vertCount * 3);
  for (let i = 0; i < vertCount; i++) {
    colors[i * 3] = col.r;
    colors[i * 3 + 1] = col.g;
    colors[i * 3 + 2] = col.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  return geo;
}

function getBucketMaterial(part: PartSpec): THREE.MeshStandardMaterial {
  const metalness = Number((part.metalness ?? 0).toFixed(2));
  const roughness = Number((part.roughness ?? 0.55).toFixed(2));
  const emissive = part.emissive ?? '#000000';
  const emissiveIntensity = Number((part.emissiveIntensity ?? (part.emissive ? 1 : 0)).toFixed(2));
  const transparent = Boolean(part.transparent);
  const opacity = Number((part.opacity ?? 1).toFixed(2));
  const side = part.side ?? THREE.FrontSide;
  const bumpKind: BumpKind = part.bumpKind ?? 'none';
  const bumpScale = Number((part.bumpScale ?? (bumpKind === 'none' ? 0 : 0.02)).toFixed(3));
  const toneMapped = part.toneMapped ?? true;

  const key = [
    metalness,
    roughness,
    emissive,
    emissiveIntensity,
    transparent ? 1 : 0,
    opacity,
    side,
    bumpKind,
    bumpScale,
    toneMapped ? 1 : 0,
  ].join('|');

  const existing = materialCache.get(key);
  if (existing) return existing;

  const bumpMap = getBumpTexture(bumpKind);
  const matParams: THREE.MeshStandardMaterialParameters = {
    color: '#ffffff',
    vertexColors: true,
    metalness,
    roughness,
    emissive: new THREE.Color(emissive),
    emissiveIntensity,
    transparent,
    opacity,
    depthWrite: !transparent,
    side,
    toneMapped,
  };
  if (bumpMap) {
    matParams.bumpMap = bumpMap;
    matParams.bumpScale = bumpScale;
  }
  const mat = new THREE.MeshStandardMaterial(matParams);

  materialCache.set(key, mat);
  ownedMaterials.push(mat);
  return mat;
}

/**
 * Merges a list of PartSpecs into minimal draw-call buckets grouped by compatible PBR properties
 * and shadow flags. Safely falls back if mergeGeometries ever returns null.
 */
export function mergePartSpecs(parts: PartSpec[]): MergedMeshEntry[] {
  if (parts.length === 0) return [];

  interface Bucket {
    material: THREE.MeshStandardMaterial;
    castShadow: boolean;
    receiveShadow: boolean;
    geos: THREE.BufferGeometry[];
  }

  const buckets = new Map<string, Bucket>();

  for (const part of parts) {
    const mat = getBucketMaterial(part);
    const castShadow = Boolean(part.castShadow);
    const receiveShadow = Boolean(part.receiveShadow);
    const key = mat.uuid;
    const baked = bakeAndNormalizePart(part);

    let bucket = buckets.get(key);
    if (!bucket) {
      bucket = { material: mat, castShadow, receiveShadow, geos: [] };
      buckets.set(key, bucket);
    } else {
      if (castShadow) bucket.castShadow = true;
      if (receiveShadow) bucket.receiveShadow = true;
    }
    bucket.geos.push(baked);
  }

  const entries: MergedMeshEntry[] = [];

  buckets.forEach((bucket) => {
    if (bucket.geos.length === 1) {
      ownedGeometries.push(bucket.geos[0]);
      entries.push({
        geometry: bucket.geos[0],
        material: bucket.material,
        castShadow: bucket.castShadow,
        receiveShadow: bucket.receiveShadow,
      });
      return;
    }

    const merged = mergeGeometries(bucket.geos, false);
    if (merged) {
      bucket.geos.forEach((g) => g.dispose());
      ownedGeometries.push(merged);
      entries.push({
        geometry: merged,
        material: bucket.material,
        castShadow: bucket.castShadow,
        receiveShadow: bucket.receiveShadow,
      });
    } else {
      console.warn('[pieceGeometryCache] mergeGeometries returned null; using unmerged fallback.');
      for (const g of bucket.geos) {
        ownedGeometries.push(g);
        entries.push({
          geometry: g,
          material: bucket.material,
          castShadow: bucket.castShadow,
          receiveShadow: bucket.receiveShadow,
        });
      }
    }
  });

  return entries;
}

function buildSubGroup(spec?: SubGroupSpec): PieceSubGroup | undefined {
  if (!spec || spec.parts.length === 0) return undefined;
  return {
    pivot: spec.pivot,
    rotation: spec.rotation,
    meshes: mergePartSpecs(spec.parts),
  };
}

const LIGHT_UNITS = new Set<UnitTypeId>([
  'wizard',
  'djinni',
  'phoenix',
  'unicorn',
  'golem',
  'valkyrie',
  'archer',
  'knight',
]);

const DARK_UNITS = new Set<UnitTypeId>([
  'sorceress',
  'dragon',
  'shapeshifter',
  'basilisk',
  'troll',
  'banshee',
  'manticore',
  'goblin',
]);

function transformSubGroupToStaticParts(spec: SubGroupSpec): PartSpec[] {
  const parentMat = new THREE.Matrix4().compose(
    new THREE.Vector3(spec.pivot[0], spec.pivot[1], spec.pivot[2]),
    new THREE.Quaternion().setFromEuler(
      new THREE.Euler(
        spec.rotation?.[0] ?? 0,
        spec.rotation?.[1] ?? 0,
        spec.rotation?.[2] ?? 0,
        'XYZ'
      )
    ),
    new THREE.Vector3(1, 1, 1)
  );
  const pos = new THREE.Vector3();
  const quat = new THREE.Quaternion();
  const scale = new THREE.Vector3();
  const euler = new THREE.Euler();

  return spec.parts.map((part) => {
    const p = part.position ?? [0, 0, 0];
    const r = part.rotation ?? [0, 0, 0];
    const s =
      typeof part.scale === 'number'
        ? ([part.scale, part.scale, part.scale] as [number, number, number])
        : part.scale ?? [1, 1, 1];
    const childMat = new THREE.Matrix4().compose(
      new THREE.Vector3(p[0], p[1], p[2]),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(r[0], r[1], r[2], 'XYZ')),
      new THREE.Vector3(s[0], s[1], s[2])
    );
    const combined = new THREE.Matrix4().multiplyMatrices(parentMat, childMat);
    combined.decompose(pos, quat, scale);
    euler.setFromQuaternion(quat, 'XYZ');
    return {
      ...part,
      position: [pos.x, pos.y, pos.z],
      rotation: [euler.x, euler.y, euler.z],
      scale: [scale.x, scale.y, scale.z],
    };
  });
}

const _darkRemapColor = new THREE.Color();
const _darkRemapHsl = { h: 0, s: 0, l: 0 };

/**
 * Remaps any Light or Elemental unit material color into an unmistakable Dark-faction
 * Shapeshifter palette (obsidian gunmetal, shadow-violet cloth, blood-crimson trims & arcane glow)
 * while preserving relative shading contrast across sculpted body parts.
 */
export function remapColorToDarkVersion(
  hexColor: string,
  isEmissive: boolean,
  metalness = 0
): string {
  _darkRemapColor.set(hexColor);
  _darkRemapColor.getHSL(_darkRemapHsl, THREE.SRGBColorSpace);
  const { h, s, l } = _darkRemapHsl;

  if (isEmissive) {
    const isWarm = s >= 0.25 && (h < 0.16 || h > 0.92);
    if (isWarm) {
      _darkRemapColor.setHSL(
        0.965,
        Math.max(0.84, s),
        Math.min(0.6, Math.max(0.42, l * 0.78)),
        THREE.SRGBColorSpace
      );
    } else {
      _darkRemapColor.setHSL(
        0.815,
        Math.max(0.78, s),
        Math.min(0.64, Math.max(0.46, l * 0.78)),
        THREE.SRGBColorSpace
      );
    }
    return `#${_darkRemapColor.getHexString(THREE.SRGBColorSpace)}`;
  }

  if (metalness >= 0.55) {
    if (s >= 0.32 && (h < 0.18 || h > 0.9)) {
      // Gold / brass trims -> dark blood-crimson bronze
      _darkRemapColor.setHSL(0.96, 0.66, 0.34, THREE.SRGBColorSpace);
    } else {
      // Silver / bright steel -> obsidian gunmetal with subtle violet sheen
      _darkRemapColor.setHSL(
        0.76,
        0.26,
        Math.max(0.14, Math.min(0.3, l * 0.34)),
        THREE.SRGBColorSpace
      );
    }
    return `#${_darkRemapColor.getHexString(THREE.SRGBColorSpace)}`;
  }

  if (s >= 0.3) {
    if (h < 0.17 || h > 0.9) {
      // Warm feathers / orange / gold -> deep blood-crimson
      _darkRemapColor.setHSL(
        0.965,
        Math.min(0.84, s * 0.94),
        Math.max(0.16, Math.min(0.36, l * 0.54)),
        THREE.SRGBColorSpace
      );
    } else {
      // Cool blue / cyan / green -> abyssal shadow-violet / dark plum
      _darkRemapColor.setHSL(
        0.785,
        Math.min(0.68, Math.max(0.42, s * 0.88)),
        Math.max(0.14, Math.min(0.33, l * 0.52)),
        THREE.SRGBColorSpace
      );
    }
    return `#${_darkRemapColor.getHexString(THREE.SRGBColorSpace)}`;
  }

  if (l >= 0.55) {
    // White / ivory robes, unicorn coat, pale stone -> obsidian charcoal-violet (preserves shading!)
    _darkRemapColor.setHSL(
      0.76,
      0.24,
      0.14 + (l - 0.55) * 0.32,
      THREE.SRGBColorSpace
    );
    return `#${_darkRemapColor.getHexString(THREE.SRGBColorSpace)}`;
  }

  // Already mid/dark leather, stone, wood -> deeper shadow-slate
  _darkRemapColor.setHSL(
    0.75,
    Math.min(0.28, s + 0.12),
    Math.max(0.08, l * 0.58),
    THREE.SRGBColorSpace
  );
  return `#${_darkRemapColor.getHexString(THREE.SRGBColorSpace)}`;
}

function transformPartSpecToDarkMimic(part: PartSpec): PartSpec {
  const hasEmissive = Boolean(part.emissive && (part.emissiveIntensity ?? 1) > 0);
  const metalness = part.metalness ?? 0;
  return {
    ...part,
    color: remapColorToDarkVersion(part.color, hasEmissive, metalness),
    emissive: hasEmissive && part.emissive
      ? remapColorToDarkVersion(part.emissive, true, metalness)
      : part.emissive,
  };
}

function transformSubGroupToDarkMimic(spec?: SubGroupSpec): SubGroupSpec | undefined {
  if (!spec) return undefined;
  return {
    ...spec,
    parts: spec.parts.map(transformPartSpecToDarkMimic),
  };
}

function transformBlueprintToDarkMimic(blueprint: UnitBlueprint): UnitBlueprint {
  return {
    ...blueprint,
    staticParts: blueprint.staticParts.map(transformPartSpecToDarkMimic),
    leftWing: transformSubGroupToDarkMimic(blueprint.leftWing),
    rightWing: transformSubGroupToDarkMimic(blueprint.rightWing),
    leftLeg: transformSubGroupToDarkMimic(blueprint.leftLeg),
    rightLeg: transformSubGroupToDarkMimic(blueprint.rightLeg),
    backLeftLeg: transformSubGroupToDarkMimic(blueprint.backLeftLeg),
    backRightLeg: transformSubGroupToDarkMimic(blueprint.backRightLeg),
    weapon: transformSubGroupToDarkMimic(blueprint.weapon),
    rune: transformSubGroupToDarkMimic(blueprint.rune),
    rune2: transformSubGroupToDarkMimic(blueprint.rune2),
    cape: transformSubGroupToDarkMimic(blueprint.cape),
    spin: transformSubGroupToDarkMimic(blueprint.spin),
    outerSpin: transformSubGroupToDarkMimic(blueprint.outerSpin),
  };
}

/**
 * Returns the cached, merged PiecePrototype for a given unit type (+ optional Shapeshifter shimmer).
 * Built once per unit type and shared across all instances (e.g. all 7 Knights share 1 prototype).
 * When bakeWeapon=true (on the strategy board), merges the static weapon pose into body PBR buckets
 * for even fewer draw calls, while keeping weapon separately animated in the combat arena!
 */
export function getPiecePrototype(
  unitId: UnitTypeId,
  mimicShimmer = false,
  bakeWeapon = false
): PiecePrototype {
  const key = `${unitId}_${mimicShimmer ? 'mimic' : 'std'}_${bakeWeapon ? 'board' : 'arena'}`;
  const existing = prototypeCache.get(key);
  if (existing) return existing;

  let blueprint: UnitBlueprint;
  if (LIGHT_UNITS.has(unitId)) {
    blueprint = buildLightUnitSpec(unitId, mimicShimmer);
  } else if (DARK_UNITS.has(unitId)) {
    blueprint = buildDarkUnitSpec(unitId, mimicShimmer);
  } else {
    blueprint = buildElementalUnitSpec(unitId);
  }

  if (mimicShimmer) {
    blueprint = transformBlueprintToDarkMimic(blueprint);
  }

  const staticParts: PartSpec[] = [...blueprint.staticParts];
  if (bakeWeapon) {
    if (blueprint.weapon) {
      staticParts.push(...transformSubGroupToStaticParts(blueprint.weapon));
    }
    if (blueprint.leftLeg) {
      staticParts.push(...transformSubGroupToStaticParts(blueprint.leftLeg));
    }
    if (blueprint.rightLeg) {
      staticParts.push(...transformSubGroupToStaticParts(blueprint.rightLeg));
    }
    if (blueprint.backLeftLeg) {
      staticParts.push(...transformSubGroupToStaticParts(blueprint.backLeftLeg));
    }
    if (blueprint.backRightLeg) {
      staticParts.push(...transformSubGroupToStaticParts(blueprint.backRightLeg));
    }
  }

  const proto: PiecePrototype = {
    unitId,
    floats: blueprint.floats,
    staticMeshes: mergePartSpecs(staticParts),
    leftWing: buildSubGroup(blueprint.leftWing),
    rightWing: buildSubGroup(blueprint.rightWing),
    leftLeg: bakeWeapon ? undefined : buildSubGroup(blueprint.leftLeg),
    rightLeg: bakeWeapon ? undefined : buildSubGroup(blueprint.rightLeg),
    backLeftLeg: bakeWeapon ? undefined : buildSubGroup(blueprint.backLeftLeg),
    backRightLeg: bakeWeapon ? undefined : buildSubGroup(blueprint.backRightLeg),
    weapon: bakeWeapon ? undefined : buildSubGroup(blueprint.weapon),
    rune: buildSubGroup(blueprint.rune),
    rune2: buildSubGroup(blueprint.rune2),
    cape: buildSubGroup(blueprint.cape),
    spin: buildSubGroup(blueprint.spin),
    outerSpin: buildSubGroup(blueprint.outerSpin),
  };

  prototypeCache.set(key, proto);
  return proto;
}

/**
 * Cached pedestal prototype per faction (shared across all 18 Light / 18 Dark pieces).
 */
export function getPedestalPrototype(side: Side): PedestalPrototype {
  const existing = pedestalCache.get(side);
  if (existing) return existing;

  const pedestalColor =
    side === 'light' ? '#ebe2d3' : side === 'dark' ? '#1c152b' : '#1e293b';
  const topColor = side === 'light' ? '#f5efe6' : side === 'dark' ? '#261d38' : '#253349';
  const rimColor =
    side === 'light' ? '#e6b84c' : side === 'dark' ? '#c92a48' : '#38bdf8';

  const baseMeshes = mergePartSpecs([
    {
      geometry: new THREE.CylinderGeometry(0.33, 0.4, 0.11, 20),
      disposeSource: true,
      color: pedestalColor,
      roughness: 0.32,
      metalness: 0.35,
      castShadow: true,
      receiveShadow: true,
    },
    {
      geometry: new THREE.CylinderGeometry(0.3, 0.33, 0.025, 20),
      disposeSource: true,
      position: [0, 0.055, 0],
      color: topColor,
      roughness: 0.32,
      metalness: 0.35,
      castShadow: false,
      receiveShadow: true,
    },
  ]);

  const rimGeometry = new THREE.TorusGeometry(0.35, 0.022, 8, 24);
  rimGeometry.rotateX(Math.PI / 2);
  ownedGeometries.push(rimGeometry);

  const rimMaterial = new THREE.MeshStandardMaterial({
    color: rimColor,
    metalness: 0.88,
    roughness: 0.18,
  });
  const selectedRimMaterial = new THREE.MeshStandardMaterial({
    color: rimColor,
    emissive: new THREE.Color(rimColor),
    emissiveIntensity: 1.6,
    metalness: 0.88,
    roughness: 0.18,
  });
  ownedMaterials.push(rimMaterial, selectedRimMaterial);

  const proto: PedestalPrototype = {
    baseMeshes,
    rimGeometry,
    rimMaterial,
    selectedRimMaterial,
  };
  pedestalCache.set(side, proto);
  return proto;
}

/**
 * Builds a flat 2-triangle aiming chevron directly in the XZ ground plane (y = 0, normal +Y)
 * pointing forward along local +Z (matching fighter rotation.y = atan2(facingX, facingZ)).
 */
function createAimChevronGeometry(
  baseZ: number,
  notchZ: number,
  tipZ: number,
  halfWidth: number
): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  const positions = new Float32Array([
    // Left wing triangle: Tip -> Notch -> Left (CCW from +Y)
    0, 0, tipZ,
    0, 0, notchZ,
    -halfWidth, 0, baseZ,
    // Right wing triangle: Tip -> Right -> Notch (CCW from +Y)
    0, 0, tipZ,
    halfWidth, 0, baseZ,
    0, 0, notchZ,
  ]);
  const normals = new Float32Array([
    0, 1, 0,
    0, 1, 0,
    0, 1, 0,
    0, 1, 0,
    0, 1, 0,
    0, 1, 0,
  ]);
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geo.computeBoundingSphere();
  return geo;
}

interface AimTrailDashSpec {
  z0: number;
  z1: number;
  halfWidth: number;
  fadeStart: number;
  fadeEnd: number;
}

const AIM_TRAIL_DASHES: readonly AimTrailDashSpec[] = [
  { z0: 1.12, z1: 1.44, halfWidth: 0.044, fadeStart: 0.8, fadeEnd: 0.66 },
  { z0: 1.6, z1: 1.9, halfWidth: 0.038, fadeStart: 0.58, fadeEnd: 0.45 },
  { z0: 2.06, z1: 2.34, halfWidth: 0.032, fadeStart: 0.37, fadeEnd: 0.25 },
  { z0: 2.5, z1: 2.76, halfWidth: 0.026, fadeStart: 0.18, fadeEnd: 0.06 },
];

/**
 * Builds a single merged XZ-plane (y = 0, normal +Y) fading dash trail along local +Z
 * with per-vertex `aFade` opacity falloff for ranged fighters at exact projectile height.
 */
function createAimTrailGeometry(
  dashes: readonly AimTrailDashSpec[],
  padZ = 0,
  padWidth = 0
): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  const vertCount = dashes.length * 6;
  const positions = new Float32Array(vertCount * 3);
  const normals = new Float32Array(vertCount * 3);
  const fades = new Float32Array(vertCount);

  let pIdx = 0;
  let fIdx = 0;

  const pushVert = (x: number, z: number, fade: number) => {
    positions[pIdx] = x;
    positions[pIdx + 1] = 0;
    positions[pIdx + 2] = z;
    normals[pIdx] = 0;
    normals[pIdx + 1] = 1;
    normals[pIdx + 2] = 0;
    pIdx += 3;
    fades[fIdx++] = fade;
  };

  for (const d of dashes) {
    const z0 = d.z0 - padZ;
    const z1 = d.z1 + padZ;
    const backW = d.halfWidth + padWidth;
    const frontW = d.halfWidth * 0.72 + padWidth;

    // Triangle 1: BL -> FL -> FR (CCW from +Y)
    pushVert(-backW, z0, d.fadeStart);
    pushVert(-frontW, z1, d.fadeEnd);
    pushVert(frontW, z1, d.fadeEnd);
    // Triangle 2: BL -> FR -> BR (CCW from +Y)
    pushVert(-backW, z0, d.fadeStart);
    pushVert(frontW, z1, d.fadeEnd);
    pushVert(backW, z0, d.fadeStart);
  }

  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geo.setAttribute('aFade', new THREE.BufferAttribute(fades, 1));
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Lightweight GPU shader material for the 3D fading ranged aiming trail (0 per-frame allocations).
 */
function createAimTrailMaterial(color: string, baseOpacity: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false,
    uniforms: {
      uColor: { value: new THREE.Color(color) },
      uOpacity: { value: baseOpacity },
    },
    vertexShader: `
      attribute float aFade;
      varying float vFade;
      void main() {
        vFade = aFade;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uOpacity;
      varying float vFade;
      void main() {
        gl_FragColor = vec4(uColor, uOpacity * vFade);
      }
    `,
  });
}

/**
 * Shared cached radial progress rings & effect geometries (ZERO per-frame geometry allocation!).
 */
export function getSharedRingGeometries() {
  if (!sharedHpRingGeo) {
    sharedHpRingGeo = new THREE.RingGeometry(0.37, 0.425, 28);
    ownedGeometries.push(sharedHpRingGeo);
  }
  if (!sharedArenaHpRingGeo) {
    sharedArenaHpRingGeo = new THREE.RingGeometry(0.6, 0.69, 32);
    ownedGeometries.push(sharedArenaHpRingGeo);
  }
  if (!sharedArenaHpTrackMat) {
    sharedArenaHpTrackMat = new THREE.MeshBasicMaterial({
      color: '#0f172a',
      transparent: true,
      opacity: 0.52,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    ownedMaterials.push(sharedArenaHpTrackMat);
  }
  if (!sharedArenaAimChevronBorderGeo) {
    // Strictly outside outer HP ring (0.69) with >= 0.035 local clearance
    sharedArenaAimChevronBorderGeo = createAimChevronGeometry(0.725, 0.785, 0.985, 0.175);
    ownedGeometries.push(sharedArenaAimChevronBorderGeo);
  }
  if (!sharedArenaAimChevronGeo) {
    sharedArenaAimChevronGeo = createAimChevronGeometry(0.745, 0.805, 0.955, 0.14);
    ownedGeometries.push(sharedArenaAimChevronGeo);
  }
  if (!sharedArenaAimChevronBorderMat) {
    sharedArenaAimChevronBorderMat = new THREE.MeshBasicMaterial({
      color: '#0f172a',
      transparent: true,
      opacity: 0.86,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    ownedMaterials.push(sharedArenaAimChevronBorderMat);
  }
  if (!sharedArenaAimChevronLightMat) {
    sharedArenaAimChevronLightMat = new THREE.MeshBasicMaterial({
      color: '#fef08a',
      transparent: true,
      opacity: 0.96,
      side: THREE.DoubleSide,
      depthWrite: false,
      toneMapped: false,
    });
    ownedMaterials.push(sharedArenaAimChevronLightMat);
  }
  if (!sharedArenaAimChevronDarkMat) {
    sharedArenaAimChevronDarkMat = new THREE.MeshBasicMaterial({
      color: '#fda4af',
      transparent: true,
      opacity: 0.96,
      side: THREE.DoubleSide,
      depthWrite: false,
      toneMapped: false,
    });
    ownedMaterials.push(sharedArenaAimChevronDarkMat);
  }
  if (!sharedArenaAimChevronElemMat) {
    sharedArenaAimChevronElemMat = new THREE.MeshBasicMaterial({
      color: '#7dd3fc',
      transparent: true,
      opacity: 0.96,
      side: THREE.DoubleSide,
      depthWrite: false,
      toneMapped: false,
    });
    ownedMaterials.push(sharedArenaAimChevronElemMat);
  }
  if (!sharedArenaAimTrailBorderGeo) {
    sharedArenaAimTrailBorderGeo = createAimTrailGeometry(AIM_TRAIL_DASHES, 0.02, 0.02);
    ownedGeometries.push(sharedArenaAimTrailBorderGeo);
  }
  if (!sharedArenaAimTrailGeo) {
    sharedArenaAimTrailGeo = createAimTrailGeometry(AIM_TRAIL_DASHES, 0, 0);
    ownedGeometries.push(sharedArenaAimTrailGeo);
  }
  if (!sharedArenaAimTrailBorderMat) {
    sharedArenaAimTrailBorderMat = createAimTrailMaterial('#0f172a', 0.78);
    ownedMaterials.push(sharedArenaAimTrailBorderMat);
  }
  if (!sharedArenaAimTrailLightMat) {
    sharedArenaAimTrailLightMat = createAimTrailMaterial('#fef08a', 0.92);
    ownedMaterials.push(sharedArenaAimTrailLightMat);
  }
  if (!sharedArenaAimTrailDarkMat) {
    sharedArenaAimTrailDarkMat = createAimTrailMaterial('#fda4af', 0.92);
    ownedMaterials.push(sharedArenaAimTrailDarkMat);
  }
  if (!sharedArenaAimTrailElemMat) {
    sharedArenaAimTrailElemMat = createAimTrailMaterial('#7dd3fc', 0.92);
    ownedMaterials.push(sharedArenaAimTrailElemMat);
  }
  if (!sharedCdRingGeo) {
    sharedCdRingGeo = new THREE.RingGeometry(0.48, 0.56, 28);
    ownedGeometries.push(sharedCdRingGeo);
  }
  if (!sharedSelectionRingGeo) {
    sharedSelectionRingGeo = new THREE.RingGeometry(0.42, 0.49, 28);
    ownedGeometries.push(sharedSelectionRingGeo);
  }
  return {
    hpRingGeo: sharedHpRingGeo,
    arenaHpRingGeo: sharedArenaHpRingGeo,
    arenaHpTrackMat: sharedArenaHpTrackMat,
    arenaAimChevronGeo: sharedArenaAimChevronGeo,
    arenaAimChevronBorderGeo: sharedArenaAimChevronBorderGeo,
    arenaAimChevronBorderMat: sharedArenaAimChevronBorderMat,
    arenaAimChevronLightMat: sharedArenaAimChevronLightMat,
    arenaAimChevronDarkMat: sharedArenaAimChevronDarkMat,
    arenaAimChevronElemMat: sharedArenaAimChevronElemMat,
    arenaAimTrailGeo: sharedArenaAimTrailGeo,
    arenaAimTrailBorderGeo: sharedArenaAimTrailBorderGeo,
    arenaAimTrailBorderMat: sharedArenaAimTrailBorderMat,
    arenaAimTrailLightMat: sharedArenaAimTrailLightMat,
    arenaAimTrailDarkMat: sharedArenaAimTrailDarkMat,
    arenaAimTrailElemMat: sharedArenaAimTrailElemMat,
    cdRingGeo: sharedCdRingGeo,
    selectionRingGeo: sharedSelectionRingGeo,
  };
}

/**
 * Lightweight GPU radial progress ring shader (updates via uniform uProgress with 0 allocations).
 */
export function createRadialProgressMaterial(
  color: string,
  progress: number,
  opacity = 1.0
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uColor: { value: new THREE.Color(color) },
      uProgress: { value: progress },
      uOpacity: { value: opacity },
    },
    vertexShader: `
      varying vec2 vPos;
      void main() {
        vPos = position.xy;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uProgress;
      uniform float uOpacity;
      varying vec2 vPos;
      void main() {
        float angle = atan(vPos.y, vPos.x);
        float norm = fract((angle + 3.14159265) / 6.2831853);
        if (norm > uProgress) discard;
        gl_FragColor = vec4(uColor, uOpacity);
      }
    `,
  });
}

/**
 * Shared cached Imprison Energy Cage (6 bars + 2 rings merged into 1 draw call!).
 */
export function getSharedImprisonCage(): {
  geometry: THREE.BufferGeometry;
  material: THREE.MeshStandardMaterial;
} {
  if (!sharedCageGeo || !sharedCageMat) {
    const parts: PartSpec[] = [];
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3;
      parts.push({
        geometry: new THREE.CylinderGeometry(0.018, 0.018, 1.18, 6),
        disposeSource: true,
        position: [Math.cos(a) * 0.42, 0, Math.sin(a) * 0.42],
        color: '#7dd3fc',
        emissive: '#38bdf8',
        emissiveIntensity: 2.2,
        transparent: true,
        opacity: 0.85,
        toneMapped: false,
      });
    }
    parts.push(
      {
        geometry: new THREE.TorusGeometry(0.42, 0.025, 8, 22),
        disposeSource: true,
        position: [0, 0.58, 0],
        rotation: [Math.PI / 2, 0, 0],
        color: '#bae6fd',
        emissive: '#38bdf8',
        emissiveIntensity: 2.2,
        transparent: true,
        opacity: 0.85,
        toneMapped: false,
      },
      {
        geometry: new THREE.TorusGeometry(0.42, 0.025, 8, 22),
        disposeSource: true,
        position: [0, -0.52, 0],
        rotation: [Math.PI / 2, 0, 0],
        color: '#bae6fd',
        emissive: '#38bdf8',
        emissiveIntensity: 2.2,
        transparent: true,
        opacity: 0.85,
        toneMapped: false,
      }
    );
    const merged = mergePartSpecs(parts);
    sharedCageGeo = merged[0].geometry;
    sharedCageMat = merged[0].material;
  }
  return { geometry: sharedCageGeo, material: sharedCageMat };
}

/**
 * Shared cached Phoenix Invulnerability Shield sphere.
 */
export function getSharedInvulnShield(): {
  geometry: THREE.SphereGeometry;
  material: THREE.MeshStandardMaterial;
} {
  if (!sharedInvulnSphereGeo) {
    sharedInvulnSphereGeo = new THREE.SphereGeometry(0.68, 16, 12);
    ownedGeometries.push(sharedInvulnSphereGeo);
  }
  if (!sharedInvulnMat) {
    sharedInvulnMat = new THREE.MeshStandardMaterial({
      color: '#fef08a',
      emissive: '#ff6b00',
      emissiveIntensity: 1.6,
      transparent: true,
      opacity: 0.32,
      wireframe: true,
    });
    ownedMaterials.push(sharedInvulnMat);
  }
  return { geometry: sharedInvulnSphereGeo, material: sharedInvulnMat };
}

/**
 * Shared soft radial ground-shadow disc placed directly under each board pedestal
 * (replaces per-frame ContactShadows FBO render pass while moving smoothly with every piece!).
 */
export function getSharedPedestalShadow(): {
  geometry: THREE.PlaneGeometry;
  material: THREE.MeshBasicMaterial;
} {
  if (!sharedShadowPlaneGeo) {
    sharedShadowPlaneGeo = new THREE.PlaneGeometry(1.02, 1.02);
    ownedGeometries.push(sharedShadowPlaneGeo);
  }
  if (!sharedShadowMat) {
    if (!isHeadlessEnv()) {
      const size = 64;
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d')!;
      const rg = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size / 2);
      rg.addColorStop(0, 'rgba(0,0,0,0.52)');
      rg.addColorStop(0.58, 'rgba(0,0,0,0.28)');
      rg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = rg;
      ctx.fillRect(0, 0, size, size);
      sharedShadowTex = new THREE.CanvasTexture(canvas);
      sharedShadowTex.needsUpdate = true;
    }
    sharedShadowMat = new THREE.MeshBasicMaterial({
      map: sharedShadowTex ?? undefined,
      color: '#000000',
      transparent: true,
      opacity: sharedShadowTex ? 0.92 : 0.3,
      depthWrite: false,
    });
    ownedMaterials.push(sharedShadowMat);
  }
  return { geometry: sharedShadowPlaneGeo, material: sharedShadowMat };
}

/**
 * Cleanly disposes all cached prototype geometries, materials & shadow texture on app unmount.
 */
export function disposePieceCache(): void {
  ownedGeometries.forEach((g) => g.dispose());
  ownedGeometries.length = 0;
  ownedMaterials.forEach((m) => m.dispose());
  ownedMaterials.length = 0;
  sharedShadowTex?.dispose();
  sharedShadowTex = null;
  prototypeCache.clear();
  materialCache.clear();
  pedestalCache.clear();
  sharedHpRingGeo = null;
  sharedArenaHpRingGeo = null;
  sharedArenaHpTrackMat = null;
  sharedArenaAimChevronGeo = null;
  sharedArenaAimChevronBorderGeo = null;
  sharedArenaAimChevronBorderMat = null;
  sharedArenaAimChevronLightMat = null;
  sharedArenaAimChevronDarkMat = null;
  sharedArenaAimChevronElemMat = null;
  sharedArenaAimTrailGeo = null;
  sharedArenaAimTrailBorderGeo = null;
  sharedArenaAimTrailBorderMat = null;
  sharedArenaAimTrailLightMat = null;
  sharedArenaAimTrailDarkMat = null;
  sharedArenaAimTrailElemMat = null;
  sharedCdRingGeo = null;
  sharedSelectionRingGeo = null;
  sharedInvulnSphereGeo = null;
  sharedInvulnMat = null;
  sharedCageGeo = null;
  sharedCageMat = null;
  sharedShadowPlaneGeo = null;
  sharedShadowMat = null;
}
