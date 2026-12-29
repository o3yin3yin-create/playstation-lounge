/* Clash service worker: receives the session-time-up push and opens the app on
   that session. It must stay dependency-free and cache nothing: the app already
   refuses stale state, and a cached shell would fight that. */

self.addEventListener('install', (event) => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch (err) {
    data = { title: 'Clash', body: event.data ? event.data.text() : '' };
  }

  const title = data.title || 'Clash';
  const options = {
    body: data.body || '',
    icon: '/icons/icon-192.png',
    badge: '/icons/icon-192.png',
    dir: 'rtl',
    lang: 'ar',
    tag: data.tag || 'clash',
    renotify: true,
    requireInteraction: true,
    vibrate: [300, 120, 300],
    data: { url: data.url || '/', sessionId: data.sessionId || null },
  };

  event.waitUntil(
    Promise.all([
      self.registration.showNotification(title, options),
      fetch('/api/push/ack', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId: data.sessionId || null, tag: data.tag || null }),
      }).catch(() => undefined),
    ])
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = (event.notification.data && event.notification.data.url) || '/';

  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (const client of windows) {
        if (client.url.startsWith(self.location.origin)) {
          await client.focus();
          if ('navigate' in client) {
            try {
              await client.navigate(target);
            } catch (err) {
              /* older browsers cannot navigate a client; focus is still right */
            }
          }
          return;
        }
      }
      await self.clients.openWindow(target);
    })()
  );
});
