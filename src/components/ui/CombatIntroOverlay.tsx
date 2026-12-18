import React, { useEffect, useMemo, useState } from 'react';
import { useArchonStore } from '../../game/store';
import { getUnitDef } from '../../game/units';
import { ARENA_FLASH_MS, CombatTransitionStage } from '../../game/combatTransition';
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
        isLight ? 'panel-light' : 'panel-dark'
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
  const accent = getSideAccent(participant.side);
  const tokenUrl = useMemo(
    () => getUnitTokenDataUrl(participant.unitId, participant.side, false),
    [participant.unitId, participant.side]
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

  const [stage, setStage] = useState<CombatTransitionStage>('approach');
  const [flashing, setFlashing] = useState(false);

  useEffect(() => {
    if (phase !== 'transition' || !combatTransition) {
      setStage('approach');
      setFlashing(false);
      return;
    }

    setStage('approach');
    setFlashing(false);

    const now = performance.now();
    const ascendDelay = Math.max(0, combatTransition.startedAt + combatTransition.approachDurationMs - now);
    const clashDelay = Math.max(
      0,
      combatTransition.startedAt +
        combatTransition.approachDurationMs +
        combatTransition.ascendDurationMs -
        now
    );
    const flashDelay = Math.max(
      clashDelay,
      combatTransition.startedAt + combatTransition.totalDurationMs - ARENA_FLASH_MS - now
    );

    const t1 = window.setTimeout(() => setStage('ascend'), ascendDelay);
    const t2 = window.setTimeout(() => setStage('clash'), clashDelay);
    const t3 = window.setTimeout(() => setFlashing(true), flashDelay);

    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
    };
  }, [phase, combatTransition]);

  if (phase !== 'transition' || !combatSetup) return null;

  const leftParticipant =
    combatSetup.attacker.originalFaction === 'light' ? combatSetup.attacker : combatSetup.defender;
  const rightParticipant =
    combatSetup.attacker.originalFaction === 'dark' ? combatSetup.attacker : combatSetup.defender;

  const leftIsAttacker = combatSetup.attacker.originalFaction === 'light';
  const lumTag = getLuminanceTag(combatSetup.tileLuminance);
  const isAscendOrClash = stage === 'ascend' || stage === 'clash';
  const isClash = stage === 'clash';

  return (
    <div className="pointer-events-none fixed inset-0 z-30 overflow-hidden select-none">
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
          isAscendOrClash ? 'opacity-100 translate-y-0' : 'opacity-0 -translate-y-3'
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
        <div className="absolute inset-0 flex items-center justify-center px-6 sm:px-12">
          <div className="w-full max-w-3xl flex items-center justify-between gap-8">
            <LevitatingMedallion2D participant={leftParticipant} align="left" isClash={isClash} />
            <LevitatingMedallion2D participant={rightParticipant} align="right" isClash={isClash} />
          </div>
        </div>
      )}

      {/* Center Stylized "VS" Emblem + Crossed Sword Slashes + Shockwave + Sparks */}
      {isClash && (
        <div className="absolute inset-0 flex items-center justify-center">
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
                <filter id="vsGlowFilter" x="-30%" y="-30%" width="160%" height="160%">
                  <feGaussianBlur stdDeviation="4" result="blur" />
                  <feMerge>
                    <feMergeNode in="blur" />
                    <feMergeNode in="SourceGraphic" />
                  </feMerge>
                </filter>
              </defs>

              {/* Diagonal Blade Slash 1 (Top-Left to Bottom-Right) */}
              <g className="vs-slash-anim" style={{ transformOrigin: '160px 160px' }}>
                <polygon
                  points="32,48 164,152 288,272 156,168"
                  fill="url(#vsSlashGold)"
                  filter="url(#vsGlowFilter)"
                />
                {/* Crossguard hilt glint */}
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
                  points="288,48 156,152 32,272 164,168"
                  fill="url(#vsSlashCrimson)"
                  filter="url(#vsGlowFilter)"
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
                {/* Deep dark metallic drop stroke */}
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
                {/* Crisp metallic gold-crimson bevel text */}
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
        <div className="absolute bottom-5 sm:bottom-8 inset-x-4 sm:inset-x-10 flex items-end justify-between gap-4">
          <FighterNameplate participant={leftParticipant} isAttacker={leftIsAttacker} align="left" />
          <FighterNameplate
            participant={rightParticipant}
            isAttacker={!leftIsAttacker}
            align="right"
          />
        </div>
      )}

      {/* Smooth Arena Entry Energy Flash */}
      <div
        className="absolute inset-0 transition-opacity duration-200"
        style={{
          opacity: flashing ? 0.88 : 0,
          background:
            'radial-gradient(circle at 50% 50%, rgba(255,251,235,0.96) 0%, rgba(251,191,36,0.58) 45%, rgba(15,10,28,0.92) 100%)',
        }}
      />
    </div>
  );
};
