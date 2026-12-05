const APP_SHELL_CACHE = 'task2goal-app-shell-v8';
const SCHEDULE_CACHE_NAME = 'scheduly-notifications-v1';
const SCHEDULY_NOTIFICATION_MESSAGE = 'SCHEDULY_SCHEDULE_NOTIFICATION';
const SCHEDULY_CLEAR_ALL_NOTIFICATIONS = 'SCHEDULY_CLEAR_ALL_NOTIFICATIONS';
const APP_SHELL_URLS = ['/', '/index.html', '/task2goal-app-icon.png', '/task2goal-splash-square.png', '/manifest.webmanifest'];

const fallbackScheduledTimeouts = new Map();
let notificationMessageQueue = Promise.resolve();

async function openScheduleCache() {
  return await caches.open(SCHEDULE_CACHE_NAME);
}

async function openAppShellCache() {
  return await caches.open(APP_SHELL_CACHE);
}

async function storeScheduledPayload(payload) {
  const cache = await openScheduleCache();
  const request = new Request(`/scheduly-notification/${payload.id}`);
  const response = new Response(JSON.stringify(payload), {
    headers: { 'Content-Type': 'application/json' },
  });
  await cache.put(request, response);
}

async function readScheduledPayloads() {
  const cache = await openScheduleCache();
  const entries = await cache.keys();
  const results = [];
  for (const request of entries) {
    const response = await cache.match(request);
    if (!response) continue;
    const payload = await response.json();
    results.push({ request, payload });
  }
  return results;
}

async function removeScheduledPayload(request) {
  const cache = await openScheduleCache();
  await cache.delete(request);
}

async function clearScheduledPayloads() {
  const cache = await openScheduleCache();
  const requests = await cache.keys();
  await Promise.all(requests.map((request) => cache.delete(request)));
}

async function closeActiveNotifications() {
  try {
    const notifications = await self.registration.getNotifications();
    notifications
      .filter((notification) => notification.tag?.startsWith('scheduly-'))
      .forEach((notification) => notification.close());
  } catch (error) {
    console.warn('Failed to close scheduled notifications', error);
  }
}

function showNotification(payload) {
  return self.registration.showNotification(payload.title, {
    body: payload.body,
    tag: payload.id || payload.tag,
    renotify: false,
    icon: '/task2goal-app-icon.png',
    badge: '/task2goal-app-icon.png',
    data: payload,
  });
}

function getLocalDateKey(timestamp = Date.now()) {
  const date = new Date(timestamp);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await openAppShellCache();
      await cache.addAll(APP_SHELL_URLS);
      await self.skipWaiting();
    })()
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const cacheNames = await caches.keys();
      await Promise.all(
        cacheNames.map((cacheName) => {
          if (![APP_SHELL_CACHE, SCHEDULE_CACHE_NAME].includes(cacheName)) {
            return caches.delete(cacheName);
          }
          return Promise.resolve();
        })
      );
      await self.clients.claim();
      await clearScheduledPayloads();
      await closeActiveNotifications();
    })()
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') {
    return;
  }

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) {
    return;
  }

  if (url.pathname === '/api/news') {
    return;
  }

  if (request.mode === 'navigate') {
    // Fetch the latest shell first so shared links do not run stale routing code.
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            void openAppShellCache().then((cache) => cache.put('/', copy));
          }
          return response;
        })
        .catch(() => caches.match(request).then((cachedResponse) => cachedResponse || caches.match('/')))
    );
    return;
  }

  event.respondWith(
    caches.match(request).then((cachedResponse) => {
      if (cachedResponse) {
        return cachedResponse;
      }

      return fetch(request)
        .then(async (response) => {
          if (!response || response.status !== 200 || response.type !== 'basic') {
            return response;
          }
          const cache = await openAppShellCache();
          cache.put(request, response.clone());
          return response;
        })
        .catch(() => {
          if (request.destination === 'image') {
            return new Response('', { status: 503, statusText: 'Offline' });
          }
          return caches.match('/');
        });
    })
  );
});

