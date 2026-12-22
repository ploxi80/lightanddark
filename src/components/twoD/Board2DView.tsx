import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useArchonStore } from '../../game/store';
import { BOARD_MATRIX, getPieceCombatHp, getTile } from '../../game/board';
import { BOARD_SIZE, COL_LABELS } from '../../game/types';
import {
  CombatTransitionStage,
  getCombatantSideSlot,
  sampleCombatTransition,
} from '../../game/combatTransition';
import { getUnitTokenDataUrl } from './unitArt2D';

const SHIFT_TILE_GRADIENTS = [
  'linear-gradient(135deg, #eee8f5 0%, #dcd3e8 100%)', // 0: Full Light
  'linear-gradient(135deg, #d3c8e2 0%, #bfb1d3 100%)', // 1
  'linear-gradient(135deg, #af9cc9 0%, #9882b8 100%)', // 2
  'linear-gradient(135deg, #866aa9 0%, #6f5295 100%)', // 3
  'linear-gradient(135deg, #614189 0%, #4d2f74 100%)', // 4
  'linear-gradient(135deg, #432766 0%, #2f184c 100%)', // 5: Full Dark
] as const;

export const Board2DView: React.FC = () => {
  const phase = useArchonStore((s) => s.phase);
  const currentTurn = useArchonStore((s) => s.currentTurn);
  const pieces = useArchonStore((s) => s.pieces);
  const luminancePhase = useArchonStore((s) => s.luminancePhase);
  const homePpDrain = useArchonStore((s) => s.homePpDrain);
  const selectedPieceId = useArchonStore((s) => s.selectedPieceId);
  const reachableTiles = useArchonStore((s) => s.reachableTiles);
  const validSpellCoords = useArchonStore((s) => s.validSpellCoords);
  const hoveredTile = useArchonStore((s) => s.hoveredTile);
  const moveAnimation = useArchonStore((s) => s.moveAnimation);
  const combatSetup = useArchonStore((s) => s.combatSetup);
  const combatTransition = useArchonStore((s) => s.combatTransition);
  const twoDArtStyle = useArchonStore((s) => s.twoDArtStyle);
  const selectTile = useArchonStore((s) => s.selectTile);
  const setHoveredTile = useArchonStore((s) => s.setHoveredTile);

  const [transitionStage, setTransitionStage] = useState<CombatTransitionStage | null>(null);
  const pieceElsRef = useRef<Map<string, HTMLDivElement>>(new Map());
  const animatedPieceIdRef = useRef<string | null>(null);
  const rafRef = useRef<number>(0);

  // Zero-re-render 60 FPS DOM-ref animation loop for walk-path, teleport & combat-transition approach!
  useEffect(() => {
    const resetPieceStyle = (pieceId: string | null) => {
      if (!pieceId) return;
      const el = pieceElsRef.current.get(pieceId);
      if (!el) return;
      const p = useArchonStore.getState().pieces.find((x) => x.id === pieceId);
      if (p) {
        el.style.left = `${(p.col / BOARD_SIZE) * 100}%`;
        el.style.top = `${(p.row / BOARD_SIZE) * 100}%`;
      }
      el.style.transform = '';
      el.style.opacity = '';
      el.style.zIndex = '';
      el.style.transition = '';
    };

    const applyPieceStyle = (
      pieceId: string,
      col: number,
      row: number,
      scale: number,
      opacity: number
    ) => {
      const el = pieceElsRef.current.get(pieceId);
      if (!el) return;
      animatedPieceIdRef.current = pieceId;
      el.style.transition = 'none';
      el.style.left = `${(col / BOARD_SIZE) * 100}%`;
      el.style.top = `${(row / BOARD_SIZE) * 100}%`;
      el.style.transform = `scale(${scale.toFixed(4)})`;
      el.style.opacity = opacity.toFixed(3);
      el.style.zIndex = '30';
    };

    const inTransition = phase === 'transition' && combatSetup !== null && combatTransition !== null;

    if (!inTransition) {
      setTransitionStage(null);
      if (!moveAnimation || moveAnimation.path.length < 2) {
        resetPieceStyle(animatedPieceIdRef.current);
        animatedPieceIdRef.current = null;
        return;
      }

      const tickNormal = () => {
        const elapsed = performance.now() - moveAnimation.startedAt;
        const t = Math.max(0, Math.min(1, elapsed / moveAnimation.durationMs));
        if (t >= 1) {
          resetPieceStyle(moveAnimation.pieceId);
          animatedPieceIdRef.current = null;
          return;
        }

        if (moveAnimation.isTeleport) {
          const from = moveAnimation.path[0];
          const to = moveAnimation.path[moveAnimation.path.length - 1];
          if (t < 0.5) {
            const p = t * 2;
            const s = Math.max(0.15, 1 - p * 0.85);
            applyPieceStyle(moveAnimation.pieceId, from.col, from.row, s, s);
          } else {
            const p = (t - 0.5) * 2;
            const s = 0.15 + p * 0.85;
            applyPieceStyle(moveAnimation.pieceId, to.col, to.row, s, s);
          }
        } else {
          const segs = moveAnimation.path.length - 1;
          const scaled = t * segs;
          const segIdx = Math.min(segs - 1, Math.floor(scaled));
          const localT = scaled - segIdx;
          const a = moveAnimation.path[segIdx];
          const b = moveAnimation.path[segIdx + 1];
          const hop = Math.sin(localT * Math.PI) * 0.14;
          applyPieceStyle(
            moveAnimation.pieceId,
            a.col + (b.col - a.col) * localT,
            a.row + (b.row - a.row) * localT,
            1 + hop,
            1
          );
        }

        rafRef.current = window.requestAnimationFrame(tickNormal);
      };

      rafRef.current = window.requestAnimationFrame(tickNormal);
      return () => {
        window.cancelAnimationFrame(rafRef.current);
        resetPieceStyle(animatedPieceIdRef.current);
        animatedPieceIdRef.current = null;
      };
    }

    // Combat Transition Mode: attacker moves to defender and stays locked on target tile through ascend/clash
    const attSlot = getCombatantSideSlot(combatSetup.attacker.originalFaction);
    const targetCol = combatSetup.tile.col;
    const targetRow = combatSetup.tile.row;
    const arrivalCol = targetCol + attSlot * 0.28;
    let lastStage: CombatTransitionStage | null = null;

    const tickTransition = () => {
      const sample = sampleCombatTransition(combatTransition, performance.now());
      if (sample.stage !== lastStage) {
        lastStage = sample.stage;
        setTransitionStage(sample.stage);
      }

      if (!combatSetup.attacker.isElemental && moveAnimation && moveAnimation.path.length >= 2) {
        if (sample.stage === 'approach') {
          const t = sample.approachT;
          if (moveAnimation.isTeleport) {
            const from = moveAnimation.path[0];
            if (t < 0.5) {
              const p = t * 2;
              const s = Math.max(0.15, 1 - p * 0.85);
              applyPieceStyle(moveAnimation.pieceId, from.col, from.row, s, s);
            } else {
              const p = (t - 0.5) * 2;
              const s = 0.15 + p * 0.85;
              applyPieceStyle(moveAnimation.pieceId, arrivalCol, targetRow, s, s);
            }
          } else {
            const segs = moveAnimation.path.length - 1;
            const scaled = t * segs;
            const segIdx = Math.min(segs - 1, Math.floor(scaled));
            const localT = scaled - segIdx;
            const a = moveAnimation.path[segIdx];
            const b = moveAnimation.path[segIdx + 1];
            const destCol = segIdx === segs - 1 ? arrivalCol : b.col;
            const hop = Math.sin(localT * Math.PI) * 0.14;
            applyPieceStyle(
              moveAnimation.pieceId,
              a.col + (destCol - a.col) * localT,
              a.row + (b.row - a.row) * localT,
              1 + hop,
              1
            );
          }
        } else {
          // Ascend & Clash: remain anchored at contested tile and lift smoothly into the 2D VS stage
          const liftFade = Math.max(0, 1 - sample.ascendEased * 1.45);
          applyPieceStyle(
            moveAnimation.pieceId,
            arrivalCol,
            targetRow - sample.ascendEased * 0.45,
            1 + sample.ascendEased * 0.35,
            liftFade
          );
        }
      }

      if (!sample.isComplete) {
        rafRef.current = window.requestAnimationFrame(tickTransition);
      }
    };

    rafRef.current = window.requestAnimationFrame(tickTransition);
    return () => {
      window.cancelAnimationFrame(rafRef.current);
      resetPieceStyle(animatedPieceIdRef.current);
      animatedPieceIdRef.current = null;
    };
  }, [phase, moveAnimation, combatSetup, combatTransition]);

  const livingPieces = useMemo(() => pieces.filter((p) => p.alive), [pieces]);

  const reachableMap = useMemo(() => {
    const map = new Map<string, boolean>();
    for (const r of reachableTiles) {
      map.set(`${r.col},${r.row}`, r.isAttack);
    }
    return map;
  }, [reachableTiles]);

  const spellSet = useMemo(() => {
    const set = new Set<string>();
    for (const c of validSpellCoords) {
      set.add(`${c.col},${c.row}`);
    }
    return set;
  }, [validSpellCoords]);

  const selectedPiece = useMemo(
    () => (selectedPieceId ? pieces.find((p) => p.id === selectedPieceId) : undefined),
    [pieces, selectedPieceId]
  );

  const interactive = phase === 'board' || phase === 'spell_target';
  const clampedLum = Math.max(0, Math.min(5, luminancePhase));
  const isTransitionAscend =
    phase === 'transition' && (transitionStage === 'ascend' || transitionStage === 'clash');
  const focusOrigin =
    combatSetup !== null
      ? `${((combatSetup.tile.col + 0.5) / BOARD_SIZE) * 100}% ${((combatSetup.tile.row + 0.5) / BOARD_SIZE) * 100}%`
      : '50% 50%';

  return (
    <div
      className="fixed inset-0 flex items-center justify-center overflow-hidden select-none"
      style={{
        background:
          clampedLum <= 2
            ? 'radial-gradient(circle at 24% 26%, rgba(251,191,36,0.14) 0%, transparent 45%), radial-gradient(circle at 76% 74%, rgba(168,85,247,0.14) 0%, transparent 46%), radial-gradient(circle at 50% 45%, #191529 0%, #09080f 75%)'
            : 'radial-gradient(circle at 24% 26%, rgba(139,92,246,0.16) 0%, transparent 46%), radial-gradient(circle at 76% 74%, rgba(225,29,72,0.16) 0%, transparent 48%), radial-gradient(circle at 50% 45%, #140d21 0%, #07050c 78%)',
      }}
    >
      {/* Ornate Fantasy Board Pedestal Frame */}
      <div
        className={`relative rounded-[26px] p-4 sm:p-5 transition-all duration-500 ${
          phase === 'menu' ? 'opacity-55 scale-[0.97]' : 'opacity-100 scale-100'
        }`}
        style={{
          width: 'min(calc(100vh - 178px), calc(100vw - 36px), 740px)',
          aspectRatio: '1 / 1',
          background: 'linear-gradient(155deg, #211a30 0%, #110d1b 55%, #1c1326 100%)',
          border: '2px solid rgba(214, 169, 68, 0.55)',
          boxShadow:
            '0 28px 70px rgba(0, 0, 0, 0.78), inset 0 0 0 1px rgba(254, 240, 138, 0.16), 0 0 42px rgba(214, 169, 68, 0.12)',
          transformOrigin: focusOrigin,
          transform: isTransitionAscend ? 'scale(1.13)' : undefined,
          filter: isTransitionAscend ? 'brightness(0.45) blur(1.5px)' : undefined,
        }}
      >
        {/* 4 Glowing Corner Gems (Gold on Light side, Crimson on Dark side) */}
        <span className="pointer-events-none absolute top-2 left-2 w-2.5 h-2.5 rotate-45 bg-amber-300 shadow-[0_0_10px_#fbbf24]" />
        <span className="pointer-events-none absolute bottom-2 left-2 w-2.5 h-2.5 rotate-45 bg-amber-300 shadow-[0_0_10px_#fbbf24]" />
        <span className="pointer-events-none absolute top-2 right-2 w-2.5 h-2.5 rotate-45 bg-rose-400 shadow-[0_0_10px_#f43f5e]" />
        <span className="pointer-events-none absolute bottom-2 right-2 w-2.5 h-2.5 rotate-45 bg-rose-400 shadow-[0_0_10px_#f43f5e]" />

        {/* Column Coordinate Labels (Top & Bottom A–I) */}
        <div className="pointer-events-none absolute top-1 left-6 right-6 grid grid-cols-9 text-center font-display text-[10px] font-bold tracking-widest text-amber-300/70">
          {COL_LABELS.map((c) => (
            <span key={`ct_${c}`}>{c}</span>
          ))}
        </div>
        <div className="pointer-events-none absolute bottom-1 left-6 right-6 grid grid-cols-9 text-center font-display text-[10px] font-bold tracking-widest text-amber-300/70">
          {COL_LABELS.map((c) => (
            <span key={`cb_${c}`}>{c}</span>
          ))}
        </div>

        {/* Row Coordinate Labels (Left & Right 1–9) */}
        <div className="pointer-events-none absolute left-1.5 top-6 bottom-6 grid grid-rows-9 items-center font-display text-[10px] font-bold text-amber-300/70">
          {Array.from({ length: BOARD_SIZE }, (_, i) => (
            <span key={`rl_${i}`}>{i + 1}</span>
          ))}
        </div>
        <div className="pointer-events-none absolute right-1.5 top-6 bottom-6 grid grid-rows-9 items-center font-display text-[10px] font-bold text-amber-300/70">
          {Array.from({ length: BOARD_SIZE }, (_, i) => (
            <span key={`rr_${i}`}>{i + 1}</span>
          ))}
        </div>

        {/* Inner 9x9 Board Surface */}
        <div
          className="relative w-full h-full rounded-xl overflow-hidden border border-amber-400/40 shadow-[inset_0_0_24px_rgba(0,0,0,0.65)]"
          onMouseLeave={() => {
            if (interactive) setHoveredTile(null);
          }}
        >
          {/* 81 Interactive Board Tiles */}
          <div className="grid grid-cols-9 grid-rows-9 w-full h-full">
            {BOARD_MATRIX.flat().map((tile) => {
              const key = `${tile.col},${tile.row}`;
              const isReachable = reachableMap.has(key);
              const isAttack = reachableMap.get(key) === true;
              const isSpellTarget = spellSet.has(key);
              const isSelected =
                selectedPiece !== undefined &&
                selectedPiece.col === tile.col &&
                selectedPiece.row === tile.row;
              const isHovered =
                hoveredTile !== null &&
                hoveredTile.col === tile.col &&
                hoveredTile.row === tile.row;

              const bgStyle =
                tile.type === 'light'
                  ? 'linear-gradient(135deg, #f6f0e4 0%, #e4d9c5 100%)'
                  : tile.type === 'dark'
                  ? 'linear-gradient(135deg, #251b38 0%, #150e22 100%)'
                  : SHIFT_TILE_GRADIENTS[clampedLum];

              const ppColor =
                tile.homePowerPointOf === 'light'
                  ? '#f59e0b'
                  : tile.homePowerPointOf === 'dark'
                  ? '#f43f5e'
                  : clampedLum <= 2
                  ? '#eab308'
                  : '#c084fc';

              return (
                <button
                  key={tile.label}
                  type="button"
                  data-board-col={tile.col}
                  data-board-row={tile.row}
                  onMouseEnter={() => {
                    if (interactive) setHoveredTile({ col: tile.col, row: tile.row });
                  }}
                  onClick={() => {
                    if (interactive) selectTile(tile.col, tile.row);
                  }}
                  style={{ background: bgStyle }}
                  className="relative w-full h-full p-0 m-0 border border-black/25 transition-[background] duration-500 focus:outline-none overflow-hidden"
                  aria-label={`Feld ${tile.label}`}
                >
                  {/* Subtle inner marble/obsidian bevel */}
                  <span
                    className="pointer-events-none absolute inset-[2px] border"
                    style={{
                      borderColor:
                        tile.type === 'light'
                          ? 'rgba(196, 158, 78, 0.24)'
                          : tile.type === 'dark'
                          ? 'rgba(180, 68, 118, 0.2)'
                          : 'rgba(255, 255, 255, 0.18)',
                    }}
                  />

                  {/* Subtle shifting diamond watermark */}
                  {tile.type === 'shifting' && !tile.isPowerPoint && (
                    <span className="pointer-events-none absolute inset-[24%] rotate-45 border border-white/20" />
                  )}

                  {/* Power Point Rotating Arcane Rune Circle + 4 Corner Prisms */}
                  {tile.isPowerPoint && (
                    <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                      <svg
                        viewBox="-24 -24 48 48"
                        className="w-[84%] h-[84%] magic-spin-cw opacity-90"
                        aria-hidden="true"
                      >
                        <circle
                          cx="0"
                          cy="0"
                          r="19"
                          fill="none"
                          stroke={ppColor}
                          strokeWidth="1.8"
                        />
                        <circle
                          cx="0"
                          cy="0"
                          r="14.5"
                          fill="none"
                          stroke={ppColor}
                          strokeWidth="1"
                          strokeDasharray="3 3"
                        />
                        <polygon
                          points="0,-14 14,0 0,14 -14,0"
                          fill="none"
                          stroke={ppColor}
                          strokeWidth="1.2"
                        />
                        <polygon
                          points="0,-14 14,0 0,14 -14,0"
                          fill="none"
                          stroke={ppColor}
                          strokeWidth="1.1"
                          transform="rotate(45)"
                        />
                      </svg>
                      <span
                        className="absolute top-1 left-1 w-1.5 h-1.5 rotate-45"
                        style={{ backgroundColor: ppColor, boxShadow: `0 0 6px ${ppColor}` }}
                      />
                      <span
                        className="absolute top-1 right-1 w-1.5 h-1.5 rotate-45"
                        style={{ backgroundColor: ppColor, boxShadow: `0 0 6px ${ppColor}` }}
                      />
                      <span
                        className="absolute bottom-1 left-1 w-1.5 h-1.5 rotate-45"
                        style={{ backgroundColor: ppColor, boxShadow: `0 0 6px ${ppColor}` }}
                      />
                      <span
                        className="absolute bottom-1 right-1 w-1.5 h-1.5 rotate-45"
                        style={{ backgroundColor: ppColor, boxShadow: `0 0 6px ${ppColor}` }}
                      />
                    </div>
                  )}

                  {/* Selected Piece Golden Ring */}
                  {isSelected && (
                    <span className="pointer-events-none absolute inset-[9%] rounded-full border-[3px] border-yellow-300 shadow-[0_0_12px_rgba(250,204,21,0.9),inset_0_0_10px_rgba(250,204,21,0.45)] animate-pulse" />
                  )}

                  {/* Reachable / Attack Target Indicator */}
                  {isReachable && (
                    <span
                      className={`pointer-events-none absolute inset-[13%] rounded-full border-[3px] animate-pulse ${
                        isAttack
                          ? 'border-red-500 bg-red-500/20 shadow-[0_0_14px_rgba(239,68,68,0.95)]'
                          : 'border-emerald-400 bg-emerald-400/18 shadow-[0_0_12px_rgba(52,211,153,0.85)]'
                      }`}
                    />
                  )}

                  {/* Valid Spell Target Indicator */}
                  {isSpellTarget && (
                    <span className="pointer-events-none absolute inset-[11%] rounded-full border-[3px] border-purple-400 bg-purple-500/20 shadow-[0_0_14px_rgba(192,132,252,0.95)] animate-pulse" />
                  )}

                  {/* High-Visibility Faction-Themed Pulsing Hover Diamond ("Raute") */}
                  {isHovered && interactive && (
                    <svg
                      viewBox="0 0 100 100"
                      className={`pointer-events-none absolute inset-0 w-full h-full z-20 ${
                        currentTurn === 'dark' ? 'hover-diamond-2d-dark' : 'hover-diamond-2d'
                      }`}
                      aria-hidden="true"
                    >
                      {/* Dark contrast under-rim so diamond pops sharply on white marble tiles */}
                      <polygon
                        points="50,5 95,50 50,95 5,50"
                        fill="none"
                        stroke={
                          currentTurn === 'dark'
                            ? 'rgba(8, 12, 28, 0.78)'
                            : 'rgba(18, 8, 4, 0.72)'
                        }
                        strokeWidth="12"
                      />
                      {/* Light: Yellow -> Orange -> Red | Dark: Turquoise -> Blue -> Purple */}
                      <polygon
                        points="50,6 94,50 50,94 6,50"
                        fill="none"
                        className={
                          currentTurn === 'dark'
                            ? 'hover-diamond-2d-stroke-dark'
                            : 'hover-diamond-2d-stroke'
                        }
                        strokeWidth="6.5"
                      />
                      <polygon
                        points="50,13 87,50 50,87 13,50"
                        fill="none"
                        stroke={
                          currentTurn === 'dark'
                            ? 'rgba(165, 243, 252, 0.88)'
                            : 'rgba(254, 240, 138, 0.85)'
                        }
                        strokeWidth="2.2"
                      />
                    </svg>
                  )}
                </button>
              );
            })}
          </div>

          {/* 36 Animated Living Fantasy Unit Tokens Layer */}
          <div className="pointer-events-none absolute inset-0 z-10">
            {/* Contested Tile Clash Halo during 2D Transition */}
            {phase === 'transition' && combatSetup && (
              <div
                style={{
                  left: `${(combatSetup.tile.col / BOARD_SIZE) * 100}%`,
                  top: `${(combatSetup.tile.row / BOARD_SIZE) * 100}%`,
                  width: `${100 / BOARD_SIZE}%`,
                  height: `${100 / BOARD_SIZE}%`,
                }}
                className="absolute flex items-center justify-center z-20"
              >
                <span className="w-[88%] h-[88%] rounded-full border-[3px] border-amber-300/95 bg-amber-400/25 shadow-[0_0_24px_rgba(251,191,36,0.95),inset_0_0_16px_rgba(244,63,94,0.7)] animate-ping" />
              </div>
            )}

            {/* Summoned Elemental Approach Materialization on 2D Board */}
            {phase === 'transition' &&
              combatSetup &&
              combatSetup.attacker.isElemental &&
              transitionStage === 'approach' && (
                <div
                  style={{
                    left: `${((combatSetup.tile.col + getCombatantSideSlot(combatSetup.attacker.originalFaction) * 0.28) / BOARD_SIZE) * 100}%`,
                    top: `${(combatSetup.tile.row / BOARD_SIZE) * 100}%`,
                    width: `${100 / BOARD_SIZE}%`,
                    height: `${100 / BOARD_SIZE}%`,
                  }}
                  className="absolute flex items-center justify-center z-30 animate-pulse"
                >
                  <img
                    src={getUnitTokenDataUrl(
                      combatSetup.attacker.unitId,
                      'elemental',
                      false,
                      twoDArtStyle,
                      combatSetup.attacker.originalFaction === 'dark'
                    )}
                    alt={combatSetup.attacker.unitId}
                    draggable={false}
                    className={
                      twoDArtStyle === 'figures'
                        ? 'w-[92%] h-[92%] object-contain drop-shadow-[0_0_14px_rgba(56,189,248,0.95)]'
                        : 'w-[84%] h-[84%] object-contain drop-shadow-[0_0_14px_rgba(56,189,248,0.95)]'
                    }
                  />
                </div>
              )}

            {livingPieces.map((piece) => {
              const isTransitionDefender =
                phase === 'transition' &&
                combatSetup !== null &&
                combatSetup.defender.pieceId === piece.id;
              const scale = isTransitionDefender && isTransitionAscend ? 1.3 : 1;
              const opacity = isTransitionDefender && isTransitionAscend ? 0 : 1;

              const tile = getTile(piece.col, piece.row);
              const hp = getPieceCombatHp(piece, tile, luminancePhase, homePpDrain);
              const hpRatio = Math.max(0, Math.min(1, hp.startHp / Math.max(1, hp.maxHp)));
              const isSelected = piece.id === selectedPieceId;
              const tokenUrl = getUnitTokenDataUrl(
                piece.unitId,
                piece.faction,
                piece.imprisoned,
                twoDArtStyle,
                piece.faction === 'dark'
              );

              const hpColor =
                hpRatio > 0.6
                  ? '#4ade80'
                  : hpRatio > 0.3
                  ? '#facc15'
                  : '#f87171';

              return (
                <div
                  key={piece.id}
                  ref={(el) => {
                    if (el) pieceElsRef.current.set(piece.id, el);
                    else pieceElsRef.current.delete(piece.id);
                  }}
                  style={{
                    left: `${(piece.col / BOARD_SIZE) * 100}%`,
                    top: `${(piece.row / BOARD_SIZE) * 100}%`,
                    width: `${100 / BOARD_SIZE}%`,
                    height: `${100 / BOARD_SIZE}%`,
                    opacity,
                    transform: `scale(${isSelected ? scale * 1.09 : scale}) translateY(${
                      isTransitionDefender && isTransitionAscend ? '-28%' : '0%'
                    })`,
                    zIndex: isTransitionDefender ? 30 : isSelected ? 25 : 12,
                  }}
                  className="absolute flex flex-col items-center justify-center transition-[transform,opacity] duration-300"
                >
                  <img
                    src={tokenUrl}
                    alt={piece.unitId}
                    draggable={false}
                    className={
                      twoDArtStyle === 'figures'
                        ? 'w-[90%] h-[90%] object-contain'
                        : 'w-[82%] h-[82%] object-contain'
                    }
                    style={{
                      filter: isSelected
                        ? 'drop-shadow(0 0 10px rgba(250, 204, 21, 0.95))'
                        : 'drop-shadow(0 3px 4px rgba(0, 0, 0, 0.65))',
                    }}
                  />
                  {/* Crisp Mini HP Bar */}
                  <div className="w-[68%] h-[4px] -mt-[3px] rounded-full bg-black/75 border border-white/20 overflow-hidden">
                    <div
                      className="h-full transition-all duration-200"
                      style={{
                        width: `${hpRatio * 100}%`,
                        backgroundColor: hpColor,
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
