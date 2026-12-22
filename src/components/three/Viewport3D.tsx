import React, { useEffect } from 'react';
import { Canvas, useThree } from '@react-three/fiber';
import { useArchonStore } from '../../game/store';
import { CombatEvent } from '../../game/combatSim';
import { computeCombatAiInput } from '../../game/ai';
import { disposeCachedTextures } from './textures';
import { disposeModelGeometries } from './models/geometryUtils';
import { disposePieceCache } from './pieceGeometryCache';
import { disposeArenaCache } from './arenaGeometryCache';
import { BoardScene } from './BoardScene';
import { CameraRig } from './CameraRig';
import { CombatArenaScene, CombatHudSnapshot } from './CombatArenaScene';
import { PerfSampler } from './PerfMonitor';
import { scheduleArenaCacheWarmup } from './warmup3D';

/**
 * Runs fine-grained Arena asset warmup & GPU shader precompilation (`gl.compile`)
 * silently during idle Menu/Board frames (automatically paused during combat/VS).
 */
const ArenaGpuWarmup: React.FC = () => {
  const { gl } = useThree();
  const graphicsQuality = useArchonStore((s) => s.graphicsQuality);

  useEffect(() => scheduleArenaCacheWarmup(gl, graphicsQuality), [gl, graphicsQuality]);
  return null;
};

interface Viewport3DProps {
  isCombat: boolean;
  shakeRef: React.MutableRefObject<number>;
  perfDomRef: React.RefObject<HTMLDivElement>;
  onHudUpdate: (snap: CombatHudSnapshot) => void;
  onCombatEvents: (events: CombatEvent[]) => void;
  pausedExternal: boolean;
}

export const Viewport3D: React.FC<Viewport3DProps> = ({
  isCombat,
  shakeRef,
  perfDomRef,
  onHudUpdate,
  onCombatEvents,
  pausedExternal,
}) => {
  const graphicsQuality = useArchonStore((s) => s.graphicsQuality);

  // Cleanly dispose cached procedural CanvasTextures & Geometries on full 3D unmount
  useEffect(() => {
    return () => {
      disposeCachedTextures();
      disposeModelGeometries();
      disposeArenaCache();
      disposePieceCache();
    };
  }, []);

  return (
    <div
      className="w-full h-full"
      onPointerLeave={() => {
        if (useArchonStore.getState().hoveredTile !== null) {
          useArchonStore.getState().setHoveredTile(null);
        }
      }}
    >
      <Canvas
        shadows={graphicsQuality === 'high' ? 'percentage' : false}
        dpr={graphicsQuality === 'high' ? [1, 1.5] : [1, 1]}
        gl={{ powerPreference: 'high-performance', antialias: true }}
        camera={{ position: [-8.8, 9.8, 8.6], fov: 42, near: 0.1, far: 100 }}
        onPointerMissed={() => {
          if (useArchonStore.getState().hoveredTile !== null) {
            useArchonStore.getState().setHoveredTile(null);
          }
        }}
      >
        {isCombat ? (
          <CombatArenaScene
            shakeRef={shakeRef}
            onHudUpdate={onHudUpdate}
            onCombatEvents={onCombatEvents}
            aiController={computeCombatAiInput}
            pausedExternal={pausedExternal}
          />
        ) : (
          <BoardScene />
        )}
        <ArenaGpuWarmup />
        <CameraRig shakeRef={shakeRef} />
        <PerfSampler domRef={perfDomRef} />
      </Canvas>
    </div>
  );
};

export default Viewport3D;
