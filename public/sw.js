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

// Tap → focus the open app and ask the page to open the URL (it knows if it was asleep long:
// stale → full load, fresh → soft navigation / open the chat room in place — components/ui/stale-page-overlay.tsx).
// No answer within 1.5s (page without the listener) → navigate; no window → open one.
function askPageToOpen(client, url) {
  return new Promise((resolve) => {
    try {
      const ch = new MessageChannel();
      const timer = setTimeout(() => resolve(false), 1500);
      ch.port1.onmessage = () => { clearTimeout(timer); resolve(true); };
      client.postMessage({ type: 'open-url', url }, [ch.port2]);
    } catch (e) {
      resolve(false);
    }
  });
}

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || '/';
  const target = new URL(url, self.location.origin).href;
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if ('focus' in client) {
          return Promise.resolve(client.focus()).catch(() => {}).then(() => askPageToOpen(client, url)).then((handled) => {
            if (handled) return undefined;
            if ('navigate' in client) return client.navigate(target).catch(() => self.clients.openWindow(target));
            return self.clients.openWindow(target);
          });
        }
      }
      return self.clients.openWindow(target);
    })
  );
});
