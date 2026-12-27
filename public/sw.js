self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('push', e => {
  const d = e.data ? e.data.json() : {};
  e.waitUntil(self.registration.showNotification(d.titel || 'Seismos', { body: d.text || '', icon: '/icon-192.png', tag: d.id, data: { id: d.id } }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const ziel = e.notification.data?.id ? '/#/archiv/' + encodeURIComponent(e.notification.data.id) : '/';
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then(async l => { if (l[0]) { await l[0].focus(); return l[0].navigate(ziel); } return self.clients.openWindow(ziel); }));
});
