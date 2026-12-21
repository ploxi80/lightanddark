import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { initPwaInstallListener } from './game/pwaInstall';
import './index.css';

// Capture Chrome/Chromebook beforeinstallprompt immediately before SplashScreen mounts
initPwaInstallListener();

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);

if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(() => {
      // ignore registration errors on unsupported environments
    });
  });
}
