const CACHE = 'cuisine-offline-__RELEASE__';
const OFFLINE = '/offline.html';

self.addEventListener('install', event => {
  // Only the honest offline page is cached. Fetch the actual release copy.
  event.waitUntil(caches.open(CACHE).then(cache => cache.add(new Request(OFFLINE, { cache: 'reload' }))));
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith('cuisine-offline-') && key !== CACHE).map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

// Do not honor the legacy force-activation message; let a waiting update
// activate naturally after old clients close. Never reload a live session.
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET' || event.request.mode !== 'navigate') return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin || url.pathname === '/api' || url.pathname.startsWith('/api/')) return;
  event.respondWith(fetch(event.request, { cache: 'no-store' }).catch(async () =>
    (await caches.open(CACHE)).match(OFFLINE).then(response => response || Response.error())
  ));
});
