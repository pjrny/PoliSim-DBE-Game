/* PoliSim Evidence Observatory Service Worker */
const CACHE_VERSION = 'v3';
const STATIC_CACHE = 'polisim-obs-static-' + CACHE_VERSION;
const NAVIGATION_FALLBACK = './index.html';

const STATIC_ASSETS = [
  './styles.css',
  './app.js',
  './reports.js',
  './events.js',
  './data/observatory_data.js',
  './manifest.webmanifest',
  './icon.svg',
  './icon-192.png',
  './icon-512.png'
];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(STATIC_CACHE).then(function (cache) {
      return cache.addAll(STATIC_ASSETS);
    }).then(function () {
      return self.skipWaiting();
    })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(
        keys.filter(function (k) {
          return k.startsWith('polisim-obs-static-') && k !== STATIC_CACHE;
        }).map(function (k) {
          return caches.delete(k);
        })
      );
    }).then(function () {
      return self.clients.claim();
    })
  );
});

self.addEventListener('fetch', function (event) {
  var req = event.request;
  var url = new URL(req.url);

  // Navigation requests: network-first, never cache-first. Cache only the
  // successful network response as an offline fallback; HTML is not precached.
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req).then(function (networkRes) {
        if (networkRes && networkRes.status === 200 && networkRes.type === 'basic') {
          var clone = networkRes.clone();
          caches.open(STATIC_CACHE).then(function (cache) {
            cache.put(NAVIGATION_FALLBACK, clone);
          });
        }
        return networkRes;
      }).catch(function () {
        return caches.match(req).then(function (res) {
          return res || caches.match(NAVIGATION_FALLBACK);
        });
      })
    );
    return;
  }

  // Same-origin stable filenames: network-first so nightly payload rebuilds
  // and published rollbacks are not hidden by an old cache. Fall back offline.
  if (url.origin === self.location.origin) {
    event.respondWith(
      fetch(req).then(function (networkRes) {
        if (networkRes && networkRes.status === 200 && networkRes.type === 'basic') {
          var clone = networkRes.clone();
          caches.open(STATIC_CACHE).then(function (cache) {
            cache.put(req, clone);
          });
        }
        return networkRes;
      }).catch(function () {
        return caches.match(req);
      })
    );
    return;
  }

  // Cross-origin: network only
  event.respondWith(fetch(req));
});
