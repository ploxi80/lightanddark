import React, { useEffect, useRef, useState } from 'react';
import { verifySplashPassphrase } from '../../game/auth';
import { musicManager } from '../../audio/music';
import { soundManager } from '../../audio/sound';
import { useArchonStore } from '../../game/store';

interface SplashScreenProps {
  onUnlock: () => void;
}

export const SplashScreen: React.FC<SplashScreenProps> = ({ onUnlock }) => {
  const setPrivacyOpen = useArchonStore((s) => s.setPrivacyOpen);

  const [value, setValue] = useState('');
  const [failed, setFailed] = useState(false);
  const [shaking, setShaking] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  // Warm-cache haupt.mp3 while on the Splash Screen so unlocking starts music immediately
  useEffect(() => {
    musicManager.preloadMenuTrack();
    inputRef.current?.focus();
  }, []);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    soundManager.unlock();
    if (verifySplashPassphrase(value)) {
      setFailed(false);
      setShaking(false);
      musicManager.unlockAndPlayMenu();
      onUnlock();
      return;
    }

    setFailed(true);
    setShaking(false);
    window.requestAnimationFrame(() => setShaking(true));
    setValue('');
    inputRef.current?.focus();
  };

  return (
    <div
      className={`fixed inset-0 z-[60] flex flex-col items-center justify-center p-6 transition-colors duration-700 ${
        failed ? 'bg-[#020105]' : 'bg-[#0b0914]'
      }`}
    >
      {/* Atmospheric Light & Dark Glow (dims into deep darkness on wrong password) */}
      <div
        className={`pointer-events-none fixed inset-0 transition-opacity duration-700 ${
          failed ? 'opacity-15' : 'opacity-100'
        }`}
        style={{
          background:
            'radial-gradient(circle at 22% 28%, rgba(251, 191, 36, 0.19) 0%, transparent 48%), radial-gradient(circle at 78% 72%, rgba(201, 42, 72, 0.22) 0%, transparent 50%), radial-gradient(circle at 50% 50%, rgba(30, 22, 52, 0.45) 0%, rgba(7, 6, 12, 0.96) 75%)',
        }}
      />

      {/* Dark Crimson Shadow Overlay when password was wrong */}
      <div
        className={`pointer-events-none fixed inset-0 transition-opacity duration-500 ${
          failed ? 'opacity-100' : 'opacity-0'
        }`}
        style={{
          background:
            'radial-gradient(circle at 50% 50%, rgba(127, 29, 29, 0.16) 0%, rgba(2, 1, 5, 0.98) 68%)',
        }}
      />

      {/* Main Centered Emblem & Password Gate */}
      <div className="relative z-10 w-full max-w-xl flex flex-col items-center text-center">
        {/* Subtle Arcane Crest */}
        <div
          className={`mb-5 flex items-center gap-3 transition-opacity duration-500 ${
            failed ? 'opacity-35' : 'opacity-90'
          }`}
        >
          <span className="h-px w-12 sm:w-20 bg-gradient-to-r from-transparent to-amber-300/70" />
          <span className="text-amber-300/90 text-sm tracking-[0.4em]">✦</span>
          <span className="h-px w-12 sm:w-20 bg-gradient-to-l from-transparent to-rose-400/70" />
        </div>

        {/* Title: Light and Dark */}
        <h1
          className={`font-display text-5xl sm:text-7xl font-extrabold tracking-[0.12em] leading-tight transition-all duration-700 ${
            failed
              ? 'text-slate-400/75 drop-shadow-[0_0_18px_rgba(0,0,0,0.9)]'
              : 'bg-gradient-to-r from-amber-200 via-alabaster to-rose-300 bg-clip-text text-transparent drop-shadow-[0_6px_30px_rgba(251,191,36,0.28)]'
          }`}
        >
          Light and Dark
        </h1>

        {/* Subtitle: Privates Projekt */}
        <p
          className={`font-display mt-3 text-sm sm:text-lg tracking-[0.34em] uppercase transition-colors duration-700 ${
            failed ? 'text-slate-500' : 'text-amber-200/80'
          }`}
        >
          Privates Projekt
        </p>

        {/* Decorative Divider */}
        <div
          className={`my-8 h-px w-48 transition-opacity duration-500 ${
            failed ? 'opacity-25' : 'opacity-70'
          }`}
          style={{
            background:
              'linear-gradient(90deg, transparent, rgba(251,191,36,0.6), rgba(201,42,72,0.6), transparent)',
          }}
        />

        {/* Password Input Form (keeps input mounted & focused across wrong attempts) */}
        <form
          onSubmit={handleSubmit}
          onAnimationEnd={() => setShaking(false)}
          className={`w-full max-w-xs flex flex-col items-center gap-3.5 ${
            shaking ? 'splash-shake' : ''
          }`}
        >
          <input
            ref={inputRef}
            type="password"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="off"
            spellCheck={false}
            aria-label="Passwort"
            className={`w-full rounded-2xl px-5 py-3.5 text-center text-lg tracking-[0.35em] text-alabaster outline-none transition-all duration-300 ${
              failed
                ? 'bg-black/85 border border-rose-500/65 shadow-[0_0_24px_rgba(225,29,72,0.28)] focus:border-rose-400'
                : 'bg-white/[0.06] border border-amber-400/35 shadow-[0_8px_28px_rgba(0,0,0,0.45)] focus:border-amber-300/80 focus:bg-white/[0.09]'
            }`}
          />

          <button
            type="submit"
            className={`w-full py-3 rounded-2xl font-display font-bold text-sm tracking-[0.22em] uppercase transition-all duration-300 ${
              failed
                ? 'bg-rose-950/75 hover:bg-rose-900/80 border border-rose-500/50 text-rose-100'
                : 'bg-gradient-to-r from-amber-500/90 via-yellow-400/90 to-amber-500/90 text-slate-950 shadow-lg shadow-amber-500/20 hover:brightness-110'
            }`}
          >
            Betreten
          </button>

          {/* Error Feedback Message */}
          <div className="min-h-[28px] flex items-center justify-center">
            {failed && (
              <p
                role="alert"
                className="text-sm font-medium text-rose-400 tracking-wide drop-shadow-[0_0_10px_rgba(244,63,94,0.45)]"
              >
                Das Passwort war falsch.
              </p>
            )}
          </div>
        </form>
      </div>

      {/* Subtle Privacy Policy Link (GDPR-friendly, reachable before login, no Impressum) */}
      <footer className="fixed bottom-4 left-0 right-0 z-10 flex justify-center">
        <button
          type="button"
          onClick={() => setPrivacyOpen(true)}
          className="px-3 py-1 rounded-lg text-[11px] tracking-wider text-slate-400/80 hover:text-amber-200 hover:bg-white/5 transition"
        >
          Datenschutzerklärung
        </button>
      </footer>
    </div>
  );
};
