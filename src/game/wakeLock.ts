import { GamePhase } from './types';

export interface WakeLockSentinelLike {
  readonly released?: boolean;
  release: () => Promise<void>;
  addEventListener: (type: 'release', listener: () => void) => void;
  removeEventListener?: (type: 'release', listener: () => void) => void;
}

export interface WakeLockLike {
  request: (type: 'screen') => Promise<WakeLockSentinelLike>;
}

export interface WakeLockDocumentLike {
  readonly visibilityState: string;
  addEventListener: (type: 'visibilitychange', listener: () => void) => void;
  removeEventListener: (type: 'visibilitychange', listener: () => void) => void;
}

export interface WakeLockWindowLike {
  addEventListener: (
    type: 'pointerdown' | 'keydown' | 'focus',
    listener: () => void,
    options?: { passive?: boolean }
  ) => void;
  removeEventListener: (
    type: 'pointerdown' | 'keydown' | 'focus',
    listener: () => void
  ) => void;
}

export interface ScreenWakeLockEnv {
  wakeLock?: WakeLockLike | null;
  doc?: WakeLockDocumentLike | null;
  win?: WakeLockWindowLike | null;
}

/**
 * Returns true while the player is actively in a match (board, spell targeting,
 * combat transition, or combat arena) and false on menu / gameover screens.
 */
export function isActiveGameplayPhase(phase: GamePhase): boolean {
  return (
    phase === 'board' ||
    phase === 'spell_target' ||
    phase === 'transition' ||
    phase === 'combat'
  );
}

/**
 * Determines whether the screen should be kept awake right now.
 * Allows normal OS display sleep on the Splash Screen, Main Menu, Game Over,
 * and whenever the combat arena is explicitly paused.
 */
export function shouldKeepScreenAwake(
  unlocked: boolean,
  phase: GamePhase,
  combatPaused: boolean
): boolean {
  if (!unlocked) return false;
  if (!isActiveGameplayPhase(phase)) return false;
  if (phase === 'combat' && combatPaused) return false;
  return true;
}

function resolveDefaultWakeLock(): WakeLockLike | null {
  if (typeof navigator === 'undefined') return null;
  const nav = navigator as Navigator & { wakeLock?: WakeLockLike };
  if (nav.wakeLock && typeof nav.wakeLock.request === 'function') {
    return nav.wakeLock;
  }
  return null;
}

function resolveDefaultDocument(): WakeLockDocumentLike | null {
  if (typeof document === 'undefined') return null;
  return document;
}

function resolveDefaultWindow(): WakeLockWindowLike | null {
  if (typeof window === 'undefined') return null;
  return window;
}

function safeRelease(sentinel: WakeLockSentinelLike): void {
  try {
    const res = sentinel.release();
    if (res && typeof res.catch === 'function') {
      res.catch(() => {
        // ignore browser release rejections
      });
    }
  } catch {
    // ignore synchronous release errors
  }
}

/**
 * Manages the Web Screen Wake Lock API (`navigator.wakeLock`) with:
 * - Automatic re-acquisition on `visibilitychange` when returning to a visible tab
 * - Race-condition protection if disabled while a request is still in-flight
 * - One-shot retry on user gesture (`pointerdown` / `keydown`) or window `focus`
 * - Graceful no-op fallback on unsupported browsers or non-secure contexts
 */
export class ScreenWakeLockController {
  private readonly wakeLock: WakeLockLike | null;
  private readonly doc: WakeLockDocumentLike | null;
  private readonly win: WakeLockWindowLike | null;

  private desired = false;
  private requestSeq = 0;
  private sentinel: WakeLockSentinelLike | null = null;
  private sentinelReleaseHandler: (() => void) | null = null;
  private pendingRequest: Promise<void> | null = null;
  private visibilityAttached = false;
  private retryAttached = false;

  constructor(env?: ScreenWakeLockEnv) {
    this.wakeLock =
      env && 'wakeLock' in env ? (env.wakeLock ?? null) : resolveDefaultWakeLock();
    this.doc = env && 'doc' in env ? (env.doc ?? null) : resolveDefaultDocument();
    this.win = env && 'win' in env ? (env.win ?? null) : resolveDefaultWindow();
  }

  isSupported(): boolean {
    return Boolean(this.wakeLock && typeof this.wakeLock.request === 'function');
  }

