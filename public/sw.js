const CACHE = 'cozyroom-v2'
self.addEventListener('install', event => event.waitUntil((async () => {
  const cache = await caches.open(CACHE)
  await cache.addAll([
    './', './manifest.webmanifest', './favicon.svg', './audio/calm-sketch-piano.mp3', './audio/peace-in-sunlight.mp3',
    './audio/rain.mp3', './audio/nostalgic-piano.mp3'
  ])
  await self.skipWaiting()
})()))
self.addEventListener('activate', event => event.waitUntil((async () => {
  const keys = await caches.keys()
  await Promise.all(keys.filter(key => key.startsWith('cozyroom-') && key !== CACHE).map(key => caches.delete(key)))
  await self.clients.claim()
})()))
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET' || new URL(event.request.url).origin !== self.location.origin) return
  const url = new URL(event.request.url)
  // Vite dev modules and HMR must always come directly from the dev server.
  if (url.pathname.includes('/src/') || url.pathname.includes('/@vite/') || url.pathname.includes('/@id/')) return
  if (event.request.mode === 'navigate') {
    event.respondWith(fetch(event.request).then(response => {
      if (response.ok) void caches.open(CACHE).then(cache => cache.put(event.request, response.clone()))
      return response
    }).catch(async () => (await caches.match(event.request)) ?? (await caches.match('./'))))
    return
  }
  event.respondWith(caches.match(event.request).then(cached => cached || fetch(event.request).then(response => {
    if (response.ok && (url.pathname.includes('/assets/') || url.pathname.includes('/audio/'))) {
      const copy = response.clone(); void caches.open(CACHE).then(cache => cache.put(event.request, copy))
    }
    return response
  })))
})
