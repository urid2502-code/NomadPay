/* NomadPay service worker — the whole app saved for full offline use, runtime caching and background-sync wake-ups.
 * All paths are relative to the worker's scope, so it works at "/" locally and "/NomadPay/" on GitHub Pages.
 * `npm run build` (scripts/sw-precache.mjs) fills PRECACHE_FILES with every file of the build and sets VERSION
 * to the build's content hash, so each deploy installs a complete fresh copy. */
const VERSION = 'dev'
const PRECACHE_FILES = []
const SHELL = `np-shell-${VERSION}` // this build's files (replaced on every deploy)
const EXTERNAL = 'np-external' // OCR engine & language data, exchange rates (kept across deploys)
const TILES = 'np-tiles' // map tiles already seen (kept across deploys)
const SCOPE = new URL(self.registration.scope).pathname // e.g. "/NomadPay/"
const at = (p) => SCOPE + p.replace(/^\//, '')
const FALLBACK_FILES = ['', 'feed/', 'destinations/', 'stats/', 'settings/', 'manifest.webmanifest', 'brand/emblem.png', 'icons/icon-192.png', 'icons/icon-512.png']
const PRECACHE = (PRECACHE_FILES.length ? PRECACHE_FILES : FALLBACK_FILES).map(at)
// File names that change whenever their content does, so a copy from an older deploy can be reused as is.
const immutable = (url) => url.includes('/_next/static/') || url.includes('/flags/')

async function precacheOne(cache, url) {
  if (immutable(url)) {
    const old = await caches.match(url)
    if (old) return cache.put(url, old)
  }
  // `reload` skips the browser's HTTP cache, so pages and files of this deploy never mix with an older one.
  const res = await fetch(new Request(url, { cache: 'reload' }))
  if (!res.ok) throw new Error(`${url}: ${res.status}`)
  return cache.put(url, res)
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(SHELL)
      const queue = [...PRECACHE]
      const worker = async () => {
        while (queue.length) await precacheOne(cache, queue.shift()).catch(() => undefined)
      }
      await Promise.all(Array.from({ length: 8 }, worker))
      await self.skipWaiting()
    })(),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => ![SHELL, EXTERNAL, TILES].includes(k)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  )
})

const offline = () => new Response('Offline', { status: 503, headers: { 'Content-Type': 'text/plain' } })

async function networkFirst(request, cacheName) {
  const cache = await caches.open(cacheName)
  try {
    const res = await fetch(request)
    if (res.ok) cache.put(request, res.clone())
    return res
  } catch {
    return (await cache.match(request, { ignoreSearch: true })) || offline()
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
    .catch(() => hit || offline())
  return hit || network
}

/** The app's own files: from this build's saved copy first (instant, works offline), the network only for anything missing. */
async function appFile(request) {
  const cache = await caches.open(SHELL)
  // Page data requests carry a "?_rsc=" query; the saved copy is the same file.
  const hit = await cache.match(request, { ignoreSearch: true })
  if (hit) return hit
  try {
    const res = await fetch(request)
    if (res.ok) cache.put(request, res.clone())
    return res
  } catch {
    if (request.mode === 'navigate') {
      // A page that is not saved (e.g. a typo in the address): open the app's home instead of an error.
      const home = await cache.match(at(''))
      if (home) return home
    }
    return offline()
  }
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
    event.respondWith(cacheFirst(request, EXTERNAL))
    return
  }
  if (url.hostname.endsWith('.supabase.co') && url.pathname.endsWith('/rates')) {
    event.respondWith(networkFirst(request, EXTERNAL))
    return
  }
  if (url.origin !== self.location.origin || !url.pathname.startsWith(SCOPE)) return

  // Video needs byte-range responses (iOS); let the network handle it.
  if (url.pathname.includes('/tutorial/') && url.pathname.endsWith('.mp4')) return

  event.respondWith(appFile(request))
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