  isDesired(): boolean {
    return this.desired;
  }

  isActive(): boolean {
    return this.sentinel !== null && !this.sentinel.released;
  }

  private isVisible(): boolean {
    if (!this.doc) return true;
    return this.doc.visibilityState === 'visible';
  }

  private handleVisibilityChange = (): void => {
    if (this.desired && this.isVisible()) {
      void this.acquire();
    }
  };

  private handleRetryTrigger = (): void => {
    this.detachRetryListeners();
    if (this.desired && this.isVisible()) {
      void this.acquire();
    }
  };

  private attachVisibilityListener(): void {
    if (this.visibilityAttached || !this.doc) return;
    this.visibilityAttached = true;
    this.doc.addEventListener('visibilitychange', this.handleVisibilityChange);
  }

  private detachVisibilityListener(): void {
    if (!this.visibilityAttached || !this.doc) return;
    this.visibilityAttached = false;
    this.doc.removeEventListener('visibilitychange', this.handleVisibilityChange);
  }

  private attachRetryListeners(): void {
    if (this.retryAttached || !this.win) return;
    this.retryAttached = true;
    this.win.addEventListener('pointerdown', this.handleRetryTrigger, { passive: true });
    this.win.addEventListener('keydown', this.handleRetryTrigger, { passive: true });
    this.win.addEventListener('focus', this.handleRetryTrigger);
  }

  private detachRetryListeners(): void {
    if (!this.retryAttached || !this.win) return;
    this.retryAttached = false;
    this.win.removeEventListener('pointerdown', this.handleRetryTrigger);
    this.win.removeEventListener('keydown', this.handleRetryTrigger);
    this.win.removeEventListener('focus', this.handleRetryTrigger);
  }

  private releaseSentinel(): void {
    const current = this.sentinel;
    const handler = this.sentinelReleaseHandler;
    this.sentinel = null;
    this.sentinelReleaseHandler = null;
    if (current) {
      if (handler && typeof current.removeEventListener === 'function') {
        current.removeEventListener('release', handler);
      }
      safeRelease(current);
    }
  }

  private acquire(): Promise<void> {
    if (!this.desired || !this.isSupported() || !this.wakeLock) {
      return Promise.resolve();
    }
    if (this.isActive()) {
      return Promise.resolve();
    }
    if (!this.isVisible()) {
      return Promise.resolve();
    }
    if (this.pendingRequest) {
      return this.pendingRequest;
    }

    const seq = this.requestSeq;
    const run = (async () => {
      try {
        const sentinel = await this.wakeLock!.request('screen');
        if (!this.desired || seq !== this.requestSeq || !this.isVisible()) {
          safeRelease(sentinel);
          return;
        }
        // Release any previous sentinel defensively before replacing
        if (this.sentinel && this.sentinel !== sentinel) {
          this.releaseSentinel();
        }
        this.detachRetryListeners();
        this.sentinel = sentinel;
        const onRelease = () => {
          if (this.sentinel !== sentinel) return;
          this.sentinel = null;
          this.sentinelReleaseHandler = null;
          if (this.desired && this.isVisible()) {
            this.attachRetryListeners();
          }
        };
        this.sentinelReleaseHandler = onRelease;
        if (typeof sentinel.addEventListener === 'function') {
          sentinel.addEventListener('release', onRelease);
        }
      } catch {
        // Browser may reject (e.g. battery saver, unfocused window, policy); retry on next interaction
        if (this.desired && seq === this.requestSeq) {
          this.attachRetryListeners();
        }
      } finally {
        if (seq === this.requestSeq) {
          this.pendingRequest = null;
        }
      }
    })();

    this.pendingRequest = run;
    return run;
  }

  setDesired(active: boolean): void {
    if (!active) {
      this.desired = false;
      this.requestSeq += 1;
      this.pendingRequest = null;
      this.detachVisibilityListener();
      this.detachRetryListeners();
      this.releaseSentinel();
      return;
    }

    const wasDesired = this.desired;
    this.desired = true;
    if (!this.isSupported()) return;

    this.attachVisibilityListener();
    if (!wasDesired || !this.isActive()) {
      void this.acquire();
    }
  }

  dispose(): void {
    this.setDesired(false);
  }
}

export const screenWakeLock = new ScreenWakeLockController();
