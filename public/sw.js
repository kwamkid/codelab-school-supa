// CodeLab service worker — web push only (aoo-techstack/pwa-push).
// Deliberately NO offline caching: Next.js handles assets, stale caches cause hard bugs.

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('push', (event) => {
  let p = { title: 'CodeLab', body: '', url: '/', tag: undefined };
  try {
    if (event.data) p = { ...p, ...event.data.json() };
  } catch (e) {
    if (event.data) p.body = event.data.text();
  }
  event.waitUntil(
    self.registration.showNotification(p.title, {
      body: p.body,
      tag: p.tag,
      renotify: !!p.tag,
      icon: '/icons/icon-192.png',
      badge: '/icons/badge-96.png',
      data: { url: p.url },
    })
  );
});

// Tap → focus an open window and navigate it, else open a new one
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || '/';
  const target = new URL(url, self.location.origin).href;
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if ('focus' in client) {
          client.focus();
          if ('navigate' in client && client.url !== target) return client.navigate(target).catch(() => {});
          return undefined;
        }
      }
      return self.clients.openWindow(target);
    })
  );
});
