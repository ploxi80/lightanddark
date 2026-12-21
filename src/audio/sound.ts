import { AttackType, Faction, Side } from '../game/types';
import { TrapKind } from '../game/combatSim';

/**
 * Pure procedural Web Audio API Synthesizer — zero external audio files required!
 * Includes authentic Archon retro-inspired high bell (Light ready) & low bell (Dark ready),
 * spells, projectiles, melee, AoE, traps, crystal shatter, and victory fanfare.
 */
export const DEFAULT_SOUND_VOLUME = 0.8;

class SoundManager {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sharedNoiseBuffer: AudioBuffer | null = null;
  private muted = false;
  private volume = DEFAULT_SOUND_VOLUME;

  setMuted(muted: boolean): void {
    this.muted = muted;
    this.syncMasterGain();
  }

  setVolume(volume: number): void {
    this.volume = Number.isFinite(volume) ? Math.max(0, Math.min(1, volume)) : DEFAULT_SOUND_VOLUME;
    this.syncMasterGain();
  }

  /**
   * Called inside the Splash Screen user gesture so Web Audio is unlocked before any timer-driven SFX.
   */
  unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : this.volume;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  private syncMasterGain(): void {
    if (this.masterGain && this.ctx) {
      const target = this.muted ? 0 : this.volume;
      if (typeof this.masterGain.gain.setTargetAtTime === 'function') {
        this.masterGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.015);
      } else {
        this.masterGain.gain.setValueAtTime(target, this.ctx.currentTime);
      }
    }
  }

  private getContext(): AudioContext | null {
    if (this.muted || this.volume <= 0.001 || typeof window === 'undefined') return null;
    if (!this.ctx) {
      this.unlock();
      if (!this.ctx) return null;
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
      // Never queue tones at frozen currentTime === 0 while suspended (prevents loud clipped bursts on click!)
      return null;
    }
    return this.ctx.state === 'running' ? this.ctx : null;
  }

  private getNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.sharedNoiseBuffer && this.sharedNoiseBuffer.sampleRate === ctx.sampleRate) {
      return this.sharedNoiseBuffer;
    }
    const sampleCount = Math.max(1, Math.floor(ctx.sampleRate * 1.0));
    const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.sharedNoiseBuffer = buffer;
    return buffer;
  }

  private playTone(
    freq: number,
    duration: number,
    type: OscillatorType = 'sine',
    volume = 0.14,
    endFreq?: number,
    delay = 0
  ): void {
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    }

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(this.masterGain ?? ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  private playNoise(duration: number, volume = 0.12, filterFreq = 1200, delay = 0): void {
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = this.getNoiseBuffer(ctx);
    src.loop = duration > 1.0;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(filterFreq, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain ?? ctx.destination);
    src.start(now, Math.random() * 0.5, duration);
  }

  /**
   * Classic Archon bell chime when a fighter's attack cooldown finishes:
   * - Light: crisp high crystalline chime
   * - Dark: deep resonant bronze chime
   * - Elemental: mid arcane chime
   */
  playAttackReady(side: Side): void {
    if (side === 'light') {
      this.playTone(1046.5, 0.28, 'sine', 0.11); // C6
      this.playTone(2093.0, 0.22, 'triangle', 0.055); // C7 harmonic
    } else if (side === 'dark') {
      this.playTone(261.63, 0.34, 'triangle', 0.14); // C4 deep bell
      this.playTone(392.0, 0.26, 'sine', 0.075); // G4 overtone
    } else {
      this.playTone(587.33, 0.26, 'sine', 0.1); // D5
      this.playTone(880.0, 0.2, 'triangle', 0.05);
    }
  }

  playSelect(): void {
    this.playTone(520, 0.07, 'triangle', 0.08, 660);
  }

  /**
   * Short, atmospheric turn-change stinger for Light's Turn & Dark's Turn.
   * - Light: radiant ascending crystalline bell chord with airy shimmer
   * - Dark: deep resonant obsidian/bronze shadow toll with dark metallic overtone
   */
  playTurnChange(faction: Faction): void {
    if (faction === 'light') {
      this.playSweptNoise(0.22, 0.042, 950, 2900, 1.8);
      this.playTone(587.33, 0.28, 'sine', 0.095, undefined, 0); // D5
      this.playTone(880.0, 0.3, 'sine', 0.085, undefined, 0.055); // A5
      this.playTone(1174.66, 0.38, 'triangle', 0.065, undefined, 0.11); // D6 shimmer
      this.playTone(1760.0, 0.24, 'sine', 0.032, undefined, 0.13); // A6 crystal sparkle
      return;
    }

    this.playSweptNoise(0.26, 0.052, 1050, 240, 1.5);
    this.playTone(164.81, 0.38, 'triangle', 0.115, 155.56, 0); // E3 -> D#3 dark resonance
    this.playTone(123.47, 0.44, 'sine', 0.12, 110.0, 0.045); // B2 -> A2 deep thrum
    this.playMetallicPartial(493.88, 0.34, 0.04, 'triangle', 0.02); // B4 bronze sheen
    this.playMetallicPartial(740.0, 0.26, 0.025, 'sine', 0.05); // F#5 subtle overtone
  }

  playMove(isTeleport = false): void {
    if (isTeleport) {
      this.playTone(280, 0.32, 'sine', 0.13, 1180);
      this.playTone(560, 0.28, 'triangle', 0.08, 1620, 0.05);
      return;
    }
    this.playTone(240, 0.12, 'triangle', 0.1, 340);
  }

  playSpellCast(kind: 'generic' | 'heal' | 'imprison' | 'shift' = 'generic'): void {
    if (kind === 'heal') {
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) =>
        this.playTone(f, 0.32, 'sine', 0.1, undefined, i * 0.07)
      );
      return;
    }
    if (kind === 'imprison') {
      this.playTone(440, 0.4, 'sawtooth', 0.09, 150);
      this.playTone(880, 0.35, 'square', 0.05, 220, 0.04);
      return;
    }
    if (kind === 'shift') {
      this.playTone(320, 0.45, 'sine', 0.12, 640);
      this.playTone(640, 0.45, 'sine', 0.09, 240, 0.12);
      return;
    }
    [392, 493.88, 587.33, 783.99].forEach((f, i) =>
      this.playTone(f, 0.28, 'triangle', 0.1, undefined, i * 0.055)
    );
  }

  private playSweptNoise(
    duration: number,
    volume: number,
    startFreq: number,
    endFreq: number,
    q = 1.4,
    delay = 0
  ): void {
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = this.getNoiseBuffer(ctx);
    src.loop = duration > 1.0;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.setValueAtTime(q, now);
    filter.frequency.setValueAtTime(Math.max(40, startFreq), now);
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + Math.min(0.04, duration * 0.25));
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain ?? ctx.destination);
    src.start(now, Math.random() * 0.5, duration);
  }

  private playMetallicPartial(
    freq: number,
    duration: number,
    volume: number,
    type: OscillatorType = 'sine',
    delay = 0
  ): void {
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(60, freq * 0.982), now + duration);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(this.masterGain ?? ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  /**
   * Mystical upward swell played when both combatants lift off the board into the VS showdown.
   */
  playCombatAscend(): void {
    this.playSweptNoise(0.54, 0.085, 260, 1550, 1.3);
    this.playTone(220, 0.52, 'sine', 0.08, 440);
    this.playTone(330, 0.5, 'triangle', 0.06, 660, 0.04);
    this.playTone(587.33, 0.44, 'sine', 0.045, 1174.66, 0.08);
  }

  /**
   * Crisp metallic crossed-swords ring + dramatic sub-impact for the "VS" clash reveal.
   */
  playSwordClash(): void {
    // Crisp steel-on-steel impact & quick blade scrape
    this.playSweptNoise(0.075, 0.22, 4600, 2600, 1.6);
    this.playSweptNoise(0.18, 0.11, 2900, 5400, 2.2, 0.015);

    // Primary blade inharmonic steel partials
    this.playMetallicPartial(1180, 0.44, 0.095, 'triangle', 0);
    this.playMetallicPartial(1890, 0.48, 0.085, 'sine', 0);
    this.playMetallicPartial(2740, 0.42, 0.07, 'sine', 0.005);
    this.playMetallicPartial(3690, 0.34, 0.055, 'sine', 0.008);
    this.playMetallicPartial(4820, 0.26, 0.04, 'sine', 0.01);

    // Secondary crossed blade shimmer ("shing-KLANG!")
    this.playMetallicPartial(1540, 0.42, 0.07, 'triangle', 0.032);
    this.playMetallicPartial(3120, 0.36, 0.055, 'sine', 0.035);
    this.playMetallicPartial(5280, 0.24, 0.035, 'sine', 0.038);

    // Subtle deep impact thud giving weight to the VS slam
    this.playTone(185, 0.16, 'triangle', 0.15, 58);
  }

  playCombatStart(): void {
    this.playSwordClash();
  }

  playCountdownTick(isGo: boolean): void {
    if (isGo) {
      this.playTone(783.99, 0.24, 'triangle', 0.15);
      this.playTone(1046.5, 0.36, 'sine', 0.14, undefined, 0.05);
      return;
    }
    this.playTone(523.25, 0.14, 'triangle', 0.12);
    this.playTone(1046.5, 0.1, 'sine', 0.05);
  }

  playFire(attackType: AttackType, side: Side): void {
    if (attackType === 'melee') {
      this.playNoise(0.12, 0.12, 1800);
      this.playTone(340, 0.11, 'sawtooth', 0.09, 130);
      return;
    }
    if (attackType === 'aoe_phoenix') {
      this.playNoise(0.42, 0.18, 520);
      this.playTone(180, 0.4, 'sawtooth', 0.12, 65);
      return;
    }
    if (attackType === 'aoe_banshee') {
      this.playTone(880, 0.48, 'sawtooth', 0.11, 420);
      this.playTone(1320, 0.42, 'sine', 0.08, 610, 0.03);
      return;
    }
    const base = side === 'light' ? 680 : side === 'dark' ? 460 : 560;
    this.playTone(base, 0.16, 'triangle', 0.11, base * 0.45);
  }

  playHit(damage: number): void {
    const heavy = damage >= 8;
    this.playNoise(heavy ? 0.18 : 0.1, heavy ? 0.16 : 0.1, heavy ? 600 : 1200);
    this.playTone(heavy ? 140 : 210, heavy ? 0.18 : 0.11, 'square', 0.1, 55);
  }

  playTrapTrigger(kind: TrapKind): void {
    if (kind === 'lava') {
      this.playNoise(0.35, 0.14, 420);
      this.playTone(120, 0.3, 'sawtooth', 0.09, 65);
    } else if (kind === 'spikes') {
      this.playTone(1450, 0.12, 'square', 0.09, 520);
      this.playNoise(0.09, 0.11, 2800);
    }
  }

  playCrystalCrack(): void {
    this.playTone(1760, 0.12, 'triangle', 0.1, 980);
  }

  playCrystalShatter(): void {
    this.playNoise(0.26, 0.15, 3200);
    [2200, 1850, 1480, 1120].forEach((f, i) =>
      this.playTone(f, 0.16, 'sine', 0.08, f * 0.6, i * 0.035)
    );
  }

  playVictory(winner: Faction | 'tie'): void {
    if (winner === 'tie') {
      [392, 349.23, 329.63].forEach((f, i) =>
        this.playTone(f, 0.38, 'triangle', 0.12, undefined, i * 0.2)
      );
      return;
    }
    const notes =
      winner === 'light'
        ? [523.25, 659.25, 783.99, 1046.5]
        : [220, 261.63, 311.13, 440];
    notes.forEach((f, i) =>
      this.playTone(f, 0.42, 'triangle', 0.14, undefined, i * 0.16)
    );
  }
}

export const soundManager = new SoundManager();
