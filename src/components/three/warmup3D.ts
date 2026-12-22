import * as THREE from 'three';
import { CombatSetup, GraphicsQuality } from '../../game/types';
import { getProjectileVisualKind } from '../../game/combatSim';
import { ALL_FACTION_UNIT_IDS, ELEMENTAL_IDS, getUnitDef } from '../../game/units';
import { useArchonStore } from '../../game/store';
import {
  getArenaBiomeMeshes,
  getProjectilePrototype,
  getTrapSharedResources,
} from './arenaGeometryCache';
import {
  createRadialProgressMaterial,
  getPiecePrototype,
  getSharedRingGeometries,
} from './pieceGeometryCache';
import {
  getArenaFloorTexture,
  getArenaMoatTexture,
  getArenaStoneBumpTexture,
  getLavaTrapTexture,
  getSuddenDeathLavaTexture,
  getWaterCausticOverlayTexture,
  getWaterPoolTexture,
} from './textures';
import { SUDDEN_DEATH_FRAG, SUDDEN_DEATH_VERT } from './CombatArenaScene';
import { PHOENIX_FIREBALL_FRAG, PHOENIX_FIREBALL_VERT } from './ProjectilesAndVFX';

type IdleCapableWindow = Window & {
  requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
  cancelIdleCallback?: (id: number) => void;
};

const compiledPresetsByRenderer = new WeakMap<THREE.WebGLRenderer, Set<GraphicsQuality>>();

export interface ArenaShaderWarmupBundle {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  directionalLightCount: number;
  pointLightCount: number;
  dispose: () => void;
}

/**
 * Builds a tiny offscreen dummy scene matching the EXACT CombatArenaScene lighting & fog
 * signature (1 DirectionalLight + 3 PointLights on 'high', 0 PointLights on 'performance')
 * plus every major Arena material/shader archetype so `gl.compile()` precompiles all
 * Windows ANGLE/D3D11 WebGL programs silently during idle time before the first fight!
 */
