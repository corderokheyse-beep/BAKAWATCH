/*
 * BAKAWATCH service worker.
 *
 * Strategy:
 *  - Navigation requests: network-first, fall back to cached shell when offline.
 *  - Static assets (same-origin GET): stale-while-revalidate.
 *  - API requests are NOT intercepted — offline writes are handled by the
 *    IndexedDB draft queue in the app (lib/offline-queue.ts), not by the SW,
 *    so that submissions are only sent once connectivity is confirmed.
 */
const CACHE = 'bakawatch-v3'
const SHELL = ['/', '/manifest.webmanifest', '/images/logo.png',
  '/images/pwa-192.png', '/images/pwa-512.png', '/images/pwa-maskable-512.png',
  '/images/apple-touch-icon.png']

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((c) => c.addAll(SHELL)).catch(() => {})
  )
  self.skipWaiting()
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))
    )
  )
  self.clients.claim()
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET') return

  const url = new URL(request.url)

  // Never handle cross-origin (e.g. API on :8000) or API paths.
  if (url.origin !== self.location.origin) return

  // Navigation: network-first with cached shell fallback.
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((res) => {
          const copy = res.clone()
          caches.open(CACHE).then((c) => c.put(request, copy)).catch(() => {})
          return res
        })
        .catch(() => caches.match(request).then((r) => r || caches.match('/')))
    )
    return
  }

  // Static same-origin assets: stale-while-revalidate.
  event.respondWith(
    caches.match(request).then((cached) => {
      const network = fetch(request)
        .then((res) => {
          if (res && res.status < 400) {
            const copy = res.clone()
            caches.open(CACHE).then((c) => c.put(request, copy)).catch(() => {})
          }
          return res
        })
        .catch(() => cached || new Response('', { status: 503 }))
      return cached || network
    })
  )
})

// ── FCM Push Notifications ─────────────────────────────────────────
self.addEventListener('push', function(event) {
  if (!event.data) return;
  let payload;
  try { payload = event.data.json(); } catch { payload = { notification: { title: 'BAKAWATCH', body: event.data.text() } }; }

  // FCM v1 wraps in notification + data; legacy wraps in notification directly
  const notification = payload.notification || {};
  const data = payload.data || {};
  const title = notification.title || data.title || 'BAKAWATCH';
  const body  = notification.body  || data.body  || 'You have a new notification.';
  const url   = notification.click_action || data.url || data.click_action || '/';

  const tagSuffix = data.report_id || data.event_id || data.request_id || Date.now();
  const options = {
    body,
    icon:              '/images/bakawatch-logo.png',
    badge:             '/images/pwa-192.png',
    tag:               `${data.type || 'bakawatch-push'}-${tagSuffix}`,
    data:              { url },
    vibrate:           [300, 100, 300, 100, 300],
    requireInteraction: false,
    silent:            false,          // explicitly NOT silent — triggers banner
    renotify:          true,           // always alert even if same tag
    actions: [
      { action: 'view',    title: 'View' },
      { action: 'dismiss', title: 'Dismiss' },
    ],
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', function(event) {
  event.notification.close();
  if (event.action === 'dismiss') return;
  const url = (event.notification.data && event.notification.data.url) || '/';
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function(clientList) {
      for (const client of clientList) {
        if ('focus' in client) {
          if (url && url !== '/' && 'navigate' in client) {
            return client.navigate(url).then((c) => (c ? c.focus() : client.focus())).catch(() => client.focus());
          }
          return client.focus();
        }
      }
      if (clients.openWindow) return clients.openWindow(url);
    })
  );
});
