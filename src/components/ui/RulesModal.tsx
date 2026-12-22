import React, { useState } from 'react';
import { useArchonStore } from '../../game/store';
import { ALL_SPELL_IDS, SPELL_DEFINITIONS } from '../../game/spells';
import { ALL_FACTION_UNIT_IDS, ELEMENTAL_IDS, UNIT_DEFINITIONS } from '../../game/units';

type RuleTab = 'board' | 'spells' | 'units' | 'combat';

export const RulesModal: React.FC = () => {
  const rulesOpen = useArchonStore((s) => s.rulesOpen);
  const setRulesOpen = useArchonStore((s) => s.setRulesOpen);
  const [tab, setTab] = useState<RuleTab>('board');

  if (!rulesOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Regeln und Steuerung"
      onClick={() => setRulesOpen(false)}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="panel-glass w-full max-w-3xl max-h-[86vh] rounded-3xl p-6 flex flex-col border-amber-400/40"
      >
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-display text-2xl font-bold text-amber-200">
            📜 Archon — Regeln & Steuerung
          </h2>
          <button
            onClick={() => setRulesOpen(false)}
            className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold text-slate-200"
          >
            Schließen
          </button>
        </div>

        {/* Tabs */}
        <div className="flex flex-wrap gap-1.5 mb-4">
          {(
            [
              { id: 'board', label: 'Brett & Luminanz' },
              { id: 'spells', label: 'Die 7 Zauber' },
              { id: 'units', label: 'Einheiten & Elementare' },
              { id: 'combat', label: 'Arena, Fallen & Gamepad' },
            ] as Array<{ id: RuleTab; label: string }>
          ).map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold border transition ${
                tab === t.id
                  ? 'bg-amber-400/25 border-amber-300 text-amber-100'
                  : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Content */}
        <div className="overflow-y-auto custom-scroll pr-2 text-xs sm:text-sm text-slate-200 space-y-3 flex-1">
          {tab === 'board' && (
            <>
              <div className="p-3.5 rounded-xl bg-white/5 border border-white/10">
                <h3 className="font-display font-bold text-amber-200 mb-1">Spielziel</h3>
                <ul className="list-disc pl-5 space-y-1 text-slate-300">
                  <li>Kontrolliere alle <strong>5 Power Points</strong> (A5, I5, E1, E5, E9) gleichzeitig.</li>
                  <li>Oder vernichte alle gegnerischen Figuren.</li>
                  <li>Oder friere die letzte gegnerische Figur per <strong>Imprison</strong> ein.</li>
                  <li>Doppel-K.o. der letzten Figuren ergibt Unentschieden; 12 Zyklen ohne Kampf bei ≤ 2 Figuren je Seite (vs. KI) ergeben Patt.</li>
                </ul>
              </div>
              <div className="p-3.5 rounded-xl bg-white/5 border border-white/10">
                <h3 className="font-display font-bold text-amber-200 mb-1">
                  Luminanz-Zyklus & Farbbonus
                </h3>
                <p className="text-slate-300 leading-relaxed">
                  Das 9x9-Brett besteht aus permanent hellen, permanent dunklen und oszillierenden Feldern.
                  Der Zyklus pendelt in <strong>6 Stufen</strong> (0 = Ganz Hell bis 5 = Ganz Dunkel; 10 Cycle Turns pro Umlauf) und wechselt nach dem Zug des zweiten Spielers.
                  Im Kampf erhält <strong>Light</strong> bis zu <strong>+7 HP</strong> auf Ganz Hell (0 auf Ganz Dunkel), <strong>Dark</strong> umgekehrt.
                  Am jeweiligen Zenit werden alle eingesperrten Figuren dieser Seite befreit und alle lebenden Figuren heilen <strong>+1 HP</strong>.
                </p>
              </div>
              <div className="p-3.5 rounded-xl bg-white/5 border border-white/10">
                <h3 className="font-display font-bold text-amber-200 mb-1">Power Points & Wunden</h3>
                <p className="text-slate-300 leading-relaxed">
                  Power Points sind <strong>immun gegen alle Zauber</strong> — kein Zauber kann auf ein Powerfeld gewirkt werden (weder frei noch besetzt). Figuren auf einem Power Point heilen pro Cycle Turn <strong>+1 HP</strong>.
                  Wunden bleiben zwischen Kämpfen bestehen (Ausnahme: <strong>Shapeshifter</strong> heilt nach jedem Kampf komplett!).
                </p>
              </div>
            </>
          )}

          {tab === 'spells' && (
            <div className="space-y-2">
              <p className="text-slate-300 text-xs">
                Wizard (Light) und Sorceress (Dark) können jeden der 7 Zauber <strong>1x pro Spiel</strong> wirken (sofern nicht eingesperrt).
                Jeder Zauber reduziert den Farbbonus auf dem Heimat-Power-Point (A5 bzw. I5) um <strong>-1 HP</strong>. Mit <em>Cease Conjuring</em> brichst du ab.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {ALL_SPELL_IDS.map((id) => {
                  const s = SPELL_DEFINITIONS[id];
                  return (
                    <div
                      key={id}
                      className="p-3 rounded-xl bg-white/5 border border-purple-400/25"
                    >
                      <div className="font-display font-bold text-purple-200">{s.name}</div>
                      <div className="text-xs text-slate-300 mt-1">{s.detail}</div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {tab === 'units' && (
            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {[...ALL_FACTION_UNIT_IDS, ...ELEMENTAL_IDS].map((id) => {
                  const u = UNIT_DEFINITIONS[id];
                  return (
                    <div
                      key={id}
                      className={`p-2.5 rounded-xl border text-xs ${
                        u.side === 'light'
                          ? 'bg-amber-950/20 border-amber-400/25'
                          : u.side === 'dark'
                          ? 'bg-rose-950/20 border-rose-500/25'
                          : 'bg-sky-950/20 border-sky-400/25'
                      }`}
                    >
                      <div className="flex items-center justify-between font-bold">
                        <span className="font-display text-alabaster">{u.name}</span>
                        <span className="text-[11px] text-amber-200">
                          HP {u.baseHp}/{u.maxHp}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-300 mt-0.5">
                        {u.moveType.toUpperCase()} {u.moveRange} • {u.weaponName} (DMG{' '}
                        {u.minDamage ? `${u.minDamage}-${u.damage}` : u.damage})
                      </div>
                      <div className="text-[11px] text-slate-400 mt-0.5">{u.description}</div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {tab === 'combat' && (
            <>
              <div className="p-3.5 rounded-xl bg-white/5 border border-white/10">
                <h3 className="font-display font-bold text-amber-200 mb-1">
                  Steuerung (Tastatur, Maus & Dual-Gamepad)
                </h3>
                <ul className="list-disc pl-5 space-y-1.5 text-slate-300">
                  <li>
                    <strong>1P vs KI:</strong> <kbd className="px-1.5 py-0.5 rounded bg-black/50">WASD</kbd> oder Pfeiltasten +{' '}
                    <kbd className="px-1.5 py-0.5 rounded bg-black/50">Space</kbd>/<kbd className="px-1.5 py-0.5 rounded bg-black/50">F</kbd>{' '}
                    <em>oder</em> Maus-Zielen & Linksklick.
                  </li>
                  <li>
                    <strong>2P Lokal (Hotseat):</strong> Light (P1) = <kbd className="px-1.5 py-0.5 rounded bg-black/50">WASD</kbd> +{' '}
                    <kbd className="px-1.5 py-0.5 rounded bg-black/50">Space/F</kbd> · Dark (P2) = Pfeiltasten +{' '}
                    <kbd className="px-1.5 py-0.5 rounded bg-black/50">Enter/M</kbd>.
                  </li>
                  <li>
                    <strong>🎮 Dual-Gamepad (Spieler 1 & Spieler 2):</strong>
                    <br />• <em>Im Kampf (Arena):</em> Linker Stick / D-Pad = 360°-Bewegung · Rechter Stick = optionales Twin-Stick-Zielen ·{' '}
                    <strong>A / X / RB / RT</strong> = Angriff! (GP1 = Light/P1, GP2 = Dark/P2).
                    <br />• <em>Auf dem Brett & in Menüs:</em> Der aktive Spieler erhält einen <strong>Zauberkreis-Mauszeiger</strong> (Linker Stick / Steuerkreuz) für alle Felder, Figuren & Buttons ·{' '}
                    <strong>A</strong> = Klicken/Auswählen · <strong>B</strong> = Abbrechen · <strong>Y</strong> = Zauberbuch ·{' '}
                    <strong>Rechter Stick</strong> = Kamera frei drehen · <strong>L1 / L2</strong> = Heran- / Herauszoomen.
                  </li>
                  <li>
                    <strong>Glockentöne:</strong> Hohe Glocke = Light-Angriff bereit · Tiefe Bronze-Glocke = Dark-Angriff bereit.
                  </li>
                </ul>
              </div>
              <div className="p-3.5 rounded-xl bg-white/5 border border-white/10">
                <h3 className="font-display font-bold text-amber-200 mb-1">
                  Phasing-Barrieren & Enhanced 3D Arena-Fallen
                </h3>
                <ul className="list-disc pl-5 space-y-1 text-slate-300">
                  <li><strong>Phasing-Monolithen:</strong> Solide (blockt alle & Schüsse) → Pulsierend (verlangsamt Bodenfiguren, Schüsse fliegen durch) → Versunken (komplett frei).</li>
                  <li><strong>Lava-Spalten (Vulkan-Geysire):</strong> Kündigen sich deutlich an (Telegraph) und verletzen beim Ausbruch <strong>alle Einheiten</strong> (auch fliegende!).</li>
                  <li><strong>Stachelplatten:</strong> Kündigen sich deutlich an (Telegraph) und verletzen Bodenfiguren.</li>
                  <li><strong>Wasser-/Sumpfzonen:</strong> Verlangsamen Bodenfiguren.</li>
                  <li><strong>Zerstörbare Kristalle:</strong> Bieten Deckung, bekommen Risse und zerbersten bei Treffern.</li>
                  <li><strong>Flug-Regel:</strong> Fliegende Einheiten ignorieren <strong>Stachelplatten &amp; Wasserzonen</strong>, werden jedoch von <strong>hochspritzenden Lava-Ausbrüchen</strong>, hohen soliden Säulen/Kristallen und Sudden-Death-Lava getroffen.</li>
                  <li><strong>🔥 Arena Sudden Death (Standard: Ein):</strong> Lebt nach <strong>30 Sekunden</strong> noch niemand allein, frisst sich glühende Lava binnen 30 s gleichmäßig von allen 4 Rändern nach innen und verursacht bei <strong>allen Einheiten</strong> (auch fliegenden) <strong>−1 HP/Sek.</strong></li>
                </ul>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
