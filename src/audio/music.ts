import hauptUrl from '../../musik/haupt.mp3';
import spielUrl from '../../musik/spiel.mp3';
import arenaUrl from '../../musik/arena.mp3';
import siegUrl from '../../musik/sieg.mp3';
import { GamePhase } from '../game/types';

export type MusicTrackId = 'haupt' | 'spiel' | 'arena' | 'sieg';

export interface AudioTrackLike {
  loop: boolean;
  volume: number;
  currentTime: number;
  paused: boolean;
  preload: string;
  load: () => void;
  play: () => Promise<void> | void;
  pause: () => void;
}

export const DEFAULT_MUSIC_VOLUME = 0.55;

const TRACK_URLS: Record<MusicTrackId, string> = {
  haupt: hauptUrl,
  spiel: spielUrl,
  arena: arenaUrl,
  sieg: siegUrl,
};

function createBrowserAudio(url: string): AudioTrackLike | null {
  if (typeof window === 'undefined' || typeof Audio === 'undefined') return null;
  const audio = new Audio(url);
  audio.preload = 'auto';
  return audio;
}

/**
 * Phase-driven music controller with staged background preloading/caching:
 * - Splash screen: silent, preloads `haupt.mp3` in background.
 * - Main Menu: plays `haupt.mp3` in loop; lazily caches `spiel`, `arena`, `sieg`.
 * - Board / Spell Target: plays `spiel.mp3` in loop (restarts on new game, resumes after combat).
 * - Transition: pauses `spiel.mp3` preserving exact timestamp so the arena horn rings out cleanly.
 * - Combat Arena: plays `arena.mp3` in loop while `spiel.mp3` stays paused.
 * - Game Over: stops board/arena tracks and plays `sieg.mp3` once.
 */
export class MusicController {
  private tracks: Partial<Record<MusicTrackId, AudioTrackLike>> = {};
  private currentTrack: MusicTrackId | null = null;
  private activeGameSessionId = -1;
  private volume = DEFAULT_MUSIC_VOLUME;
  private muted = false;
  private preloadTimers: number[] = [];
  private factory: (id: MusicTrackId, url: string) => AudioTrackLike | null;

  constructor(factory?: (id: MusicTrackId, url: string) => AudioTrackLike | null) {
    this.factory = factory ?? ((_, url) => createBrowserAudio(url));
  }

  private getOrCreateTrack(id: MusicTrackId): AudioTrackLike | null {
    const existing = this.tracks[id];
    if (existing) return existing;
    const created = this.factory(id, TRACK_URLS[id]);
    if (!created) return null;
    created.loop = id !== 'sieg';
    created.volume = this.muted ? 0 : this.volume;
    this.tracks[id] = created;
    return created;
  }

  private applyEffectiveVolume(): void {
    const effective = this.muted ? 0 : this.volume;
    (Object.keys(this.tracks) as MusicTrackId[]).forEach((id) => {
      const t = this.tracks[id];
      if (t) t.volume = effective;
    });
  }

  private stopAndReset(id: MusicTrackId): void {
    const track = this.tracks[id];
    if (!track) return;
    track.pause();
    try {
      track.currentTime = 0;
    } catch {
      // ignore if audio metadata is not yet loaded
    }
  }

  private safePlay(track: AudioTrackLike): void {
    track.volume = this.muted ? 0 : this.volume;
    try {
      const result = track.play();
      if (result && typeof (result as Promise<void>).catch === 'function') {
        (result as Promise<void>).catch(() => {});
      }
    } catch {
      // ignore autoplay rejections in headless/test environments
    }
  }

  /**
   * Warm-caches `haupt.mp3` during the Splash Screen so unlocking starts music instantaneously.
   */
  preloadMenuTrack(): void {
    const t = this.getOrCreateTrack('haupt');
    if (t) {
      t.preload = 'auto';
      t.load();
    }
  }

  /**
   * Gently staggers caching of gameplay tracks in the background after unlocking,
   * avoiding initial load lag while guaranteeing zero-latency track transitions.
   */
  preloadRemainingTracks(): void {
    if (typeof window === 'undefined') return;
    this.clearPreloadTimers();
    const queue: Array<{ id: MusicTrackId; delayMs: number }> = [
      { id: 'spiel', delayMs: 600 },
      { id: 'arena', delayMs: 1800 },
      { id: 'sieg', delayMs: 3000 },
    ];
    for (const item of queue) {
      const timer = window.setTimeout(() => {
        const t = this.getOrCreateTrack(item.id);
        if (t && t.paused && t.currentTime === 0) {
          t.preload = 'auto';
          t.load();
        }
      }, item.delayMs);
      this.preloadTimers.push(timer);
    }
  }

