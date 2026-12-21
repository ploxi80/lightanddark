import React, { useEffect, useState } from 'react';
import {
  getPwaInstallSnapshot,
  initPwaInstallListener,
  subscribePwaInstall,
  triggerPwaInstall,
} from '../../game/pwaInstall';

/**
 * Displays a one-click PWA install button in the Main Menu using the globally captured
 * `beforeinstallprompt` event (so prompts fired during the SplashScreen are never missed).
 */
export const InstallAppButton: React.FC = () => {
  const [snap, setSnap] = useState(() => getPwaInstallSnapshot());

  useEffect(() => {
    initPwaInstallListener();
    setSnap(getPwaInstallSnapshot());
    return subscribePwaInstall(setSnap);
  }, []);

  if (snap.installed || !snap.canInstall) return null;

  return (
    <button
      type="button"
      onClick={() => {
        void triggerPwaInstall();
      }}
      title="Light and Dark als App installieren (Chrome / Chromebook)"
      aria-label="App installieren"
      className="inline-flex items-center gap-1.5 h-10 px-3 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/35 border border-emerald-400/45 text-emerald-200 hover:text-emerald-100 text-xs font-semibold transition"
    >
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="w-4 h-4"
        aria-hidden="true"
      >
        <path d="M12 3v12" />
        <path d="m7 10 5 5 5-5" />
        <path d="M5 20h14" />
      </svg>
      <span className="hidden sm:inline">App installieren</span>
    </button>
  );
};
