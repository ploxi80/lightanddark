import React from 'react';
import { useArchonStore } from '../../game/store';

export const VictoryOverlay: React.FC = () => {
  const phase = useArchonStore((s) => s.phase);
  const victory = useArchonStore((s) => s.victory);
  const stats = useArchonStore((s) => s.stats);
  const startNewGame = useArchonStore((s) => s.startNewGame);
  const returnToMenu = useArchonStore((s) => s.returnToMenu);

  if (phase !== 'gameover' || !victory) return null;

  const isLight = victory.winner === 'light';
  const isDark = victory.winner === 'dark';

  const title = isLight
    ? '☀ SIEG DES LICHTS!'
    : isDark
    ? '☾ SIEG DER DUNKELHEIT!'
    : '⚖ UNENTSCHIEDEN';

  const reasonBadge =
    victory.reason === 'power_points'
      ? 'Alle 5 Power Points erobert'
      : victory.reason === 'annihilation'
      ? 'Totale Vernichtung'
      : victory.reason === 'last_imprisoned'
      ? 'Letzte Figur eingefroren'
      : victory.reason === 'double_ko_tie'
      ? 'Doppel-K.o. der letzten Figuren'
      : 'Patt (12 Zyklen ohne Kampf)';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
    >
      <div
        className={`w-full max-w-lg max-h-[90vh] overflow-y-auto custom-scroll rounded-3xl p-6 sm:p-7 text-center shadow-2xl ${
          isLight ? 'panel-light' : isDark ? 'panel-dark' : 'panel-glass'
        }`}
      >
        <div className="inline-block px-3 py-1 rounded-full text-[11px] uppercase tracking-widest bg-white/10 text-amber-200 mb-3">
          {reasonBadge}
        </div>
        <h2
          className={`font-display text-3xl sm:text-4xl font-extrabold tracking-wide ${
            isLight ? 'text-amber-200' : isDark ? 'text-rose-300' : 'text-slate-100'
          }`}
        >
          {title}
        </h2>
        <p className="text-sm text-slate-300 mt-2 mb-6">{victory.message}</p>

        {/* Match Stats */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 mb-6 text-xs">
          <div className="bg-black/35 rounded-xl p-3 border border-white/10">
            <div className="text-slate-400">Zyklus-Runden</div>
            <div className="text-lg font-bold text-alabaster mt-0.5">{stats.cycleTurns}</div>
          </div>
          <div className="bg-black/35 rounded-xl p-3 border border-white/10">
            <div className="text-slate-400">Kämpfe gesamt</div>
            <div className="text-lg font-bold text-alabaster mt-0.5">{stats.battlesFought}</div>
          </div>
          <div className="bg-black/35 rounded-xl p-3 border border-white/10">
            <div className="text-slate-400">Züge gesamt</div>
            <div className="text-lg font-bold text-alabaster mt-0.5">{stats.totalMoves}</div>
          </div>
          <div className="bg-black/35 rounded-xl p-3 border border-amber-400/20">
            <div className="text-amber-300/80">Light Siege / Zauber</div>
            <div className="text-base font-bold text-amber-100 mt-0.5">
              {stats.lightBattlesWon} / {stats.lightSpellsCast}
            </div>
          </div>
          <div className="bg-black/35 rounded-xl p-3 border border-rose-500/20">
            <div className="text-rose-300/80">Dark Siege / Zauber</div>
            <div className="text-base font-bold text-rose-100 mt-0.5">
              {stats.darkBattlesWon} / {stats.darkSpellsCast}
            </div>
          </div>
        </div>

        <div className="flex gap-3">
          <button
            onClick={() => startNewGame()}
            className="flex-1 py-3 rounded-xl font-display font-bold text-sm bg-gradient-to-r from-amber-500 to-yellow-400 text-slate-950 hover:brightness-110 transition"
          >
            Erneut spielen
          </button>
          <button
            onClick={returnToMenu}
            className="flex-1 py-3 rounded-xl font-display font-bold text-sm bg-white/10 hover:bg-white/15 border border-white/15 text-slate-200 transition"
          >
            Hauptmenü
          </button>
        </div>
      </div>
    </div>
  );
};
