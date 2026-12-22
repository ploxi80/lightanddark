import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useArchonStore } from '../../game/store';
import { getUnitDef } from '../../game/units';
import {
  ARENA_FLASH_MS,
  ARENA_REVEAL_HOLD_MS,
  CombatTransitionStage,
  easeInOutQuad,
  easeOutCubic,
  sampleArenaReveal,
  sampleBoardReturnClose,
  sampleCombatTransition,
} from '../../game/combatTransition';
import { CombatParticipant, Side } from '../../game/types';
import { getUnitTokenDataUrl } from '../twoD/unitArt2D';

const SPARK_RAYS: ReadonlyArray<{ x: string; y: string; color: string; size: number; delay: number }> = [
  { x: '-115px', y: '-82px', color: '#fde047', size: 7, delay: 0 },
  { x: '118px', y: '-78px', color: '#fb7185', size: 7, delay: 20 },
  { x: '-140px', y: '18px', color: '#fef08a', size: 6, delay: 10 },
  { x: '142px', y: '24px', color: '#f43f5e', size: 6, delay: 25 },
  { x: '-92px', y: '96px', color: '#fbbf24', size: 6, delay: 30 },
  { x: '96px', y: '92px', color: '#c084fc', size: 6, delay: 15 },
  { x: '-52px', y: '-120px', color: '#fffbeb', size: 5, delay: 35 },
  { x: '58px', y: '-116px', color: '#fde047', size: 5, delay: 5 },
  { x: '-128px', y: '-34px', color: '#f59e0b', size: 5, delay: 40 },
  { x: '132px', y: '-36px', color: '#fb7185', size: 5, delay: 18 },
  { x: '-38px', y: '118px', color: '#fef08a', size: 5, delay: 28 },
  { x: '44px', y: '122px', color: '#e879f9', size: 5, delay: 12 },
];

function getSideAccent(side: Side): {
  ring: string;
  glow: string;
  badgeText: string;
  badgeLabel: string;
  beamGradient: string;
} {
  if (side === 'light') {
    return {
      ring: '#fbbf24',
      glow: 'rgba(251, 191, 36, 0.72)',
      badgeText: 'text-amber-300',
      badgeLabel: 'Licht',
      beamGradient: 'linear-gradient(to top, rgba(251,191,36,0.52) 0%, rgba(254,240,138,0.16) 55%, transparent 100%)',
    };
  }
  if (side === 'dark') {
    return {
      ring: '#f43f5e',
      glow: 'rgba(244, 63, 94, 0.72)',
      badgeText: 'text-rose-300',
      badgeLabel: 'Dunkelheit',
      beamGradient: 'linear-gradient(to top, rgba(244,63,94,0.5) 0%, rgba(168,85,247,0.18) 55%, transparent 100%)',
    };
  }
  return {
    ring: '#38bdf8',
    glow: 'rgba(56, 189, 248, 0.75)',
    badgeText: 'text-sky-300',
    badgeLabel: 'Elementar',
    beamGradient: 'linear-gradient(to top, rgba(56,189,248,0.52) 0%, rgba(125,211,252,0.18) 55%, transparent 100%)',
  };
}

function getLuminanceTag(tileLuminance: number): { label: string; colorClass: string } {
  if (tileLuminance <= 1) {
    return { label: '☀ Licht-Feld', colorClass: 'text-amber-200 border-amber-400/45 bg-amber-500/15' };
  }
  if (tileLuminance >= 4) {
    return { label: '☾ Schatten-Feld', colorClass: 'text-rose-200 border-rose-400/45 bg-rose-500/15' };
  }
  return { label: '◐ Wandel-Feld', colorClass: 'text-purple-200 border-purple-400/45 bg-purple-500/15' };
}

interface FighterCardProps {
  participant: CombatParticipant;
  isAttacker: boolean;
  align: 'left' | 'right';
}

const FighterNameplate: React.FC<FighterCardProps> = ({ participant, isAttacker, align }) => {
  const def = getUnitDef(participant.unitId);
  const accent = getSideAccent(participant.side);
  const isLight = participant.originalFaction === 'light';

  return (
    <div
      className={`vs-nameplate-anim ${
        isLight ? 'vs-plate-light' : 'vs-plate-dark'
      } rounded-2xl px-4 py-2.5 sm:px-5 sm:py-3 min-w-[155px] sm:min-w-[210px] max-w-[44vw] ${
        align === 'right' ? 'text-right' : 'text-left'
      }`}
    >
      <div
        className={`flex items-center gap-2 text-[10px] sm:text-[11px] uppercase tracking-[0.2em] ${
          align === 'right' ? 'justify-end' : 'justify-start'
        }`}
      >
        <span className={accent.badgeText}>{accent.badgeLabel}</span>
        <span className="text-white/30">•</span>
        <span className={isAttacker ? 'text-amber-200/90 font-semibold' : 'text-slate-300/80'}>
          {isAttacker ? 'Angriff' : 'Verteidigung'}
        </span>
      </div>
      <div className="font-display text-base sm:text-xl font-bold text-alabaster tracking-wide mt-0.5 truncate">
        {def.name}
      </div>
      <div
        className={`mt-1 flex items-center gap-2 text-xs tabular-nums ${
          align === 'right' ? 'justify-end' : 'justify-start'
        }`}
      >
        <span className="font-semibold text-emerald-300">{participant.startHp} HP</span>
        {participant.colorBonus > 0 && (
          <span className="px-1.5 py-0.5 rounded-md bg-white/10 border border-white/15 text-[10px] font-semibold text-amber-200">
            +{participant.colorBonus} Feld
          </span>
        )}
      </div>
    </div>
  );
};

