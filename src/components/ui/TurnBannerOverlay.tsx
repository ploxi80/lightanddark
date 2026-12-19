import React, { useEffect, useRef, useState } from 'react';
import { useArchonStore } from '../../game/store';
import { getLuminanceLabel } from '../../game/board';
import { soundManager } from '../../audio/sound';
import { Faction, TurnBannerSource } from '../../game/types';

interface ActiveBannerSnapshot {
  seq: number;
  faction: Faction;
  cycleTurn: number;
  luminancePhase: number;
  peak: Faction | null;
  isAi: boolean;
}

type BannerStage = 'showing' | 'exiting' | 'exiting_fast';

const LIGHT_SPARKS: ReadonlyArray<{ x: string; y: string; color: string; size: number; delay: number }> = [
  { x: '-64px', y: '-44px', color: '#fef08a', size: 5, delay: 0 },
  { x: '68px', y: '-42px', color: '#fde047', size: 5, delay: 18 },
  { x: '-78px', y: '6px', color: '#fffbeb', size: 4.5, delay: 10 },
  { x: '80px', y: '10px', color: '#fbbf24', size: 4.5, delay: 25 },
  { x: '-48px', y: '52px', color: '#fde047', size: 4.5, delay: 32 },
  { x: '52px', y: '50px', color: '#f59e0b', size: 4.5, delay: 14 },
  { x: '-22px', y: '-68px', color: '#ffffff', size: 4, delay: 28 },
  { x: '24px', y: '-66px', color: '#fef08a', size: 4, delay: 8 },
];

const DARK_SPARKS: ReadonlyArray<{ x: string; y: string; color: string; size: number; delay: number }> = [
  { x: '-64px', y: '-44px', color: '#fb7185', size: 5, delay: 0 },
  { x: '68px', y: '-42px', color: '#c084fc', size: 5, delay: 18 },
  { x: '-78px', y: '6px', color: '#f43f5e', size: 4.5, delay: 10 },
  { x: '80px', y: '10px', color: '#a855f7', size: 4.5, delay: 25 },
  { x: '-48px', y: '52px', color: '#e11d48', size: 4.5, delay: 32 },
  { x: '52px', y: '50px', color: '#e879f9', size: 4.5, delay: 14 },
  { x: '-22px', y: '-68px', color: '#fda4af', size: 4, delay: 28 },
  { x: '24px', y: '-66px', color: '#c084fc', size: 4, delay: 8 },
];

export function getTurnBannerDelayMs(source: TurnBannerSource | null): number {
  switch (source) {
    case 'new_game':
      return 60;
    case 'combat':
      return 100;
    case 'spell':
      return 260;
    case 'move':
    default:
      return 250;
  }
}

const BANNER_HOLD_TOTAL_MS = 840;
const BANNER_EXIT_MS = 340;
const BANNER_EXIT_FAST_MS = 200;

