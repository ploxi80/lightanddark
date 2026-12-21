import {
  BoardMoveRecord,
  BoardPiece,
  Coord,
  Difficulty,
  Faction,
  LUMINANCE_MAX,
  SpellId,
} from './types';
import {
  getColorBonus,
  getLivingPieces,
  getPieceAt,
  getPieceCombatHp,
  getPowerPointCounts,
  getReachableTiles,
  getTile,
  isPowerPoint,
  POWER_POINTS,
} from './board';
import {
  getFallenPieces,
  getReviveSpawnTiles,
  getValidSpellTargets,
  isSpellCastable,
} from './spells';
import { getOppositeFaction, getUnitDef } from './units';
import { ARENA_HALF_SIZE, CombatState, FighterState, snapDirectionTo8Way } from './combatSim';
import { CombatControlInput } from './gamepad';

export type BoardAiAction =
  | { kind: 'move'; pieceId: string; toCol: number; toRow: number; path: Coord[] }
  | {
      kind: 'spell';
      spellId: SpellId;
      firstPieceId?: string;
      secondPieceId?: string;
      targetCoord?: Coord;
      revivePieceId?: string;
    };

const UNIT_TIER_VALUE: Record<string, number> = {
  wizard: 95,
  sorceress: 95,
  dragon: 92,
  shapeshifter: 88,
  phoenix: 86,
  djinni: 80,
  golem: 68,
  troll: 66,
  unicorn: 65,
  basilisk: 62,
  valkyrie: 52,
  banshee: 54,
  manticore: 45,
  archer: 36,
  knight: 28,
  goblin: 28,
};

function getUnitValue(piece: BoardPiece): number {
  return UNIT_TIER_VALUE[piece.unitId] ?? 30;
}

/**
 * Estimates attacker win probability (0..1) on a given tile.
 */
function estimateCombatWinProb(
  attacker: BoardPiece,
  defender: BoardPiece,
  col: number,
  row: number,
  luminancePhase: number,
  homePpDrain: Record<Faction, number>
): number {
  const tile = getTile(col, row);
  const attHp = getPieceCombatHp(attacker, tile, luminancePhase, homePpDrain).startHp;
  const defHp = getPieceCombatHp(defender, tile, luminancePhase, homePpDrain).startHp;

  const attDef = getUnitDef(attacker.unitId);
  const defDef = getUnitDef(defender.unitId);

  // Shapeshifter mirrors opponent weapon while keeping huge HP
  const attEff = attDef.isShapeshifter ? defDef : attDef;
  const defEff = defDef.isShapeshifter ? attDef : defDef;

  const attDps = attEff.damage * attEff.fireRate * (attEff.attackType === 'melee' ? 0.72 : 1.0);
  const defDps = defEff.damage * defEff.fireRate * (defEff.attackType === 'melee' ? 0.72 : 1.0);

  const attPower = attHp * (0.65 + attDps * 0.14) * (attEff.invulnerableWhileAttacking ? 1.18 : 1);
  const defPower = defHp * (0.65 + defDps * 0.14) * (defEff.invulnerableWhileAttacking ? 1.18 : 1);

  return attPower / Math.max(1, attPower + defPower);
}

/**
 * Precomputes which enemy pieces can reach each board coordinate on the next turn
 * so the Board AI can evaluate counterattack danger and protect key pieces.
 */
function buildEnemyThreatMap(pieces: BoardPiece[], enemyPieces: BoardPiece[]): Map<string, BoardPiece[]> {
  const threatMap = new Map<string, BoardPiece[]>();
  for (const enemyPiece of enemyPieces) {
    if (enemyPiece.imprisoned) continue;
    const reach = getReachableTiles(enemyPiece, pieces);
    for (const r of reach) {
      const key = `${r.col},${r.row}`;
      const list = threatMap.get(key);
      if (list) list.push(enemyPiece);
      else threatMap.set(key, [enemyPiece]);
    }
  }
  return threatMap;
}

function estimateCounterThreat(
  piece: BoardPiece,
  col: number,
  row: number,
  threatMap: Map<string, BoardPiece[]>,
  luminancePhase: number,
  homePpDrain: Record<Faction, number>
): number {
  const attackers = threatMap.get(`${col},${row}`);
  if (!attackers || attackers.length === 0) return 0;

  let worstEnemyWinProb = 0;
  for (const enemyPiece of attackers) {
    const p = estimateCombatWinProb(enemyPiece, piece, col, row, luminancePhase, homePpDrain);
    if (p > worstEnemyWinProb) worstEnemyWinProb = p;
  }
  return worstEnemyWinProb;
}

/**
 * Strategic Board AI:
 * - True net Power Point accounting (never hops a held-PP unit onto another PP instead of winning with a free unit!)
 * - Anti-ping-pong / move-history memory preventing A -> B -> A oscillation
 * - Counterattack threat awareness protecting casters & champions
 * - Coordinated non-PP advancement onto open Power Points & tactical spell usage
 * - Natural controlled variety on Easy/Medium without blundering instant wins
 */
