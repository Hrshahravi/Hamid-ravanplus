/*
 * RavanPlus offline shell.
 *
 * The site is static on GitHub Pages. This Worker caches the app shell (the HTML
 * and the built JS that carries the therapist and speciality data) and the
 * clinic portraits a visitor has actually seen. It never prefetches portraits:
 * an <img loading="lazy"> asks for one only when its card is shown.
 *
 * Cached answers are served first and refreshed in the background, so a visitor
 * who loses connection can still open the directory, search, read profiles and
 * see the local shortlist and booking requests. The page shows its offline
 * notice while this cache is what answers, so stale data is never mistaken for
 * live clinic data.
 */
const SHELL_CACHE = 'ravanplus-shell-v1';
const PORTRAIT_CACHE = 'ravanplus-portraits-v1';
const MAX_PORTRAITS = 60;

const scopeUrl = (path) => new URL(path, self.registration.scope).href;

async function cacheShell() {
  const cache = await caches.open(SHELL_CACHE);
  const index = scopeUrl('./index.html');
  const root = scopeUrl('./');
  try {
    const response = await fetch(index, { cache: 'reload' });
    if (!response.ok) return;
    const html = await response.clone().text();
    await cache.put(index, response.clone());
    await cache.put(root, response.clone());
    // The built JS and CSS are named by the HTML: cache them now, so the first
    // visit is enough for the directory to open when the connection drops.
    const assets = new Set();
    for (const match of html.matchAll(/(?:src|href)=["']([^"']+)["']/g)) {
      const value = match[1];
      if (/^(?:https?:)?\/\//i.test(value) || value.startsWith('data:')) continue;
      try {
        const url = new URL(value, index);
        if (url.origin === self.location.origin) assets.add(url.href);
      } catch {
        // A malformed attribute is left alone; the page still loads online.
      }
    }
    await Promise.all(
      Array.from(assets).map(async (url) => {
        try {
          const asset = await fetch(url);
          if (asset.ok) await cache.put(url, asset);
        } catch {
          // One asset that cannot be fetched does not block the install.
        }
      }),
    );
  } catch {
    // The first visit can be offline; the next fetch fills the shell cache.
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil(cacheShell().then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter(
            (key) =>
              key.startsWith('ravanplus-') &&
              key !== SHELL_CACHE &&
              key !== PORTRAIT_CACHE,
          )
          .map((key) => caches.delete(key)),
      );
      await self.clients.claim();
    })(),
  );
});

async function trimPortraits(cache) {
  const keys = await cache.keys();
  if (keys.length <= MAX_PORTRAITS) return;
  for (const request of keys.slice(0, keys.length - MAX_PORTRAITS)) {
    await cache.delete(request);
  }
}

/** Cache-first for a portrait: it is written only when the card asked for it. */
async function portraitRequest(request) {
  const cache = await caches.open(PORTRAIT_CACHE);
  const cached = await cache.match(request);
  if (cached) return cached;
  try {
    const response = await fetch(request);
    if (response.ok) {
      await cache.put(request, response.clone());
      await trimPortraits(cache);
    }
    return response;
  } catch {
    return new Response('', { status: 504, statusText: 'Portrait unavailable offline' });
  }
}

/**
 * Cached copy first, with a background refresh for the next visit. When nothing
 * is cached yet the network is awaited; a navigation falls back to the shell
 * HTML so the directory still opens offline.
 */
async function cachedWithRefresh(request, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request, { ignoreSearch: cacheName === SHELL_CACHE });
  const refresh = fetch(request)
    .then(async (response) => {
      if (response.ok) await cache.put(request, response.clone());
      return response;
    })
    .catch(() => null);

  if (cached) {
    // The cached answer goes out now; the refresh fills the cache for next time.
    void refresh;
    return cached;
  }

  const fresh = await refresh;
  if (fresh) return fresh;

  if (request.mode === 'navigate') {
    const shell = await cache.match(scopeUrl('./index.html'));
    const root = await cache.match(scopeUrl('./'));
    const fallback = shell ?? root;
    if (fallback) return fallback;
  }

  return new Response(
    '<!doctype html><html lang="fa" dir="rtl"><meta charset="utf-8"><title>RavanPlus</title><body style="font-family:system-ui;padding:2rem;line-height:1.9"><h1>آفلاین هستید</h1><p>این صفحه در این دستگاه ذخیره نشده است. با اتصال دوباره، فهرست درمانگران باز می‌شود.</p></body></html>',
    { status: 503, headers: { 'content-type': 'text/html; charset=utf-8' } },
  );
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith(cachedWithRefresh(request, SHELL_CACHE));
    return;
  }

  if (url.pathname.includes('/portraits/')) {
    event.respondWith(portraitRequest(request));
    return;
  }

  // Built JS and CSS carry the therapist and speciality data; the HTML shell,
  // fonts and icons are cached the same way with a background refresh.
  if (
    /\.(?:js|css|woff2?|ttf|otf|svg|png|jpe?g|webp|ico|json|webmanifest)$/i.test(url.pathname)
  ) {
    event.respondWith(cachedWithRefresh(request, SHELL_CACHE));
  }
});
