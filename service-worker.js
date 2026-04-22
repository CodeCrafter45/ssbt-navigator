const APP_CACHE = "ssbt-navigator-v1";
const TILE_CACHE = "ssbt-tile-cache-v1";
const APP_ASSETS = [
  "./",
  "./index.html",
  "./css/styles.css",
  "./js/data.js",
  "./js/map.js",
  "./js/routing.js",
  "./js/ui.js",
  "./manifest.json",
  "./campus-map.jpg",
  "./boys.jpg",
  "./maingate.jpeg",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(APP_CACHE).then((cache) => cache.addAll(APP_ASSETS)),
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(
      keys
        .filter((key) => ![APP_CACHE, TILE_CACHE].includes(key))
        .map((key) => caches.delete(key)),
    )),
  );
  self.clients.claim();
});

async function cacheFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);
  if (cached) {
    return cached;
  }

  const response = await fetch(request);
  cache.put(request, response.clone());
  return response;
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);

  if (request.method !== "GET") {
    return;
  }

  if (url.origin === self.location.origin) {
    event.respondWith(cacheFirst(request, APP_CACHE));
    return;
  }

  if (
    url.hostname.includes("cartocdn.com") ||
    url.hostname.includes("openstreetmap.org") ||
    url.hostname.includes("arcgisonline.com")
  ) {
    event.respondWith(cacheFirst(request, TILE_CACHE));
  }
});
