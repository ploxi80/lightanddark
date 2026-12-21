export interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export interface PwaInstallSnapshot {
  canInstall: boolean;
  installed: boolean;
}

type Listener = (snapshot: PwaInstallSnapshot) => void;

function isStandaloneDisplay(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia?.('(display-mode: standalone)').matches ||
    Boolean((navigator as unknown as { standalone?: boolean }).standalone)
  );
}

let deferredPrompt: BeforeInstallPromptEvent | null = null;
let installed = isStandaloneDisplay();
let initialized = false;
const listeners = new Set<Listener>();

function emit(): void {
  const snap = getPwaInstallSnapshot();
  listeners.forEach((fn) => fn(snap));
}

/**
 * Registers global `beforeinstallprompt` & `appinstalled` listeners once at app startup
 * (before SplashScreen renders) so Chromium/Chromebook install prompts are never missed.
 */
export function initPwaInstallListener(): void {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;
  installed = isStandaloneDisplay();

  window.addEventListener('beforeinstallprompt', (e: Event) => {
    e.preventDefault();
    deferredPrompt = e as BeforeInstallPromptEvent;
    emit();
  });

  window.addEventListener('appinstalled', () => {
    installed = true;
    deferredPrompt = null;
    emit();
  });
}

export function getPwaInstallSnapshot(): PwaInstallSnapshot {
  return {
    canInstall: !installed && deferredPrompt !== null,
    installed,
  };
}

export function subscribePwaInstall(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export async function triggerPwaInstall(): Promise<void> {
  if (!deferredPrompt) return;
  const promptEvent = deferredPrompt;
  try {
    await promptEvent.prompt();
    const choice = await promptEvent.userChoice;
    if (choice.outcome === 'accepted') {
      installed = true;
    }
  } catch {
    // ignore prompt errors
  } finally {
    deferredPrompt = null;
    emit();
  }
}
