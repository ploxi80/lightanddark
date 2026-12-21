const CACHE_NAME = '__PWA_CACHE_NAME__';
const SHELL_ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './favicon.svg',
  './icons/favicon-32.png',
  './icons/apple-touch-icon.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-512-maskable.png',
  /*__PWA_PRECACHE_ASSETS__*/
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) =>
        Promise.allSettled(
          SHELL_ASSETS.map((asset) =>
            fetch(asset, { cache: 'no-cache' })
              .then((res) => {
                if (res && res.status === 200) {
                  return cache.put(asset, res);
                }
              })
              .catch(() => {})
          )
        )
      )
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key)))
      )
      .then(() => self.clients.claim())
  );
});

async function buildRangeResponse(fullResponse, rangeHeader) {
  const buf = await fullResponse.arrayBuffer();
  const total = buf.byteLength;
  const match = /bytes=(\d*)-(\d*)/.exec(rangeHeader || '');
  if (!match) return new Response(buf, { status: 200, headers: fullResponse.headers });

  const start = match[1] ? parseInt(match[1], 10) : 0;
  const end = match[2] ? Math.min(total - 1, parseInt(match[2], 10)) : total - 1;
  if (Number.isNaN(start) || Number.isNaN(end) || start > end || start >= total) {
    return new Response(null, {
      status: 416,
      headers: { 'Content-Range': `bytes */${total}` },
    });
  }

  const sliced = buf.slice(start, end + 1);
  const headers = new Headers(fullResponse.headers);
  headers.set('Content-Range', `bytes ${start}-${end}/${total}`);
  headers.set('Content-Length', String(sliced.byteLength));
  headers.set('Accept-Ranges', 'bytes');

  return new Response(sliced, {
    status: 206,
    statusText: 'Partial Content',
    headers,
  });
}

function offlineFallback() {
  return new Response('Offline', {
    status: 503,
    statusText: 'Service Unavailable',
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Network-First for HTML navigations so fresh GitHub Pages deployments always load immediately
  if (req.mode === 'navigate' || req.destination === 'document') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.status === 200) {
            const clone = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, clone));
          }
          return res;
        })
        .catch(() =>
          caches
            .match(req)
            .then((cached) => cached || caches.match('./index.html'))
            .then((res) => res || offlineFallback())
        )
    );
    return;
  }

  // Range-aware Cache-First for MP3 audio tracks (solves 206 Partial Content caching!)
  if (url.pathname.endsWith('.mp3')) {
    const rangeHeader = req.headers.get('range');
    event.respondWith(
      caches.open(CACHE_NAME).then(async (cache) => {
        const cachedFull = await cache.match(url.href);
        if (cachedFull) {
          return rangeHeader ? buildRangeResponse(cachedFull, rangeHeader) : cachedFull;
        }
        try {
          // Fetch full 200 audio stream once to store cleanly in Cache Storage
          const fullRes = await fetch(url.href, { credentials: 'same-origin' });
          if (fullRes && fullRes.status === 200 && fullRes.type === 'basic') {
            await cache.put(url.href, fullRes.clone());
            return rangeHeader ? buildRangeResponse(fullRes, rangeHeader) : fullRes;
          }
          return fullRes;
        } catch {
          return offlineFallback();
        }
      })
    );
    return;
  }

  // Cache-First for immutable hashed Vite assets (./assets/*) and static icons
  if (
    url.pathname.includes('/assets/') ||
    url.pathname.includes('/icons/') ||
    url.pathname.endsWith('/favicon.svg')
  ) {
    event.respondWith(
      caches.match(req).then((cached) => {
        if (cached) return cached;
        return fetch(req)
          .then((res) => {
            if (res && res.status === 200 && res.type === 'basic') {
              const clone = res.clone();
              caches.open(CACHE_NAME).then((cache) => cache.put(req, clone));
            }
            return res;
          })
          .catch(() => offlineFallback());
      })
    );
    return;
  }

  // Stale-while-revalidate for manifest and other same-origin files
  event.respondWith(
    caches.match(req).then((cached) => {
      const networkFetch = fetch(req)
        .then((res) => {
          if (res && res.status === 200 && res.type === 'basic') {
            const clone = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, clone));
          }
          return res;
        })
        .catch(() => cached || offlineFallback());
      return cached || networkFetch;
    })
  );
});
