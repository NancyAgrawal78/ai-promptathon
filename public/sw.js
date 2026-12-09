/* Volunteer Connect Platform Service Worker for Web Push Notifications */

self.addEventListener('push', (event) => {
  if (!event.data) return;

  let payload = {
    title: 'Volunteer Connect Update',
    body: 'You have a new volunteering notification.',
    url: '/',
    opportunityId: null,
  };

  try {
    payload = { ...payload, ...event.data.json() };
  } catch {
    payload.body = event.data.text();
  }

  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      tag: payload.opportunityId ? `vc-opp-${payload.opportunityId}` : 'vc-notification',
      data: {
        url: payload.url || '/',
        opportunityId: payload.opportunityId || null,
      },
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl =
    (event.notification.data && event.notification.data.url) || '/';

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if ('focus' in client) {
          client.focus();
          client.postMessage({
            type: 'NOTIFICATION_CLICK',
            opportunityId: event.notification.data?.opportunityId || null,
          });
          return;
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    })
  );
});
