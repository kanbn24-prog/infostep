const CACHE_NAME = 'infostep-v1';
const ASSETS = [
  './',
  'index.html',
  'styles.css',
  'app.js',
  'manifest.json',
  'offline-data.json'
];

self.addEventListener('install', (evt) => {
  evt.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    const results = await Promise.allSettled(ASSETS.map(async (url) => {
      try {
        const resp = await fetch(url, {cache: "no-store"});
        if (!resp.ok) throw new Error(`${url} -> ${resp.status}`);
        await cache.put(url, resp.clone());
        return {url, ok: true};
      } catch (err) {
        console.warn('SW: не удалось закешировать', url, err);
        return {url, ok: false, error: String(err)};
      }
    }));
    const failed = results.filter(r => r.status === 'fulfilled' && r.value && r.value.ok === false);
    if (failed.length) console.info('SW: некоторые ресурсы не закешированы:', failed.map(f=>f.value.url));
  })());
  self.skipWaiting();
});

self.addEventListener('activate', (evt) => {
  evt.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k)));
  })());
  self.clients.claim();
});

self.addEventListener('fetch', (evt) => {
  const req = evt.request;
  const url = new URL(req.url);
  if (url.origin === self.location.origin) {
    if (url.pathname.endsWith('offline-data.json') || url.pathname.startsWith('/packs/') || url.pathname.startsWith('/lang/')) {
      evt.respondWith((async () => {
        try {
          const res = await fetch(req);
          const cache = await caches.open(CACHE_NAME);
          cache.put(req, res.clone());
          return res;
        } catch (e) {
          const cache = await caches.open(CACHE_NAME);
          const cached = await cache.match(req);
          return cached || new Response(JSON.stringify({packs: []}), {headers:{'Content-Type':'application/json'}});
        }
      })());
      return;
    }
    evt.respondWith(caches.match(req).then(r => r || fetch(req)));
  }
});
