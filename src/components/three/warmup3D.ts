import { CombatSetup } from '../../game/types';
import { getProjectileVisualKind } from '../../game/combatSim';
import { getUnitDef } from '../../game/units';
import {
  getArenaBiomeMeshes,
  getProjectilePrototype,
  getTrapSharedResources,
} from './arenaGeometryCache';
import { getPiecePrototype } from './pieceGeometryCache';
import {
  getArenaFloorTexture,
  getArenaMoatTexture,
  getArenaStoneBumpTexture,
  getLavaTrapTexture,
  getSuddenDeathLavaTexture,
  getWaterCausticOverlayTexture,
  getWaterPoolTexture,
} from './textures';

type IdleCapableWindow = Window & {
  requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
  cancelIdleCallback?: (id: number) => void;
};

/**
 * Staggers creation of procedural Arena textures, trap meshes, and biome architecture
 * across idle slices while the player is viewing the menu/board — eliminating the cold-start
 * hitch when entering the very first 3D combat encounter.
 */
export function scheduleArenaCacheWarmup(): () => void {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return () => {};
  }

  const tasks: Array<() => void> = [
    () => {
      getArenaStoneBumpTexture();
      getWaterCausticOverlayTexture();
      getSuddenDeathLavaTexture();
    },
    () => {
      getArenaFloorTexture('light');
      getArenaMoatTexture('light');
      getWaterPoolTexture('light');
      getLavaTrapTexture('light');
      getArenaBiomeMeshes('light');
      getTrapSharedResources('light');
    },
    () => {
      getArenaFloorTexture('mid');
      getArenaMoatTexture('mid');
      getWaterPoolTexture('mid');
      getLavaTrapTexture('mid');
      getArenaBiomeMeshes('mid');
      getTrapSharedResources('mid');
    },
    () => {
      getArenaFloorTexture('dark');
      getArenaMoatTexture('dark');
      getWaterPoolTexture('dark');
      getLavaTrapTexture('dark');
      getArenaBiomeMeshes('dark');
      getTrapSharedResources('dark');
    },
  ];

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
        try {
          tasks[stepIndex++]();
        } catch {
          // ignore warmup errors in restricted/headless contexts
        }
        scheduleNext(140);
      };

      if (typeof win.requestIdleCallback === 'function') {
        idleId = win.requestIdleCallback(runStep, { timeout: 450 });
      } else {
        runStep();
      }
    }, delayMs);
  };

  // Start gently after the 3D board has settled its first frames
  scheduleNext(500);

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
 * projectile prototypes for both combatants during the VS transition before the Arena mounts.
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