export function buildArenaShaderWarmupScene(
  graphicsQuality: GraphicsQuality
): ArenaShaderWarmupBundle {
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog('#171c26', 32, 62);

  const camera = new THREE.PerspectiveCamera(42, 16 / 9, 0.1, 100);
  camera.position.set(0, 21.2, 16.0);
  camera.lookAt(0, 0, 1.35);

  const isHigh = graphicsQuality === 'high';
  scene.add(new THREE.AmbientLight('#dce5f0', 0.72));
  scene.add(new THREE.HemisphereLight('#e2e8f0', '#475569', 0.48));

  const dirLight = new THREE.DirectionalLight('#e2ecf8', 1.45);
  dirLight.position.set(6, 15, 8);
  dirLight.castShadow = isHigh;
  scene.add(dirLight);

  const pointLightCount = isHigh ? 3 : 0;
  if (isHigh) {
    const p1 = new THREE.PointLight('#ff4500', 2.0, 18);
    p1.position.set(-9.5, 4.2, -9.5);
    const p2 = new THREE.PointLight('#ef4444', 2.0, 18);
    p2.position.set(9.5, 4.2, -9.5);
    const p3 = new THREE.PointLight('#ff6b2b', 1.8, 16);
    p3.position.set(0, 4.6, -9.2);
    scene.add(p1, p2, p3);
  }

  const ownedGeos: THREE.BufferGeometry[] = [];
  const ownedMats: THREE.Material[] = [];
  const isBrowser = typeof document !== 'undefined';

  const unitPlane = new THREE.PlaneGeometry(1, 1);
  const unitSphere = new THREE.SphereGeometry(0.5, 8, 6);
  const unitBox = new THREE.BoxGeometry(0.5, 0.5, 0.5);
  // Add vertex colors to box for merged-prototype MeshStandardMaterial shader compilation
  const boxPos = unitBox.getAttribute('position');
  unitBox.setAttribute(
    'color',
    new THREE.BufferAttribute(new Float32Array(boxPos.count * 3).fill(1), 3)
  );
  ownedGeos.push(unitPlane, unitSphere, unitBox);

  const addMesh = (
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    castShadow = false,
    receiveShadow = false
  ) => {
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = castShadow && isHigh;
    m.receiveShadow = receiveShadow && isHigh;
    scene.add(m);
  };

  const floorTex = isBrowser ? getArenaFloorTexture('mid') : null;
  const moatTex = isBrowser ? getArenaMoatTexture('dark') : null;
  const stoneBump = isBrowser ? getArenaStoneBumpTexture() : null;
  const lavaTex = isBrowser ? getSuddenDeathLavaTexture() : null;

  // 1. Arena Floor PBR (map + bumpMap + shadow receiver)
  const floorMat = new THREE.MeshStandardMaterial({
    map: floorTex,
    bumpMap: stoneBump,
    bumpScale: 0.032,
    roughness: 0.64,
    metalness: 0.09,
  });
  ownedMats.push(floorMat);
  addMesh(unitPlane, floorMat, false, true);

  // 2. Arena Moat PBR (map + emissiveMap)
  const moatMat = new THREE.MeshStandardMaterial({
    map: moatTex,
    emissiveMap: moatTex,
    emissive: new THREE.Color('#ff3d00'),
    emissiveIntensity: 1.2,
    roughness: 0.7,
    metalness: 0.06,
  });
  ownedMats.push(moatMat);
  addMesh(unitPlane, moatMat, false, true);

  // 3. Merged Architecture / Fighter PBR archetypes (vertexColors opaque, bump, emissive, transparent)
  const vcOpaqueMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.45,
    metalness: 0.35,
  });
  const vcBumpMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    bumpMap: stoneBump,
    bumpScale: 0.02,
    roughness: 0.25,
    metalness: 0.85,
  });
  const vcEmissiveMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    emissive: new THREE.Color('#fde047'),
    emissiveIntensity: 1.8,
    toneMapped: false,
  });
  const vcTransparentMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  ownedMats.push(vcOpaqueMat, vcBumpMat, vcEmissiveMat, vcTransparentMat);
  addMesh(unitBox, vcOpaqueMat, true, true);
  addMesh(unitBox, vcBumpMat, true, true);
  addMesh(unitBox, vcEmissiveMat, false, false);
  addMesh(unitBox, vcTransparentMat, false, false);

  // 4. Custom Arena Shaders: Sudden Death Lava, Phoenix Volumetric Fireball, Radial Progress, Aim Trail
  const lavaShaderMat = new THREE.ShaderMaterial({
    vertexShader: SUDDEN_DEATH_VERT,
    fragmentShader: SUDDEN_DEATH_FRAG,
    uniforms: {
      uLavaTex: { value: lavaTex ?? null },
      uTime: { value: 0 },
      uSafeHalf: { value: 9.2 },
      uProgress: { value: 0.2 },
    },
    transparent: true,
    depthWrite: false,
    toneMapped: false,
  });
  const phoenixShaderMat = new THREE.ShaderMaterial({
    vertexShader: PHOENIX_FIREBALL_VERT,
    fragmentShader: PHOENIX_FIREBALL_FRAG,
    uniforms: {
      uLavaTex: { value: lavaTex ?? null },
      uTime: { value: 0 },
      uIntensity: { value: 1 },
      uFlash: { value: 0 },
      uDarkTint: { value: 0 },
    },
    transparent: true,
    depthWrite: false,
    toneMapped: false,
  });
  const radialMat = createRadialProgressMaterial('#22c55e', 1, 0.96);
  ownedMats.push(lavaShaderMat, phoenixShaderMat, radialMat);
  addMesh(unitPlane, lavaShaderMat);
  addMesh(unitSphere, phoenixShaderMat);
  addMesh(unitPlane, radialMat);

  // Shared Aim Trail shader & Basic additive material
  const rings = getSharedRingGeometries();
  addMesh(rings.arenaAimTrailGeo, rings.arenaAimTrailLightMat);

  const additiveBasicMat = new THREE.MeshBasicMaterial({
    color: '#fbbf24',
    transparent: true,
    opacity: 0.5,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  });
  ownedMats.push(additiveBasicMat);
  addMesh(unitPlane, additiveBasicMat);

  // 5. InstancedMesh with instanceColor (matches ProjectilesAndVFX sparks)
  const sparkMat = new THREE.MeshBasicMaterial({
    color: '#ffffff',
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
  });
  ownedMats.push(sparkMat);
  const inst = new THREE.InstancedMesh(unitBox, sparkMat, 1);
  inst.setMatrixAt(0, new THREE.Matrix4());
  inst.setColorAt(0, new THREE.Color('#ffffff'));
  inst.instanceMatrix.needsUpdate = true;
  if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
  scene.add(inst);

  // 6. Ambient PointsMaterial
  const ptsGeo = new THREE.BufferGeometry();
  ptsGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 1, 0]), 3));
  const ptsMat = new THREE.PointsMaterial({
    color: '#fde68a',
    size: 0.12,
    transparent: true,
    opacity: 0.5,
    depthWrite: false,
    sizeAttenuation: true,
  });
  ownedGeos.push(ptsGeo);
  ownedMats.push(ptsMat);
  scene.add(new THREE.Points(ptsGeo, ptsMat));

  return {
    scene,
    camera,
    directionalLightCount: 1,
    pointLightCount,
    dispose: () => {
      ownedGeos.forEach((g) => g.dispose());
      ownedMats.forEach((m) => m.dispose());
      inst.dispose();
    },
  };
}

/**
 * Compiles all core Arena WebGL shader programs once per (renderer, graphicsQuality) pair
 * so Windows ANGLE/D3D11 FXC shader compilation never blocks the first Board -> Arena swap.
 */
export function precompileArenaShaders(
  gl: THREE.WebGLRenderer,
  graphicsQuality: GraphicsQuality
): boolean {
  let compiled = compiledPresetsByRenderer.get(gl);
  if (!compiled) {
    compiled = new Set();
    compiledPresetsByRenderer.set(gl, compiled);
  }
  if (compiled.has(graphicsQuality)) return false;

  const bundle = buildArenaShaderWarmupScene(graphicsQuality);
  try {
    gl.compile(bundle.scene, bundle.camera);
    compiled.add(graphicsQuality);
    return true;
  } catch {
    return false;
  } finally {
    bundle.dispose();
  }
}

