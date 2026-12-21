import React from 'react';
import { useArchonStore } from '../../game/store';
import {
  ALL_SPELL_IDS,
  getFallenPieces,
  isSpellCastable,
  SPELL_DEFINITIONS,
} from '../../game/spells';
import { getUnitDef } from '../../game/units';
import { SpellId } from '../../game/types';

const SPELL_ICONS: Record<SpellId, string> = {
  teleport: '✦',
  heal: '✚',
  shift_time: '⧗',
  exchange: '⇄',
  summon_elemental: '❖',
  revive: '☥',
  imprison: '⛓',
};

export const SpellPanel: React.FC = () => {
  const phase = useArchonStore((s) => s.phase);
  const currentTurn = useArchonStore((s) => s.currentTurn);
  const pieces = useArchonStore((s) => s.pieces);
  const spellsUsed = useArchonStore((s) => s.spellsUsed);
  const homePpDrain = useArchonStore((s) => s.homePpDrain);
  const luminancePhase = useArchonStore((s) => s.luminancePhase);
  const spellPanelOpen = useArchonStore((s) => s.spellPanelOpen);
  const spellTarget = useArchonStore((s) => s.spellTarget);
  const setSpellPanelOpen = useArchonStore((s) => s.setSpellPanelOpen);
  const beginSpell = useArchonStore((s) => s.beginSpell);
  const selectRevivePiece = useArchonStore((s) => s.selectRevivePiece);
  const ceaseConjuring = useArchonStore((s) => s.ceaseConjuring);

  const isLight = currentTurn === 'light';
  const casterName = isLight ? 'Wizard' : 'Sorceress';
  const homeLabel = isLight ? 'A5' : 'I5';

  // Floating prompt when actively choosing a spell target on the board
  if (phase === 'spell_target' && spellTarget && !spellPanelOpen) {
    const def = SPELL_DEFINITIONS[spellTarget.spellId];
    let instruction = 'Wähle ein markiertes Zielfeld auf dem Brett.';
    if (spellTarget.spellId === 'teleport') {
      instruction =
        spellTarget.step === 1
          ? 'Schritt 1/2: Wähle deine eigene Figur zum Teleportieren (nicht auf Power Point).'
          : 'Schritt 2/2: Wähle ein beliebiges freies oder gegnerisches Zielfeld (keine Power Points).';
    } else if (spellTarget.spellId === 'exchange') {
      instruction =
        spellTarget.step === 1
          ? 'Schritt 1/2: Wähle die erste Figur zum Tauschen.'
          : 'Schritt 2/2: Wähle die zweite Figur zum Tauschen.';
    } else if (spellTarget.spellId === 'revive') {
      instruction = 'Schritt 2/2: Wähle ein freies Nachbarfeld neben deinem Magier.';
    } else if (spellTarget.spellId === 'heal') {
      instruction = 'Wähle eine verwundete eigene Figur (nicht auf Power Point).';
    } else if (spellTarget.spellId === 'imprison') {
      instruction = 'Wähle eine gegnerische Figur zum Einfrieren (nicht auf Power Point).';
    } else if (spellTarget.spellId === 'summon_elemental') {
      instruction = 'Wähle eine gegnerische Figur als Ziel für das Elementar.';
    }

    return (
      <div className="pointer-events-auto fixed top-20 sm:top-auto sm:bottom-6 left-1/2 -translate-x-1/2 z-30 panel-glass border-purple-400/60 rounded-2xl px-4 sm:px-5 py-2.5 sm:py-3 flex flex-wrap sm:flex-nowrap items-center justify-center gap-3 sm:gap-4 shadow-2xl max-w-[94vw]">
        <div className="text-xl sm:text-2xl text-purple-300">{SPELL_ICONS[spellTarget.spellId]}</div>
        <div className="min-w-0">
          <div className="text-xs sm:text-sm font-display font-bold text-purple-200 tracking-wide">
            Zauber aktiv: {def.name}
          </div>
          <div className="text-[11px] sm:text-xs text-slate-300">{instruction}</div>
        </div>
        <button
          onClick={ceaseConjuring}
          className="px-3 py-1.5 rounded-lg bg-rose-600/30 hover:bg-rose-600/50 border border-rose-400/50 text-xs font-semibold text-rose-100 transition whitespace-nowrap"
        >
          Cease Conjuring
        </button>
      </div>
    );
  }

  if (!spellPanelOpen) return null;

  // Step 1 of Revive: pick fallen unit from graveyard
  if (phase === 'spell_target' && spellTarget?.spellId === 'revive' && spellTarget.step === 1) {
    const fallen = getFallenPieces(pieces, currentTurn);
    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Revive — Gefallene Figur wählen"
        onClick={ceaseConjuring}
        className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
      >
        <div
          onClick={(e) => e.stopPropagation()}
          className={`w-full max-w-md max-h-[86vh] flex flex-col rounded-2xl p-5 ${isLight ? 'panel-light' : 'panel-dark'}`}
        >
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-display text-lg font-bold text-amber-200">
              ☥ Revive — Gefallene Figur wählen
            </h3>
            <button
              onClick={ceaseConjuring}
              className="text-xs px-2.5 py-1 rounded bg-rose-600/30 border border-rose-400/40 text-rose-100 hover:bg-rose-600/50"
            >
              Cease Conjuring
            </button>
          </div>
          <p className="text-xs text-slate-300 mb-3">
            Wähle eine besiegte eigene Figur. Danach wählst du ein freies Nachbarfeld neben {casterName}.
          </p>
          <div className="grid grid-cols-2 gap-2 max-h-64 overflow-y-auto custom-scroll pr-1">
            {fallen.map((piece) => {
              const def = getUnitDef(piece.unitId);
              return (
                <button
                  key={piece.id}
                  onClick={() => selectRevivePiece(piece.id)}
                  className="text-left p-2.5 rounded-xl bg-white/5 hover:bg-amber-400/20 border border-white/10 hover:border-amber-400/50 transition"
                >
                  <div className="font-semibold text-sm text-alabaster">{def.name}</div>
                  <div className="text-[11px] text-slate-400">
                    HP {def.baseHp}/{def.maxHp} • {def.weaponName}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Zauberbuch — ${casterName}`}
      onClick={() => setSpellPanelOpen(false)}
      className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-black/55 backdrop-blur-sm p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-2xl max-h-[88vh] flex flex-col rounded-2xl p-5 ${isLight ? 'panel-light' : 'panel-dark'}`}
      >
        <div className="flex items-start justify-between gap-2 mb-4">
          <div>
            <h3 className="font-display text-xl font-bold tracking-wide text-amber-200">
              Zauberbuch — {casterName}
            </h3>
            <p className="text-xs text-slate-300 mt-0.5">
              Jeder Zauber ist 1x pro Spiel verfügbar und senkt den Farbbonus auf Heimat-Power-Point{' '}
              <span className="font-semibold text-amber-300">{homeLabel}</span> um -1 HP (aktueller Abzug:{' '}
              <span className="text-rose-300 font-semibold">-{homePpDrain[currentTurn]} HP</span>).
            </p>
          </div>
          <button
            onClick={() => setSpellPanelOpen(false)}
            className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold text-slate-200 transition whitespace-nowrap"
          >
            Cease Conjuring
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 overflow-y-auto custom-scroll pr-1 flex-1">
          {ALL_SPELL_IDS.map((id) => {
            const def = SPELL_DEFINITIONS[id];
            const used = spellsUsed[currentTurn][id];
            const check = isSpellCastable(id, currentTurn, pieces, spellsUsed, luminancePhase);

            return (
              <button
                key={id}
                disabled={!check.ok}
                onClick={() => beginSpell(id)}
                className={`text-left p-3 rounded-xl border transition ${
                  check.ok
                    ? 'bg-white/5 hover:bg-purple-500/20 border-purple-400/35 hover:border-purple-300 cursor-pointer'
                    : 'bg-black/30 border-white/5 opacity-50 cursor-not-allowed'
                }`}
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="text-lg text-purple-300">{SPELL_ICONS[id]}</span>
                    <span className="font-display font-bold text-sm text-alabaster">
                      {def.name}
                    </span>
                  </div>
                  {used ? (
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-700 text-slate-300">
                      Verbraucht
                    </span>
                  ) : !check.ok ? (
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-rose-950/80 text-rose-300">
                      Nicht möglich
                    </span>
                  ) : (
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300">
                      Bereit
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-slate-300 mt-1.5 leading-snug">{def.detail}</p>
                {!check.ok && !used && check.reason && (
                  <p className="text-[10px] text-rose-300 mt-1">{check.reason}</p>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
