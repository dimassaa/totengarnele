/**
 * Offline shell for TOTENGARNELE.
 *
 * The precache list is fetched one URL at a time on purpose: a single 404 must
 * not abort `install`. `/clock-worklet.js` is the case that matters - the audio
 * worklet ships after this branch, so it is expected to 404 here and be picked
 * up by the next install once it exists.
 *
 * Hashed Vite output under `/assets/` is runtime-cached instead: file names
 * change every build, so precaching them would be stale by definition.
 */

const VERSION = 'rave-v3-2';
const PRECACHE_CACHE = VERSION;
const RUNTIME_CACHE = `${VERSION}-runtime`;

const SHELL_URL = '/';
const PRECACHE_URLS = [
  SHELL_URL,
  '/manifest.webmanifest',
  '/icon.svg',
  '/icon-192.png',
  '/icon-512.png',
  '/samples/rave-kit.json',
  '/samples/rave-kit.wav',
  '/clock-worklet.js',
];

/**
 * Dev-server namespaces. The worker only registers in production builds, but a
 * registration can outlive `vite build` when the same origin is reused for
 * `vite dev`; never let it shadow HMR modules.
 */
const DEV_PREFIXES = ['/@vite', '/@fs', '/@id', '/src/', '/node_modules'];

/** `src`/`href` of build output, e.g. `/assets/index-a1b2c3.js`. */
const SHELL_ASSET_PATTERN = /(?:src|href)="(\/assets\/[^"]+)"/g;

const offlineResponse = () =>
  new Response('offline', {
    status: 503,
    headers: { 'content-type': 'text/plain; charset=utf-8' },
  });

/**
 * Cache the JS/CSS referenced by the shell itself.
 *
 * The first page load is uncontrolled, so its `/assets/*` requests never reach
 * this worker. Without this step the precached shell would load offline but
 * point at bundle names that were never cached. Runtime caching still handles
 * chunks requested later and anything a future deploy adds.
 */
async function precacheShellAssets(cache) {
  const shell = await cache.match(SHELL_URL);
  if (!shell) return;

  const html = await shell.text();
  const assets = new Set();
  for (const match of html.matchAll(SHELL_ASSET_PATTERN)) assets.add(match[1]);

  await Promise.all(
    [...assets].map((url) =>
      cache.add(url).catch((error) => {
        console.warn('[sw] shell asset skipped', url, error);
      }),
    ),
  );
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(PRECACHE_CACHE);
      await Promise.all(
        PRECACHE_URLS.map((url) =>
          cache.add(url).catch((error) => {
            // Optional entries (worklet, icons) may not exist yet.
            console.warn('[sw] precache skipped', url, error);
          }),
        ),
      );
      await precacheShellAssets(cache);
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keep = new Set([PRECACHE_CACHE, RUNTIME_CACHE]);
      const keys = await caches.keys();
      await Promise.all(keys.map((key) => (keep.has(key) ? undefined : caches.delete(key))));
      await self.clients.claim();
    })(),
  );
});

/** Fresh HTML first: a cached shell may point at hashes a new deploy removed. */
async function networkFirst(request) {
  try {
    return await fetch(request);
  } catch {
    const shell = await caches.match(SHELL_URL);
    return shell || offlineResponse();
  }
}

/** Content-hashed assets: the URL is the version, so cache hits need no check. */
async function cacheFirst(request, cacheName) {
  const cached = await caches.match(request);
  if (cached) return cached;

  const response = await fetch(request);
  if (response && response.ok) {
    const cache = await caches.open(cacheName);
    await cache.put(request, response.clone()).catch(() => {});
  }
  return response;
}

/** Unhashed files (fonts): serve fast, refresh in the background. */
async function staleWhileRevalidate(request, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);

  const update = fetch(request)
    .then((response) => {
      if (response && response.ok) cache.put(request, response.clone()).catch(() => {});
      return response;
    })
    .catch(() => null);

  if (cached) {
    void update;
    return cached;
  }
  return (await update) || offlineResponse();
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (DEV_PREFIXES.some((prefix) => url.pathname.startsWith(prefix))) return;

  if (request.mode === 'navigate') {
    event.respondWith(networkFirst(request));
    return;
  }

  if (url.pathname.startsWith('/assets/')) {
    event.respondWith(cacheFirst(request, RUNTIME_CACHE));
    return;
  }

  if (url.pathname.startsWith('/fonts/')) {
    event.respondWith(staleWhileRevalidate(request, RUNTIME_CACHE));
    return;
  }

  // Samples, icons, manifest and anything else static: precache first, then
  // network with a runtime copy so a precache miss still works offline later.
  event.respondWith(cacheFirst(request, RUNTIME_CACHE));
});