/**
 * Staggers creation of procedural Arena textures, trap meshes, biome architecture,
 * combat unit prototypes, and GPU shader compilation across fine-grained idle slices
 * while the player is in the menu or on the board.
 *
 * Automatically pauses during 'transition' and 'combat' so warmup NEVER competes
 * with the VS screen or active arena frames!
 */
export function scheduleArenaCacheWarmup(
  gl?: THREE.WebGLRenderer | null,
  graphicsQuality: GraphicsQuality = 'high'
): () => void {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return () => {};
  }

  const tasks: Array<() => void> = [
    // 1. Shared bump & effect textures (1 per slice for minimal main-thread spikes)
    () => {
      getArenaStoneBumpTexture();
    },
    () => {
      getWaterCausticOverlayTexture();
      getSuddenDeathLavaTexture();
    },
    // 2. Light biome textures, architecture & traps
    () => {
      getArenaFloorTexture('light');
      getArenaMoatTexture('light');
    },
    () => {
      getWaterPoolTexture('light');
      getLavaTrapTexture('light');
    },
    () => {
      getArenaBiomeMeshes('light');
    },
    () => {
      getTrapSharedResources('light');
    },
    // 3. Mid biome textures, architecture & traps
    () => {
      getArenaFloorTexture('mid');
      getArenaMoatTexture('mid');
    },
    () => {
      getWaterPoolTexture('mid');
      getLavaTrapTexture('mid');
    },
    () => {
      getArenaBiomeMeshes('mid');
    },
    () => {
      getTrapSharedResources('mid');
    },
    // 4. Dark biome textures, architecture & traps
    () => {
      getArenaFloorTexture('dark');
      getArenaMoatTexture('dark');
    },
    () => {
      getWaterPoolTexture('dark');
      getLavaTrapTexture('dark');
    },
    () => {
      getArenaBiomeMeshes('dark');
    },
    () => {
      getTrapSharedResources('dark');
    },
    // 5. All 20 animated arena fighter prototypes + projectile prototypes (1 unit per idle slice -> 0ms VS hitch!)
    ...[...ALL_FACTION_UNIT_IDS, ...ELEMENTAL_IDS].map((unitId) => () => {
      getPiecePrototype(unitId, false, false);
      const def = getUnitDef(unitId);
      if (def.attackType === 'projectile') {
        getProjectilePrototype(getProjectileVisualKind(unitId));
      }
    }),
  ];

  // 6. Final step: GPU shader precompilation matching active graphicsQuality preset
  if (gl) {
    tasks.push(() => {
      precompileArenaShaders(gl, graphicsQuality);
    });
  }

  let cancelled = false;
  let stepIndex = 0;
  let timeoutId: number | null = null;
  let idleId: number | null = null;
  const win = window as IdleCapableWindow;

  const scheduleNext = (delayMs: number) => {
    if (cancelled || stepIndex >= tasks.length) return;
    timeoutId = window.setTimeout(() => {
      timeoutId = null;
      if (cancelled) return;
      const runStep = () => {
        idleId = null;
        if (cancelled || stepIndex >= tasks.length) return;

        // Never compete with active VS transitions or live Arena combat frames!
        const phase = useArchonStore.getState().phase;
        if (phase === 'transition' || phase === 'combat') {
          scheduleNext(320);
          return;
        }

        try {
          tasks[stepIndex++]();
        } catch {
          // ignore warmup errors in restricted/headless contexts
        }
        scheduleNext(95);
      };

      if (typeof win.requestIdleCallback === 'function') {
        idleId = win.requestIdleCallback(runStep, { timeout: 400 });
      } else {
        runStep();
      }
    }, delayMs);
  };

  // Start gently after initial menu/board frames settle
  scheduleNext(450);

  return () => {
    cancelled = true;
    if (timeoutId !== null) window.clearTimeout(timeoutId);
    if (idleId !== null && typeof win.cancelIdleCallback === 'function') {
      win.cancelIdleCallback(idleId);
    }
  };
}

/**
 * Prebuilds the exact arena-mode animated piece prototypes (`bakeWeapon = false`) and
 * projectile prototypes for both combatants before the Arena mounts (0ms cache hit once
 * idle warmup has run; instant fallback for Shapeshifter dark-mimic variants).
 */
export function prewarmCombatants3D(setup: CombatSetup): void {
  const participants = [setup.attacker, setup.defender];
  for (const p of participants) {
    const effectiveUnitId = p.copiedUnitId ?? p.unitId;
    const isShapeshifter = Boolean(p.copiedUnitId);
    getPiecePrototype(effectiveUnitId, isShapeshifter, false);

    const def = getUnitDef(effectiveUnitId);
    if (def.attackType === 'projectile') {
      getProjectilePrototype(getProjectileVisualKind(effectiveUnitId));
    }
  }
}
