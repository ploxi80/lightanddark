import React from 'react';
import { useArchonStore } from '../../game/store';
import { DEFAULT_GAMEPAD_DEADZONE, DEFAULT_GAMEPAD_SENSITIVITY } from '../../game/gamepad';
import { DEFAULT_MUSIC_VOLUME } from '../../audio/music';
import { DEFAULT_SOUND_VOLUME, soundManager } from '../../audio/sound';

export const GearIcon: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.9"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <circle cx="12" cy="12" r="3.2" />
    <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.08a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51h.08a1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.08a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
  </svg>
);

export const GamepadSettingsModal: React.FC = () => {
  const settingsOpen = useArchonStore((s) => s.settingsOpen);
  const setSettingsOpen = useArchonStore((s) => s.setSettingsOpen);
  const setPrivacyOpen = useArchonStore((s) => s.setPrivacyOpen);

  const muted = useArchonStore((s) => s.muted);
  const toggleMute = useArchonStore((s) => s.toggleMute);
  const musicVolume = useArchonStore((s) => s.musicVolume);
  const soundVolume = useArchonStore((s) => s.soundVolume);
  const setMusicVolume = useArchonStore((s) => s.setMusicVolume);
  const setSoundVolume = useArchonStore((s) => s.setSoundVolume);
  const resetAudioSettings = useArchonStore((s) => s.resetAudioSettings);

  const gamepadDeadzone = useArchonStore((s) => s.gamepadDeadzone);
  const gamepadCursorSensitivity = useArchonStore((s) => s.gamepadCursorSensitivity);
  const setGamepadDeadzone = useArchonStore((s) => s.setGamepadDeadzone);
  const setGamepadCursorSensitivity = useArchonStore((s) => s.setGamepadCursorSensitivity);
  const resetGamepadSettings = useArchonStore((s) => s.resetGamepadSettings);

  if (!settingsOpen) return null;

  const musicPct = Math.round(musicVolume * 100);
  const soundPct = Math.round(soundVolume * 100);
  const defaultMusicPct = Math.round(DEFAULT_MUSIC_VOLUME * 100);
  const defaultSoundPct = Math.round(DEFAULT_SOUND_VOLUME * 100);

  const deadzonePct = Math.round(gamepadDeadzone * 100);
  const sensitivityPct = Math.round(gamepadCursorSensitivity * 100);
  const defaultDeadzonePct = Math.round(DEFAULT_GAMEPAD_DEADZONE * 100);
  const defaultSensPct = Math.round(DEFAULT_GAMEPAD_SENSITIVITY * 100);

  const updateSoundWithPreview = (nextVol: number) => {
    setSoundVolume(nextVol);
    soundManager.setVolume(Math.max(0, Math.min(1, nextVol)));
    if (!muted && nextVol > 0.01) {
      soundManager.playSelect();
    }
  };

  const handleResetAll = () => {
    resetAudioSettings();
    resetGamepadSettings();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Einstellungen"
      onClick={() => setSettingsOpen(false)}
      className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="panel-glass w-full max-w-xl max-h-[88vh] rounded-3xl p-6 border-amber-400/45 shadow-2xl flex flex-col"
      >
        {/* Header */}
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex items-center justify-center w-9 h-9 rounded-xl bg-amber-400/15 border border-amber-400/40 text-amber-300">
              <GearIcon className="w-5 h-5" />
            </span>
            <div>
              <h2 className="font-display text-lg sm:text-xl font-bold text-amber-200 leading-tight">
                Einstellungen
              </h2>
              <p className="text-[11px] text-slate-400">
                Audio (Musik &amp; Sound) · Gamepad-Mauszeiger
              </p>
            </div>
          </div>
          <button
            onClick={() => setSettingsOpen(false)}
            className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold text-slate-200 transition"
          >
            Schließen
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="overflow-y-auto custom-scroll pr-1 space-y-4 flex-1">
          {/* Audio Section Header */}
          <div className="flex items-center justify-between">
            <h3 className="text-[11px] uppercase tracking-widest text-amber-300/85 font-semibold">
              🔊 Audio-Lautstärke
            </h3>
            {muted && (
              <button
                onClick={toggleMute}
                className="px-2.5 py-1 rounded-lg bg-rose-500/20 hover:bg-rose-500/35 border border-rose-400/50 text-[11px] font-semibold text-rose-200 transition"
              >
                Global stumm — Ton einschalten
              </button>
            )}
          </div>

          {/* Music Volume Control */}
          <div className="rounded-2xl bg-white/5 border border-white/10 p-3.5">
            <div className="flex items-center justify-between mb-1.5">
              <div>
                <div className="text-sm font-semibold text-alabaster">Musik</div>
                <div className="text-[11px] text-slate-400">
                  Hintergrundmusik im Hauptmenü, auf dem Brett &amp; in der Arena (Standard:{' '}
                  {defaultMusicPct}%)
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-lg bg-emerald-500/20 border border-emerald-400/40 font-mono text-sm font-bold text-emerald-200 min-w-[54px] text-center">
                {musicPct}%
              </span>
            </div>

            <div className="flex items-center gap-1.5 mt-2.5">
              <button
                onClick={() => setMusicVolume(musicVolume - 0.1)}
                disabled={musicPct <= 0}
                className="px-2 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 disabled:opacity-35 text-xs font-bold text-slate-200 transition"
                title="Musik um 10% leiser"
              >
                −10
              </button>
              <button
                onClick={() => setMusicVolume(musicVolume - 0.05)}
                disabled={musicPct <= 0}
                className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 disabled:opacity-35 text-xs font-bold text-slate-200 transition"
                title="Musik um 5% leiser"
              >
                −
              </button>

              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={musicPct}
                onChange={(e) => setMusicVolume(Number(e.target.value) / 100)}
                aria-label="Musik-Lautstärke"
                className="flex-1 accent-emerald-400 h-2 bg-black/50 rounded-lg cursor-pointer"
              />

              <button
                onClick={() => setMusicVolume(musicVolume + 0.05)}
                disabled={musicPct >= 100}
                className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 disabled:opacity-35 text-xs font-bold text-slate-200 transition"
                title="Musik um 5% lauter"
              >
                +
              </button>
              <button
                onClick={() => setMusicVolume(musicVolume + 0.1)}
                disabled={musicPct >= 100}
                className="px-2 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 disabled:opacity-35 text-xs font-bold text-slate-200 transition"
                title="Musik um 10% lauter"
              >
                +10
              </button>
            </div>
          </div>

          {/* Sound Effects Volume Control */}
          <div className="rounded-2xl bg-white/5 border border-white/10 p-3.5">
            <div className="flex items-center justify-between mb-1.5">
              <div>
                <div className="text-sm font-semibold text-alabaster">Sound-Effekte (SFX)</div>
                <div className="text-[11px] text-slate-400">
                  Züge, Zauber, Glocken, Angriffe &amp; Treffer (Standard: {defaultSoundPct}%)
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-lg bg-sky-500/20 border border-sky-400/40 font-mono text-sm font-bold text-sky-200 min-w-[54px] text-center">
                {soundPct}%
              </span>
            </div>

            <div className="flex items-center gap-1.5 mt-2.5">
              <button
                onClick={() => updateSoundWithPreview(soundVolume - 0.1)}
                disabled={soundPct <= 0}
                className="px-2 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 disabled:opacity-35 text-xs font-bold text-slate-200 transition"
                title="Sound um 10% leiser"
              >
                −10
              </button>
              <button
                onClick={() => updateSoundWithPreview(soundVolume - 0.05)}
                disabled={soundPct <= 0}
                className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 disabled:opacity-35 text-xs font-bold text-slate-200 transition"
                title="Sound um 5% leiser"
              >
                −
              </button>

              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={soundPct}
                onChange={(e) => {
                  const next = Number(e.target.value) / 100;
                  setSoundVolume(next);
                  soundManager.setVolume(next);
                }}
                onPointerUp={() => {
                  const vol = useArchonStore.getState().soundVolume;
                  if (!muted && vol > 0.01) soundManager.playSelect();
                }}
                onKeyUp={(e) => {
                  if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(e.key)) {
                    const vol = useArchonStore.getState().soundVolume;
                    if (!muted && vol > 0.01) soundManager.playSelect();
                  }
                }}
                aria-label="Sound-Effekte Lautstärke"
                className="flex-1 accent-sky-400 h-2 bg-black/50 rounded-lg cursor-pointer"
              />

              <button
                onClick={() => updateSoundWithPreview(soundVolume + 0.05)}
                disabled={soundPct >= 100}
                className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 disabled:opacity-35 text-xs font-bold text-slate-200 transition"
                title="Sound um 5% lauter"
              >
                +
              </button>
              <button
                onClick={() => updateSoundWithPreview(soundVolume + 0.1)}
                disabled={soundPct >= 100}
                className="px-2 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 disabled:opacity-35 text-xs font-bold text-slate-200 transition"
                title="Sound um 10% lauter"
              >
                +10
              </button>
            </div>
          </div>

          {/* Gamepad Section Header */}
          <div className="pt-1">
            <h3 className="text-[11px] uppercase tracking-widest text-amber-300/85 font-semibold">
              🎮 Gamepad-Mauszeiger
            </h3>
          </div>

          {/* Deadzone Control */}
          <div className="rounded-2xl bg-white/5 border border-white/10 p-3.5">
            <div className="flex items-center justify-between mb-1.5">
              <div>
                <div className="text-sm font-semibold text-alabaster">Stick-Deadzone</div>
                <div className="text-[11px] text-slate-400">
                  Verhindert ungewolltes Driften bei ruhendem Stick (Standard: {defaultDeadzonePct}
                  %)
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-lg bg-amber-400/20 border border-amber-400/40 font-mono text-sm font-bold text-amber-200 min-w-[54px] text-center">
                {deadzonePct}%
              </span>
            </div>

            <div className="flex items-center gap-1.5 mt-2.5">
              <button
                onClick={() => setGamepadDeadzone(gamepadDeadzone - 0.05)}
                disabled={deadzonePct <= 0}
                className="px-2 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 disabled:opacity-35 text-xs font-bold text-slate-200 transition"
                title="Deadzone um 5% verringern"
              >
                −5
              </button>
              <button
                onClick={() => setGamepadDeadzone(gamepadDeadzone - 0.01)}
                disabled={deadzonePct <= 0}
                className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 disabled:opacity-35 text-xs font-bold text-slate-200 transition"
                title="Deadzone um 1% verringern"
              >
                −
              </button>

              <input
                type="range"
                min={0}
                max={45}
                step={1}
                value={deadzonePct}
                onChange={(e) => setGamepadDeadzone(Number(e.target.value) / 100)}
                aria-label="Gamepad-Zeiger Deadzone"
                className="flex-1 accent-amber-400 h-2 bg-black/50 rounded-lg cursor-pointer"
              />

              <button
                onClick={() => setGamepadDeadzone(gamepadDeadzone + 0.01)}
                disabled={deadzonePct >= 45}
                className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 disabled:opacity-35 text-xs font-bold text-slate-200 transition"
                title="Deadzone um 1% erhöhen"
              >
                +
              </button>
              <button
                onClick={() => setGamepadDeadzone(gamepadDeadzone + 0.05)}
                disabled={deadzonePct >= 45}
                className="px-2 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 disabled:opacity-35 text-xs font-bold text-slate-200 transition"
                title="Deadzone um 5% erhöhen"
              >
                +5
              </button>
            </div>
            <div className="flex justify-between text-[10px] text-slate-500 mt-1 px-1">
              <span>0% (Keine)</span>
              <span>Standard {defaultDeadzonePct}%</span>
              <span>45% (Stark)</span>
            </div>
          </div>

          {/* Cursor Sensitivity Control */}
          <div className="rounded-2xl bg-white/5 border border-white/10 p-3.5">
            <div className="flex items-center justify-between mb-1.5">
              <div>
                <div className="text-sm font-semibold text-alabaster">Zeiger-Empfindlichkeit</div>
                <div className="text-[11px] text-slate-400">
                  Geschwindigkeit des Zauberkreis-Mauszeigers (Standard: {defaultSensPct}%)
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-lg bg-purple-500/25 border border-purple-400/45 font-mono text-sm font-bold text-purple-200 min-w-[54px] text-center">
                {sensitivityPct}%
              </span>
            </div>

            <div className="flex items-center gap-1.5 mt-2.5">
              <button
                onClick={() => setGamepadCursorSensitivity(gamepadCursorSensitivity - 0.2)}
                disabled={sensitivityPct <= 30}
                className="px-2 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 disabled:opacity-35 text-xs font-bold text-slate-200 transition"
                title="Empfindlichkeit um 20% verringern"
              >
                −20
              </button>
              <button
                onClick={() => setGamepadCursorSensitivity(gamepadCursorSensitivity - 0.05)}
                disabled={sensitivityPct <= 30}
                className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 disabled:opacity-35 text-xs font-bold text-slate-200 transition"
                title="Empfindlichkeit um 5% verringern"
              >
                −
              </button>

              <input
                type="range"
                min={30}
                max={250}
                step={5}
                value={sensitivityPct}
                onChange={(e) => setGamepadCursorSensitivity(Number(e.target.value) / 100)}
                aria-label="Gamepad-Zeiger Empfindlichkeit"
                className="flex-1 accent-purple-400 h-2 bg-black/50 rounded-lg cursor-pointer"
              />

              <button
                onClick={() => setGamepadCursorSensitivity(gamepadCursorSensitivity + 0.05)}
                disabled={sensitivityPct >= 250}
                className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 disabled:opacity-35 text-xs font-bold text-slate-200 transition"
                title="Empfindlichkeit um 5% erhöhen"
              >
                +
              </button>
              <button
                onClick={() => setGamepadCursorSensitivity(gamepadCursorSensitivity + 0.2)}
                disabled={sensitivityPct >= 250}
                className="px-2 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 disabled:opacity-35 text-xs font-bold text-slate-200 transition"
                title="Empfindlichkeit um 20% erhöhen"
              >
                +20
              </button>
            </div>
            <div className="flex justify-between text-[10px] text-slate-500 mt-1 px-1">
              <span>30% (Langsam)</span>
              <span>Standard {defaultSensPct}%</span>
              <span>250% (Sehr schnell)</span>
            </div>
          </div>

          <p className="text-[11px] text-sky-200/80 bg-sky-950/35 border border-sky-400/20 rounded-xl px-3.5 py-2">
            💡 Alle Einstellungen wirken sofort live und werden lokal im Browser gespeichert.
          </p>
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 mt-4 pt-3.5 border-t border-white/10">
          <div className="flex items-center gap-2">
            <button
              onClick={handleResetAll}
              className="px-3 py-2 rounded-xl bg-white/5 hover:bg-white/15 border border-white/15 text-xs font-semibold text-slate-300 transition"
            >
              Standard wiederherstellen
            </button>
            <button
              onClick={() => setPrivacyOpen(true)}
              className="px-3 py-2 rounded-xl bg-white/5 hover:bg-white/15 border border-white/10 text-xs text-slate-400 hover:text-amber-200 transition"
            >
              Datenschutz
            </button>
          </div>
          <button
            onClick={() => setSettingsOpen(false)}
            className="px-5 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-yellow-400 text-slate-950 font-display font-bold text-xs tracking-wide hover:brightness-110 transition"
          >
            Fertig
          </button>
        </div>
      </div>
    </div>
  );
};