const LightTurnEmblem: React.FC = () => (
  <svg
    viewBox="-70 -70 140 140"
    className="w-[78px] h-[78px] sm:w-[92px] sm:h-[92px] overflow-visible"
    aria-hidden="true"
  >
    <defs>
      <linearGradient id="lightLanceGrad" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#ffffff" />
        <stop offset="35%" stopColor="#fef08a" />
        <stop offset="72%" stopColor="#f59e0b" />
        <stop offset="100%" stopColor="#b45309" />
      </linearGradient>
      <linearGradient id="lightDiagGrad" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#fef9c3" />
        <stop offset="55%" stopColor="#fbbf24" />
        <stop offset="100%" stopColor="#92400e" />
      </linearGradient>
      <radialGradient id="lightCoreGrad" cx="45%" cy="40%" r="60%">
        <stop offset="0%" stopColor="#ffffff" />
        <stop offset="42%" stopColor="#fef08a" />
        <stop offset="78%" stopColor="#f59e0b" />
        <stop offset="100%" stopColor="#78350f" />
      </radialGradient>
      <filter id="lightEmblemGlow" x="-35%" y="-35%" width="170%" height="170%">
        <feGaussianBlur stdDeviation="3.2" result="blur" />
        <feMerge>
          <feMergeNode in="blur" />
          <feMergeNode in="SourceGraphic" />
        </feMerge>
      </filter>
    </defs>

    {/* Outer Rotating Arcane Solar Halo */}
    <g className="magic-spin-cw" opacity="0.88">
      <circle
        cx="0"
        cy="0"
        r="59"
        fill="none"
        stroke="#fde047"
        strokeWidth="1.5"
        strokeDasharray="9 6"
        opacity="0.75"
      />
      <circle
        cx="0"
        cy="0"
        r="51"
        fill="none"
        stroke="#fbbf24"
        strokeWidth="1"
        opacity="0.45"
      />
      <polygon
        points="0,-55 55,0 0,55 -55,0"
        fill="none"
        stroke="#fef08a"
        strokeWidth="1"
        opacity="0.4"
      />
    </g>

    {/* Fine Starburst Sub-Rays (8 slender gilded needles) */}
    <g opacity="0.78">
      {[22.5, 67.5, 112.5, 157.5, 202.5, 247.5, 292.5, 337.5].map((deg) => (
        <polygon
          key={deg}
          points="0,-41 2.2,-18 0,-14 -2.2,-18"
          fill="#fef08a"
          transform={`rotate(${deg})`}
        />
      ))}
    </g>

    {/* 4 Diagonal Faceted Solar Rays */}
    <g filter="url(#lightEmblemGlow)">
      {[45, 135, 225, 315].map((deg) => (
        <polygon
          key={deg}
          points="0,-49 6.5,-20 0,-14 -6.5,-20"
          fill="url(#lightDiagGrad)"
          stroke="#fffbeb"
          strokeWidth="0.9"
          transform={`rotate(${deg})`}
        />
      ))}
    </g>

    {/* 4 Cardinal Long Solar Lances */}
    <g filter="url(#lightEmblemGlow)">
      {[0, 90, 180, 270].map((deg) => (
        <g key={deg} transform={`rotate(${deg})`}>
          <polygon
            points="0,-63 8,-22 0,-15 -8,-22"
            fill="url(#lightLanceGrad)"
            stroke="#fffbeb"
            strokeWidth="1.1"
            strokeLinejoin="round"
          />
          <line x1="0" y1="-58" x2="0" y2="-22" stroke="#ffffff" strokeWidth="1.1" opacity="0.85" />
        </g>
      ))}
    </g>

    {/* Central Sun Medallion & Inner Crystal Flare */}
    <circle
      cx="0"
      cy="0"
      r="21"
      fill="#1b1408"
      stroke="#fde047"
      strokeWidth="2.4"
      filter="url(#lightEmblemGlow)"
    />
    <circle cx="0" cy="0" r="16.5" fill="url(#lightCoreGrad)" stroke="#fffbeb" strokeWidth="1.1" />
    <polygon
      points="0,-13 3.4,-3.4 13,0 3.4,3.4 0,13 -3.4,3.4 -13,0 -3.4,-3.4"
      fill="#ffffff"
      opacity="0.95"
    />
    <circle cx="0" cy="0" r="3.6" fill="#fffbeb" />
  </svg>
);

