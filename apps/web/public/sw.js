/**
 * FieldCraft 3D — Lightweight Cache-First Offline Service Worker
 * - Precaches app shell and all 14 audio SFX clips.
 * - Runtime-caches visited same-origin static assets with an LRU cap (<= 60 entries).
 * - Cleans up old caches on activate and skips non-GET, cross-origin, and Vite HMR traffic.
 */
const CACHE_NAME = 'fieldcraft-3d-v0.9.0';
const RUNTIME_CACHE = 'fieldcraft-3d-runtime-v0.9.0';
const MAX_RUNTIME_ENTRIES = 60;

const PRECACHE_URLS = [
  '/',
  '/index.html',
  '/audio/sfx/camera-latch.mp3',
  '/audio/sfx/click1.wav',
  '/audio/sfx/clothBelt.ogg',
  '/audio/sfx/guitar-toggle-off.mp3',
  '/audio/sfx/guitar-toggle-on.mp3',
  '/audio/sfx/hi75-knob.mp3',
  '/audio/sfx/lock-closed.mp3',
  '/audio/sfx/lock-open.mp3',
  '/audio/sfx/low-thumps.mp3',
  '/audio/sfx/metalClick.ogg',
  '/audio/sfx/metalLatch.ogg',
  '/audio/sfx/metalPot1.ogg',
  '/audio/sfx/sd-metallic.mp3',
  '/audio/sfx/switch12.wav'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) =>
        Promise.allSettled(
          PRECACHE_URLS.map((url) =>
            cache.add(new Request(url, { cache: 'reload' })).catch(() => undefined)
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
        Promise.all(
          keys
            .filter((k) => k !== CACHE_NAME && k !== RUNTIME_CACHE)
            .map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

function shouldBypass(request, url) {
  if (request.method !== 'GET') return true;
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return true;
  if (url.origin !== self.location.origin) return true;
  const p = url.pathname;
  // Skip Vite dev/HMR endpoints, websockets, and raw TS/TSX source modules
  if (
    p.startsWith('/@') ||
    p.startsWith('/src/') ||
    p.startsWith('/node_modules/') ||
    p.includes('__vite') ||
    url.search.includes('token=') ||
    p.endsWith('.ts') ||
    p.endsWith('.tsx') ||
    p.endsWith('.map')
  ) {
    return true;
  }
  return false;
}

async function trimRuntimeCache(cache) {
  const keys = await cache.keys();
  const excess = keys.length - MAX_RUNTIME_ENTRIES;
  if (excess <= 0) return;
  for (let i = 0; i < excess; i++) {
    await cache.delete(keys[i]);
  }
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }
  if (shouldBypass(request, url)) return;

  // Don't cache the service worker script itself
  if (url.pathname === '/sw.js') return;

  event.respondWith(
    caches.match(request).then(async (cached) => {
      if (cached) {
        // Refresh recency in runtime cache for LRU ordering (skip precache entries)
        if (!PRECACHE_URLS.includes(url.pathname)) {
          caches.open(RUNTIME_CACHE).then((rc) => {
            rc.delete(request)
              .then(() => rc.put(request, cached.clone()))
              .catch(() => undefined);
          });
        }
        return cached;
      }

      try {
        const response = await fetch(request);
        if (response && response.ok && response.type === 'basic') {
          const isStaticAsset =
            url.pathname.startsWith('/assets/') ||
            url.pathname.startsWith('/audio/') ||
            url.pathname === '/' ||
            url.pathname === '/index.html' ||
            /\.(js|css|svg|png|jpg|jpeg|webp|woff2?|mp3|ogg|wav)$/i.test(url.pathname);
          if (isStaticAsset) {
            const copy = response.clone();
            caches.open(RUNTIME_CACHE).then(async (rc) => {
              await rc.put(request, copy);
              await trimRuntimeCache(rc);
            }).catch(() => undefined);
          }
        }
        return response;
      } catch {
        if (request.mode === 'navigate') {
          const fallback = await caches.match('/index.html');
          if (fallback) return fallback;
        }
        return new Response('Offline', { status: 503, statusText: 'Offline' });
      }
    })
  );
});
