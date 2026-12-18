import React, { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';

export interface ArchonPerfStats {
  calls: number;
  triangles: number;
  geometries: number;
  textures: number;
  fps: number;
}

declare global {
  interface Window {
    __ARCHON_PERF__?: boolean;
    __ARCHON_PERF_STATS__?: ArchonPerfStats;
  }
}

/**
 * Zero-overhead WebGL performance sampler running inside the R3F Canvas.
 * Writes stats directly to window.__ARCHON_PERF_STATS__ and updates an optional DOM ref
 * without triggering React re-renders. Toggle overlay with Shift+P or window.__ARCHON_PERF__ = true.
 */
export const PerfSampler: React.FC<{
  domRef: React.RefObject<HTMLDivElement>;
}> = ({ domRef }) => {
  const { gl } = useThree();
  const accumTime = useRef(0);
  const frameCount = useRef(0);

  useFrame((_, delta) => {
    accumTime.current += delta;
    frameCount.current += 1;

    if (accumTime.current < 0.25) return;
    const fps = Math.round(frameCount.current / Math.max(0.001, accumTime.current));
    accumTime.current = 0;
    frameCount.current = 0;

    const stats: ArchonPerfStats = {
      calls: gl.info.render.calls,
      triangles: gl.info.render.triangles,
      geometries: gl.info.memory.geometries,
      textures: gl.info.memory.textures,
      fps,
    };
    window.__ARCHON_PERF_STATS__ = stats;

    const el = domRef.current;
    if (el) {
      const visible = Boolean(window.__ARCHON_PERF__);
      el.style.display = visible ? 'flex' : 'none';
      if (visible) {
        el.textContent = `FPS ${stats.fps} · Calls ${stats.calls} · Tris ${stats.triangles.toLocaleString()} · Geos ${stats.geometries} · Tex ${stats.textures}`;
      }
    }
  });

  return null;
};

/**
 * Lightweight toggleable debug bar (Shift+P or window.__ARCHON_PERF__ = true).
 */
export const PerfOverlay: React.FC<{
  domRef: React.RefObject<HTMLDivElement>;
}> = ({ domRef }) => {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.shiftKey && e.code === 'KeyP') {
        window.__ARCHON_PERF__ = !window.__ARCHON_PERF__;
        if (domRef.current) {
          domRef.current.style.display = window.__ARCHON_PERF__ ? 'flex' : 'none';
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [domRef]);

  return (
    <div
      ref={domRef}
      style={{ display: 'none' }}
      className="pointer-events-none fixed bottom-2 right-2 z-50 rounded-lg bg-black/80 border border-emerald-400/40 px-2.5 py-1 font-mono text-[11px] text-emerald-300 shadow-lg"
    >
      Perf Monitor (Shift+P)
    </div>
  );
};
