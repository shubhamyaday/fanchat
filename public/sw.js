// Shows alerts when Fanchat is closed or in the background.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('push', (e) => {
  const n = e.data?.json() ?? {};
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((all) => {
    if (all.some((c) => c.focused)) return; // the app itself shows the alert
    return self.registration.showNotification(n.title ?? 'Fanchat', { body: n.body, icon: '/icon-192.png', badge: '/icon-192.png', tag: n.type === 'photo' ? undefined : 'turn', renotify: n.type !== 'photo', requireInteraction: n.type === 'turn', vibrate: [200, 100, 200], data: n.link });
  }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = `/#/${e.notification.data ?? ''}`;
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then(async (all) => {
    if (all[0]) { await all[0].focus(); return all[0].navigate(url).catch(() => {}); }
    return self.clients.openWindow(url);
  }));
});