interface Medallion2DProps {
  participant: CombatParticipant;
  align: 'left' | 'right';
  isClash: boolean;
}

const LevitatingMedallion2D: React.FC<Medallion2DProps> = ({ participant, align, isClash }) => {
  const twoDArtStyle = useArchonStore((s) => s.twoDArtStyle);
  const accent = getSideAccent(participant.side);
  const tokenUrl = useMemo(
    () =>
      getUnitTokenDataUrl(
        participant.unitId,
        participant.side,
        false,
        twoDArtStyle,
        align === 'right'
      ),
    [participant.unitId, participant.side, twoDArtStyle, align]
  );

  return (
    <div className="relative flex items-center justify-center">
      {/* Vertical Ascension Light Column */}
      <div
        className="vs-beam-anim pointer-events-none absolute -bottom-24 w-28 sm:w-36 h-[46vh] rounded-full blur-md"
        style={{ background: accent.beamGradient }}
      />

      {/* Ascend Wrapper -> Clash Lunge -> Continuous Levitation */}
      <div className="vs-ascend-anim relative flex items-center justify-center">
        <div
          className={`relative flex items-center justify-center ${
            isClash ? (align === 'left' ? 'vs-clash-l' : 'vs-clash-r') : ''
          }`}
        >
          <div
            className={`relative flex items-center justify-center ${
              align === 'left' ? 'vs-float-l' : 'vs-float-r'
            }`}
          >
            {/* Rotating Outer Arcane Ring */}
            <svg
              viewBox="-64 -64 128 128"
              className="pointer-events-none absolute w-40 h-40 sm:w-52 sm:h-52 magic-spin-cw opacity-90"
              aria-hidden="true"
            >
              <circle
                cx="0"
                cy="0"
                r="58"
                fill="none"
                stroke={accent.ring}
                strokeWidth="2"
                strokeDasharray="10 7"
                opacity="0.85"
              />
              <circle
                cx="0"
                cy="0"
                r="49"
                fill="none"
                stroke={accent.ring}
                strokeWidth="1.2"
                opacity="0.55"
              />
              <polygon
                points="0,-54 54,0 0,54 -54,0"
                fill="none"
                stroke={accent.ring}
                strokeWidth="1.2"
                opacity="0.45"
              />
            </svg>

            {/* Counter-Rotating Inner Arcane Ring */}
            <svg
              viewBox="-64 -64 128 128"
              className="pointer-events-none absolute w-36 h-36 sm:w-44 sm:h-44 magic-spin-ccw opacity-80"
              aria-hidden="true"
            >
              <polygon
                points="0,-46 40,-23 40,23 0,46 -40,23 -40,-23"
                fill="none"
                stroke={accent.ring}
                strokeWidth="1.5"
                opacity="0.7"
              />
            </svg>

            {/* Radial Faction Halo */}
            <div
              className="pointer-events-none absolute w-32 h-32 sm:w-40 sm:h-40 rounded-full blur-xl opacity-75"
              style={{ background: accent.glow }}
            />

            {/* Crisp High-Res 2D Unit Token */}
            <img
              src={tokenUrl}
              alt={participant.unitId}
              draggable={false}
              className="relative z-10 w-28 h-28 sm:w-36 sm:h-36 object-contain select-none"
              style={{
                filter: `drop-shadow(0 0 18px ${accent.glow}) drop-shadow(0 14px 20px rgba(0,0,0,0.75))`,
              }}
            />
          </div>
        </div>
      </div>
    </div>
  );
};

