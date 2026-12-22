import React from 'react';
import { useArchonStore } from '../../game/store';
import { ArenaMode, Difficulty } from '../../game/types';

interface GameOptionsModalProps {
  connectedGamepads: number[];
}

export const GameOptionsModal: React.FC<GameOptionsModalProps> = ({ connectedGamepads }) => {
  const gameOptionsOpen = useArchonStore((s) => s.gameOptionsOpen);
  const setGameOptionsOpen = useArchonStore((s) => s.setGameOptionsOpen);

  const renderMode = useArchonStore((s) => s.renderMode);
  const twoDArtStyle = useArchonStore((s) => s.twoDArtStyle);
  const difficulty = useArchonStore((s) => s.difficulty);
  const graphicsQuality = useArchonStore((s) => s.graphicsQuality);
  const arenaMode = useArchonStore((s) => s.arenaMode);
  const aimMode = useArchonStore((s) => s.aimMode);
  const suddenDeathEnabled = useArchonStore((s) => s.suddenDeathEnabled);

  const setRenderMode = useArchonStore((s) => s.setRenderMode);
  const setTwoDArtStyle = useArchonStore((s) => s.setTwoDArtStyle);
  const setDifficulty = useArchonStore((s) => s.setDifficulty);
  const setGraphicsQuality = useArchonStore((s) => s.setGraphicsQuality);
  const setArenaMode = useArchonStore((s) => s.setArenaMode);
  const setAimMode = useArchonStore((s) => s.setAimMode);
  const setSuddenDeathEnabled = useArchonStore((s) => s.setSuddenDeathEnabled);

  if (!gameOptionsOpen) return null;

  const difficulties: Array<{ id: Difficulty; label: string }> = [
    { id: 'easy', label: 'Novize' },
    { id: 'medium', label: 'Taktiker' },
    { id: 'hard', label: 'Erzmagier' },
  ];

  const arenas: Array<{ id: ArenaMode; label: string; desc: string }> = [
    {
      id: 'enhanced',
      label: 'Enhanced 3D Arena',
      desc: 'Phasing-Barrieren + Lava, Stacheln, Wasser & Kristalle',
    },
    {
      id: 'classic',
      label: 'Classic Arena',
      desc: 'Originalgetreue Arena nur mit Phasing-Barrieren',
    },
  ];

  return (
    <div
      className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) setGameOptionsOpen(false);
      }}
    >
      <div className="panel-glass w-full max-w-xl max-h-[88vh] rounded-3xl p-6 border-amber-400/45 shadow-2xl flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex items-center justify-center w-9 h-9 rounded-xl bg-amber-400/15 border border-amber-400/40 text-amber-300 text-base">
              🎛
            </span>
            <div>
              <h2 className="font-display text-lg sm:text-xl font-bold text-amber-200 leading-tight">
                Spieleinstellungen
              </h2>
              <p className="text-[11px] text-slate-400">
                Darstellung, KI-Stärke, Grafik &amp; Arena-Regeln
              </p>
            </div>
          </div>
          <button
            onClick={() => setGameOptionsOpen(false)}
            className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold text-slate-200 transition"
          >
            Schließen
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="overflow-y-auto custom-scroll pr-1 space-y-5 flex-1">
          {/* View Mode (3D / 2D) & Difficulty Row */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-[11px] uppercase tracking-wider text-amber-300/80 mb-2">
                Darstellung (Brett &amp; Arena)
              </label>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  onClick={() => setRenderMode('3d')}
                  className={`py-2 rounded-lg text-xs font-semibold border transition ${
                    renderMode === '3d'
                      ? 'bg-amber-400/25 border-amber-300 text-amber-100'
                      : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
                  }`}
                >
                  3D-Diorama
                </button>
                <button
                  onClick={() => setRenderMode('2d')}
                  className={`py-2 rounded-lg text-xs font-semibold border transition ${
                    renderMode === '2d'
                      ? 'bg-sky-500/25 border-sky-300 text-sky-100'
                      : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
                  }`}
                >
                  2D-Fantasy
                </button>
              </div>
            </div>

            <div>
              <label className="block text-[11px] uppercase tracking-wider text-amber-300/80 mb-2">
                KI-Schwierigkeit
              </label>
              <div className="grid grid-cols-3 gap-1.5">
                {difficulties.map((d) => (
                  <button
                    key={d.id}
                    onClick={() => setDifficulty(d.id)}
                    className={`py-2 rounded-lg text-xs font-semibold border transition ${
                      difficulty === d.id
                        ? 'bg-purple-500/30 border-purple-300 text-purple-100'
                        : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    {d.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* 3D Graphics Quality (only relevant in 3D mode) */}
          {renderMode === '3d' && (
            <div>
              <label className="block text-[11px] uppercase tracking-wider text-amber-300/80 mb-2">
                3D-Grafik-Preset
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => setGraphicsQuality('high')}
                  className={`py-2 rounded-lg text-xs font-semibold border transition ${
                    graphicsQuality === 'high'
                      ? 'bg-emerald-500/25 border-emerald-300 text-emerald-100'
                      : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
                  }`}
                >
                  Hoch (Schatten &amp; Partikel)
                </button>
                <button
                  onClick={() => setGraphicsQuality('performance')}
                  className={`py-2 rounded-lg text-xs font-semibold border transition ${
                    graphicsQuality === 'performance'
                      ? 'bg-emerald-500/25 border-emerald-300 text-emerald-100'
                      : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
                  }`}
                >
                  Performance (1x DPR)
                </button>
              </div>
            </div>
          )}

          {/* 2D Figure Style (only relevant in 2D mode) */}
          {renderMode === '2d' && (
            <div>
              <label className="block text-[11px] uppercase tracking-wider text-amber-300/80 mb-2">
                2D-Figuren-Stil
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  onClick={() => setTwoDArtStyle('figures')}
                  className={`text-left p-3 rounded-xl border transition ${
                    twoDArtStyle === 'figures'
                      ? 'bg-sky-500/25 border-sky-300 text-sky-100'
                      : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
                  }`}
                >
                  <div className="font-display font-bold text-xs">2D-Figuren (Standard)</div>
                  <div className="text-[11px] text-slate-400 mt-0.5">
                    Illustrierte Fantasy-Charaktere auf Brett &amp; Arena
                  </div>
                </button>
                <button
                  onClick={() => setTwoDArtStyle('noble')}
                  className={`text-left p-3 rounded-xl border transition ${
                    twoDArtStyle === 'noble'
                      ? 'bg-amber-500/25 border-amber-300 text-amber-100'
                      : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
                  }`}
                >
                  <div className="font-display font-bold text-xs">Edel 2D</div>
                  <div className="text-[11px] text-slate-400 mt-0.5">
                    Klassische runde Wappen-Medaillons in Gold &amp; Silber
                  </div>
                </button>
              </div>
            </div>
          )}

          {/* Arena Mode Selection */}
          <div>
            <label className="block text-[11px] uppercase tracking-wider text-amber-300/80 mb-2">
              Kampfarena-Typ
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {arenas.map((a) => (
                <button
                  key={a.id}
                  onClick={() => setArenaMode(a.id)}
                  className={`text-left p-3 rounded-xl border transition ${
                    arenaMode === a.id
                      ? 'bg-rose-500/20 border-rose-300 text-rose-100'
                      : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
                  }`}
                >
                  <div className="font-semibold text-xs">{a.label}</div>
                  <div className="text-[11px] text-slate-400 mt-0.5">{a.desc}</div>
                </button>
              ))}
            </div>
          </div>

          {/* Arena Sudden Death Toggle */}
          <div>
            <div className="flex items-center justify-between gap-2 mb-2">
              <label className="block text-[11px] uppercase tracking-wider text-amber-300/80">
                🔥 Arena Sudden Death
              </label>
              <span className="text-[11px] text-slate-400">
                Ab 30 s wächst Lava nach innen (−1 HP/s)
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => setSuddenDeathEnabled(true)}
                className={`py-2 px-3 rounded-lg text-xs font-semibold border transition ${
                  suddenDeathEnabled
                    ? 'bg-orange-500/25 border-orange-400 text-orange-100 shadow-[0_0_14px_rgba(249,115,22,0.2)]'
                    : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
                }`}
              >
                🔥 Ein (Standard)
              </button>
              <button
                onClick={() => setSuddenDeathEnabled(false)}
                className={`py-2 px-3 rounded-lg text-xs font-semibold border transition ${
                  !suddenDeathEnabled
                    ? 'bg-slate-500/30 border-slate-300 text-slate-100'
                    : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
                }`}
              >
                Aus (Kein Zeitlimit)
              </button>
            </div>
          </div>

          {/* Arena Aiming Mode (Free 360° vs Classic 8-Way) */}
          <div>
            <div className="flex items-center justify-between gap-2 mb-2">
              <label className="block text-[11px] uppercase tracking-wider text-amber-300/80">
                🎯 Schussrichtung (Arena)
              </label>
              <span className="text-[11px] text-slate-400">
                Gilt für Spieler &amp; KI (Bewegung bleibt flüssig)
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                onClick={() => setAimMode('free')}
                className={`text-left p-2.5 px-3 rounded-xl border transition ${
                  aimMode === 'free'
                    ? 'bg-sky-500/25 border-sky-300 text-sky-100 shadow-[0_0_14px_rgba(56,189,248,0.2)]'
                    : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
                }`}
              >
                <div className="font-semibold text-xs">🎯 Frei / 360° (Standard)</div>
                <div className="text-[11px] text-slate-400 mt-0.5">
                  Schießt exakt dorthin, wo Maus oder Gamepad hinzielen
                </div>
              </button>
              <button
                onClick={() => setAimMode('eight_way')}
                className={`text-left p-2.5 px-3 rounded-xl border transition ${
                  aimMode === 'eight_way'
                    ? 'bg-amber-400/25 border-amber-300 text-amber-100 shadow-[0_0_14px_rgba(251,191,36,0.2)]'
                    : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
                }`}
              >
                <div className="font-semibold text-xs">🧭 8 Richtungen (Klassisch)</div>
                <div className="text-[11px] text-slate-400 mt-0.5">
                  Original-Archon: Schüsse rasten auf 8 Richtungen (45°) ein
                </div>
              </button>
            </div>
          </div>

          {/* Gamepad Detection Banner */}
          <div className="rounded-xl bg-sky-950/35 border border-sky-400/25 px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs">
            <span className="text-sky-200">
              🎮 Gamepad-Support (Spieler 1 &amp; Spieler 2)
            </span>
            {connectedGamepads.length > 0 ? (
              <span className="font-semibold text-emerald-300">
                Erkannt: {connectedGamepads.map((i) => `Gamepad ${i + 1}`).join(' & ')}
              </span>
            ) : (
              <span className="text-slate-400">Controller verbinden &amp; Taste drücken</span>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="mt-5 pt-3.5 border-t border-white/10 flex justify-end">
          <button
            onClick={() => setGameOptionsOpen(false)}
            className="px-6 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-display font-bold text-xs tracking-wide transition"
          >
            Fertig
          </button>
        </div>
      </div>
    </div>
  );
};
