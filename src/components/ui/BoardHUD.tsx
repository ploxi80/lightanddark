import React from 'react';
import { useArchonStore } from '../../game/store';
import {
  getColorBonus,
  getLivingPieces,
  getLuminanceLabel,
  getPieceAt,
  getPieceCombatHp,
  getPowerPointCounts,
  getTile,
  getTileLuminance,
} from '../../game/board';
import { canFactionCastAnySpell } from '../../game/spells';
import { getUnitDef } from '../../game/units';
import { SettingsBar } from './SettingsBar';

interface BoardHUDProps {
  connectedGamepads?: number[];
}

export const BoardHUD: React.FC<BoardHUDProps> = ({ connectedGamepads = [] }) => {
  const phase = useArchonStore((s) => s.phase);
  const currentTurn = useArchonStore((s) => s.currentTurn);
  const cycleTurn = useArchonStore((s) => s.cycleTurn);
  const luminancePhase = useArchonStore((s) => s.luminancePhase);
  const luminanceDirection = useArchonStore((s) => s.luminanceDirection);
  const pendingPeakReverse = useArchonStore((s) => s.pendingPeakReverse);
  const pieces = useArchonStore((s) => s.pieces);
  const spellsUsed = useArchonStore((s) => s.spellsUsed);
  const homePpDrain = useArchonStore((s) => s.homePpDrain);
  const hoveredTile = useArchonStore((s) => s.hoveredTile);
  const selectedPieceId = useArchonStore((s) => s.selectedPieceId);
  const logs = useArchonStore((s) => s.logs);
  const aiThinking = useArchonStore((s) => s.aiThinking);
  const turnBannerSeq = useArchonStore((s) => s.turnBannerSeq);
  const isHumanTurn = useArchonStore((s) => s.isHumanTurn);
  const setSpellPanelOpen = useArchonStore((s) => s.setSpellPanelOpen);

  if (phase !== 'board' && phase !== 'spell_target') return null;

  const ppCounts = getPowerPointCounts(pieces);
  const lightLiving = getLivingPieces(pieces, 'light').length;
  const darkLiving = getLivingPieces(pieces, 'dark').length;
  const canCast = isHumanTurn() && canFactionCastAnySpell(pieces, currentTurn, spellsUsed);

  const inspectCoord = hoveredTile;
  const inspectedTile = inspectCoord ? getTile(inspectCoord.col, inspectCoord.row) : null;
  const inspectedPiece =
    inspectCoord
      ? getPieceAt(pieces, inspectCoord.col, inspectCoord.row)
      : pieces.find((p) => p.id === selectedPieceId);

  const isLightTurn = currentTurn === 'light';

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-3 sm:p-4">
      {/* Top Bar: symmetric 3-column grid on desktop locks the center luminance bar strictly to 50% viewport center */}
      <div className="flex flex-wrap items-start justify-between gap-2 lg:grid lg:grid-cols-[1fr_auto_1fr]">
        {/* Turn & Score Banner */}
        <div
          key={`hud-turn-${turnBannerSeq}`}
          className={`pointer-events-auto lg:justify-self-start rounded-2xl px-3 sm:px-4 py-2 sm:py-2.5 flex flex-wrap sm:flex-nowrap items-center gap-2.5 sm:gap-4 max-w-full ${
            isLightTurn
              ? 'panel-light turn-hud-pulse-light'
              : 'panel-dark turn-hud-pulse-dark'
          }`}
        >
          <div className="min-w-0 sm:min-w-[176px]">
            <div className="text-[10px] uppercase tracking-widest text-slate-400 whitespace-nowrap">
              Zyklus {cycleTurn} {aiThinking ? '• KI denkt…' : ''}
            </div>
            <div
              className={`font-display text-sm sm:text-lg font-bold whitespace-nowrap ${
                isLightTurn ? 'text-amber-200' : 'text-rose-300'
              }`}
            >
              {isLightTurn ? '☀ Licht am Zug' : '☾ Dunkelheit am Zug'}
            </div>
          </div>

          <div className="hidden sm:block h-8 w-px bg-white/10" />

          <div className="flex items-center gap-2.5 sm:gap-3 text-xs tabular-nums">
            <div className="text-center min-w-[64px] sm:min-w-[74px]">
              <div className="text-[10px] text-amber-300/80 uppercase">Light</div>
              <div className="font-bold text-amber-100 whitespace-nowrap">
                {lightLiving} Fig · {ppCounts.light}/5 PP
              </div>
            </div>
            <div className="text-center min-w-[64px] sm:min-w-[74px]">
              <div className="text-[10px] text-rose-300/80 uppercase">Dark</div>
              <div className="font-bold text-rose-100 whitespace-nowrap">
                {darkLiving} Fig · {ppCounts.dark}/5 PP
              </div>
            </div>
          </div>

          {connectedGamepads.length > 0 && (
            <>
              <div className="h-8 w-px bg-white/10 hidden md:block" />
              <div className="hidden md:flex items-center gap-1">
                {connectedGamepads.map((idx) => (
                  <span
                    key={idx}
                    className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-sky-500/20 border border-sky-400/50 text-sky-200"
                  >
                    🎮 GP{idx + 1}
                  </span>
                ))}
              </div>
            </>
          )}
        </div>

        {/* Luminance Cycle Indicator (fixed width & dead-center locked) */}
        <div className="pointer-events-auto lg:justify-self-center panel-glass rounded-2xl px-4 py-2 flex flex-col items-center w-[252px]">
          <div className="flex items-center justify-center gap-2 text-[11px] font-semibold whitespace-nowrap">
            <span className="text-amber-200">☀</span>
            <span className="text-slate-200">{getLuminanceLabel(luminancePhase)}</span>
            <span className="text-purple-300">
              {pendingPeakReverse ? '⚡ Peak Reverse!' : luminanceDirection === 1 ? '→' : '←'}
            </span>
          </div>
          <div className="flex items-center gap-1.5 mt-1.5">
            {[0, 1, 2, 3, 4, 5].map((step) => {
              const active = step === luminancePhase;
              const colors = [
                'bg-[#f5efe2]',
                'bg-[#cfc6bd]',
                'bg-[#9b90a6]',
                'bg-[#67597d]',
                'bg-[#3e2f59]',
                'bg-[#191129]',
              ];
              return (
                <div
                  key={step}
                  className={`h-2.5 w-6 rounded-full border transition-all ${colors[step]} ${
                    active
                      ? 'border-amber-300 scale-110 shadow-[0_0_10px_rgba(251,191,36,0.85)]'
                      : 'border-white/20 opacity-65'
                  }`}
                />
              );
            })}
          </div>
        </div>

        <div className="lg:justify-self-end">
          <SettingsBar />
        </div>
      </div>

      {/* Bottom Area: Unit Inspector + Spell Button + Action Log */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-end justify-between gap-2 sm:gap-3">
        {/* Left: Hover / Selected Unit Inspector Card */}
        <div className="pointer-events-auto w-full sm:w-72 md:w-80">
          {inspectedPiece ? (
            (() => {
              const def = getUnitDef(inspectedPiece.unitId);
              const tile = getTile(inspectedPiece.col, inspectedPiece.row);
              const hp = getPieceCombatHp(inspectedPiece, tile, luminancePhase, homePpDrain);
              return (
                <div
                  className={`rounded-2xl p-3.5 ${
                    inspectedPiece.faction === 'light' ? 'panel-light' : 'panel-dark'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="font-display font-bold text-base text-alabaster flex items-center gap-1.5">
                        {def.name}
                        {inspectedPiece.imprisoned && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-sky-500/25 border border-sky-400/50 text-sky-200 font-sans">
                            Imprisoned
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-300">
                        Feld {tile.label} {tile.isPowerPoint ? '• ★ Power Point' : ''}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-sm font-bold text-emerald-300">
                        {hp.startHp} / {hp.maxHp} HP
                      </div>
                      <div className="text-[10px] text-amber-300">
                        Farbbonus +{hp.bonus} HP
                      </div>
                    </div>
                  </div>

                  {/* HP bar */}
                  <div className="w-full h-1.5 bg-black/50 rounded-full overflow-hidden mt-2">
                    <div
                      className="h-full bg-gradient-to-r from-emerald-500 to-lime-300 transition-all"
                      style={{ width: `${Math.min(100, (hp.startHp / hp.maxHp) * 100)}%` }}
                    />
                  </div>

                  <div className="grid grid-cols-3 gap-1.5 mt-2.5 text-[11px] text-slate-200">
                    <div className="bg-black/30 rounded-lg px-2 py-1">
                      <div className="text-[9px] text-slate-400 uppercase">Bewegung</div>
                      <div className="font-semibold capitalize">
                        {def.moveType} {def.moveRange}
                      </div>
                    </div>
                    <div className="bg-black/30 rounded-lg px-2 py-1">
                      <div className="text-[9px] text-slate-400 uppercase">Waffe</div>
                      <div className="font-semibold truncate">{def.weaponName}</div>
                    </div>
                    <div className="bg-black/30 rounded-lg px-2 py-1">
                      <div className="text-[9px] text-slate-400 uppercase">Schaden</div>
                      <div className="font-semibold">
                        {def.minDamage ? `${def.minDamage}-${def.damage}` : def.damage}
                      </div>
                    </div>
                  </div>
                  <p className="text-[11px] text-slate-300/90 mt-2 leading-snug">
                    {def.description}
                  </p>
                </div>
              );
            })()
          ) : inspectedTile ? (
            <div className="panel-glass rounded-2xl p-3 text-xs">
              <div className="font-display font-bold text-amber-200 flex items-center justify-between">
                <span>
                  Feld {inspectedTile.label}{' '}
                  {inspectedTile.isPowerPoint ? '★ Power Point' : ''}
                </span>
                <span className="text-[10px] uppercase text-slate-300 font-sans">
                  {inspectedTile.type === 'light'
                    ? 'Permanent Hell'
                    : inspectedTile.type === 'dark'
                    ? 'Permanent Dunkel'
                    : `Shifting (${getTileLuminance(inspectedTile, luminancePhase)}/5)`}
                </span>
              </div>
              <div className="mt-1.5 flex justify-between text-[11px] text-slate-300">
                <span>
                  Light Bonus: +
                  {getColorBonus('light', inspectedTile, luminancePhase, homePpDrain)} HP
                </span>
                <span>
                  Dark Bonus: +
                  {getColorBonus('dark', inspectedTile, luminancePhase, homePpDrain)} HP
                </span>
              </div>
            </div>
          ) : (
            <div className="panel-glass rounded-xl px-3 py-2 text-[11px] text-slate-400">
              Wähle eine eigene Figur zum Ziehen oder fahre über ein Feld für Details.
            </div>
          )}
        </div>

        {/* Center: Cast Spell Action Button */}
        {phase === 'board' && canCast && !aiThinking && (
          <button
            onClick={() => setSpellPanelOpen(true)}
            className={`pointer-events-auto px-5 py-2.5 rounded-2xl font-display font-bold text-sm tracking-wide shadow-xl transition transform hover:scale-105 ${
              isLightTurn
                ? 'bg-gradient-to-r from-amber-500 to-yellow-400 text-slate-950 shadow-amber-500/30'
                : 'bg-gradient-to-r from-purple-700 to-rose-600 text-white shadow-rose-600/35'
            }`}
          >
            ✦ Zauber wirken ({isLightTurn ? 'Wizard' : 'Sorceress'})
          </button>
        )}

        {/* Right: Compact Action Log */}
        <div className="pointer-events-auto hidden lg:block w-72 panel-glass rounded-2xl p-2.5 max-h-36 overflow-y-auto custom-scroll">
          <div className="text-[10px] uppercase tracking-wider text-amber-300/70 mb-1">
            Chronik
          </div>
          <div className="space-y-1 text-[11px]">
            {logs.slice(0, 8).map((entry) => (
              <div
                key={entry.id}
                className={
                  entry.tone === 'combat'
                    ? 'text-rose-300'
                    : entry.tone === 'spell'
                    ? 'text-purple-300'
                    : entry.tone === 'light'
                    ? 'text-amber-200'
                    : entry.tone === 'dark'
                    ? 'text-fuchsia-200'
                    : 'text-slate-300'
                }
              >
                <span className="text-slate-500 mr-1">[{entry.cycleTurn}]</span>
                {entry.text}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