export function chooseBoardAiAction(
  faction: Faction,
  pieces: BoardPiece[],
  luminancePhase: number,
  luminanceDirection: 1 | -1,
  spellsUsed: Record<Faction, Record<SpellId, boolean>>,
  homePpDrain: Record<Faction, number>,
  difficulty: Difficulty,
  recentMoves: readonly BoardMoveRecord[] = [],
  pendingPeakReverse = false
): BoardAiAction | null {
  const enemy = getOppositeFaction(faction);
  const ownPieces = getLivingPieces(pieces, faction);
  const enemyPieces = getLivingPieces(pieces, enemy);
  const freeEnemyPieces = enemyPieces.filter((p) => !p.imprisoned);
  const ppCounts = getPowerPointCounts(pieces);

  const noiseScale = difficulty === 'easy' ? 24 : difficulty === 'medium' ? 10 : 3;
  const spellWeight = difficulty === 'easy' ? 0.72 : difficulty === 'medium' ? 0.96 : 1.15;
  const threatWeight = difficulty === 'easy' ? 0.25 : difficulty === 'medium' ? 0.7 : 1.05;

  const enemyThreatMap = buildEnemyThreatMap(pieces, enemyPieces);
  const ownHistory = recentMoves.filter((m) => m.faction === faction);
  const lastOwnMove = ownHistory[0];

  interface ScoredAction {
    action: BoardAiAction;
    score: number;
    isInstantWin?: boolean;
  }

  const candidates: ScoredAction[] = [];

  // 1. Evaluate all legal piece moves
  for (const piece of ownPieces) {
    if (piece.imprisoned) continue;
    const def = getUnitDef(piece.unitId);
    const myVal = getUnitValue(piece);
    const onPpNow = isPowerPoint(piece.col, piece.row);
    const currentThreat = estimateCounterThreat(
      piece,
      piece.col,
      piece.row,
      enemyThreatMap,
      luminancePhase,
      homePpDrain
    );
    const reachable = getReachableTiles(piece, pieces);

    // Count how often this exact piece moved in the last 3 own turns
    const recentSamePieceCount = ownHistory
      .slice(0, 3)
      .filter((m) => m.pieceId === piece.id).length;

    const distMetric = (c1: number, r1: number, c2: number, r2: number) =>
      def.moveType === 'ground'
        ? Math.abs(c1 - c2) + Math.abs(r1 - r2)
        : Math.max(Math.abs(c1 - c2), Math.abs(r1 - r2));

    const curMinUnownedPpDist = POWER_POINTS.reduce((best, pp) => {
      const occ = getPieceAt(pieces, pp.col, pp.row);
      if (occ?.faction === faction) return best;
      return Math.min(best, distMetric(piece.col, piece.row, pp.col, pp.row));
    }, 99);

    for (const r of reachable) {
      let score = 0;
      let isInstantWin = false;
      const targetTile = getTile(r.col, r.row);
      const defender = getPieceAt(pieces, r.col, r.row);
      const targetIsPp = targetTile.isPowerPoint;

      // True NET Power Point delta (-1 leaving PP, 0 neutral or PP-to-PP hop, +1 capturing new PP)
      const netPpGain = (targetIsPp ? 1 : 0) - (onPpNow ? 1 : 0);

      // Penalize vacating an already-held Power Point
      if (onPpNow && !targetIsPp) {
        score -= ppCounts[faction] >= 4 ? 110 : 52;
      }

      // Moving onto an EMPTY Power Point
      if (targetIsPp && !defender) {
        if (netPpGain === 1) {
          // Actually INCREASING our controlled Power Point count!
          if (ppCounts[faction] === 4) {
            score += 1200; // Instant 5-Power-Point Victory!
            isInstantWin = true;
          } else if (ppCounts[faction] === 3) {
            score += 125;
          } else {
            score += 80;
          }
          // Prefer keeping caster safe on Home PP unless capturing the winning 5th PP
          if (!isInstantWin && def.isCaster && targetTile.homePowerPointOf !== faction) {
            score -= 18;
          }
        } else {
          // PP-to-PP hop (netPpGain === 0!): DO NOT treat as capturing a new PP!
          // Strongly penalize to eliminate endless hopping between two Power Points
          const fleeingLethalCasterThreat = def.isCaster && currentThreat > 0.68;
          score += fleeingLethalCasterThreat ? -5 : -68;
        }
      }

      // Attacking an enemy piece
      if (defender) {
        const winProb = estimateCombatWinProb(
          piece,
          defender,
          r.col,
          r.row,
          luminancePhase,
          homePpDrain
        );
        const enemyVal = getUnitValue(defender);

        // Instant annihilation or last-imprisoned win
        const isLastFreeEnemy = freeEnemyPieces.length === 1 && !defender.imprisoned;
        if ((enemyPieces.length === 1 || isLastFreeEnemy) && winProb > 0.38) {
          score += 520 * winProb;
          if (winProb > 0.62) isInstantWin = true;
        }
        // Winning attack onto the 5th Power Point (only a net 5-PP win if NOT vacating our own PP!)
        if (targetIsPp && !onPpNow && ppCounts[faction] === 4 && winProb > 0.42) {
          score += 540 * winProb;
          if (winProb > 0.6) isInstantWin = true;
        }
        // Breaking enemy's 4-PP threat is urgent even at modest odds
        if (targetIsPp && ppCounts[enemy] >= 4 && winProb > 0.3) {
          score += 240 * winProb;
        }

        // Expected material + tactical exchange
        score +=
          winProb * (enemyVal + (targetIsPp ? 52 : 14)) - (1 - winProb) * myVal * 1.12;

        // Avoid risking Wizard/Sorceress unless heavily favored
        if (def.isCaster && winProb < 0.72) {
          score -= 60;
        }

        // Shapeshifter loves attacking high-value enemies and heals completely afterward!
        if (def.isShapeshifter && winProb > 0.48) {
          score += 32;
        }
      } else {
        // Positional scoring for non-combat move
        const bonus = getColorBonus(faction, targetTile, luminancePhase, homePpDrain);
        score += bonus * 2.0;

        // ONLY reward advancing toward an unowned Power Point if this piece is NOT already holding a PP!
        if (!onPpNow) {
          let minPpDist = 99;
          for (const pp of POWER_POINTS) {
            const occ = getPieceAt(pieces, pp.col, pp.row);
            if (occ?.faction === faction) continue;
            const d = distMetric(r.col, r.row, pp.col, pp.row);
            if (d < minPpDist) minPpDist = d;
          }
          const ppProgress = curMinUnownedPpDist - minPpDist;
          const ppUrgency = ppCounts[faction] >= 3 ? 16 : 11.5;
          score += ppProgress * ppUrgency;

          // Subtle center control preference for free units
          const centerDist = Math.abs(r.col - 4) + Math.abs(r.row - 4);
          score += (8 - centerDist) * 1.4;
        }

        // Counterattack threat awareness (protect valuable units & casters from walking into bad fights)
        if (!isInstantWin) {
          const destThreat = estimateCounterThreat(
            piece,
            r.col,
            r.row,
            enemyThreatMap,
            luminancePhase,
            homePpDrain
          );
          if (destThreat > 0.55) {
            const dangerFactor = def.isCaster ? 1.15 : 0.52;
            score -= (destThreat - 0.45) * myVal * dangerFactor * threatWeight;
          }
          // Reward escaping a dangerous square onto a safer one
          if (currentThreat > 0.6 && destThreat < currentThreat - 0.15) {
            score += (currentThreat - destThreat) * myVal * 0.45 * threatWeight;
          }
        }
      }

      // Anti-ping-pong & repetition penalties (never suppress an instant win or favorable attack)
      if (!isInstantWin && !defender) {
        if (
          lastOwnMove &&
          lastOwnMove.pieceId === piece.id &&
          lastOwnMove.from.col === r.col &&
          lastOwnMove.from.row === r.row
        ) {
          // Direct A -> B -> A reversal!
          score -= 88;
        }

        // Penalize repeated oscillation between the same two coordinates in recent history
        const oscillationCount = ownHistory
          .slice(0, 6)
          .filter(
            (m) =>
              m.pieceId === piece.id &&
              ((m.from.col === piece.col &&
                m.from.row === piece.row &&
                m.to.col === r.col &&
                m.to.row === r.row) ||
                (m.from.col === r.col &&
                  m.from.row === r.row &&
                  m.to.col === piece.col &&
                  m.to.row === piece.row))
          ).length;
        if (oscillationCount > 0) {
          score -= oscillationCount * 65;
        }

        // Encourage army coordination rather than shuffling the same unit repeatedly
        if (netPpGain <= 0 && recentSamePieceCount > 0) {
          score -= recentSamePieceCount * 14;
        }
      }

      candidates.push({
        action: { kind: 'move', pieceId: piece.id, toCol: r.col, toRow: r.row, path: r.path },
        score: score + (isInstantWin ? 0 : (Math.random() - 0.5) * noiseScale),
        isInstantWin,
      });
    }
  }

  // 2. Evaluate all castable spells
  const checkSpell = (id: SpellId) =>
    isSpellCastable(id, faction, pieces, spellsUsed, luminancePhase).ok;

  // Imprison: Instant win if enemy has 1 free living piece; else freeze top enemy threat
  // (scaled by how many cycles remain before the enemy's freeing luminance peak)
  if (checkSpell('imprison')) {
    const targets = getValidSpellTargets('imprison', 1, faction, pieces, luminancePhase);
    const enemyPeak = enemy === 'light' ? 0 : LUMINANCE_MAX;
    let cyclesToFree = 5;
    if (enemyPeak === 0) {
      cyclesToFree =
        luminanceDirection === -1 ? luminancePhase : (LUMINANCE_MAX - luminancePhase) + LUMINANCE_MAX;
    } else {
      cyclesToFree =
        luminanceDirection === 1 ? LUMINANCE_MAX - luminancePhase : luminancePhase + LUMINANCE_MAX;
    }
    const durationFactor = Math.max(0.35, Math.min(1.15, cyclesToFree / 6));

    for (const c of targets) {
      const target = getPieceAt(pieces, c.col, c.row);
      if (!target) continue;
      const isWin = freeEnemyPieces.length === 1 && !target.imprisoned;
      let score = getUnitValue(target) * 0.92 * durationFactor;
      if (isWin) score = 1180;
      if (getUnitDef(target.unitId).isCaster) score += 30 * durationFactor;
      candidates.push({
        action: { kind: 'spell', spellId: 'imprison', firstPieceId: target.id },
        score: isWin ? score : score * spellWeight + (Math.random() - 0.5) * noiseScale,
        isInstantWin: isWin,
      });
    }
  }

  // Heal: heal a heavily wounded high-value ally
  if (checkSpell('heal')) {
    const targets = getValidSpellTargets('heal', 1, faction, pieces, luminancePhase);
    for (const c of targets) {
      const target = getPieceAt(pieces, c.col, c.row);
      if (!target || target.wounds < 5) continue;
      const score = target.wounds * 7.8 + getUnitValue(target) * 0.48;
      candidates.push({
        action: { kind: 'spell', spellId: 'heal', firstPieceId: target.id },
        score: score * spellWeight + (Math.random() - 0.5) * noiseScale,
      });
    }
  }

  // Revive: bring back strongest fallen champion on the safest / highest-bonus spawn tile
  if (checkSpell('revive')) {
    const fallen = getFallenPieces(pieces, faction).sort(
      (a, b) => getUnitValue(b) - getUnitValue(a)
    );
    const spawns = getReviveSpawnTiles(pieces, faction);
    if (fallen.length > 0 && spawns.length > 0) {
      const bestFallen = fallen[0];
      if (getUnitValue(bestFallen) >= 52 || ownPieces.length <= 6) {
        const bestSpawn = [...spawns].sort((a, b) => {
          const scoreSpawn = (coord: { col: number; row: number }) => {
            const tile = getTile(coord.col, coord.row);
            const bonus = getColorBonus(faction, tile, luminancePhase, homePpDrain);
            const threat = estimateCounterThreat(
              bestFallen,
              coord.col,
              coord.row,
              enemyThreatMap,
              luminancePhase,
              homePpDrain
            );
            return bonus * 2.5 - threat * 40;
          };
          return scoreSpawn(b) - scoreSpawn(a);
        })[0];
        candidates.push({
          action: {
            kind: 'spell',
            spellId: 'revive',
            revivePieceId: bestFallen.id,
            targetCoord: bestSpawn,
          },
          score: (getUnitValue(bestFallen) * 1.05 + 18) * spellWeight,
        });
      }
    }
  }

  // Summon Elemental: strike a strong enemy (especially enemy caster or wounded threat)
  if (checkSpell('summon_elemental')) {
    const targets = getValidSpellTargets('summon_elemental', 1, faction, pieces, luminancePhase);
    for (const c of targets) {
      const target = getPieceAt(pieces, c.col, c.row);
      if (!target) continue;
      const score = getUnitValue(target) * 0.85 + target.wounds * 3.5;
      candidates.push({
        action: { kind: 'spell', spellId: 'summon_elemental', firstPieceId: target.id },
        score: score * spellWeight + (Math.random() - 0.5) * noiseScale,
      });
    }
  }

  // Teleport: NEVER targets any Power Point (empty or occupied) — use legally to flank adjacent
  // to an unowned Power Point or strike an exposed high-value enemy OFF Power Points!
  if (checkSpell('teleport')) {
    const nonPpAllies = ownPieces
      .filter((p) => !p.imprisoned && !isPowerPoint(p.col, p.row))
      .sort((a, b) => getUnitValue(b) - getUnitValue(a));

    if (nonPpAllies.length > 0) {
      const mover =
        nonPpAllies.find((p) => !getUnitDef(p.unitId).isCaster) ?? nonPpAllies[0];
      const validTeleportDests = getValidSpellTargets(
        'teleport',
        2,
        faction,
        pieces,
        luminancePhase,
        mover.id
      );

      // Legal tactical flank: teleport a strong non-PP ally to an empty non-PP tile adjacent to an unowned Power Point
      const unownedPps = POWER_POINTS.filter((pp) => {
        const occ = getPieceAt(pieces, pp.col, pp.row);
        return !occ || occ.faction !== faction;
      });
      const moverDist = (c: { col: number; row: number }, pp: { col: number; row: number }) =>
        getUnitDef(mover.unitId).moveType === 'ground'
          ? Math.abs(c.col - pp.col) + Math.abs(c.row - pp.row)
          : Math.max(Math.abs(c.col - pp.col), Math.abs(c.row - pp.row));

      if (unownedPps.length > 0 && unownedPps.every((pp) => moverDist(mover, pp) > 2)) {
        const flankTiles = validTeleportDests.filter(
          (c) =>
            !getPieceAt(pieces, c.col, c.row) &&
            !isPowerPoint(c.col, c.row) &&
            unownedPps.some((pp) => moverDist(c, pp) === 1)
        );
        if (flankTiles.length > 0) {
          const bestFlank = [...flankTiles].sort((a, b) => {
            const scoreFlank = (coord: { col: number; row: number }) => {
              const bonus = getColorBonus(
                faction,
                getTile(coord.col, coord.row),
                luminancePhase,
                homePpDrain
              );
              const threat = estimateCounterThreat(
                mover,
                coord.col,
                coord.row,
                enemyThreatMap,
                luminancePhase,
                homePpDrain
              );
              return bonus * 2 - threat * 35;
            };
            return scoreFlank(b) - scoreFlank(a);
          })[0];
          candidates.push({
            action: {
              kind: 'spell',
              spellId: 'teleport',
              firstPieceId: mover.id,
              targetCoord: bestFlank,
            },
            score: (ppCounts[faction] >= 3 ? 62 : 44) * spellWeight,
          });
        }
      }

      // Legal offensive Teleport against high-value enemies OFF Power Points (e.g. exposed caster/champion)
      const attacker = nonPpAllies[0];
      const legalAttackerDests =
        attacker.id === mover.id
          ? validTeleportDests
          : getValidSpellTargets('teleport', 2, faction, pieces, luminancePhase, attacker.id);

      for (const dest of legalAttackerDests) {
        const defPiece = getPieceAt(pieces, dest.col, dest.row);
        if (!defPiece || defPiece.faction !== enemy || isPowerPoint(dest.col, dest.row)) continue;
        const enemyVal = getUnitValue(defPiece);
        if (enemyVal < 62 && enemyPieces.length > 2) continue;
        const wp = estimateCombatWinProb(
          attacker,
          defPiece,
          dest.col,
          dest.row,
          luminancePhase,
          homePpDrain
        );
        if (wp > 0.6) {
          const isWin = freeEnemyPieces.length === 1 && !defPiece.imprisoned;
          candidates.push({
            action: {
              kind: 'spell',
              spellId: 'teleport',
              firstPieceId: attacker.id,
              targetCoord: dest,
            },
            score: isWin ? 540 * wp : (enemyVal * 1.15 * wp - getUnitValue(attacker) * (1 - wp)) * spellWeight,
            isInstantWin: isWin && wp > 0.65,
          });
        }
      }
    }
  }

  // Shift Time: valuable if sitting at enemy peak (Peak Reverse!) or heading toward enemy peak
  // Never cast at a peak if a Peak Reverse that already favors us is pending!
  if (checkSpell('shift_time')) {
    const atEnemyPeak =
      (faction === 'light' && luminancePhase === LUMINANCE_MAX) ||
      (faction === 'dark' && luminancePhase === 0);
    const atOwnPeak =
      (faction === 'light' && luminancePhase === 0) ||
      (faction === 'dark' && luminancePhase === LUMINANCE_MAX);
    const movingToEnemy =
      !atEnemyPeak &&
      !atOwnPeak &&
      ((faction === 'light' && luminanceDirection === 1 && luminancePhase >= 3) ||
        (faction === 'dark' && luminanceDirection === -1 && luminancePhase <= 2));

    // If opponent queued Peak Reverse on our own peak (to jump to their peak), cancelling it is strong!
    const shouldCancelEnemyReverse = atOwnPeak && pendingPeakReverse;
    // If Peak Reverse is already queued at enemy peak, it will ALREADY jump to our peak -> don't cancel it!
    const shouldTriggerPeakReverse = atEnemyPeak && !pendingPeakReverse;

    if (shouldTriggerPeakReverse || shouldCancelEnemyReverse || movingToEnemy) {
      const score = shouldTriggerPeakReverse || shouldCancelEnemyReverse ? 98 : 54;
      candidates.push({
        action: { kind: 'spell', spellId: 'shift_time' },
        score: score * spellWeight,
      });
    }
  }

  // Exchange (Hard): evaluate real tactical/positional delta instead of blindly warping enemy champions into own backline
  if (checkSpell('exchange') && difficulty === 'hard') {
    const eligible = pieces.filter((p) => p.alive && !p.imprisoned && !isPowerPoint(p.col, p.row));
    const ownEligible = eligible.filter((p) => p.faction === faction && !getUnitDef(p.unitId).isCaster);
    const enemyEligible = eligible.filter((p) => p.faction === enemy);
    const enemyHomeCol = enemy === 'light' ? 0 : 8;
    const ownHomeCol = faction === 'light' ? 0 : 8;

    let bestExchange: { first: BoardPiece; second: BoardPiece; delta: number } | null = null;
    for (const ally of ownEligible) {
      const allyVal = getUnitValue(ally);
      const allyCurBonus = getColorBonus(faction, getTile(ally.col, ally.row), luminancePhase, homePpDrain);
      for (const foe of enemyEligible) {
        const foeVal = getUnitValue(foe);
        const foeCurBonus = getColorBonus(enemy, getTile(foe.col, foe.row), luminancePhase, homePpDrain);

        const allyNewBonus = getColorBonus(faction, getTile(foe.col, foe.row), luminancePhase, homePpDrain);
        const foeNewBonus = getColorBonus(enemy, getTile(ally.col, ally.row), luminancePhase, homePpDrain);

        // Penalize pulling a strong enemy closer to our home / center power points!
        const foeDistOwnBefore = Math.abs(foe.col - ownHomeCol) + Math.abs(foe.row - 4);
        const foeDistOwnAfter = Math.abs(ally.col - ownHomeCol) + Math.abs(ally.row - 4);
        const enemyDangerSwing = (foeDistOwnAfter - foeDistOwnBefore) * (foeVal * 0.14);

        // Reward sending a strong ally closer to enemy backline / away from bad color
        const allyDistEnemyBefore = Math.abs(ally.col - enemyHomeCol) + Math.abs(ally.row - 4);
        const allyDistEnemyAfter = Math.abs(foe.col - enemyHomeCol) + Math.abs(foe.row - 4);
        const allyProgressSwing = (allyDistEnemyBefore - allyDistEnemyAfter) * (allyVal * 0.12);

        const bonusSwing = (allyNewBonus - allyCurBonus) * 3.5 + (foeCurBonus - foeNewBonus) * 3.5;
        const delta = bonusSwing + enemyDangerSwing + allyProgressSwing;

        if (delta > 34 && (!bestExchange || delta > bestExchange.delta)) {
          bestExchange = { first: ally, second: foe, delta };
        }
      }
    }

    if (bestExchange) {
      candidates.push({
        action: {
          kind: 'spell',
          spellId: 'exchange',
          firstPieceId: bestExchange.first.id,
          secondPieceId: bestExchange.second.id,
        },
        score: Math.min(78, bestExchange.delta) * spellWeight,
      });
    }
  }

  if (candidates.length === 0) return null;
  candidates.sort((a, b) => b.score - a.score);

  const best = candidates[0];
  // Never add randomness when an instant winning move or overwhelming tactical blow exists
  if (best.isInstantWin || best.score >= 400 || difficulty === 'hard') {
    return best.action;
  }

  // Natural top-K variety among closely-scored candidate moves on Easy / Medium
  const spread = difficulty === 'easy' ? 22 : 10;
  const nearBest = candidates.slice(0, 3).filter((c) => best.score - c.score <= spread);
  if (nearBest.length <= 1) return best.action;

  const weights = nearBest.map((c) => Math.exp((c.score - best.score) / Math.max(4, spread * 0.6)));
  const totalW = weights.reduce((a, b) => a + b, 0);
  let pick = Math.random() * totalW;
  for (let i = 0; i < nearBest.length; i++) {
    pick -= weights[i];
    if (pick <= 0) return nearBest[i].action;
  }
  return best.action;
}