const DarkTurnEmblem: React.FC = () => (
  <svg
    viewBox="-70 -70 140 140"
    className="w-[78px] h-[78px] sm:w-[92px] sm:h-[92px] overflow-visible"
    aria-hidden="true"
  >
    <defs>
      <linearGradient id="darkMoonGrad" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#ffe4e6" />
        <stop offset="28%" stopColor="#fb7185" />
        <stop offset="62%" stopColor="#be123c" />
        <stop offset="100%" stopColor="#4c1d95" />
      </linearGradient>
      <linearGradient id="darkThornGrad" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#f43f5e" />
        <stop offset="55%" stopColor="#7e22ce" />
        <stop offset="100%" stopColor="#1e102e" />
      </linearGradient>
      <radialGradient id="darkEclipseCore" cx="50%" cy="50%" r="55%">
        <stop offset="0%" stopColor="#fff1f2" />
        <stop offset="35%" stopColor="#fb7185" />
        <stop offset="75%" stopColor="#be123c" />
        <stop offset="100%" stopColor="#3b0764" />
      </radialGradient>
      <filter id="darkEmblemGlow" x="-35%" y="-35%" width="170%" height="170%">
        <feGaussianBlur stdDeviation="3.4" result="blur" />
        <feMerge>
          <feMergeNode in="blur" />
          <feMergeNode in="SourceGraphic" />
        </feMerge>
      </filter>
    </defs>

    {/* Outer Counter-Rotating Shadow Rune Ring */}
    <g className="magic-spin-ccw" opacity="0.88">
      <circle
        cx="0"
        cy="0"
        r="59"
        fill="none"
        stroke="#f43f5e"
        strokeWidth="1.5"
        strokeDasharray="11 6"
        opacity="0.72"
      />
      <circle
        cx="0"
        cy="0"
        r="51"
        fill="none"
        stroke="#a855f7"
        strokeWidth="1.1"
        opacity="0.52"
      />
      <polygon
        points="0,-54 47,-27 47,27 0,54 -47,27 -47,-27"
        fill="none"
        stroke="#fb7185"
        strokeWidth="1"
        opacity="0.38"
      />
    </g>

    {/* 4 Gothic Obsidian/Crimson Shadow Thorns */}
    <g filter="url(#darkEmblemGlow)">
      {[0, 90, 180, 270].map((deg) => (
        <polygon
          key={deg}
          points="0,-62 6.2,-30 0,-23 -6.2,-30"
          fill="url(#darkThornGrad)"
          stroke="#fda4af"
          strokeWidth="0.9"
          strokeLinejoin="round"
          transform={`rotate(${deg})`}
        />
      ))}
    </g>

    {/* Diagonal Arcane Shadow Spires */}
    <g opacity="0.82">
      {[45, 135, 225, 315].map((deg) => (
        <polygon
          key={deg}
          points="0,-46 4.2,-24 0,-19 -4.2,-24"
          fill="#6b21a8"
          stroke="#e879f9"
          strokeWidth="0.8"
          transform={`rotate(${deg})`}
        />
      ))}
    </g>

    {/* Dark Obsidian Backing Disc */}
    <circle cx="0" cy="0" r="34" fill="#10081a" stroke="#9f1239" strokeWidth="1.4" opacity="0.92" />

    {/* Sweeping Gothic Crescent Moon */}
    <path
      d="M 16,-31 A 32,32 0 1,0 16,31 A 23,23 0 1,1 16,-31 Z"
      fill="url(#darkMoonGrad)"
      stroke="#ffe4e6"
      strokeWidth="1.2"
      strokeLinejoin="round"
      filter="url(#darkEmblemGlow)"
      transform="rotate(-14)"
    />

    {/* Crimson Eclipse Diamond / Arcane Star nestled inside the crescent */}
    <g transform="translate(11, -1)" filter="url(#darkEmblemGlow)">
      <polygon
        points="0,-16 4.4,-4.4 16,0 4.4,4.4 0,16 -4.4,4.4 -16,0 -4.4,-4.4"
        fill="url(#darkEclipseCore)"
        stroke="#fff1f2"
        strokeWidth="0.95"
      />
      <circle cx="0" cy="0" r="3.4" fill="#fff1f2" />
    </g>
  </svg>
);

