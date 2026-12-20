const cacheName = 'lens-of-uday-v1'
const shell = [
  './',
  'index.html',
  'style.css?v=edition15',
  'app.js?v=edition15',
  'photos.json',
  'images/instagram/18579547540076814.webp',
  'images/instagram/18011954840978775.webp',
  'images/instagram/18124592213491847.webp',
  'images/instagram/17866027698659416.webp',
  'images/instagram/18002164713005479.webp',
  'images/instagram/18002529047791679.webp',

  'postcard.js?v=vol2',
  'images/32-1440.webp',
  'images/4-600.webp',
  'images/31-600.webp',
  'images/16-1440.webp',
  'images/16-600.webp',
  'images/2-1440.webp',
  'images/4-1440.webp',
  'assets/exhibition.jpg',
  'assets/mark.svg',
  'assets/geist-latin-wght-normal.woff2',
  'assets/geist-mono-latin-400-normal.woff2',
  'assets/cormorant-garamond-latin-500-normal.woff2',
  'assets/cormorant-garamond-latin-500-italic.woff2',
  'images/2-600.webp',
  'images/6-600.webp',
  'images/9-600.webp',
  'images/25-600.webp',
  'images/43-600.webp',
  'images/23-600.webp',
  'images/12-600.webp',
  'images/44-600.webp',
]
self.addEventListener('install', (event) =>
  event.waitUntil(caches.open(cacheName).then((cache) => cache.addAll(shell))),
)
self.addEventListener('activate', (event) =>
  event.waitUntil(self.clients.claim()),
)
self.addEventListener('fetch', (event) => {
  const req = event.request
  if (req.method !== 'GET' || !req.url.startsWith(self.registration.scope))
    return
  event.respondWith(
    (async () => {
      const cache = await caches.open(cacheName)
      try {
        const response = await fetch(
          req,
          req.mode === 'navigate' ? { cache: 'no-cache' } : {},
        )
        if (response.ok && response.status === 200)
          await cache.put(req, response.clone()).catch(() => {})
        return response
      } catch {
        return (await cache.match(req)) || Response.error()
      }
    })(),
  )
})