async function handleNotificationMessage(message) {
  if (!message) {
    return;
  }

  if (message.type === 'SCHEDULY_SKIP_WAITING') {
    try {
      await self.skipWaiting();
    } catch (e) {}
    return;
  }

  if (message.type === SCHEDULY_CLEAR_ALL_NOTIFICATIONS) {
    await clearScheduledPayloads();
    fallbackScheduledTimeouts.forEach((timeoutId) => {
      self.clearTimeout(timeoutId);
    });
    fallbackScheduledTimeouts.clear();
    await closeActiveNotifications();
    return;
  }
  if (message.type === 'SCHEDULY_CANCEL_NOTIFICATION') {
    const payload = message.payload;
    if (payload?.id) {
      await removeScheduledPayload(new Request(`/scheduly-notification/${payload.id}`));
      const timeoutId = fallbackScheduledTimeouts.get(payload.id);
      if (timeoutId !== undefined) {
        self.clearTimeout(timeoutId);
        fallbackScheduledTimeouts.delete(payload.id);
      }
      try {
        const notifications = await self.registration.getNotifications({ tag: payload.id });
        notifications.forEach((notification) => notification.close());
      } catch (error) {
        console.warn('Failed to close notification by tag', error);
      }
    }
    return;
  }
  if (message.type !== SCHEDULY_NOTIFICATION_MESSAGE) {
    return;
  }

  const payload = message.payload;
  if (!payload || typeof payload.fireAt !== 'number') {
    return;
  }
  if (payload.taskDate && payload.taskDate !== getLocalDateKey()) {
    await removeScheduledPayload(new Request(`/scheduly-notification/${payload.id}`));
    return;
  }

  const existingTimeout = fallbackScheduledTimeouts.get(payload.id);
  if (existingTimeout !== undefined) {
    self.clearTimeout(existingTimeout);
    fallbackScheduledTimeouts.delete(payload.id);
  }

  const delay = payload.fireAt - Date.now();
  if (delay <= 0) {
    return;
  }

  if ('showTrigger' in Notification.prototype && 'TimestampTrigger' in self) {
    try {
      await self.registration.showNotification(payload.title, {
        body: payload.body,
        tag: payload.id,
        renotify: false,
        icon: '/task2goal-app-icon.png',
        badge: '/task2goal-app-icon.png',
        showTrigger: new TimestampTrigger(payload.fireAt),
        data: payload,
      });
      return;
    } catch (error) {
      console.warn('showTrigger unsupported or failed', error);
    }
  }

  const fallbackPayload = { ...payload, delivery: 'fallback' };
  await storeScheduledPayload(fallbackPayload);
  if ('sync' in self.registration) {
    try {
      await self.registration.sync.register('scheduly-notification-sync');
    } catch (error) {
      console.warn('Background notification sync registration failed', error);
    }
  }

  const timeoutId = self.setTimeout(async () => {
    await showNotification(fallbackPayload);
    await removeScheduledPayload(new Request(`/scheduly-notification/${payload.id}`));
    fallbackScheduledTimeouts.delete(payload.id);
  }, Math.max(0, delay));
  fallbackScheduledTimeouts.set(payload.id, timeoutId);
}

self.addEventListener('message', (event) => {
  const message = event.data;
  if (!message) return;

  notificationMessageQueue = notificationMessageQueue
    .catch((error) => {
      console.error('Previous notification message failed:', error);
    })
    .then(() => handleNotificationMessage(message));
  event.waitUntil(notificationMessageQueue.then(
    () => event.ports[0]?.postMessage({ ok: true }),
    (error) => {
      event.ports[0]?.postMessage({ error: String(error) });
      throw error;
    }
  ));
});

async function triggerStoredNotifications() {
  const items = await readScheduledPayloads();
  const now = Date.now();
  await Promise.all(
    items.map(async ({ request, payload }) => {
      const expiresAt = typeof payload.expiresAt === 'number'
        ? payload.expiresAt
        : payload.fireAt + (15 * 60 * 1000);
      if (typeof payload.fireAt !== 'number' || expiresAt <= now) {
        await removeScheduledPayload(request);
      } else if (payload.delivery !== 'fallback') {
        await removeScheduledPayload(request);
      } else if (payload.fireAt <= now) {
        if ((!payload.taskDate || payload.taskDate === getLocalDateKey(now))
          && now - payload.fireAt <= 60_000) {
          await showNotification(payload);
        }
        await removeScheduledPayload(request);
      }
    })
  );
}

self.addEventListener('sync', (event) => {
  if (event.tag === 'scheduly-notification-sync') {
    event.waitUntil(triggerStoredNotifications());
  }
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const taskId = event.notification.data?.taskId;
  const notificationId = event.notification.tag;
  if (notificationId) {
    event.waitUntil(removeScheduledPayload(new Request(`/scheduly-notification/${notificationId}`)));
  }
  const targetUrl = taskId ? `/?taskId=${encodeURIComponent(taskId)}` : '/';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      if (clients.length > 0) {
        const client = clients[0];
        if (taskId && 'navigate' in client) return client.navigate(targetUrl).then(() => client.focus());
        return client.focus();
      }
      return self.clients.openWindow(targetUrl);
    })
  );
});

self.addEventListener('push', (event) => {
  if (!event.data) {
    return;
  }
  const payload = event.data.json();
  event.waitUntil(showNotification(payload));
});
