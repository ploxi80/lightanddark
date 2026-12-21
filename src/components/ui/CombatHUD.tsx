import React from 'react';
import { useArchonStore } from '../../game/store';
import { getUnitDef } from '../../game/units';
import { CombatHudSnapshot } from '../three/CombatArenaScene';
import { SettingsBar } from './SettingsBar';

interface CombatHUDProps {
  snapshot: CombatHudSnapshot | null;
  paused: boolean;
  onTogglePause: () => void;
  connectedGamepads?: number[];
}

export const CombatHUD: React.FC<CombatHUDProps> = ({
  snapshot,
  paused,
  onTogglePause,
  connectedGamepads = [],
}) => {
  const phase = useArchonStore((s) => s.phase);
  const renderMode = useArchonStore((s) => s.renderMode);
  const combatSetup = useArchonStore((s) => s.combatSetup);
  const arenaMode = useArchonStore((s) => s.arenaMode);
  const aimMode = useArchonStore((s) => s.aimMode);
  const gameMode = useArchonStore((s) => s.gameMode);

  if (phase !== 'combat' || !combatSetup) return null;

  const { attacker, defender, tileLabel, tileLuminance } = combatSetup;
  const attDef = getUnitDef(attacker.unitId);
  const defDef = getUnitDef(defender.unitId);
  const attEffDef = getUnitDef(attacker.copiedUnitId ?? attacker.unitId);
  const defEffDef = getUnitDef(defender.copiedUnitId ?? defender.unitId);

  const attHp = snapshot ? snapshot.attackerHp : attacker.startHp;
  const defHp = snapshot ? snapshot.defenderHp : defender.startHp;
  const attCd = snapshot ? snapshot.attackerCooldownRatio : 0;
  const defCd = snapshot ? snapshot.defenderCooldownRatio : 0;
  const attInvuln = snapshot?.attackerInvulnerable ?? false;
  const defInvuln = snapshot?.defenderInvulnerable ?? false;

  const biomeName =
    tileLuminance <= 1
      ? '☀ Marmor-Tempelhof (Hell)'
      : tileLuminance <= 3
      ? '☁ Moosiger Graustein (Mittel)'
      : '🔥 Obsidian-Kessel (Dunkel)';

  // Place Light on left, Dark on right for visual consistency
  const leftIsAttacker = attacker.originalFaction === 'light';
  const leftData = leftIsAttacker
    ? { part: attacker, def: attDef, eff: attEffDef, hp: attHp, cd: attCd, invuln: attInvuln }
    : { part: defender, def: defDef, eff: defEffDef, hp: defHp, cd: defCd, invuln: defInvuln };
  const rightData = leftIsAttacker
    ? { part: defender, def: defDef, eff: defEffDef, hp: defHp, cd: defCd, invuln: defInvuln }
    : { part: attacker, def: attDef, eff: attEffDef, hp: attHp, cd: attCd, invuln: attInvuln };

  const outcome = snapshot?.outcome;
  const isRevealing = snapshot ? snapshot.isRevealing : true;
  const countdownRemaining = snapshot ? snapshot.countdownRemaining : 3;
  const countdownNum = !isRevealing && countdownRemaining > 0 ? Math.ceil(countdownRemaining) : 0;
  const showFightBanner = !isRevealing && Boolean(snapshot?.showFightBanner);
  const suddenDeathEnabled = snapshot?.suddenDeathEnabled ?? false;
  const suddenDeathActive = Boolean(snapshot?.suddenDeathActive);
  const suddenDeathProgress = snapshot?.suddenDeathProgress ?? 0;
  const suddenDeathPercent = Math.round(suddenDeathProgress * 100);
  const elapsedSec = snapshot?.elapsed ?? 0;
  const showSuddenDeathBanner =
    suddenDeathActive && elapsedSec >= 30 && elapsedSec < 32.4;
  const suddenDeathBannerAlpha = showSuddenDeathBanner
    ? elapsedSec < 30.22
      ? Math.max(0, Math.min(1, (elapsedSec - 30) / 0.22))
      : elapsedSec > 31.9
      ? Math.max(0, Math.min(1, (32.4 - elapsedSec) / 0.5))
      : 1
    : 0;
  const is2D = renderMode === '2d';
  const suddenDeathCountdownSec =
    suddenDeathEnabled && !suddenDeathActive && elapsedSec >= 20
      ? Math.max(1, Math.ceil(30 - elapsedSec))
      : null;

  return (
    <>
      {/* Subtle Screen-Edge Ember Glow on Sudden Death Start (0% center obstruction) */}
      {!paused && !outcome && countdownNum === 0 && showSuddenDeathBanner && (
        <div
          className="pointer-events-none fixed inset-0 z-10 sudden-death-edge-pulse"
          style={{
            opacity: suddenDeathBannerAlpha,
            background:
              'radial-gradient(ellipse at center, transparent 62%, rgba(234, 88, 12, 0.2) 86%, rgba(220, 38, 38, 0.42) 100%)',
            boxShadow: 'inset 0 0 42px rgba(249, 115, 22, 0.34)',
          }}
        />
      )}

      <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-3 sm:p-4">
        {/* Top Dual Combat Health Bars */}
        <div className="combat-hud-enter-top relative flex flex-col gap-2">
        <div className="flex items-start justify-between gap-2 sm:gap-3">
          {/* LEFT (Light / Light-controlled Elemental) */}
          <div className="pointer-events-auto flex-1 min-w-0 max-w-md panel-light rounded-2xl p-2.5 sm:p-3">
            <div className="flex items-center justify-between gap-1.5 text-xs">
              <div className="font-display font-bold text-sm sm:text-base text-amber-200 flex items-center gap-1.5 min-w-0 truncate">
                <span className="truncate">{leftData.def.name}</span>
                {leftData.part.copiedUnitId && (
                  <span className="text-[10px] font-sans px-1.5 py-0.5 rounded bg-fuchsia-500/30 text-fuchsia-200 shrink-0">
                    → {leftData.eff.name}
                  </span>
                )}
                {leftData.invuln && (
                  <span className="text-[10px] font-sans px-1.5 py-0.5 rounded bg-amber-400/30 text-amber-100 animate-pulse shrink-0">
                    Unverwundbar!
                  </span>
                )}
              </div>
              <div className="font-bold text-amber-100 whitespace-nowrap shrink-0">
                {leftData.hp.toFixed(1)} / {leftData.part.maxHp} HP
              </div>
            </div>
            <div className="w-full h-3 bg-black/60 rounded-full overflow-hidden mt-1.5 border border-amber-400/30">
              <div
                className="h-full bg-gradient-to-r from-amber-400 via-yellow-300 to-emerald-400 transition-all duration-75"
                style={{
                  width: `${Math.max(0, Math.min(100, (leftData.hp / leftData.part.maxHp) * 100))}%`,
                }}
              />
            </div>
            <div className="flex items-center justify-between mt-1.5 text-[11px] text-slate-300">
              <span>
                {leftData.eff.weaponName} • Bonus +{leftData.part.colorBonus} HP
              </span>
              <span
                className={
                  leftData.cd <= 0.02
                    ? 'text-amber-300 font-bold'
                    : 'text-slate-400'
                }
              >
                {leftData.cd <= 0.02 ? '🔔 Bereit!' : 'Läd…'}
              </span>
            </div>
          </div>

          {/* CENTER Arena Info + Pause */}
          <div className="pointer-events-auto hidden md:flex flex-col items-center gap-1.5">
            <div
              className={`panel-glass rounded-xl px-3.5 py-1.5 text-center transition ${
                suddenDeathActive ? 'border-orange-400/75 shadow-[0_0_16px_rgba(249,115,22,0.35)]' : ''
              }`}
            >
              <div className="text-[10px] uppercase tracking-widest text-amber-300/80">
                Arena • Feld {tileLabel}
              </div>
              <div className="text-xs font-semibold text-alabaster">{biomeName}</div>
              {suddenDeathActive ? (
                <div className="text-[10px] font-bold text-orange-300 animate-pulse mt-0.5">
                  🔥 Sudden Death · {suddenDeathPercent}% Lava (−1 HP/s)
                </div>
              ) : suddenDeathCountdownSec !== null ? (
                <div className="text-[10px] font-semibold text-amber-300 mt-0.5">
                  🔥 Lava startet in {suddenDeathCountdownSec} s
                </div>
              ) : (
                <div className="text-[10px] text-slate-400">
                  {arenaMode === 'enhanced'
                    ? 'Phasing-Barrieren + Fallen aktiv'
                    : 'Classic Arena (nur Barrieren)'}
                </div>
              )}
            </div>
            <div className="flex items-center gap-1.5">
              <button
                onClick={onTogglePause}
                className="panel-glass px-3 py-1 rounded-lg text-xs font-semibold text-amber-200 hover:bg-white/10 transition"
              >
                {paused ? '▶ Weiter' : '⏸ Pause'}
              </button>
              <SettingsBar />
            </div>
          </div>

          {/* RIGHT (Dark / Dark-controlled Elemental) */}
          <div className="pointer-events-auto flex-1 min-w-0 max-w-md panel-dark rounded-2xl p-2.5 sm:p-3">
            <div className="flex items-center justify-between gap-1.5 text-xs">
              <div className="font-bold text-rose-100 whitespace-nowrap shrink-0">
                {rightData.hp.toFixed(1)} / {rightData.part.maxHp} HP
              </div>
              <div className="font-display font-bold text-sm sm:text-base text-rose-300 flex items-center gap-1.5 min-w-0 truncate">
                {rightData.invuln && (
                  <span className="text-[10px] font-sans px-1.5 py-0.5 rounded bg-amber-400/30 text-amber-100 animate-pulse shrink-0">
                    Unverwundbar!
                  </span>
                )}
                {rightData.part.copiedUnitId && (
                  <span className="text-[10px] font-sans px-1.5 py-0.5 rounded bg-fuchsia-500/30 text-fuchsia-200 shrink-0">
                    → {rightData.eff.name}
                  </span>
                )}
                <span className="truncate">{rightData.def.name}</span>
              </div>
            </div>
            <div className="w-full h-3 bg-black/60 rounded-full overflow-hidden mt-1.5 border border-rose-500/35">
              <div
                className="h-full ml-auto bg-gradient-to-l from-rose-500 via-fuchsia-500 to-purple-400 transition-all duration-75"
                style={{
                  width: `${Math.max(0, Math.min(100, (rightData.hp / rightData.part.maxHp) * 100))}%`,
                }}
              />
            </div>
            <div className="flex items-center justify-between mt-1.5 text-[11px] text-slate-300">
              <span
                className={
                  rightData.cd <= 0.02
                    ? 'text-rose-300 font-bold'
                    : 'text-slate-400'
                }
              >
                {rightData.cd <= 0.02 ? '🔔 Bereit!' : 'Läd…'}
              </span>
              <span>
                Bonus +{rightData.part.colorBonus} HP • {rightData.eff.weaponName}
              </span>
            </div>
          </div>
        </div>

        {/* Mobile Compact Combat Controls Bar (always accessible on < 768px!) */}
        <div className="pointer-events-auto flex md:hidden flex-wrap items-center justify-center gap-1.5">
          <button
            onClick={onTogglePause}
            className="panel-glass px-2.5 py-1 rounded-lg text-xs font-semibold text-amber-200 hover:bg-white/10 transition"
          >
            {paused ? '▶ Weiter' : '⏸ Pause'}
          </button>
          <SettingsBar />
        </div>

        {/* Non-blocking Top-Anchored "KAMPF!" Callout (never obscures arena center!) */}
        {!paused && !outcome && countdownNum === 0 && showFightBanner && (
          <div className="pointer-events-none absolute top-full left-1/2 -translate-x-1/2 mt-2 z-30 flex justify-center w-max max-w-[92vw]">
            <div className="fight-callout-pop rounded-full border border-amber-300/70 bg-amber-950/40 px-7 py-1.5 shadow-[0_0_24px_rgba(251,191,36,0.45)]">
              <div className="font-display text-xl sm:text-2xl font-black tracking-[0.22em] text-amber-200 drop-shadow-[0_2px_8px_rgba(0,0,0,0.95)] whitespace-nowrap">
                ⚔ KAMPF! ⚔
              </div>
            </div>
          </div>
        )}

        {/* Slim Semi-Transparent Sudden Death Top Alert (no blur, extra compact in 2D, never blocks arena center) */}
        {!paused && !outcome && countdownNum === 0 && showSuddenDeathBanner && (
          <div
            className="pointer-events-none absolute top-full left-1/2 -translate-x-1/2 mt-1.5 z-30 flex justify-center w-max max-w-[92vw]"
            style={{ opacity: suddenDeathBannerAlpha }}
          >
            <div
              className={`rounded-full border text-center transition-opacity ${
                is2D
                  ? 'px-3 py-0.5 border-orange-400/55 bg-red-950/30 shadow-[0_0_14px_rgba(249,115,22,0.35)]'
                  : 'px-4 py-1 border-orange-400/60 bg-red-950/38 shadow-[0_0_18px_rgba(249,115,22,0.42)]'
              }`}
            >
              <div
                className={`flex items-center justify-center gap-1.5 whitespace-nowrap font-display font-bold tracking-wider text-orange-200 drop-shadow-[0_1px_4px_rgba(0,0,0,0.95)] ${
                  is2D ? 'text-[11px] sm:text-xs' : 'text-xs sm:text-sm'
                }`}
              >
                <span>🔥 SUDDEN DEATH</span>
                <span className="text-orange-300/60">·</span>
                <span
                  className={`font-sans font-semibold tracking-normal text-amber-100/95 ${
                    is2D ? 'text-[10px] sm:text-[11px]' : 'text-[11px] sm:text-xs'
                  }`}
                >
                  Lava breitet sich aus (−1 HP/s)
                </span>
              </div>
            </div>
          </div>
        )}

        {/* Compact Mobile Sudden Death Badge (anchored under top bar instead of arena center) */}
        {!paused && !outcome && suddenDeathActive && !showSuddenDeathBanner && (
          <div className="pointer-events-none md:hidden absolute top-full left-1/2 -translate-x-1/2 mt-1.5 z-20 rounded-full border border-orange-400/55 bg-red-950/35 px-3 py-0.5 text-[10px] font-bold text-orange-200 whitespace-nowrap drop-shadow-[0_1px_3px_rgba(0,0,0,0.9)]">
            🔥 Sudden Death · {suddenDeathPercent}% Lava (−1 HP/s)
          </div>
        )}
      </div>

      {/* Center Countdown / Fight / KO / Pause Banner */}
      {!paused && !outcome && !isRevealing && countdownNum > 0 && (
        <div className="pointer-events-none self-center flex flex-col items-center gap-2">
          <div className="panel-glass border-amber-400/50 rounded-2xl px-6 py-2 text-xs sm:text-sm font-display font-bold tracking-wider text-amber-200 uppercase shadow-xl">
            {leftData.def.name} <span className="text-slate-400 mx-1.5">vs.</span>{' '}
            <span className="text-rose-300">{rightData.def.name}</span>
          </div>
          <div
            key={countdownNum}
            className="combat-countdown-pop w-28 h-28 rounded-full panel-glass border-2 border-amber-300/75 flex items-center justify-center shadow-2xl"
          >
            <span className="font-display text-6xl font-black text-amber-200 drop-shadow-[0_0_18px_rgba(251,191,36,0.75)]">
              {countdownNum}
            </span>
          </div>
        </div>
      )}

      {outcome && (
        <div className="self-center panel-glass border-amber-400/60 rounded-2xl px-8 py-4 text-center shadow-2xl animate-pulse">
          <div className="font-display text-2xl font-bold text-amber-200">
            {outcome.winner === 'double_ko'
              ? '⚔ DOPPEL-K.O.!'
              : outcome.winner === 'attacker'
              ? `⚔ ${attDef.name} SIEGT!`
              : `🛡 ${defDef.name} VERTEIDIGT!`}
          </div>
          <div className="text-xs text-slate-300 mt-1">Rückkehr zum Spielbrett…</div>
        </div>
      )}

      {paused && !outcome && (
        <div className="pointer-events-auto self-center panel-glass rounded-2xl px-8 py-5 text-center">
          <div className="font-display text-2xl font-bold text-amber-200 mb-3">
            Kampf pausiert
          </div>
          <button
            onClick={onTogglePause}
            className="px-5 py-2 rounded-xl bg-amber-400 text-slate-950 font-bold text-sm hover:bg-amber-300 transition"
          >
            Kampf fortsetzen
          </button>
        </div>
      )}

      {/* Bottom Controls Legend (Keyboard + Mouse + Dual Gamepad) */}
      <div className="combat-hud-enter-bottom flex flex-wrap items-center justify-center gap-2">
        <div className="panel-glass rounded-xl px-4 py-2 text-[11px] text-slate-200 flex flex-wrap items-center justify-center gap-x-5 gap-y-1">
          {gameMode === '2p_local' ? (
            <>
              <span>
                <strong className="text-amber-300">Light (P1):</strong> WASD + Space/F ·{' '}
                <span className="text-sky-300">🎮 GP1 Stick + A/RT</span>
              </span>
              <span>
                <strong className="text-rose-300">Dark (P2):</strong> Pfeiltasten + Enter/M ·{' '}
                <span className="text-sky-300">🎮 GP2 Stick + A/RT</span>
              </span>
            </>
          ) : gameMode === 'ai_vs_ai' ? (
            <span className="text-purple-200">
              KI vs KI Demo — Echtzeit-Duell läuft automatisch
            </span>
          ) : (
            <span>
              <strong className="text-amber-300">Steuerung:</strong> WASD / Pfeile + Space/F ·{' '}
              Maus-Zielen + Linksklick ·{' '}
              <span className="text-sky-300">🎮 Gamepad (Links=Bewegen, Rechts=Zielen, A/RT=Feuer)</span>
            </span>
          )}

          {aimMode === 'eight_way' && (
            <span className="px-2 py-0.5 rounded-md bg-amber-400/20 border border-amber-300/40 text-amber-200 font-semibold">
              🧭 8-Wege-Schuss
            </span>
          )}

          {connectedGamepads.length > 0 && (
            <span className="text-emerald-300 font-semibold">
              Aktiv: {connectedGamepads.map((i) => `GP${i + 1}`).join(', ')}
            </span>
          )}
        </div>
      </div>
      </div>
    </>
  );
};
