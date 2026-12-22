import React from 'react';
import { useArchonStore } from '../../game/store';
import { GameMode } from '../../game/types';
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
  const aimMode = useArchonStore((s) => s.aimMode);
  const suddenDeathEnabled = useArchonStore((s) => s.suddenDeathEnabled);
  const difficulty = useArchonStore((s) => s.difficulty);
  const renderMode = useArchonStore((s) => s.renderMode);
  const twoDArtStyle = useArchonStore((s) => s.twoDArtStyle);
  const canResumeGame = useArchonStore((s) => s.canResumeGame);
  const resumePhase = useArchonStore((s) => s.resumePhase);
  const cycleTurn = useArchonStore((s) => s.cycleTurn);
  const currentTurn = useArchonStore((s) => s.currentTurn);
  const combatSetup = useArchonStore((s) => s.combatSetup);

  const setGameMode = useArchonStore((s) => s.setGameMode);
  const startNewGame = useArchonStore((s) => s.startNewGame);
  const resumeGame = useArchonStore((s) => s.resumeGame);
  const setRulesOpen = useArchonStore((s) => s.setRulesOpen);
  const setGameOptionsOpen = useArchonStore((s) => s.setGameOptionsOpen);
  const setSettingsOpen = useArchonStore((s) => s.setSettingsOpen);
  const setPrivacyOpen = useArchonStore((s) => s.setPrivacyOpen);

  if (phase !== 'menu') return null;

  const modes: Array<{ id: GameMode; title: string; sub: string }> = [
    { id: '1p_light', title: '1P vs KI — Light', sub: 'Führe Wizard & Licht-Armee' },
    { id: '1p_dark', title: '1P vs KI — Dark', sub: 'Führe Sorceress & Dunkelheit' },
    { id: '2p_local', title: '2P Lokal (Hotseat)', sub: 'Tastatur & Dual-Gamepad' },
    { id: 'ai_vs_ai', title: 'KI vs KI Demo', sub: 'Zuschauer-Modus' },
  ];

  const diffLabel =
    difficulty === 'easy' ? 'Novize' : difficulty === 'medium' ? 'Taktiker' : 'Erzmagier';
  const viewLabel =
    renderMode === '3d'
      ? '3D-Diorama'
      : twoDArtStyle === 'noble'
      ? 'Edel 2D'
      : '2D-Figuren';
  const arenaLabel = arenaMode === 'enhanced' ? 'Enhanced Arena' : 'Classic Arena';
  const suddenDeathLabel = suddenDeathEnabled ? 'Sudden Death: Ein' : 'Sudden Death: Aus';
  const aimLabel = aimMode === 'eight_way' ? '8-Wege-Schuss' : '360° Zielen';

  return (
    <div className="fixed inset-0 z-30 flex items-start justify-center p-4 bg-gradient-to-b from-black/55 via-black/35 to-black/70 overflow-y-auto custom-scroll">
      <div className="relative my-auto panel-glass w-full max-w-2xl rounded-3xl p-6 sm:p-8 shadow-2xl border-amber-400/35">
        {/* Top-Left Quick Control: Install PWA */}
        <div className="absolute top-5 left-5 flex items-center">
          <InstallAppButton />
        </div>

        {/* Top-Right Quick Controls: Fullscreen + Audio/Gamepad Settings Gear */}
        <div className="absolute top-5 right-5 flex items-center gap-2">
          <FullscreenButton variant="menu" />
          <button
            onClick={() => setSettingsOpen(true)}
            title="Einstellungen (Audio & Gamepad)"
            aria-label="Audio- und Gamepad-Einstellungen öffnen"
            className="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-white/8 hover:bg-amber-400/20 border border-amber-400/30 text-amber-200 hover:text-amber-100 transition group"
          >
            <GearIcon className="w-5 h-5 transition-transform duration-300 group-hover:rotate-45" />
          </button>
        </div>

        {/* Title Emblem */}
        <div className="text-center mb-6 pt-8 sm:pt-0">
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
        <div className="mb-4">
          <label className="block text-[11px] uppercase tracking-wider text-amber-300/80 mb-2">
            Spielmodus
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {modes.map((m) => (
              <button
                key={m.id}
                onClick={() => setGameMode(m.id)}
                className={`text-left p-3.5 rounded-xl border transition ${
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

        {/* Dedicated Game Options Button (opens GameOptionsModal) */}
        <button
          onClick={() => setGameOptionsOpen(true)}
          className="w-full mb-6 px-4 py-3 rounded-2xl bg-white/6 hover:bg-amber-400/12 border border-white/15 hover:border-amber-300/45 transition flex items-center justify-between gap-3 text-left group"
        >
          <div className="min-w-0">
            <div className="font-display font-bold text-sm text-amber-100 flex items-center gap-2">
              <span>🎛 Spieleinstellungen</span>
              {connectedGamepads.length > 0 && (
                <span className="font-sans text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/35 text-emerald-200">
                  🎮 {connectedGamepads.length} Gamepad{connectedGamepads.length > 1 ? 's' : ''}
                </span>
              )}
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5 truncate">
              {viewLabel} · {diffLabel} · {arenaLabel} · {suddenDeathLabel} · {aimLabel}
            </div>
          </div>
          <span className="shrink-0 text-xs font-semibold text-amber-300/90 group-hover:text-amber-200 transition">
            Anpassen ›
          </span>
        </button>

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
        <div className="mt-5 pt-3 border-t border-white/10 flex items-center justify-between text-[11px] text-slate-400">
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