  private clearPreloadTimers(): void {
    if (typeof window === 'undefined') return;
    for (const id of this.preloadTimers) {
      window.clearTimeout(id);
    }
    this.preloadTimers = [];
  }

  setVolume(volume: number): void {
    const clamped = Number.isFinite(volume) ? Math.max(0, Math.min(1, volume)) : DEFAULT_MUSIC_VOLUME;
    this.volume = clamped;
    this.applyEffectiveVolume();
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    this.applyEffectiveVolume();
  }

  getCurrentTrack(): MusicTrackId | null {
    return this.currentTrack;
  }

  /**
   * Called directly inside the Splash Screen password submit user gesture
   * so browsers always allow immediate menu music playback.
   */
  unlockAndPlayMenu(): void {
    this.syncState(true, 'menu', this.activeGameSessionId);
    this.preloadRemainingTracks();
  }

  syncState(unlocked: boolean, phase: GamePhase, gameSessionId: number): void {
    if (!unlocked) {
      this.stopAndReset('haupt');
      this.stopAndReset('spiel');
      this.stopAndReset('arena');
      this.stopAndReset('sieg');
      this.currentTrack = null;
      return;
    }

    if (phase === 'menu') {
      this.stopAndReset('spiel');
      this.stopAndReset('arena');
      this.stopAndReset('sieg');
      this.activeGameSessionId = -1;

      const haupt = this.getOrCreateTrack('haupt');
      if (haupt) {
        haupt.loop = true;
        if (this.currentTrack !== 'haupt') {
          try {
            haupt.currentTime = 0;
          } catch {
            // ignore
          }
        }
        if (this.currentTrack !== 'haupt' || haupt.paused) {
          this.safePlay(haupt);
        }
      }
      this.currentTrack = 'haupt';
      return;
    }

    if (phase === 'board' || phase === 'spell_target') {
      this.stopAndReset('haupt');
      this.stopAndReset('arena');
      this.stopAndReset('sieg');

      const spiel = this.getOrCreateTrack('spiel');
      const isFreshGame = gameSessionId !== this.activeGameSessionId;
      this.activeGameSessionId = gameSessionId;

      if (spiel) {
        spiel.loop = true;
        if (isFreshGame) {
          try {
            spiel.currentTime = 0;
          } catch {
            // ignore
          }
        }
        if (this.currentTrack !== 'spiel' || spiel.paused || isFreshGame) {
          this.safePlay(spiel);
        }
      }
      this.currentTrack = 'spiel';
      return;
    }

    if (phase === 'transition') {
      this.stopAndReset('haupt');
      this.stopAndReset('sieg');
      // Pause spiel.mp3 WITHOUT resetting currentTime so it resumes cleanly after the arena fight
      const spiel = this.tracks.spiel;
      if (spiel && !spiel.paused) {
        spiel.pause();
      }
      // Make sure arena track is prepped at 0:00
      const arena = this.getOrCreateTrack('arena');
      if (arena) {
        arena.loop = true;
        if (!arena.paused) arena.pause();
        try {
          arena.currentTime = 0;
        } catch {
          // ignore
        }
      }
      this.currentTrack = null;
      return;
    }

    if (phase === 'combat') {
      this.stopAndReset('haupt');
      this.stopAndReset('sieg');
      // Ensure spiel.mp3 remains paused at its saved position
      const spiel = this.tracks.spiel;
      if (spiel && !spiel.paused) {
        spiel.pause();
      }

      const arena = this.getOrCreateTrack('arena');
      if (arena) {
        arena.loop = true;
        if (this.currentTrack !== 'arena') {
          try {
            arena.currentTime = 0;
          } catch {
            // ignore
          }
        }
        if (this.currentTrack !== 'arena' || arena.paused) {
          this.safePlay(arena);
        }
      }
      this.currentTrack = 'arena';
      return;
    }

    if (phase === 'gameover') {
      this.stopAndReset('haupt');
      this.stopAndReset('spiel');
      this.stopAndReset('arena');
      this.activeGameSessionId = -1;

      const sieg = this.getOrCreateTrack('sieg');
      if (sieg && this.currentTrack !== 'sieg') {
        sieg.loop = false;
        try {
          sieg.currentTime = 0;
        } catch {
          // ignore
        }
        this.safePlay(sieg);
      }
      this.currentTrack = 'sieg';
    }
  }
}

export const musicManager = new MusicController();
