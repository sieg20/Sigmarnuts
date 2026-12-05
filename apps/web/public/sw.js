/* Realmforge service worker: offline support.
 *
 * - Pages: network first, falling back to the cached copy (so data updates show when online).
 * - Next.js build assets (/_next/static, content-hashed): cache first.
 * - Other same-origin GETs (search index, list builder data, icons): stale-while-revalidate.
 * Works under a base path (GitHub Pages serves the site at /<repo>/): paths below are relative
 * to this file's folder.
 * Bump CACHE to drop old caches after incompatible changes.
 */
const CACHE = 'realmforge-v5';
const BASE = new URL('./', self.location).pathname.replace(/\/$/, '');
const PRECACHE = [
  '/',
  '/rules',
  '/rules/regiments-of-renown',
  '/lists',
  '/lists/new',
  '/lists/edit',
  '/lists/import',
  '/lists/print',
  '/play',
  '/play/new',
  '/play/game',
  '/search-index.json',
  '/icon.svg',
].map((p) => BASE + p);

/** Fetch and cache one URL under its final address (static hosts redirect /x to /x/). */
async function precache(cache, url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`precache ${url}: ${response.status}`);
  // A redirected response can't answer a navigation, so store a fresh copy of the body.
  const copy = response.redirected
    ? new Response(await response.blob(), { headers: response.headers })
    : response;
  await cache.put(response.redirected ? response.url : url, copy);
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((c) => Promise.all(PRECACHE.map((url) => precache(c, url))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

async function networkFirst(request) {
  const cache = await caches.open(CACHE);
  try {
    const response = await fetch(request);
    if (response.ok) cache.put(request, response.clone());
    return response;
  } catch {
    // The list editor and game page are one page each (?id=...): match them without the query.
    return (
      (await cache.match(request)) ||
      (await cache.match(request, { ignoreSearch: true })) ||
      (await cache.match(BASE + '/')) ||
      Response.error()
    );
  }
}

async function cacheFirst(request) {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(request);
  if (hit) return hit;
  const response = await fetch(request);
  if (response.ok) cache.put(request, response.clone());
  return response;
}

async function staleWhileRevalidate(request) {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(request);
  const update = fetch(request)
    .then((response) => {
      if (response.ok) cache.put(request, response.clone());
      return response;
    })
    .catch(() => hit);
  return hit || update;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') event.respondWith(networkFirst(request));
  else if (url.pathname.startsWith(BASE + '/_next/static/')) event.respondWith(cacheFirst(request));
  else event.respondWith(staleWhileRevalidate(request));
});
