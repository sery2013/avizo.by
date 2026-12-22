/* Avizo BY service worker: app shell + runtime cache, Supabase requests pass through. */
const VERSION = 'citypulse-v1'
const CACHE = `${VERSION}-static`
const BASE = new URL('./', self.location).pathname
const SHELL = [
  BASE,
  `${BASE}index.html`,
  `${BASE}manifest.webmanifest`,
  `${BASE}icons/icon-192.png`,
  `${BASE}icons/icon-512.png`,
  `${BASE}icons/apple-touch-icon.png`,
]

self.addEventListener('install', (event) => {
  // Новая версия сразу становится активной: иначе старая служба без обработчика push
  // продолжает перехватывать уведомления, и они молча пропадают.
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(SHELL))
      .catch(() => undefined)
      .then(() => self.skipWaiting()),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => {
        // keep the newest previous cache: the tab that is still open loads chunks by old hashed names
        const stale = keys.filter((key) => key !== CACHE).sort().slice(0, -1)
        return Promise.all(stale.map((key) => caches.delete(key)))
      }),
  )
})

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting()
})

self.addEventListener('fetch', (event) => {
  const request = event.request
  if (request.method !== 'GET') return

  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return

  // SPA navigation: network first, fall back to cached shell (works offline and for deep links).
  if (request.mode === 'navigate') {
    event.respondWith(
      // no-store: иначе браузер отдаёт старый index.html из своего кэша и люди неделями видят прошлую версию
      fetch(request, { cache: 'no-store' })
        .then((response) => {
          if (response.ok) {
            const copy = response.clone()
            caches.open(CACHE).then((cache) => cache.put(`${BASE}index.html`, copy)).catch(() => undefined)
          }
          return response
        })
        .catch(async () => {
          const cached = await caches.match(`${BASE}index.html`)
          return cached || Response.error()
        }),
    )
    return
  }

  // Hashed assets, fonts, icons: stale-while-revalidate.
  if (/\.(?:js|css|woff2?|png|jpe?g|webp|avif|svg|ico|webmanifest)$/i.test(url.pathname)) {
    event.respondWith(
      caches.match(request).then((cached) => {
        const network = fetch(request)
          .then((response) => {
            if (response.ok) {
              const copy = response.clone()
              caches.open(CACHE).then((cache) => cache.put(request, copy)).catch(() => undefined)
            }
            return response
          })
          .catch(() => cached)
        return cached || network
      }),
    )
  }
})

// Push-уведомления: показываем карточку и открываем нужную страницу по нажатию.
self.addEventListener('push', (event) => {
  let data = {}
  try {
    data = event.data ? event.data.json() : {}
  } catch {
    data = { title: 'Avizo BY', body: event.data ? event.data.text() : '' }
  }
  const title = data.title || 'Avizo BY'
  event.waitUntil(
    self.registration.showNotification(title, {
      body: data.body || '',
      icon: `${BASE}icons/icon-192.png`,
      badge: `${BASE}icons/icon-192.png`,
      tag: data.tag || undefined,
      renotify: Boolean(data.tag),
      data: { url: data.url || BASE },
      vibrate: [80, 40, 80],
    }),
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const target = (event.notification.data && event.notification.data.url) || BASE
  event.waitUntil(
    (async () => {
      const opened = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
      for (const client of opened) {
        if ('focus' in client) {
          if ('navigate' in client) await client.navigate(target).catch(() => undefined)
          return client.focus()
        }
      }
      return self.clients.openWindow(target)
    })(),
  )
})
