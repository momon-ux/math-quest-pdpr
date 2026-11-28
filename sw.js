const CACHE_NAME = 'mathbina-v36-class-assignments';
const APP_SHELL = [
  './',
  './index.html',
  './firebase-config.js',
  './math-topics.js',
  './tugasan.html',
  './tugasan.css',
  './tugasan.mjs',
  './assignment-records.mjs',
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
  if (event.request.method !== 'GET' || new URL(event.request.url).origin !== self.location.origin) return;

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
    const assignmentPage = new URL(event.request.url).pathname.endsWith('/tugasan.html');
    const cachePath = assignmentPage ? './tugasan.html' : './index.html';
    event.respondWith(
      fetch(event.request)
        .then(response => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then(cache => cache.put(cachePath, copy));
          }
          return response;
        })
        .catch(() => caches.match(cachePath))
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
