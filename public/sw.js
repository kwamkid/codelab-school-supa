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
  event.waitUntil(Promise.all([
    setBadge(p.badge),
    self.registration.showNotification(p.title, {
      body: p.body,
      tag: p.tag,
      renotify: !!p.tag,
      icon: '/icons/icon-192.png',
      badge: '/icons/badge-96.png',
      data: { url: p.url },
    }),
  ]));
});

// App-icon number (Badging API, iOS 16.4+ installed app / desktop Chrome). The OS never
// counts notifications onto a PWA icon — we must set it. The server sends the exact
// number (unread chat + unread bell) with each push; the page re-syncs it when read.
function setBadge(n) {
  try {
    if (typeof n !== 'number' || !self.navigator || !('setAppBadge' in self.navigator)) return Promise.resolve();
    return (n > 0 ? self.navigator.setAppBadge(n) : self.navigator.clearAppBadge()).catch(() => {});
  } catch (e) {
    return Promise.resolve();
  }
}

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
