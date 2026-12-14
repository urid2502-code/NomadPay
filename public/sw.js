/* NomadPay service worker — offline app shell, runtime caching and background-sync wake-ups.
 * All paths are relative to the worker's scope, so it works at "/" locally and "/NomadPay/" on GitHub Pages. */
const VERSION = 'v17'
const SHELL = `np-shell-${VERSION}`
const RUNTIME = `np-runtime-${VERSION}`
const TILES = `np-tiles-${VERSION}`
const SCOPE = new URL(self.registration.scope).pathname // e.g. "/NomadPay/"
const at = (p) => SCOPE + p.replace(/^\//, '')
const PRECACHE = ['', 'feed/', 'destinations/', 'stats/', 'settings/', 'manifest.webmanifest', 'brand/emblem.png', 'icons/icon-192.png', 'icons/icon-512.png'].map(at)

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(SHELL).then((cache) => Promise.allSettled(PRECACHE.map((url) => cache.add(url)))).then(() => self.skipWaiting()),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => ![SHELL, RUNTIME, TILES].includes(k)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  )
})

async function networkFirst(request, cacheName, fallbackUrl) {
  const cache = await caches.open(cacheName)
  try {
    const res = await fetch(request)
    if (res.ok) cache.put(request, res.clone())
    return res
  } catch {
    const hit = (await cache.match(request, { ignoreSearch: true })) || (await caches.match(request, { ignoreSearch: true }))
    if (hit) return hit
    if (fallbackUrl) {
      const shell = await caches.match(fallbackUrl)
      if (shell) return shell
    }
    return new Response('Offline', { status: 503, headers: { 'Content-Type': 'text/plain' } })
  }
}

async function cacheFirst(request, cacheName) {
  const hit = await caches.match(request)
  if (hit) return hit
  const res = await fetch(request)
  if (res.ok || res.type === 'opaque') (await caches.open(cacheName)).put(request, res.clone())
  return res
}

async function staleWhileRevalidate(request, cacheName) {
  const cache = await caches.open(cacheName)
  const hit = await cache.match(request)
  const network = fetch(request)
    .then((res) => {
      if (res.ok || res.type === 'opaque') cache.put(request, res.clone())
      return res
    })
    .catch(() => hit)
  return hit || network
}

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET') return
  const url = new URL(request.url)

  if (url.hostname.endsWith('tile.openstreetmap.org')) {
    event.respondWith(staleWhileRevalidate(request, TILES))
    return
  }
  if (url.hostname === 'cdn.jsdelivr.net' || url.hostname === 'tessdata.projectnaptha.com') {
    event.respondWith(cacheFirst(request, RUNTIME))
    return
  }
  if (url.hostname.endsWith('.supabase.co') && url.pathname.endsWith('/rates')) {
    event.respondWith(networkFirst(request, RUNTIME))
    return
  }
  if (url.origin !== self.location.origin || !url.pathname.startsWith(SCOPE)) return

  // Video needs byte-range responses (iOS); let the network handle it.
  if (url.pathname.includes('/tutorial/')) return

  if (url.pathname.includes('/_next/static/') || url.pathname.includes('/icons/') || url.pathname.includes('/brand/') || url.pathname.includes('/flags/')) {
    event.respondWith(cacheFirst(request, RUNTIME))
    return
  }
  if (request.mode === 'navigate') {
    event.respondWith(networkFirst(request, SHELL, at('')))
    return
  }
  event.respondWith(staleWhileRevalidate(request, RUNTIME))
})

// Background Sync: wake open clients so they flush the IndexedDB outbox.
self.addEventListener('sync', (event) => {
  if (event.tag !== 'nomadpay-outbox') return
  event.waitUntil(
    self.clients.matchAll({ includeUncontrolled: true, type: 'window' }).then((clients) => {
      clients.forEach((client) => client.postMessage({ type: 'flush-outbox' }))
    }),
  )
})