/**
 * Checks whether a shot segment is blocked by an indestructible solid barrier or a destructible crystal,
 * using the actual projectile radius so ranged AI never fires pointlessly into solid monoliths.
 */
function inspectLineOfSight(
  state: CombatState,
  x1: number,
  z1: number,
  x2: number,
  z2: number,
  projRadius: number
): { clear: boolean; blockedByBarrier: boolean; blockedByCrystal: boolean } {
  const dx = x2 - x1;
  const dz = z2 - z1;
  const lenSq = dx * dx + dz * dz;
  if (lenSq < 0.01) {
    return { clear: true, blockedByBarrier: false, blockedByCrystal: false };
  }

  const checkCircle = (cx: number, cz: number, r: number) => {
    const t = Math.max(0, Math.min(1, ((cx - x1) * dx + (cz - z1) * dz) / lenSq));
    const px = x1 + dx * t;
    const pz = z1 + dz * t;
    return Math.hypot(cx - px, cz - pz) < r + projRadius;
  };

  let blockedByBarrier = false;
  for (const b of state.barriers) {
    if (b.state === 'solid' && checkCircle(b.x, b.z, b.radius)) {
      blockedByBarrier = true;
      break;
    }
  }

  let blockedByCrystal = false;
  for (const c of state.crystals) {
    if (!c.destroyed && checkCircle(c.x, c.z, c.radius)) {
      blockedByCrystal = true;
      break;
    }
  }

  return {
    clear: !blockedByBarrier && !blockedByCrystal,
    blockedByBarrier,
    blockedByCrystal,
  };
}

