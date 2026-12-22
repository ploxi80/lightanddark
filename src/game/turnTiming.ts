import { GameMode, PieceMoveAnimation, TurnBannerSource } from './types';

export const TURN_BANNER_HOLD_MS = 760;
export const TURN_BANNER_EXIT_MS = 300;
export const TURN_BANNER_EXIT_FAST_MS = 180;
export const MOVE_LANDING_SETTLE_MS = 60;
export const AI_POST_BANNER_PAUSE_MS = 80;
export const AI_VS_AI_POST_BANNER_PAUSE_MS = 60;

/**
 * Computes how long to wait before displaying the next turn banner + playing its stinger.
 * Guarantees that any active piece movement/teleport finishes landing on its target tile first.
 */
export function computeTurnBannerDelayMs(
  source: TurnBannerSource | null,
  moveAnimation: PieceMoveAnimation | null,
  nowMs: number = typeof performance !== 'undefined' ? performance.now() : Date.now()
): number {
  const remainingMoveMs = moveAnimation
    ? Math.max(0, moveAnimation.startedAt + moveAnimation.durationMs - nowMs)
    : 0;

  if (remainingMoveMs > 0) {
    return Math.ceil(remainingMoveMs) + MOVE_LANDING_SETTLE_MS;
  }

  switch (source) {
    case 'new_game':
      return 60;
    case 'combat':
      return 780;
    case 'spell':
      return 320;
    case 'move':
    default:
      return 80;
  }
}

/**
 * Computes how long the Board Strategy AI waits before executing its action.
 * Guarantees the previous piece has landed AND the AI's turn banner has completely faded out first.
 */
export function computeAiTurnDelayMs(
  gameMode: GameMode,
  source: TurnBannerSource | null,
  moveAnimation: PieceMoveAnimation | null,
  nowMs: number = typeof performance !== 'undefined' ? performance.now() : Date.now()
): number {
  const bannerStartMs = computeTurnBannerDelayMs(source, moveAnimation, nowMs);
  const postBannerPause =
    gameMode === 'ai_vs_ai' ? AI_VS_AI_POST_BANNER_PAUSE_MS : AI_POST_BANNER_PAUSE_MS;
  return bannerStartMs + TURN_BANNER_HOLD_MS + TURN_BANNER_EXIT_MS + postBannerPause;
}
