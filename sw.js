// Bike's Site offline cache. Keep this file next to index.html.
const CACHE = 'bikes-site-v1';
const SHELL = ['./', 'index.html', 'a/index.html', 'a/0.txt', 'a/c/39.txt'];

// Only complete, successful responses get saved
function save(cache, request, response) {
  if (response.status !== 200) return Promise.resolve();
  // A redirected response can't be replayed for a page load, so re-wrap it
  const copy = response.redirected ? new Response(response.body, response) : response;
  return cache.put(request, copy).catch(() => {}); // e.g. storage is full
}

self.addEventListener('install', e => {
  self.skipWaiting();
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    const add = async url => save(cache, url, await fetch(url, { cache: 'reload' }));
    await Promise.allSettled(SHELL.map(add));
    // Cover art is read from the tile list, so new games need no changes here
    try {
      const games = await (await cache.match('a/0.txt')).json();
      await Promise.allSettled(games.map(g => add(g.img)));
    } catch (err) {}
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    // Only remove our own old caches, some games keep their own
    for (const key of await caches.keys()) {
      if (key.startsWith('bikes-site-') && key !== CACHE) await caches.delete(key);
    }
    await self.clients.claim();
  })());
});

// Network first, so updates show up right away. The cache is the offline backup.
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || !req.url.startsWith('http')) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const res = await fetch(req);
      e.waitUntil(save(cache, req, res.clone()));
      return res;
    } catch (err) {
      const hit = await cache.match(req, { ignoreVary: true });
      if (hit) return hit;
      throw err;
    }
  })());
});