function hashSeed(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967296;
}

/**
 * Reactive Real-Time Combat AI with:
 * - Asymmetric per-fighter personality & irregular movement/timing variation (breaks mirror deadlocks!)
 * - Phoenix-specific Bait-and-Punish & active AoE blast evasion
 * - Cooldown kiting, projectile dodging, LOS peeking around solid barriers, trap avoidance
 * - Anti-stalemate escalation so AI vs. AI fights always conclude decisively
 */
export function computeCombatAiInput(
  state: CombatState,
  role: 'attacker' | 'defender',
  difficulty: Difficulty
): CombatControlInput {
  const self: FighterState = role === 'attacker' ? state.attacker : state.defender;
  const opp: FighterState = role === 'attacker' ? state.defender : state.attacker;

  const dodgeSkill = difficulty === 'easy' ? 0.35 : difficulty === 'medium' ? 0.78 : 1.0;
  const leadSkill = difficulty === 'easy' ? 0.15 : difficulty === 'medium' ? 0.6 : 0.94;
  const selfDef = getUnitDef(self.effectiveUnitId);
  const selfProjRadius =
    selfDef.weaponName === 'Boulder' ||
    selfDef.weaponName === 'Fiery Breath' ||
    selfDef.weaponName === 'Quake Stone'
      ? 0.36
      : 0.25;

  // Per-fighter asymmetric phase seed derived from role, unit & arena layout so mirrors NEVER synchronize
  const layoutEntropy = state.barriers[0] ? state.barriers[0].x * 1.37 + state.barriers[0].z : 0.5;
  const roleSeed =
    hashSeed(`${role}:${self.pieceId}:${self.effectiveUnitId}`) * Math.PI * 2 +
    (role === 'attacker' ? 0.41 : 2.97) +
    layoutEntropy * (role === 'attacker' ? 0.7 : -1.1);

  const t = state.elapsed;
  // Irregular rhythm wave unique to this fighter
  const rhythmWave =
    Math.sin(t * (role === 'attacker' ? 1.13 : 1.57) + roleSeed) * 0.65 +
    Math.cos(t * (role === 'attacker' ? 2.31 : 1.89) + roleSeed * 1.7) * 0.35;

  // Anti-stalemate escalation if a duel runs long
  const stalemateBoost = Math.max(0, Math.min(1, (t - 12) / 14));

  const dx = opp.x - self.x;
  const dz = opp.z - self.z;
  const dist = Math.max(0.01, Math.hypot(dx, dz));
  const toOppX = dx / dist;
  const toOppZ = dz / dist;

  let steerX = 0;
  let steerZ = 0;

  const isCloseRange =
    self.attackType === 'melee' ||
    self.attackType === 'aoe_phoenix' ||
    self.attackType === 'aoe_banshee';
  const isPhoenixMirror =
    self.attackType === 'aoe_phoenix' && opp.attackType === 'aoe_phoenix';

  // Detect active enemy AoE threat (Phoenix eruption OR Banshee scream)
  const enemyActiveRing = state.aoeRings.find(
    (ring) => ring.ownerRole === opp.role && ring.elapsed < ring.duration
  );
  const enemyRingRemaining = enemyActiveRing
    ? enemyActiveRing.duration - enemyActiveRing.elapsed
    : 0;
  const oppErupting = opp.invulnerableTimer > 0 || enemyRingRemaining > 0;
  const selfBansheeScreaming = self.attackType === 'aoe_banshee' && self.attackAnimTimer > 0;

  // Asymmetric Phoenix-mirror tactical phase: alternates who plays Aggressor vs Baiter
  const phoenixTurnParity = Math.floor((t + (layoutEntropy > 0 ? 0.7 : 0)) / 2.35) % 2;
  const isPhoenixBaiter =
    isPhoenixMirror &&
    self.cooldown <= 0.12 &&
    opp.cooldown <= 0.18 &&
    opp.invulnerableTimer <= 0 &&
    (role === 'defender') === (phoenixTurnParity === 0);

  // 1. Desired engagement distance & tactical positioning
  let desiredDist =
    self.attackType === 'melee'
      ? 1.35
      : selfBansheeScreaming
      ? 1.15
      : self.attackType === 'aoe_phoenix' || self.attackType === 'aoe_banshee'
      ? 1.85 + rhythmWave * 0.45 - stalemateBoost * 0.4
      : opp.attackType === 'melee'
      ? 6.7 + rhythmWave * 0.7
      : 5.3 + rhythmWave * 0.85;

  // Kiting while reloading (never kite away during Banshee's own active moving scream!)
  if (self.cooldown > 0.35 && !oppErupting && !selfBansheeScreaming && difficulty !== 'easy') {
    desiredDist += !isCloseRange ? 1.2 : isPhoenixMirror ? 0.35 : 0.95;
  }

  // Baiting in Phoenix mirror: stay just inside strike range to provoke enemy eruption, then dive-punish!
  if (isPhoenixBaiter) {
    desiredDist = 2.75 + Math.sin(t * 4.2 + roleSeed) * 0.35;
  }

  // Active AoE evasion (both Phoenix & Banshee!) vs. Timed Dive-Punish vs. Smooth Proportional Distance Hold!
  const shouldEvadeOppAoe =
    oppErupting &&
    ((opp.invulnerableTimer > 0.24 && dist < 3.55) ||
      (opp.invulnerableTimer <= 0 && enemyRingRemaining > 0.12 && dist < 3.45));

  let urgentDodge = false;

  if (shouldEvadeOppAoe) {
    // Smoothly push to the outer edge of the active blast (stronger inside blast, tapering off near edge)
    const evadeFactor = Math.max(0.35, Math.min(1, (3.75 - dist) / 1.4));
    steerX -= toOppX * 2.1 * evadeFactor * Math.max(0.55, dodgeSkill);
    steerZ -= toOppZ * 2.1 * evadeFactor * Math.max(0.55, dodgeSkill);
    urgentDodge = true;
  } else if (selfBansheeScreaming && dist > 1.2) {
    // Actively chase target while Banshee's moving sonic scream is active!
    const chaseFactor = Math.min(1, (dist - 1.0) / 0.8);
    steerX += toOppX * 2.15 * chaseFactor;
    steerZ += toOppZ * 2.15 * chaseFactor;
  } else if (
    isCloseRange &&
    self.cooldown <= 0.2 &&
    ((opp.invulnerableTimer > 0 && opp.invulnerableTimer <= 0.24) ||
      (opp.invulnerableTimer <= 0 && opp.cooldown > 0.18))
  ) {
    // Timed dive-punish: close distance right as invulnerability fades or while opponent is recovering!
    steerX += toOppX * 2.35;
    steerZ += toOppZ * 2.35;
  } else {
    // Smooth continuous distance spring with calm deadband (±0.45) -> zero 60Hz chatter at desiredDist!
    const distErr = dist - desiredDist;
    if (distErr > 0.45) {
      const ramp = Math.min(1, (distErr - 0.45) / 1.35);
      steerX += toOppX * (1.25 + stalemateBoost * 0.5) * ramp;
      steerZ += toOppZ * (1.25 + stalemateBoost * 0.5) * ramp;
    } else if (
      distErr < -0.45 &&
      !selfBansheeScreaming &&
      (!isCloseRange || (self.cooldown > 0.35 && !isPhoenixMirror))
    ) {
      const ramp = Math.min(1, (-distErr - 0.45) / 1.35);
      steerX -= toOppX * 1.05 * ramp;
      steerZ -= toOppZ * 1.05 * ramp;
    }
  }

  // Smooth continuous orbital strafing (Math.tanh avoids abrupt 1-frame sign flips!) + LOS peeking
  const directLos =
    self.attackType === 'projectile'
      ? inspectLineOfSight(state, self.x, self.z, opp.x, opp.z, selfProjRadius)
      : { clear: true, blockedByBarrier: false, blockedByCrystal: false };
  const smoothStrafeDir = Math.tanh(rhythmWave * 2.1);
  const peekDir = rhythmWave >= 0 ? 1 : -1;
  const strafeWeight =
    !directLos.clear && self.attackType === 'projectile'
      ? 1.55 * peekDir
      : 0.72 * smoothStrafeDir;
  steerX += -toOppZ * strafeWeight;
  steerZ += toOppX * strafeWeight;

  // 2. Dodge incoming enemy projectiles (perpendicular vector)
  for (const p of state.projectiles) {
    if (p.ownerRole === self.role) continue;
    const rx = self.x - p.x;
    const rz = self.z - p.z;
    const pDist = Math.hypot(rx, rz);
    if (pDist > 7.5) continue;

    const pSpd = Math.hypot(p.vx, p.vz);
    if (pSpd < 0.1) continue;
    const pDirX = p.vx / pSpd;
    const pDirZ = p.vz / pSpd;
    const approachDot = (rx * pDirX + rz * pDirZ) / Math.max(0.1, pDist);

    if (approachDot > 0.68) {
      const cross = pDirX * rz - pDirZ * rx;
      const sideSign = cross >= 0 ? 1 : -1;
      const perpX = -pDirZ * sideSign;
      const perpZ = pDirX * sideSign;
      const urgency = (1 - pDist / 7.5) * 2.85 * dodgeSkill;
      steerX += perpX * urgency;
      steerZ += perpZ * urgency;
      if (pDist < 5.0) urgentDodge = true;
    }
  }

  // 3. Avoid active/telegraphed Lava & Spikes and Water pools with smooth radial falloff (GROUND units only!)
  if (!self.isFlying) {
    for (const trap of state.traps) {
      const tx = self.x - trap.x;
      const tz = self.z - trap.z;
      const tDist = Math.hypot(tx, tz);
      const safeRadius = trap.radius + self.radius + 1.25;
      if (tDist < safeRadius) {
        const falloff = Math.max(0, Math.min(1, (safeRadius - tDist) / 1.35));
        const weight =
          trap.kind === 'water'
            ? 0.95
            : trap.state === 'active'
            ? 3.4
            : trap.state === 'telegraph'
            ? 2.8
            : 0.35;
        const nx = tDist > 0.01 ? tx / tDist : 1;
        const nz = tDist > 0.01 ? tz / tDist : 0;
        steerX += nx * weight * falloff * dodgeSkill;
        steerZ += nz * weight * falloff * dodgeSkill;
        if ((trap.state === 'active' || trap.state === 'telegraph') && falloff > 0.4) {
          urgentDodge = true;
        }
      }
    }
  }

  // 4. Smooth continuous obstacle repulsion + subtle tangential slide around pillars & crystals
  const slideSign = role === 'attacker' ? 1 : -1;
  for (const b of state.barriers) {
    if (b.state !== 'solid') continue;
    const bx = self.x - b.x;
    const bz = self.z - b.z;
    const bDist = Math.hypot(bx, bz);
    const pad = 1.25;
    const outer = b.radius + self.radius + pad;
    if (bDist < outer) {
      const falloff = Math.max(0, Math.min(1, (outer - bDist) / pad));
      const nx = bDist > 0.01 ? bx / bDist : 1;
      const nz = bDist > 0.01 ? bz / bDist : 0;
      const push = 2.1 * falloff;
      steerX += (nx + -nz * 0.32 * slideSign) * push;
      steerZ += (nz + nx * 0.32 * slideSign) * push;
    }
  }
  for (const c of state.crystals) {
    if (c.destroyed) continue;
    const cx = self.x - c.x;
    const cz = self.z - c.z;
    const cDist = Math.hypot(cx, cz);
    const pad = 1.0;
    const outer = c.radius + self.radius + pad;
    if (cDist < outer) {
      const falloff = Math.max(0, Math.min(1, (outer - cDist) / pad));
      const nx = cDist > 0.01 ? cx / cDist : 1;
      const nz = cDist > 0.01 ? cz / cDist : 0;
      const push = 1.55 * falloff;
      steerX += (nx + -nz * 0.25 * slideSign) * push;
      steerZ += (nz + nx * 0.25 * slideSign) * push;
    }
  }

  // Smooth continuous wall & Sudden Death margin ramp (eliminates 60Hz wall-edge oscillation!)
  const wallStartMargin = ARENA_HALF_SIZE - 2.35;
  const wallRampSpan = 1.35;
  const effectiveMargin =
    state.suddenDeathEnabled && state.suddenDeathProgress > 0
      ? Math.min(wallStartMargin, Math.max(0.25, state.suddenDeathSafeHalfSize - self.radius - 1.35))
      : wallStartMargin;
  const marginPush =
    state.suddenDeathEnabled && state.suddenDeathProgress > 0
      ? 3.4 * Math.max(0.65, dodgeSkill)
      : 1.85;
  if (self.x > effectiveMargin) {
    steerX -= marginPush * Math.min(1, (self.x - effectiveMargin) / wallRampSpan);
  } else if (self.x < -effectiveMargin) {
    steerX += marginPush * Math.min(1, (-self.x - effectiveMargin) / wallRampSpan);
  }
  if (self.z > effectiveMargin) {
    steerZ -= marginPush * Math.min(1, (self.z - effectiveMargin) / wallRampSpan);
  } else if (self.z < -effectiveMargin) {
    steerZ += marginPush * Math.min(1, (-self.z - effectiveMargin) / wallRampSpan);
  }

  // Smooth strong center pull if actually standing on encroaching Sudden Death lava
  if (
    state.suddenDeathEnabled &&
    state.suddenDeathProgress > 0 &&
    state.suddenDeathSafeHalfSize > 0.5
  ) {
    const excess = Math.max(
      Math.abs(self.x) - state.suddenDeathSafeHalfSize,
      Math.abs(self.z) - state.suddenDeathSafeHalfSize
    );
    if (excess > 0) {
      const cDist = Math.max(0.01, Math.hypot(self.x, self.z));
      const lavaUrgency = Math.min(1, 0.35 + excess / 1.1);
      steerX += (-self.x / cDist) * 4.5 * lavaUrgency * Math.max(0.6, dodgeSkill);
      steerZ += (-self.z / cDist) * 4.5 * lavaUrgency * Math.max(0.6, dodgeSkill);
      urgentDodge = true;
    }
  }

  // 5. Aim calculation with velocity lead for ranged projectiles
  let aimX = toOppX;
  let aimZ = toOppZ;
  let predRelX = dx;
  let predRelZ = dz;
  if (self.attackType === 'projectile' && self.shotSpeed > 0) {
    const travelTime = (dist / self.shotSpeed) * leadSkill;
    predRelX = opp.x + opp.vx * travelTime - self.x;
    predRelZ = opp.z + opp.vz * travelTime - self.z;
    const pLen = Math.hypot(predRelX, predRelZ);
    if (pLen > 0.01) {
      aimX = predRelX / pLen;
      aimZ = predRelZ / pLen;
    }
  }

  // Natural slight aim variance (larger on Easy, tiny on Medium)
  if (difficulty !== 'hard') {
    const amp = difficulty === 'easy' ? 0.16 : 0.04;
    const jitter = Math.sin(t * 5.7 + roleSeed) * amp;
    const cos = Math.cos(jitter);
    const sin = Math.sin(jitter);
    const jx = aimX * cos - aimZ * sin;
    const jz = aimX * sin + aimZ * cos;
    aimX = jx;
    aimZ = jz;
  }

  // Classic 8-way aiming mode: AI actively lines up horizontal/vertical/45-deg firing lanes
  let eightWayAligned = true;
  if (state.aimMode === 'eight_way' && self.attackType === 'projectile') {
    const snapped = snapDirectionTo8Way(aimX, aimZ);
    aimX = snapped.x;
    aimZ = snapped.z;
    const along = predRelX * snapped.x + predRelZ * snapped.z;
    const signedPerp = snapped.x * predRelZ - snapped.z * predRelX;
    const perpDist = Math.abs(signedPerp);
    const alignTol = opp.radius + 0.72 + stalemateBoost * 0.65;
    eightWayAligned = along > 0 && perpDist <= alignTol;

    if (!eightWayAligned && self.cooldown <= 0.4 && dist > 1.6) {
      const perpSign = signedPerp >= 0 ? 1 : -1;
      // Smooth ramp onto the nearest 8-way firing line (no 60Hz snap across alignTol!)
      const alignRamp = Math.max(0, Math.min(1, (perpDist - alignTol * 0.7) / 0.8));
      steerX += -snapped.z * perpSign * (1.35 * alignRamp * Math.max(0.5, leadSkill));
      steerZ += snapped.x * perpSign * (1.35 * alignRamp * Math.max(0.5, leadSkill));
    }
  }

  // Proportional steering magnitude with standstill deadband (never amplifies tiny balanced forces to 100% speed!)
  const sLen = Math.hypot(steerX, steerZ);
  let targetMoveX = 0;
  let targetMoveZ = 0;
  if (sLen > 0.24) {
    const mag = Math.min(1, (sLen - 0.24) / 0.65);
    targetMoveX = (steerX / sLen) * mag;
    targetMoveZ = (steerZ / sLen) * mag;
  }

  // Per-fighter framerate-independent steering smoothing (eliminates rapid back-and-forth vibration in place!)
  if (self.aiSteerLastTime < 0) {
    self.aiSteerX = targetMoveX;
    self.aiSteerZ = targetMoveZ;
    self.aiSteerLastTime = t;
  } else {
    const elapsedDt = t - self.aiSteerLastTime;
    const dt = elapsedDt > 0.0001 ? Math.min(0.05, elapsedDt) : 1 / 60;
    const smoothRate = urgentDodge ? 22 : 10.5;
    const alpha = 1 - Math.exp(-smoothRate * dt);
    self.aiSteerX += (targetMoveX - self.aiSteerX) * alpha;
    self.aiSteerZ += (targetMoveZ - self.aiSteerZ) * alpha;
    self.aiSteerLastTime = t;
  }

  const outLen = Math.hypot(self.aiSteerX, self.aiSteerZ);
  let moveX = outLen >= 0.08 ? self.aiSteerX : 0;
  let moveZ = outLen >= 0.08 ? self.aiSteerZ : 0;
  if (outLen > 1) {
    moveX /= outLen;
    moveZ /= outLen;
  }

  // 6. Firing decision with asymmetric timing variation & Phoenix-mirror anti-sync
  let fire = false;
  if (self.cooldown <= 0 && opp.invulnerableTimer <= 0) {
    if (self.attackType === 'melee') {
      const meleeReach = 2.0 + rhythmWave * 0.2 + stalemateBoost * 0.2;
      fire = dist <= meleeReach;
    } else if (self.attackType === 'aoe_phoenix') {
      if (isPhoenixBaiter) {
        // Baiter intentionally holds fire at normal range so enemy Phoenix commits first,
        // only firing if opponent is already on cooldown or right on top of us!
        fire = (opp.cooldown > 0.18 && dist <= 3.5) || dist <= 1.65;
      } else {
        // Aggressor or non-mirror Phoenix triggers with slight natural range variation
        const triggerDist =
          opp.cooldown > 0.18
            ? 3.55
            : 3.05 + rhythmWave * 0.35 + stalemateBoost * 0.35;
        fire = dist <= triggerDist;
      }
    } else if (self.attackType === 'aoe_banshee') {
      const triggerDist = 3.2 + rhythmWave * 0.28 + stalemateBoost * 0.3;
      fire = dist <= triggerDist;
    } else {
      // Check aimed ray for solid barrier vs destructible crystal (never shoot pointlessly into solid monoliths!)
      const aimedLos = inspectLineOfSight(
        state,
        self.x,
        self.z,
        self.x + aimX * dist,
        self.z + aimZ * dist,
        selfProjRadius
      );
      const canShootThrough =
        !aimedLos.blockedByBarrier && (!aimedLos.blockedByCrystal || dist < 7.0);

      // Deterministic difficulty hesitation cadence (unlike a 60Hz coin flip, Easy/Medium genuinely hesitate!)
      const cadenceReady =
        difficulty === 'hard' ||
        stalemateBoost > 0.6 ||
        (difficulty === 'medium'
          ? Math.sin(t * 4.2 + roleSeed) > -0.58
          : Math.sin(t * 2.7 + roleSeed) > 0.05);

      fire = eightWayAligned && canShootThrough && cadenceReady;
    }
  }

  return { moveX, moveZ, aimX, aimZ, fire };
}
