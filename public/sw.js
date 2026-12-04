self.addEventListener('install', (event) => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('message', (event) => {
  const data = event.data;
  if (!data || data.type !== 'SHOW_NOTIFICATION') return;

  const title = data.title || 'Market Auto DZ';
  const isParts = data.market === 'parts';
  const options = {
    body: data.body || 'لديك رسالة جديدة',
    tag: data.tag || `market-auto-dz-${data.market || 'cars'}`,
    renotify: true,
    silent: false,
    vibrate: isParts ? [120, 60, 120, 60, 240] : [220, 100, 220],
    data: {
      url: data.url || (isParts ? '/parts/messages' : '/messages'),
      market: data.market || 'cars',
    },
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('push', (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch (e) {
    payload = { body: event.data ? event.data.text() : 'لديك رسالة جديدة' };
  }

  const isParts = payload.market === 'parts';
  const title = payload.title || (isParts ? 'سوق قطع الغيار MARKET AUTO DZ' : 'سوق السيارات MARKET AUTO DZ');
  const options = {
    body: payload.body || 'وصلتك رسالة جديدة',
    tag: payload.tag || `push-${isParts ? 'parts' : 'cars'}`,
    renotify: true,
    silent: false,
    vibrate: isParts ? [120, 60, 120, 60, 240] : [220, 100, 220],
    data: {
      url: payload.url || (isParts ? '/parts/messages' : '/messages'),
    },
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = (event.notification.data && event.notification.data.url) || '/messages';

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ('focus' in client) {
          client.focus();
          if ('navigate' in client) {
            return client.navigate(targetUrl);
          }
          return client;
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    })
  );
});
