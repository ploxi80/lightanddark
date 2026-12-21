import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { defineConfig, Plugin } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * Zero-dependency Vite plugin that stamps dist/sw.js with a content-derived build hash
 * and injects all built hashed JS & CSS chunks into SHELL_ASSETS for reliable first-visit offline launches.
 */
function pwaServiceWorkerManifestPlugin(): Plugin {
  let outDir = 'dist';
  return {
    name: 'pwa-sw-manifest-inject',
    apply: 'build',
    configResolved(config) {
      outDir = config.build.outDir || 'dist';
    },
    writeBundle(_options, bundle) {
      const swPath = path.resolve(outDir, 'sw.js');
      if (!fs.existsSync(swPath)) return;

      const precacheAssets = Object.keys(bundle)
        .filter((fileName) => fileName.endsWith('.js') || fileName.endsWith('.css'))
        .sort()
        .map((fileName) => `./${fileName.replace(/^\.?\//, '')}`);

      const buildHash = crypto
        .createHash('sha256')
        .update(precacheAssets.join('|'))
        .digest('hex')
        .slice(0, 10);

      const cacheName = `light-and-dark-pwa-${buildHash}`;
      const injectedList = precacheAssets.map((a) => `  '${a}',`).join('\n');

      const raw = fs.readFileSync(swPath, 'utf8');
      const updated = raw
        .replace('__PWA_CACHE_NAME__', cacheName)
        .replace('  /*__PWA_PRECACHE_ASSETS__*/', injectedList);

      fs.writeFileSync(swPath, updated, 'utf8');
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [react(), pwaServiceWorkerManifestPlugin()],
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 700,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined;
          if (id.includes('/three/')) return 'three-core';
          if (id.includes('@react-three/')) return 'r3f-vendor';
          if (id.includes('/react/') || id.includes('/react-dom/') || id.includes('/zustand/')) {
            return 'react-vendor';
          }
          return undefined;
        },
      },
    },
  },
});
