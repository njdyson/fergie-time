/*
 * Lets the game open from the home screen without a connection. The build fills in the two constants.
 * The page always comes from the server when there is one, so nobody is held on an old version;
 * the copy kept here is only for when there is not. Careers are never touched: they are not in this cache.
 */
const ID = '__ID__', FILES = __FILES__;
const CACHE = `game-${ID}`;

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, f === '/' ? { cache: 'reload' } : {})))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('game-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

/** The page from the server, or the kept one if the server is missing, broken or very slow. */
async function open(req) {
  const kept = () => caches.match('/');
  try {
    const r = await fetch(req, { signal: AbortSignal.timeout(8000) });
    return r.status >= 500 ? (await kept()) ?? r : r;
  } catch (e) {
    const k = await kept();
    if (k) return k;
    throw e;
  }
}
self.addEventListener('fetch', (e) => {
  const { request: r } = e, url = new URL(r.url);
  if (r.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/')) return;
  if (r.mode === 'navigate') e.respondWith(open(r));
  // these have their contents in their names, so a kept one is always right
  else if (url.pathname.startsWith('/assets/')) e.respondWith(caches.match(r).then((k) => k ?? fetch(r)));
  else if (FILES.includes(url.pathname)) e.respondWith(fetch(r).catch(async (err) => { const k = await caches.match(r); if (k) return k; throw err; }));
});
