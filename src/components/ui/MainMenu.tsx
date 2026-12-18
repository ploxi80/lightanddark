import React from 'react';
import { useArchonStore } from '../../game/store';
import { ArenaMode, Difficulty, GameMode } from '../../game/types';
import { GearIcon } from './GamepadSettingsModal';
import { FullscreenButton } from './FullscreenButton';
import { InstallAppButton } from './InstallAppButton';

interface MainMenuProps {
  connectedGamepads: number[];
}

export const MainMenu: React.FC<MainMenuProps> = ({ connectedGamepads }) => {
  const phase = useArchonStore((s) => s.phase);
  const gameMode = useArchonStore((s) => s.gameMode);
  const arenaMode = useArchonStore((s) => s.arenaMode);
  const suddenDeathEnabled = useArchonStore((s) => s.suddenDeathEnabled);
  const difficulty = useArchonStore((s) => s.difficulty);
  const graphicsQuality = useArchonStore((s) => s.graphicsQuality);
  const renderMode = useArchonStore((s) => s.renderMode);
  const canResumeGame = useArchonStore((s) => s.canResumeGame);
  const resumePhase = useArchonStore((s) => s.resumePhase);
  const cycleTurn = useArchonStore((s) => s.cycleTurn);
  const currentTurn = useArchonStore((s) => s.currentTurn);
  const combatSetup = useArchonStore((s) => s.combatSetup);

  const setGameMode = useArchonStore((s) => s.setGameMode);
  const setArenaMode = useArchonStore((s) => s.setArenaMode);
  const setSuddenDeathEnabled = useArchonStore((s) => s.setSuddenDeathEnabled);
  const setDifficulty = useArchonStore((s) => s.setDifficulty);
  const setGraphicsQuality = useArchonStore((s) => s.setGraphicsQuality);
  const setRenderMode = useArchonStore((s) => s.setRenderMode);
  const startNewGame = useArchonStore((s) => s.startNewGame);
  const resumeGame = useArchonStore((s) => s.resumeGame);
  const setRulesOpen = useArchonStore((s) => s.setRulesOpen);
  const setSettingsOpen = useArchonStore((s) => s.setSettingsOpen);
  const setPrivacyOpen = useArchonStore((s) => s.setPrivacyOpen);

  if (phase !== 'menu') return null;

  const modes: Array<{ id: GameMode; title: string; sub: string }> = [
    { id: '1p_light', title: '1P vs KI — Light', sub: 'Führe Wizard & Licht-Armee' },
    { id: '1p_dark', title: '1P vs KI — Dark', sub: 'Führe Sorceress & Dunkelheit' },
    { id: '2p_local', title: '2P Lokal (Hotseat)', sub: 'Tastatur & Dual-Gamepad' },
    { id: 'ai_vs_ai', title: 'KI vs KI Demo', sub: 'Zuschauer-Modus' },
  ];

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
    <div className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-gradient-to-b from-black/55 via-black/35 to-black/70 overflow-y-auto">
      <div className="relative panel-glass w-full max-w-2xl rounded-3xl p-6 sm:p-8 shadow-2xl border-amber-400/35">
        {/* Top-Right Quick Controls: Install PWA + Fullscreen + Settings Gear */}
        <div className="absolute top-5 right-5 flex items-center gap-2">
          <InstallAppButton />
          <FullscreenButton variant="menu" />
          <button
            onClick={() => setSettingsOpen(true)}
            title="Einstellungen (Audio & Gamepad)"
            aria-label="Einstellungen öffnen"
            className="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-white/8 hover:bg-amber-400/20 border border-amber-400/30 text-amber-200 hover:text-amber-100 transition group"
          >
            <GearIcon className="w-5 h-5 transition-transform duration-300 group-hover:rotate-45" />
          </button>
        </div>

        {/* Title Emblem */}
        <div className="text-center mb-6">
          <div className="text-[11px] uppercase tracking-[0.35em] text-amber-300/80 mb-1">
            3D Tactical Action Remake
          </div>
          <h1 className="font-display text-4xl sm:text-5xl font-extrabold tracking-wider bg-gradient-to-r from-amber-200 via-yellow-100 to-rose-300 bg-clip-text text-transparent drop-shadow">
            ARCHON
          </h1>
          <p className="font-display text-sm sm:text-base tracking-[0.22em] text-slate-300 mt-1">
            THE LIGHT AND THE DARK
          </p>
        </div>

        {/* Game Mode Grid */}
        <div className="mb-5">
          <label className="block text-[11px] uppercase tracking-wider text-amber-300/80 mb-2">
            Spielmodus
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {modes.map((m) => (
              <button
                key={m.id}
                onClick={() => setGameMode(m.id)}
                className={`text-left p-3 rounded-xl border transition ${
                  gameMode === m.id
                    ? 'bg-amber-400/18 border-amber-300 text-amber-100 shadow-[0_0_16px_rgba(251,191,36,0.18)]'
                    : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
                }`}
              >
                <div className="font-display font-bold text-sm">{m.title}</div>
                <div className="text-[11px] text-slate-400">{m.sub}</div>
              </button>
            ))}
          </div>
        </div>

        {/* View Mode (3D / 2D) & Difficulty Row */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-5">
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
          <div className="mb-5">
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

        {/* Arena Mode Selection */}
        <div className="mb-5">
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
        <div className="mb-5">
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

        {/* Gamepad Detection Banner */}
        <div className="mb-6 rounded-xl bg-sky-950/35 border border-sky-400/25 px-3.5 py-2 flex items-center justify-between text-xs">
          <span className="text-sky-200">
            🎮 Gamepad-Support (Spieler 1 & Spieler 2) aktiv
          </span>
          {connectedGamepads.length > 0 ? (
            <span className="font-semibold text-emerald-300">
              Erkannt: {connectedGamepads.map((i) => `Gamepad ${i + 1}`).join(' & ')}
            </span>
          ) : (
            <span className="text-slate-400">
              Controller verbinden & Taste drücken
            </span>
          )}
        </div>

        {/* Resume Active Match Banner Button */}
        {canResumeGame && (
          <button
            onClick={resumeGame}
            className="w-full mb-3 py-3.5 px-5 rounded-2xl font-display font-bold text-base tracking-wider bg-gradient-to-r from-emerald-500 via-teal-400 to-emerald-500 text-slate-950 shadow-xl shadow-emerald-500/25 hover:brightness-110 transition transform hover:scale-[1.01] flex items-center justify-between gap-3"
          >
            <span>▶ SPIEL FORTSETZEN</span>
            <span className="font-sans text-xs font-semibold bg-slate-950/20 px-2.5 py-1 rounded-lg">
              {resumePhase === 'combat' && combatSetup
                ? `Arena-Kampf auf ${combatSetup.tileLabel}`
                : `Zyklus ${cycleTurn} · ${currentTurn === 'light' ? 'Licht am Zug' : 'Dunkelheit am Zug'}`}
            </span>
          </button>
        )}

        {/* Action Buttons */}
        <div className="flex flex-col sm:flex-row gap-3">
          <button
            onClick={() => startNewGame()}
            className={`flex-1 py-3.5 rounded-2xl font-display font-bold text-base tracking-wider transition transform hover:scale-[1.01] ${
              canResumeGame
                ? 'bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/50 text-amber-100'
                : 'bg-gradient-to-r from-amber-500 via-yellow-400 to-amber-500 text-slate-950 shadow-xl shadow-amber-500/25 hover:brightness-110'
            }`}
          >
            {canResumeGame ? '⚔ NEUE SCHLACHT STARTEN' : '⚔ SCHLACHT BEGINNEN'}
          </button>
          <button
            onClick={() => setRulesOpen(true)}
            className="px-6 py-3.5 rounded-2xl font-display font-bold text-sm tracking-wide bg-white/10 hover:bg-white/15 border border-amber-400/35 text-amber-100 transition"
          >
            📜 Spielregeln
          </button>
        </div>

        {/* Private Project Privacy Footer (no Impressum) */}
        <div className="mt-4 pt-3 border-t border-white/10 flex items-center justify-between text-[11px] text-slate-400">
          <span>Privates Projekt — Light and Dark</span>
          <button
            onClick={() => setPrivacyOpen(true)}
            className="text-slate-300/85 hover:text-amber-200 underline underline-offset-2 transition"
          >
            Datenschutzerklärung
          </button>
        </div>
      </div>
    </div>
  );
};
