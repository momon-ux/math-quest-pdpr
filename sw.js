const CACHE_NAME = 'mathbina-v43-pembukaan';
const APP_SHELL = [
  './',
  './index.html',
  './mathbina-layout.css?v=pembukaan43',
  './mathbina-avatars.js?v=intro42',
  './mathbina-battle.mjs?v=intro42',
  './mathbina-kampung-mula.jpg',
  './mathbina-pembukaan.webp',
  './kampung.mjs?v=intro42',
  './kampung-model.mjs',
  './firebase-config.js',
  './math-topics.js',
  './manifest.webmanifest',
  './gallery.json',
  './mathbina-icon-192.png',
  './mathbina-icon-512.png',
  './mathbina-apple-touch-icon.png'
];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(APP_SHELL)));
  self.skipWaiting();
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(key => key !== CACHE_NAME).map(key => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET' || event.request.headers.has('range') || new URL(event.request.url).origin !== self.location.origin) return;

  if (new URL(event.request.url).pathname.endsWith('/gallery.json')) {
    event.respondWith(
      fetch(event.request)
        .then(response => {
          const copy = response.clone();
          caches.open(CACHE_NAME).then(cache => cache.put('./gallery.json', copy));
          return response;
        })
        .catch(() => caches.match('./gallery.json'))
    );
    return;
  }

  if (event.request.mode === 'navigate') {
    const appUrl = new URL('./', self.registration.scope);
    const requestPath = new URL(event.request.url).pathname;
    if (requestPath !== appUrl.pathname && requestPath !== new URL('index.html', appUrl).pathname) return;
    event.respondWith(
      fetch(event.request, {cache:'no-cache'})
        .then(response => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then(cache => cache.put('./index.html', copy));
          }
          return response;
        })
        .catch(() => caches.match('./index.html'))
    );
    return;
  }

  event.respondWith(
    caches.match(event.request).then(cached => cached || fetch(event.request).then(response => {
      const copy = response.clone();
      caches.open(CACHE_NAME).then(cache => cache.put(event.request, copy));
      return response;
    }))
  );
});
