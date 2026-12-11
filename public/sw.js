// Service worker: shows reminder notifications (including Web Push from the server, which
// arrive while the app is closed) and opens the app when one is tapped.
// It also keeps a copy of the app on the device, so it opens instantly even on a slow
// connection: the page itself is fetched fresh when the network answers within a few
// seconds, otherwise the saved copy is shown and refreshed in the background.
const CACHE = 'daily-coach-v1';
const SHELL = ['/', '/manifest.webmanifest', '/icon-192.png', '/icon.svg'];
// Third-party files the page needs to look right (styles, font). Never the database.
const CDN_HOSTS = ['cdn.tailwindcss.com', 'fonts.googleapis.com', 'fonts.gstatic.com'];
const PAGE_TIMEOUT_MS = 3500;

self.addEventListener('install', event => {
  self.skipWaiting();
  event.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).catch(() => {}));
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

const putInCache = (request, response) => {
  if (response && (response.ok || response.type === 'opaque')) {
    const copy = response.clone();
    caches.open(CACHE).then(c => c.put(request, copy)).catch(() => {});
  }
  return response;
};

// The page: network first, but don't wait long; fall back to the saved copy.
const pageFirst = async request => {
  const network = fetch(request).then(res => putInCache('/', res));
  const cached = await caches.match('/');
  if (!cached) return network;
  const timeout = new Promise(resolve => setTimeout(() => resolve(cached), PAGE_TIMEOUT_MS));
  return Promise.race([network.catch(() => cached), timeout]);
};

// Build files have a hash in their name and never change: saved copy first.
const cacheFirst = async request => {
  const cached = await caches.match(request);
  return cached || fetch(request).then(res => putInCache(request, res));
};

// Everything else we keep: show the saved copy, refresh it in the background.
const staleWhileRevalidate = async request => {
  const cached = await caches.match(request);
  const network = fetch(request).then(res => putInCache(request, res)).catch(() => cached);
  return cached || network;
};

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin === self.location.origin) {
    if (url.pathname.startsWith('/api/') || url.pathname === '/sw.js') return;
    if (request.mode === 'navigate') return event.respondWith(pageFirst(request));
    if (url.pathname.startsWith('/assets/')) return event.respondWith(cacheFirst(request));
    return event.respondWith(staleWhileRevalidate(request));
  }
  if (CDN_HOSTS.includes(url.hostname)) event.respondWith(staleWhileRevalidate(request));
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(clients => {
      for (const client of clients) {
        if ('focus' in client) return client.focus();
      }
      return self.clients.openWindow('/');
    })
  );
});

self.addEventListener('push', event => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch { data = { body: event.data && event.data.text() }; }
  const title = data.title || 'Daily Coach';
  event.waitUntil(
    self.registration.showNotification(title, {
      body: data.body || '',
      tag: data.tag,
      icon: '/icon-192.png',
      badge: '/icon-192.png',
      data: { url: data.url || '/' },
    })
  );
});