export const CombatIntroOverlay: React.FC = () => {
  const phase = useArchonStore((s) => s.phase);
  const renderMode = useArchonStore((s) => s.renderMode);
  const combatSetup = useArchonStore((s) => s.combatSetup);
  const combatTransition = useArchonStore((s) => s.combatTransition);
  const arenaRevealStartedAt = useArchonStore((s) => s.arenaRevealStartedAt);
  const clearArenaReveal = useArchonStore((s) => s.clearArenaReveal);
  const boardReturnCloseStartedAt = useArchonStore((s) => s.boardReturnCloseStartedAt);
  const boardRevealStartedAt = useArchonStore((s) => s.boardRevealStartedAt);
  const clearBoardReveal = useArchonStore((s) => s.clearBoardReveal);

  const [stage, setStage] = useState<CombatTransitionStage>('approach');
  const [portalClosing, setPortalClosing] = useState(false);

  // Direct SVG/DOM refs for zero-re-render 60 FPS Arcane Portal Vortex & Iris Opening
  const portalSvgRef = useRef<SVGSVGElement>(null);
  const veilGroupRef = useRef<SVGGElement>(null);
  const maskHoleRef = useRef<SVGCircleElement>(null);
  const irisRimOuterRef = useRef<SVGCircleElement>(null);
  const irisRimCoreRef = useRef<SVGCircleElement>(null);
  const outerRuneRingRef = useRef<SVGGElement>(null);
  const innerRuneRingRef = useRef<SVGGElement>(null);
  const coreBloomRef = useRef<SVGCircleElement>(null);

  const isTransition = phase === 'transition' && combatSetup !== null;
  const isReveal = phase === 'combat' && combatSetup !== null && arenaRevealStartedAt !== null;
  const isBoardReturnClose = phase === 'combat' && boardReturnCloseStartedAt !== null;
  const isBoardReveal =
    (phase === 'board' || phase === 'gameover') && boardRevealStartedAt !== null;

  useEffect(() => {
    if (phase !== 'transition' || !combatTransition) {
      setStage('approach');
      setPortalClosing(false);
      return;
    }

    setStage('approach');
    setPortalClosing(false);

    const now = performance.now();
    const ascendDelay = Math.max(
      0,
      combatTransition.startedAt + combatTransition.approachDurationMs - now
    );
    const clashDelay = Math.max(
      0,
      combatTransition.startedAt +
        combatTransition.approachDurationMs +
        combatTransition.ascendDurationMs -
        now
    );
    const closeDelay = Math.max(
      clashDelay,
      combatTransition.startedAt + combatTransition.totalDurationMs - ARENA_FLASH_MS - now
    );

    const t1 = window.setTimeout(() => setStage('ascend'), ascendDelay);
    const t2 = window.setTimeout(() => setStage('clash'), clashDelay);
    const t3 = window.setTimeout(() => setPortalClosing(true), closeDelay);

    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
    };
  }, [phase, combatTransition]);

  // Continuous 60 FPS animation driver spanning:
  // 1) Board -> Arena: Portal Close (late transition) -> Hold -> Iris Open (early combat)
  // 2) Arena -> Board: Portal Close (late KO banner) -> Hold -> Iris Open (returning to board/gameover)
  useEffect(() => {
    const activeClose = isTransition && portalClosing && combatTransition !== null;
    const activeBoardClose = isBoardReturnClose && boardReturnCloseStartedAt !== null;
    const activeRevealStart = isReveal
      ? arenaRevealStartedAt
      : isBoardReveal
      ? boardRevealStartedAt
      : null;

    if (!activeClose && !activeBoardClose && activeRevealStart === null) {
      if (portalSvgRef.current) {
        portalSvgRef.current.style.opacity = '0';
      }
      return;
    }

    let rafId = 0;
    let revealFrameCount = 0;
    let revealOpenAnchorMs: number | null = null;

    const tick = () => {
      const now = performance.now();
      const svg = portalSvgRef.current;
      const veil = veilGroupRef.current;
      const hole = maskHoleRef.current;
      const rimOuter = irisRimOuterRef.current;
      const rimCore = irisRimCoreRef.current;
      const outerRune = outerRuneRingRef.current;
      const innerRune = innerRuneRingRef.current;
      const bloom = coreBloomRef.current;

      if (!svg || !veil || !hole || !rimOuter || !rimCore || !outerRune || !innerRune || !bloom) {
        return;
      }

      svg.style.opacity = '1';

      if ((activeClose && combatTransition) || (activeBoardClose && boardReturnCloseStartedAt !== null)) {
        let closeT: number;
        let sealAlpha: number;
        let easedClose: number;
        if (activeClose && combatTransition) {
          const sample = sampleCombatTransition(combatTransition, now);
          closeT = sample.flashT;
          sealAlpha = easeInOutQuad(Math.min(1, closeT / 0.78));
          easedClose = easeOutCubic(closeT);
        } else {
          const sample = sampleBoardReturnClose(boardReturnCloseStartedAt!, now);
          closeT = sample.closeT;
          sealAlpha = sample.sealAlpha;
          easedClose = sample.easedClose;
        }

        // Seal screen completely before switching between Board and Arena
        veil.setAttribute('opacity', sealAlpha.toFixed(3));
        hole.setAttribute('r', '0');

        // Contract rotating arcane mandala inward toward portal focal point
        const ringScale = 3.6 - easedClose * 2.68; // 3.6 -> 0.92
        const rotCw = closeT * 110;
        const rotCcw = -closeT * 155;
        const runeOpacity = Math.min(0.95, easeOutCubic(Math.min(1, closeT * 1.45)));

        outerRune.setAttribute(
          'transform',
          `translate(500 500) rotate(${rotCw.toFixed(1)}) scale(${ringScale.toFixed(3)})`
        );
        outerRune.setAttribute('opacity', runeOpacity.toFixed(3));

        innerRune.setAttribute(
          'transform',
          `translate(500 500) rotate(${rotCcw.toFixed(1)}) scale(${(ringScale * 0.88).toFixed(3)})`
        );
        innerRune.setAttribute('opacity', (runeOpacity * 0.9).toFixed(3));

        // Central luminous vortex core swells to full seal
        const bloomR = 35 + easedClose * 235;
        const bloomOpacity = Math.min(0.94, closeT * 1.15);
        bloom.setAttribute('r', bloomR.toFixed(1));
        bloom.setAttribute('opacity', bloomOpacity.toFixed(3));

        rimOuter.setAttribute('opacity', '0');
        rimCore.setAttribute('opacity', '0');

        rafId = window.requestAnimationFrame(tick);
        return;
      }

      if (activeRevealStart !== null) {
        revealFrameCount += 1;

        // Guarantee at least 2 rendered frames after scene mount before opening the iris
        // so any GPU shader/scene mount completes 100% invisibly behind the sealed portal!
        if (revealFrameCount <= 2) {
          const h = Math.min(
            1,
            Math.max(0, (now - activeRevealStart) / Math.max(1, ARENA_REVEAL_HOLD_MS))
          );
          veil.setAttribute('opacity', '1');
          hole.setAttribute('r', '0');
          const pulseScale = 0.92 + h * 0.14;
          outerRune.setAttribute(
            'transform',
            `translate(500 500) rotate(${(110 + h * 42).toFixed(1)}) scale(${pulseScale.toFixed(3)})`
          );
          outerRune.setAttribute('opacity', '0.96');
          innerRune.setAttribute(
            'transform',
            `translate(500 500) rotate(${(-155 - h * 58).toFixed(1)}) scale(${(pulseScale * 0.88).toFixed(3)})`
          );
          innerRune.setAttribute('opacity', '0.9');
          bloom.setAttribute('r', (270 + h * 45).toFixed(1));
          bloom.setAttribute('opacity', (0.94 + h * 0.06).toFixed(3));
          rimOuter.setAttribute('opacity', '0');
          rimCore.setAttribute('opacity', '0');
          rafId = window.requestAnimationFrame(tick);
          return;
        }

        if (revealOpenAnchorMs === null) {
          const elapsedSinceStart = now - activeRevealStart;
          revealOpenAnchorMs =
            elapsedSinceStart > ARENA_REVEAL_HOLD_MS + 40
              ? now - ARENA_REVEAL_HOLD_MS
              : activeRevealStart;
        }

        const reveal = sampleArenaReveal(revealOpenAnchorMs, now);

        if (reveal.stage === 'hold') {
          // 100% opaque seal while scene mounts & warms up shaders (zero visible hitch!)
          const h = reveal.holdT;
          veil.setAttribute('opacity', '1');
          hole.setAttribute('r', '0');

          const pulseScale = 0.92 + h * 0.14;
          const rotCw = 110 + h * 42;
          const rotCcw = -155 - h * 58;

          outerRune.setAttribute(
            'transform',
            `translate(500 500) rotate(${rotCw.toFixed(1)}) scale(${pulseScale.toFixed(3)})`
          );
          outerRune.setAttribute('opacity', '0.96');

          innerRune.setAttribute(
            'transform',
            `translate(500 500) rotate(${rotCcw.toFixed(1)}) scale(${(pulseScale * 0.88).toFixed(3)})`
          );
          innerRune.setAttribute('opacity', '0.9');

          bloom.setAttribute('r', (270 + h * 45).toFixed(1));
          bloom.setAttribute('opacity', (0.94 + h * 0.06).toFixed(3));

          rimOuter.setAttribute('opacity', '0');
          rimCore.setAttribute('opacity', '0');

          rafId = window.requestAnimationFrame(tick);
          return;
        }

        if (reveal.stage === 'open') {
          const openT = reveal.openT;
          const iris = reveal.irisProgress;
          const holeRadius = iris * 775; // clears all 4 corners on every aspect ratio

          // Punch expanding circular portal iris into the veil (radial-gradient soft edge -> 0 CPU blur!)
          hole.setAttribute('r', (holeRadius * 1.12).toFixed(1));
          const veilFade = openT < 0.8 ? 1 : Math.max(0, 1 - (openT - 0.8) / 0.2);
          veil.setAttribute('opacity', veilFade.toFixed(3));

          // Glowing golden-violet portal rim expands in lockstep with the iris edge
          const rimR = Math.max(10, holeRadius);
          const rimOpacity =
            openT < 0.1
              ? (openT / 0.1) * 0.95
              : Math.max(0, 0.95 * (1 - Math.pow(openT, 1.85)));
          rimOuter.setAttribute('r', rimR.toFixed(1));
          rimOuter.setAttribute('opacity', (rimOpacity * 0.42).toFixed(3));
          rimCore.setAttribute('r', rimR.toFixed(1));
          rimCore.setAttribute('opacity', rimOpacity.toFixed(3));

          // Arcane rune rings expand radially along the portal perimeter and dissolve gracefully
          const runeScale = 1.06 + iris * 6.95;
          const rotCw = 152 + openT * 105;
          const rotCcw = -213 - openT * 135;
          const runeOpacity = Math.max(0, 0.92 * (1 - Math.pow(openT, 1.35)));

          outerRune.setAttribute(
            'transform',
            `translate(500 500) rotate(${rotCw.toFixed(1)}) scale(${runeScale.toFixed(3)})`
          );
          outerRune.setAttribute('opacity', runeOpacity.toFixed(3));

          innerRune.setAttribute(
            'transform',
            `translate(500 500) rotate(${rotCcw.toFixed(1)}) scale(${(runeScale * 0.92).toFixed(3)})`
          );
          innerRune.setAttribute('opacity', (runeOpacity * 0.82).toFixed(3));

          // Core flash dissolves swiftly so the revealed center is immediately crisp
          const bloomOpacity = Math.max(0, 1 - openT * 3.1);
          bloom.setAttribute('r', (315 + openT * 140).toFixed(1));
          bloom.setAttribute('opacity', bloomOpacity.toFixed(3));

          rafId = window.requestAnimationFrame(tick);
          return;
        }

        // Complete -> clean unmount (0 DOM overhead during combat or board play)
        svg.style.opacity = '0';
        if (isReveal) {
          clearArenaReveal();
        } else if (isBoardReveal) {
          clearBoardReveal();
        }
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [
    isTransition,
    isReveal,
    isBoardReturnClose,
    isBoardReveal,
    portalClosing,
    combatTransition,
    arenaRevealStartedAt,
    boardReturnCloseStartedAt,
    boardRevealStartedAt,
    clearArenaReveal,
    clearBoardReveal,
  ]);

  if (!isTransition && !isReveal && !isBoardReturnClose && !isBoardReveal) return null;

  const leftParticipant =
    isTransition && combatSetup
      ? combatSetup.attacker.originalFaction === 'light'
        ? combatSetup.attacker
        : combatSetup.defender
      : null;
  const rightParticipant =
    isTransition && combatSetup
      ? combatSetup.attacker.originalFaction === 'dark'
        ? combatSetup.attacker
        : combatSetup.defender
      : null;

  const leftIsAttacker = Boolean(combatSetup && combatSetup.attacker.originalFaction === 'light');
  const lumTag = combatSetup ? getLuminanceTag(combatSetup.tileLuminance) : null;
  const isAscendOrClash = stage === 'ascend' || stage === 'clash';
  const isClash = stage === 'clash';
  const portalZClass = isBoardReturnClose || isBoardReveal ? 'z-[42]' : 'z-30';

  return (
    <div className={`pointer-events-none fixed inset-0 ${portalZClass} overflow-hidden select-none`}>
      {/* VS Showdown Layer (rendered during board -> combat transition, smoothly pulls into portal on close) */}
      {isTransition && combatSetup && leftParticipant && rightParticipant && lumTag && (
        <>
          {/* Subtle Cinematic Top & Bottom Letterbox Vignette */}
          <div
            className="absolute inset-x-0 top-0 h-28 transition-opacity duration-500"
            style={{
              opacity: isAscendOrClash ? 0.92 : 0.35,
              background: 'linear-gradient(to bottom, rgba(6,5,12,0.88) 0%, rgba(6,5,12,0) 100%)',
            }}
          />
          <div
            className="absolute inset-x-0 bottom-0 h-36 transition-opacity duration-500"
            style={{
              opacity: isAscendOrClash ? 0.95 : 0.35,
              background: 'linear-gradient(to top, rgba(6,5,12,0.92) 0%, rgba(6,5,12,0) 100%)',
            }}
          />

          {/* Soft dark backdrop in 2D mode during levitation so the floating medallions pop */}
          {renderMode === '2d' && (
            <div
              className="absolute inset-0 transition-opacity duration-500"
              style={{
                opacity: isAscendOrClash ? 1 : 0,
                background:
                  'radial-gradient(circle at 26% 50%, rgba(251,191,36,0.16) 0%, transparent 45%), radial-gradient(circle at 74% 50%, rgba(244,63,94,0.16) 0%, transparent 45%), rgba(7,6,14,0.52)',
              }}
            />
          )}

          {/* Top Arena Location Banner */}
          <div
            className={`absolute top-4 sm:top-6 inset-x-0 flex flex-col items-center gap-1.5 transition-all duration-300 ${
              portalClosing
                ? 'vs-banner-exit-up'
                : isAscendOrClash
                ? 'opacity-100 translate-y-0'
                : 'opacity-0 -translate-y-3'
            }`}
          >
            <div className="panel-glass rounded-full px-5 py-1.5 flex items-center gap-2.5 border-amber-400/40">
              <span className="font-display text-xs sm:text-sm font-bold tracking-[0.26em] text-amber-200 uppercase">
                Kampf auf {combatSetup.tileLabel}
              </span>
              <span
                className={`px-2 py-0.5 rounded-full border text-[10px] font-semibold tracking-wider ${lumTag.colorClass}`}
              >
                {lumTag.label}
              </span>
            </div>
            {combatSetup.initiatedBySpell === 'summon_elemental' && (
              <div className="text-[11px] font-display tracking-[0.28em] uppercase text-sky-300 drop-shadow-[0_0_8px_rgba(56,189,248,0.85)]">
                ✦ Elementar-Beschwörung ✦
              </div>
            )}
            {combatSetup.initiatedBySpell === 'teleport' && (
              <div className="text-[11px] font-display tracking-[0.28em] uppercase text-purple-300 drop-shadow-[0_0_8px_rgba(192,132,252,0.85)]">
                ✦ Teleport-Angriff ✦
              </div>
            )}
          </div>

          {/* 2D Mode Levitating Combatant Medallions (Left & Right of VS) */}
          {renderMode === '2d' && isAscendOrClash && (
            <div
              className={`absolute inset-0 flex items-center justify-center px-6 sm:px-12 ${
                portalClosing ? 'vs-portal-pull-center' : ''
              }`}
            >
              <div className="w-full max-w-3xl flex items-center justify-between gap-8">
                <LevitatingMedallion2D participant={leftParticipant} align="left" isClash={isClash} />
                <LevitatingMedallion2D participant={rightParticipant} align="right" isClash={isClash} />
              </div>
            </div>
          )}

          {/* Center Stylized "VS" Emblem + Crossed Sword Slashes + Shockwave + Sparks */}
          {isClash && (
            <div
              className={`absolute inset-0 flex items-center justify-center ${
                portalClosing ? 'vs-portal-pull-center' : ''
              }`}
            >
              <div className="relative flex items-center justify-center w-64 h-64 sm:w-80 sm:h-80">
                {/* Expanding Shockwave Ring */}
                <div
                  className="vs-shockwave-anim absolute w-28 h-28 sm:w-36 sm:h-36 rounded-full border-[3px] border-amber-200/90"
                  style={{
                    boxShadow: '0 0 32px rgba(254, 240, 138, 0.9), inset 0 0 20px rgba(244, 63, 94, 0.75)',
                  }}
                />

                {/* Radial Spark Burst */}
                {SPARK_RAYS.map((sp, i) => (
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

                {/* Two Crossed Glowing Sword Blade Slashes */}
                <svg
                  viewBox="0 0 320 320"
                  className="absolute w-64 h-64 sm:w-80 sm:h-80 overflow-visible"
                  aria-hidden="true"
                >
                  <defs>
                    <linearGradient id="vsSlashGold" x1="0%" y1="0%" x2="100%" y2="100%">
                      <stop offset="0%" stopColor="#fde047" stopOpacity="0" />
                      <stop offset="35%" stopColor="#fef08a" stopOpacity="0.95" />
                      <stop offset="50%" stopColor="#ffffff" stopOpacity="1" />
                      <stop offset="65%" stopColor="#fbbf24" stopOpacity="0.95" />
                      <stop offset="100%" stopColor="#f59e0b" stopOpacity="0" />
                    </linearGradient>
                    <linearGradient id="vsSlashCrimson" x1="100%" y1="0%" x2="0%" y2="100%">
                      <stop offset="0%" stopColor="#fb7185" stopOpacity="0" />
                      <stop offset="35%" stopColor="#f43f5e" stopOpacity="0.95" />
                      <stop offset="50%" stopColor="#fff1f2" stopOpacity="1" />
                      <stop offset="65%" stopColor="#e11d48" stopOpacity="0.95" />
                      <stop offset="100%" stopColor="#9f1239" stopOpacity="0" />
                    </linearGradient>
                    <linearGradient id="vsLetterFill" x1="0%" y1="0%" x2="0%" y2="100%">
                      <stop offset="0%" stopColor="#fffbeb" />
                      <stop offset="38%" stopColor="#fde047" />
                      <stop offset="72%" stopColor="#f59e0b" />
                      <stop offset="100%" stopColor="#e11d48" />
                    </linearGradient>
                  </defs>

                  {/* Diagonal Blade Slash 1 (Top-Left to Bottom-Right) — soft layered glow polygon, 0 SVG blur filters */}
                  <g className="vs-slash-anim" style={{ transformOrigin: '160px 160px' }}>
                    <polygon
                      points="24,40 172,146 296,280 148,174"
                      fill="url(#vsSlashGold)"
                      opacity="0.34"
                    />
                    <polygon
                      points="32,48 164,152 288,272 156,168"
                      fill="url(#vsSlashGold)"
                    />
                    <line
                      x1="60"
                      y1="92"
                      x2="92"
                      y2="60"
                      stroke="#fef08a"
                      strokeWidth="4"
                      strokeLinecap="round"
                      opacity="0.85"
                    />
                  </g>

                  {/* Diagonal Blade Slash 2 (Top-Right to Bottom-Left) */}
                  <g
                    className="vs-slash-anim"
                    style={{ transformOrigin: '160px 160px', animationDelay: '35ms' }}
                  >
                    <polygon
                      points="296,40 148,146 24,280 172,174"
                      fill="url(#vsSlashCrimson)"
                      opacity="0.34"
                    />
                    <polygon
                      points="288,48 156,152 32,272 164,168"
                      fill="url(#vsSlashCrimson)"
                    />
                    <line
                      x1="260"
                      y1="92"
                      x2="228"
                      y2="60"
                      stroke="#fda4af"
                      strokeWidth="4"
                      strokeLinecap="round"
                      opacity="0.85"
                    />
                  </g>
                </svg>

                {/* Bold Stylized Metallic "VS" Emblem */}
                <div className="vs-slam-anim relative z-10 flex flex-col items-center">
                  <svg
                    viewBox="0 0 240 130"
                    className="w-44 h-24 sm:w-56 sm:h-32 overflow-visible"
                    aria-label="VS"
                  >
                    <defs>
                      <linearGradient id="vsTextMetal" x1="0%" y1="0%" x2="100%" y2="100%">
                        <stop offset="0%" stopColor="#ffffff" />
                        <stop offset="28%" stopColor="#fef08a" />
                        <stop offset="56%" stopColor="#f59e0b" />
                        <stop offset="82%" stopColor="#fb7185" />
                        <stop offset="100%" stopColor="#fde047" />
                      </linearGradient>
                    </defs>
                    <text
                      x="120"
                      y="96"
                      textAnchor="middle"
                      fontFamily="Cinzel, Georgia, serif"
                      fontWeight="900"
                      fontStyle="italic"
                      fontSize="94"
                      letterSpacing="4"
                      fill="#0b0814"
                      stroke="#0b0814"
                      strokeWidth="16"
                      strokeLinejoin="round"
                      transform="translate(0, 4)"
                    >
                      VS
                    </text>
                    <text
                      x="120"
                      y="96"
                      textAnchor="middle"
                      fontFamily="Cinzel, Georgia, serif"
                      fontWeight="900"
                      fontStyle="italic"
                      fontSize="94"
                      letterSpacing="4"
                      fill="url(#vsTextMetal)"
                      stroke="#fffbeb"
                      strokeWidth="2.2"
                      strokeLinejoin="round"
                    >
                      VS
                    </text>
                  </svg>
                </div>
              </div>
            </div>
          )}

          {/* Bottom Fighter Nameplates (Positioned cleanly below the floating 3D/2D combatants) */}
          {isAscendOrClash && (
            <div
              className={`absolute bottom-5 sm:bottom-8 inset-x-4 sm:inset-x-10 flex items-end justify-between gap-4 ${
                portalClosing ? 'vs-nameplates-exit-down' : ''
              }`}
            >
              <FighterNameplate participant={leftParticipant} isAttacker={leftIsAttacker} align="left" />
              <FighterNameplate
                participant={rightParticipant}
                isAttacker={!leftIsAttacker}
                align="right"
              />
            </div>
          )}
        </>
      )}

      {/* Continuous Seamless Arcane Portal Vortex & Circular Iris Opening (persists across transition -> combat) */}
      <svg
        ref={portalSvgRef}
        viewBox="0 0 1000 1000"
        preserveAspectRatio="xMidYMid slice"
        className="absolute inset-0 w-full h-full"
        style={{ opacity: 0 }}
        aria-hidden="true"
      >
        <defs>
          <radialGradient id="portalVoidGrad" cx="50%" cy="50%" r="65%">
            <stop offset="0%" stopColor="#2c1946" />
            <stop offset="42%" stopColor="#130b24" />
            <stop offset="78%" stopColor="#090612" />
            <stop offset="100%" stopColor="#05030a" />
          </radialGradient>
          <radialGradient id="portalFactionTint" cx="50%" cy="50%" r="55%">
            <stop offset="0%" stopColor="#fef08a" stopOpacity="0.34" />
            <stop offset="38%" stopColor="#a855f7" stopOpacity="0.22" />
            <stop offset="72%" stopColor="#e11d48" stopOpacity="0.14" />
            <stop offset="100%" stopColor="#000000" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="portalCoreBloom" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="1" />
            <stop offset="28%" stopColor="#fef08a" stopOpacity="0.92" />
            <stop offset="62%" stopColor="#c084fc" stopOpacity="0.52" />
            <stop offset="100%" stopColor="#140a24" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="portalRimGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#fde047" />
            <stop offset="45%" stopColor="#fffbeb" />
            <stop offset="75%" stopColor="#c084fc" />
            <stop offset="100%" stopColor="#fb7185" />
          </linearGradient>
          {/* Pure GPU-friendly soft-feathered iris hole gradient (replaces CPU-heavy SVG feGaussianBlur mask in Firefox!) */}
          <radialGradient id="portalIrisHoleGrad" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#000000" />
            <stop offset="82%" stopColor="#000000" />
            <stop offset="100%" stopColor="#ffffff" />
          </radialGradient>
          <mask
            id="arenaIrisMask"
            maskUnits="userSpaceOnUse"
            x="-100"
            y="-100"
            width="1200"
            height="1200"
          >
            <rect x="-100" y="-100" width="1200" height="1200" fill="#ffffff" />
            <circle
              ref={maskHoleRef}
              cx="500"
              cy="500"
              r="0"
              fill="url(#portalIrisHoleGrad)"
            />
          </mask>
        </defs>

        {/* Full-screen Arcane Veil punched open from the center via the circular iris mask */}
        <g ref={veilGroupRef} mask="url(#arenaIrisMask)" opacity="0">
          <rect x="-100" y="-100" width="1200" height="1200" fill="url(#portalVoidGrad)" />
          <rect x="-100" y="-100" width="1200" height="1200" fill="url(#portalFactionTint)" />
        </g>

        {/* Expanding Luminous Portal Iris Rim (layered strokes: 0 SVG blur filters!) */}
        <circle
          ref={irisRimOuterRef}
          cx="500"
          cy="500"
          r="0"
          fill="none"
          stroke="url(#portalRimGrad)"
          strokeWidth="36"
          opacity="0"
        />
        <circle
          ref={irisRimCoreRef}
          cx="500"
          cy="500"
          r="0"
          fill="none"
          stroke="#fffbeb"
          strokeWidth="7"
          opacity="0"
        />

        {/* Outer Rotating Arcane Rune Ring */}
        <g ref={outerRuneRingRef} transform="translate(500 500) scale(1)" opacity="0">
          <circle
            cx="0"
            cy="0"
            r="102"
            fill="none"
            stroke="#fbbf24"
            strokeWidth="3.5"
            strokeDasharray="18 10"
            opacity="0.92"
          />
          <circle
            cx="0"
            cy="0"
            r="88"
            fill="none"
            stroke="#fef08a"
            strokeWidth="1.6"
            opacity="0.72"
          />
          <polygon
            points="0,-98 98,0 0,98 -98,0"
            fill="none"
            stroke="#fbbf24"
            strokeWidth="2"
            opacity="0.62"
          />
          <polygon
            points="69,-69 69,69 -69,69 -69,-69"
            fill="none"
            stroke="#c084fc"
            strokeWidth="1.8"
            opacity="0.58"
          />
          {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
            <circle
              key={deg}
              cx={Math.cos((deg * Math.PI) / 180) * 102}
              cy={Math.sin((deg * Math.PI) / 180) * 102}
              r="4.2"
              fill="#fffbeb"
              opacity="0.95"
            />
          ))}
        </g>

        {/* Counter-Rotating Inner Hexagram Arcane Ring */}
        <g ref={innerRuneRingRef} transform="translate(500 500) scale(1)" opacity="0">
          <circle
            cx="0"
            cy="0"
            r="74"
            fill="none"
            stroke="#f43f5e"
            strokeWidth="2.4"
            strokeDasharray="12 8"
            opacity="0.82"
          />
          <polygon
            points="0,-74 64,37 -64,37"
            fill="none"
            stroke="#fde047"
            strokeWidth="1.8"
            opacity="0.7"
          />
          <polygon
            points="0,74 64,-37 -64,-37"
            fill="none"
            stroke="#fb7185"
            strokeWidth="1.8"
            opacity="0.7"
          />
        </g>

        {/* Central Portal Energy Flare */}
        <circle
          ref={coreBloomRef}
          cx="500"
          cy="500"
          r="0"
          fill="url(#portalCoreBloom)"
          opacity="0"
        />
      </svg>
    </div>
  );
};