export const TurnBannerOverlay: React.FC = () => {
  const phase = useArchonStore((s) => s.phase);
  const currentTurn = useArchonStore((s) => s.currentTurn);
  const turnBannerSeq = useArchonStore((s) => s.turnBannerSeq);
  const turnBannerSource = useArchonStore((s) => s.turnBannerSource);
  const selectedPieceId = useArchonStore((s) => s.selectedPieceId);
  const spellPanelOpen = useArchonStore((s) => s.spellPanelOpen);

  const [active, setActive] = useState<ActiveBannerSnapshot | null>(null);
  const [stage, setStage] = useState<BannerStage>('showing');

  const lastTriggeredSeqRef = useRef<number>(0);
  const startTimerRef = useRef<number | null>(null);
  const holdTimerRef = useRef<number | null>(null);
  const exitTimerRef = useRef<number | null>(null);

  const clearTimers = () => {
    if (startTimerRef.current !== null) {
      window.clearTimeout(startTimerRef.current);
      startTimerRef.current = null;
    }
    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    if (exitTimerRef.current !== null) {
      window.clearTimeout(exitTimerRef.current);
      exitTimerRef.current = null;
    }
  };

  // Trigger banner + sound whenever a new board turn sequence starts
  useEffect(() => {
    if (phase !== 'board') {
      clearTimers();
      setActive(null);
      return;
    }

    if (turnBannerSeq <= 0 || turnBannerSeq === lastTriggeredSeqRef.current) {
      return;
    }

    lastTriggeredSeqRef.current = turnBannerSeq;
    clearTimers();

    const delayMs = getTurnBannerDelayMs(turnBannerSource);

    startTimerRef.current = window.setTimeout(() => {
      startTimerRef.current = null;
      const latest = useArchonStore.getState();
      if (latest.phase !== 'board' || latest.turnBannerSeq !== turnBannerSeq) {
        return;
      }

      const faction = latest.currentTurn;
      soundManager.playTurnChange(faction);

      setActive({
        seq: turnBannerSeq,
        faction,
        cycleTurn: latest.cycleTurn,
        luminancePhase: latest.luminancePhase,
        peak: latest.turnBannerPeak,
        isAi: latest.isFactionAi(faction),
      });
      setStage('showing');

      holdTimerRef.current = window.setTimeout(() => {
        holdTimerRef.current = null;
        setStage('exiting');
        exitTimerRef.current = window.setTimeout(() => {
          exitTimerRef.current = null;
          setActive(null);
        }, BANNER_EXIT_MS);
      }, BANNER_HOLD_TOTAL_MS);
    }, delayMs);

    return () => {
      clearTimers();
    };
  }, [phase, turnBannerSeq, turnBannerSource, currentTurn]);

  // Fast graceful dismiss if the human player immediately selects a piece or opens the spell panel
  useEffect(() => {
    if (!active || active.isAi || stage !== 'showing') return;
    if (!selectedPieceId && !spellPanelOpen) return;

    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    if (exitTimerRef.current !== null) {
      window.clearTimeout(exitTimerRef.current);
      exitTimerRef.current = null;
    }
    setStage('exiting_fast');
    exitTimerRef.current = window.setTimeout(() => {
      exitTimerRef.current = null;
      setActive(null);
    }, BANNER_EXIT_FAST_MS);
  }, [active, stage, selectedPieceId, spellPanelOpen]);

  if (!active || phase !== 'board') return null;

  const isLight = active.faction === 'light';
  const sparks = isLight ? LIGHT_SPARKS : DARK_SPARKS;
  const titleText = isLight ? "LIGHT'S TURN" : "DARK'S TURN";

  const luminanceContext =
    active.peak === 'light'
      ? '✦ Licht-Hochpunkt ✦'
      : active.peak === 'dark'
      ? '✦ Schatten-Hochpunkt ✦'
      : getLuminanceLabel(active.luminancePhase);

  const subtitleText = `Zyklus ${active.cycleTurn} • ${luminanceContext}${
    active.isAi ? ' • KI am Zug' : ''
  }`;

  const exitClass =
    stage === 'exiting_fast'
      ? 'turn-banner-exit-fast'
      : stage === 'exiting'
      ? 'turn-banner-exit'
      : '';

  return (
    <div
      key={active.seq}
      className="pointer-events-none fixed inset-0 z-30 flex items-start justify-center pt-[128px] lg:pt-[76px] overflow-hidden select-none"
      aria-live="polite"
    >
      {/* Subtle Screen-Edge Faction Aura Pulse */}
      <div
        className="turn-edge-aura absolute inset-0"
        style={{
          boxShadow: isLight
            ? 'inset 0 0 96px rgba(251, 191, 36, 0.32), inset 0 0 28px rgba(254, 240, 138, 0.22)'
            : 'inset 0 0 105px rgba(201, 42, 72, 0.36), inset 0 0 36px rgba(126, 34, 206, 0.26)',
        }}
      />

      {/* Top-Centered Emblem + Ribbon Container (directly below the Luminance Cycle banner) */}
      <div className={`relative flex flex-col items-center justify-center ${exitClass}`}>
        {/* Emblem Crest + Shockwave + Radial Sparks */}
        <div className="relative z-20 -mb-4 sm:-mb-5 flex items-center justify-center">
          {/* Expanding Shockwave Ring */}
          <div
            className="turn-ring-burst absolute w-[78px] h-[78px] sm:w-[92px] sm:h-[92px] rounded-full border-2"
            style={{
              borderColor: isLight ? 'rgba(254, 240, 138, 0.9)' : 'rgba(251, 113, 133, 0.9)',
              boxShadow: isLight
                ? '0 0 28px rgba(251, 191, 36, 0.85), inset 0 0 16px rgba(254, 240, 138, 0.65)'
                : '0 0 28px rgba(225, 29, 72, 0.85), inset 0 0 16px rgba(168, 85, 247, 0.65)',
            }}
          />

          {/* Soft Radial Halo Behind Emblem */}
          <div
            className="absolute w-24 h-24 sm:w-28 sm:h-28 rounded-full blur-2xl opacity-75"
            style={{
              background: isLight
                ? 'radial-gradient(circle, rgba(251, 191, 36, 0.62) 0%, rgba(254, 240, 138, 0.14) 55%, transparent 75%)'
                : 'radial-gradient(circle, rgba(225, 29, 72, 0.58) 0%, rgba(126, 34, 206, 0.24) 55%, transparent 75%)',
            }}
          />

          {/* Radial Sparks */}
          {sparks.map((sp, i) => (
            <span
              key={i}
              className="vs-spark-anim absolute rounded-full"
              style={
                {
                  width: `${sp.size}px`,
                  height: `${sp.size}px`,
                  backgroundColor: sp.color,
                  boxShadow: `0 0 10px ${sp.color}`,
                  animationDelay: `${sp.delay}ms`,
                  '--spark-x': sp.x,
                  '--spark-y': sp.y,
                } as React.CSSProperties
              }
            />
          ))}

          {/* Crest Entrance + Gentle Breathing */}
          <div className="turn-emblem-in">
            <div className="turn-emblem-breathe">
              {isLight ? <LightTurnEmblem /> : <DarkTurnEmblem />}
            </div>
          </div>
        </div>

        {/* Tapered Horizontal Energy Ribbon + Typography */}
        <div className="turn-ribbon-in relative flex flex-col items-center px-8 sm:px-12 pt-5 pb-2.5 sm:pt-6 sm:pb-3 min-w-[248px] sm:min-w-[360px] overflow-hidden">
          {/* Tapered Dark Glass / Faction Gradient Backdrop */}
          <div
            className="absolute inset-0"
            style={{
              background: isLight
                ? 'linear-gradient(90deg, rgba(16,13,22,0) 0%, rgba(28,22,14,0.86) 22%, rgba(36,28,14,0.92) 50%, rgba(28,22,14,0.86) 78%, rgba(16,13,22,0) 100%)'
                : 'linear-gradient(90deg, rgba(14,8,20,0) 0%, rgba(24,10,28,0.88) 22%, rgba(32,10,26,0.94) 50%, rgba(24,10,28,0.88) 78%, rgba(14,8,20,0) 100%)',
            }}
          />

          {/* Top Luminous Hairline */}
          <div
            className="absolute inset-x-0 top-0 h-[1.5px]"
            style={{
              background: isLight
                ? 'linear-gradient(90deg, transparent 0%, rgba(251,191,36,0.85) 28%, rgba(255,251,235,0.98) 50%, rgba(251,191,36,0.85) 72%, transparent 100%)'
                : 'linear-gradient(90deg, transparent 0%, rgba(168,85,247,0.85) 28%, rgba(251,113,133,0.98) 50%, rgba(168,85,247,0.85) 72%, transparent 100%)',
            }}
          />

          {/* Bottom Luminous Hairline */}
          <div
            className="absolute inset-x-0 bottom-0 h-[1.5px]"
            style={{
              background: isLight
                ? 'linear-gradient(90deg, transparent 0%, rgba(245,158,11,0.75) 25%, rgba(254,240,138,0.95) 50%, rgba(245,158,11,0.75) 75%, transparent 100%)'
                : 'linear-gradient(90deg, transparent 0%, rgba(147,51,234,0.75) 25%, rgba(244,63,94,0.95) 50%, rgba(147,51,234,0.75) 75%, transparent 100%)',
            }}
          />

          {/* Diagonal Specular Shimmer Sweep */}
          <div
            className="turn-shimmer-sweep pointer-events-none absolute inset-y-0 w-24"
            style={{
              background: isLight
                ? 'linear-gradient(90deg, transparent, rgba(255,251,235,0.34), transparent)'
                : 'linear-gradient(90deg, transparent, rgba(251,113,133,0.30), transparent)',
            }}
          />

          {/* Main Metallic Title */}
          <div className="relative z-10 flex items-center gap-2.5 sm:gap-3.5">
            <span
              className={`text-[11px] sm:text-xs ${
                isLight ? 'text-amber-300/90' : 'text-rose-400/90'
              }`}
            >
              ✦
            </span>
            <h2
              className={`turn-text-in font-display text-xl sm:text-3xl font-extrabold uppercase whitespace-nowrap bg-clip-text text-transparent ${
                isLight
                  ? 'bg-gradient-to-b from-white via-amber-100 to-amber-400'
                  : 'bg-gradient-to-b from-rose-100 via-rose-300 to-purple-400'
              }`}
              style={{
                filter: isLight
                  ? 'drop-shadow(0 2px 10px rgba(251, 191, 36, 0.55)) drop-shadow(0 2px 4px rgba(0, 0, 0, 0.9))'
                  : 'drop-shadow(0 2px 12px rgba(225, 29, 72, 0.65)) drop-shadow(0 2px 4px rgba(0, 0, 0, 0.95))',
              }}
            >
              {titleText}
            </h2>
            <span
              className={`text-[11px] sm:text-xs ${
                isLight ? 'text-amber-300/90' : 'text-rose-400/90'
              }`}
            >
              ✦
            </span>
          </div>

          {/* Compact Context Subtitle */}
          <div
            className={`turn-sub-in relative z-10 mt-0.5 text-[9px] sm:text-[11px] font-semibold uppercase tracking-[0.24em] whitespace-nowrap ${
              active.peak === 'light'
                ? 'text-amber-200 drop-shadow-[0_0_8px_rgba(251,191,36,0.85)]'
                : active.peak === 'dark'
                ? 'text-fuchsia-200 drop-shadow-[0_0_8px_rgba(217,70,239,0.85)]'
                : isLight
                ? 'text-amber-200/85'
                : 'text-rose-200/85'
            }`}
          >
            {subtitleText}
          </div>
        </div>
      </div>
    </div>
  );
};
