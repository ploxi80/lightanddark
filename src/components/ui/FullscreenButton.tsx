import React, { useEffect, useState } from 'react';

type FullscreenDocument = Document & {
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => Promise<void> | void;
};

type FullscreenElement = HTMLElement & {
  webkitRequestFullscreen?: () => Promise<void> | void;
};

function isFullscreenActive(): boolean {
  if (typeof document === 'undefined') return false;
  const doc = document as FullscreenDocument;
  return Boolean(doc.fullscreenElement || doc.webkitFullscreenElement);
}

function isFullscreenSupported(): boolean {
  if (typeof document === 'undefined') return false;
  const el = document.documentElement as FullscreenElement;
  return Boolean(el.requestFullscreen || el.webkitRequestFullscreen);
}

interface FullscreenButtonProps {
  variant?: 'compact' | 'menu';
}

export const FullscreenButton: React.FC<FullscreenButtonProps> = ({ variant = 'compact' }) => {
  const [supported] = useState<boolean>(() => isFullscreenSupported());
  const [active, setActive] = useState<boolean>(() => isFullscreenActive());

  useEffect(() => {
    const onChange = () => setActive(isFullscreenActive());
    document.addEventListener('fullscreenchange', onChange);
    document.addEventListener('webkitfullscreenchange', onChange);
    return () => {
      document.removeEventListener('fullscreenchange', onChange);
      document.removeEventListener('webkitfullscreenchange', onChange);
    };
  }, []);

  if (!supported) return null;

  const toggleFullscreen = () => {
    const doc = document as FullscreenDocument;
    const root = document.documentElement as FullscreenElement;
    try {
      if (isFullscreenActive()) {
        const res = doc.exitFullscreen?.() ?? doc.webkitExitFullscreen?.();
        if (res && typeof (res as Promise<void>).catch === 'function') {
          (res as Promise<void>).catch(() => {});
        }
      } else {
        const res = root.requestFullscreen?.() ?? root.webkitRequestFullscreen?.();
        if (res && typeof (res as Promise<void>).catch === 'function') {
          (res as Promise<void>).catch(() => {});
        }
      }
    } catch {
      // ignore permission/browser errors
    }
  };

  const label = active ? 'Vollbild beenden' : 'Vollbild aktivieren';
  const iconClass = variant === 'menu' ? 'w-5 h-5' : 'w-4 h-4';
  const buttonClass =
    variant === 'menu'
      ? `inline-flex items-center justify-center w-10 h-10 rounded-xl border transition ${
          active
            ? 'bg-amber-400/25 border-amber-300/70 text-amber-100'
            : 'bg-white/8 hover:bg-amber-400/20 border-amber-400/30 text-amber-200 hover:text-amber-100'
        }`
      : `inline-flex items-center justify-center px-2 py-1 rounded-md border transition ${
          active
            ? 'bg-amber-400/25 border-amber-300/70 text-amber-100'
            : 'text-amber-200 hover:bg-amber-400/20 border-amber-400/30'
        }`;

  return (
    <button
      type="button"
      onClick={toggleFullscreen}
      title={label}
      aria-label={label}
      aria-pressed={active}
      className={buttonClass}
    >
      {active ? (
        /* Exit Fullscreen (4 inward corners) */
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={iconClass}
          aria-hidden="true"
        >
          <path d="M8 3v3a2 2 0 0 1-2 2H3" />
          <path d="M21 8h-3a2 2 0 0 1-2-2V3" />
          <path d="M3 16h3a2 2 0 0 1 2 2v3" />
          <path d="M16 21v-3a2 2 0 0 1 2-2h3" />
        </svg>
      ) : (
        /* Enter Fullscreen (4 outward corners) */
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={iconClass}
          aria-hidden="true"
        >
          <path d="M8 3H5a2 2 0 0 0-2 2v3" />
          <path d="M21 8V5a2 2 0 0 0-2-2h-3" />
          <path d="M3 16v3a2 2 0 0 0 2 2h3" />
          <path d="M16 21h3a2 2 0 0 0 2-2v-3" />
        </svg>
      )}
    </button>
  );
};
