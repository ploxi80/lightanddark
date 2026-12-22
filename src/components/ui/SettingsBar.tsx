import React from 'react';
import { useArchonStore } from '../../game/store';
import { CameraPreset } from '../../game/types';
import { GearIcon } from './GamepadSettingsModal';
import { FullscreenButton } from './FullscreenButton';

export const SettingsBar: React.FC = () => {
  const phase = useArchonStore((s) => s.phase);
  const muted = useArchonStore((s) => s.muted);
  const graphicsQuality = useArchonStore((s) => s.graphicsQuality);
  const renderMode = useArchonStore((s) => s.renderMode);
  const twoDArtStyle = useArchonStore((s) => s.twoDArtStyle);
  const cameraPreset = useArchonStore((s) => s.cameraPreset);
  const toggleMute = useArchonStore((s) => s.toggleMute);
  const setGraphicsQuality = useArchonStore((s) => s.setGraphicsQuality);
  const setRenderMode = useArchonStore((s) => s.setRenderMode);
  const setTwoDArtStyle = useArchonStore((s) => s.setTwoDArtStyle);
  const setCameraPreset = useArchonStore((s) => s.setCameraPreset);
  const setRulesOpen = useArchonStore((s) => s.setRulesOpen);
  const setSettingsOpen = useArchonStore((s) => s.setSettingsOpen);
  const returnToMenu = useArchonStore((s) => s.returnToMenu);

  const isBoardPhase = phase === 'board' || phase === 'spell_target';
  const showCameraButtons = isBoardPhase && renderMode === '3d';

  return (
    <div className="pointer-events-auto flex flex-wrap items-center justify-end gap-1.5 panel-glass rounded-xl px-2.5 py-1.5 text-xs max-w-full">
      {showCameraButtons && (
        <div className="flex items-center gap-1 pr-2 border-r border-amber-500/25">
          <span className="text-[10px] uppercase tracking-wider text-amber-300/70 mr-1 hidden sm:inline">
            Kamera
          </span>
          {(
            [
              { id: 'light', label: 'Light' },
              { id: 'top', label: 'Top-Down' },
              { id: 'dark', label: 'Dark' },
            ] as Array<{ id: CameraPreset; label: string }>
          ).map((cam) => (
            <button
              key={cam.id}
              onClick={() => setCameraPreset(cam.id)}
              className={`px-2 py-1 rounded-md font-medium transition ${
                cameraPreset === cam.id
                  ? 'bg-amber-400/25 text-amber-200 border border-amber-400/50'
                  : 'text-slate-300 hover:bg-white/10'
              }`}
            >
              {cam.label}
            </button>
          ))}
        </div>
      )}

      {isBoardPhase && (
        <button
          onClick={() => setRenderMode(renderMode === '3d' ? '2d' : '3d')}
          title={renderMode === '3d' ? 'Auf 2D-Fantasy umschalten' : 'Auf 3D-Diorama umschalten'}
          className={`px-2 py-1 rounded-md font-semibold border transition ${
            renderMode === '2d'
              ? 'border-sky-400/50 bg-sky-500/20 text-sky-100'
              : 'border-amber-400/35 bg-amber-500/15 text-amber-200 hover:bg-amber-400/25'
          }`}
        >
          {renderMode === '3d' ? '3D' : '2D'}
        </button>
      )}

      {renderMode === '3d' && (
        <button
          onClick={() =>
            setGraphicsQuality(graphicsQuality === 'high' ? 'performance' : 'high')
          }
          title="Grafik-Preset umschalten"
          className="px-2 py-1 rounded-md text-slate-200 hover:bg-white/10 border border-white/10 transition"
        >
          {graphicsQuality === 'high' ? 'Grafik: Hoch' : 'Grafik: Perf.'}
        </button>
      )}

      {renderMode === '2d' && (
        <button
          onClick={() =>
            setTwoDArtStyle(twoDArtStyle === 'figures' ? 'noble' : 'figures')
          }
          title={
            twoDArtStyle === 'figures'
              ? 'Auf Edel 2D (Medaillons) umschalten'
              : 'Auf 2D-Figuren (Standard) umschalten'
          }
          className={`px-2 py-1 rounded-md font-medium border transition ${
            twoDArtStyle === 'noble'
              ? 'border-amber-400/50 bg-amber-500/20 text-amber-100'
              : 'border-sky-400/35 bg-sky-500/15 text-sky-100 hover:bg-sky-500/25'
          }`}
        >
          {twoDArtStyle === 'noble' ? 'Edel 2D' : '2D-Figuren'}
        </button>
      )}

      <button
        onClick={toggleMute}
        title={muted ? 'Ton einschalten' : 'Ton stummschalten'}
        className={`px-2 py-1 rounded-md border transition ${
          muted
            ? 'border-rose-500/40 bg-rose-500/15 text-rose-200'
            : 'border-emerald-400/30 bg-emerald-500/10 text-emerald-200'
        }`}
      >
        {muted ? 'Stumm' : 'Ton An'}
      </button>

      <button
        onClick={() => setRulesOpen(true)}
        className="px-2 py-1 rounded-md text-amber-200 hover:bg-amber-400/20 border border-amber-400/30 transition"
      >
        Regeln
      </button>

      <button
        onClick={() => setSettingsOpen(true)}
        title="Einstellungen (Audio & Gamepad)"
        aria-label="Einstellungen öffnen"
        className="inline-flex items-center justify-center px-2 py-1 rounded-md text-amber-200 hover:bg-amber-400/20 border border-amber-400/30 transition group"
      >
        <GearIcon className="w-4 h-4 transition-transform duration-300 group-hover:rotate-45" />
      </button>

      <FullscreenButton variant="compact" />

      {phase !== 'menu' && (
        <button
          onClick={returnToMenu}
          className="px-2 py-1 rounded-md text-slate-300 hover:bg-rose-500/20 hover:text-rose-200 border border-white/10 transition"
        >
          Menü
        </button>
      )}
    </div>
  );
};
