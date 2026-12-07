// The Pump service worker — app shell offline; network-first for code so updates land quickly.
const V = 'pump-__BUILD__';
self.addEventListener('install', (e) => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k !== V) await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  const sameOrigin = u.origin === location.origin;
  const isSdk = u.hostname === 'www.gstatic.com' && u.pathname.startsWith('/firebasejs/');
  if (!sameOrigin && !isSdk) return;
  if (sameOrigin && u.pathname.startsWith('/__/')) return; // firebase auth handler
  const cacheFirst = isSdk || u.pathname.includes('/img/');
  e.respondWith((async () => {
    const c = await caches.open(V);
    if (cacheFirst) {
      const hit = await c.match(e.request);
      if (hit) return hit;
      const r = await fetch(e.request); if (r.ok) c.put(e.request, r.clone()); return r;
    }
    try { const r = await fetch(e.request); if (r.ok) c.put(e.request, r.clone()); return r; }
    catch { return (await c.match(e.request)) || (await c.match(e.request, { ignoreSearch: true })) || Response.error(); }
  })());
});
