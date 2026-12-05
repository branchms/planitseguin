/* Plan It Seguin demo service worker. Caches the app shell and the bundled calendar so the demo opens offline.
   Registrations live in localStorage, not the cache. */
const CACHE = 'pis-demo-shell-v2';
const SHELL = [
  '/', '/offline.html', '/styles.css', '/app.js', '/match.js', '/config.js', '/events.json',
  '/manifest.webmanifest', '/favicon.svg',
  '/icons/icon-192.png', '/icons/icon-512.png', '/icons/apple-touch-icon.png',
  '/fonts/source-sans-3-latin-wght-normal.woff2', '/fonts/roboto-slab-latin-wght-normal.woff2',
  '/admin/', '/admin/index.html', '/admin/admin.js'
];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('pis-demo-shell-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return;
  if (url.pathname === '/sw.js') return;
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).then((r) => { const copy = r.clone(); if (r.ok) caches.open(CACHE).then((c) => c.put(url.pathname === '/admin' || url.pathname === '/admin/' ? '/admin/' : (url.pathname === '/' ? '/' : req), copy)); return r; })
      .catch(async () => {
        if (url.pathname.startsWith('/admin')) return (await caches.match('/admin/')) || (await caches.match('/admin/index.html')) || (await caches.match('/offline.html'));
        return (await caches.match('/')) || (await caches.match('/offline.html'));
      }));
    return;
  }
  e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((r) => { if (r.ok && SHELL.includes(url.pathname)) { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); } return r; })));
});
