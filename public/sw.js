/* =====================================================================
   SENTINEL Service Worker — Network-First Data, Cache-First Vendor Libs
   Provides offline resilience and instant repeat loads with zero stale data
   ===================================================================== */

const CACHE_NAME = "sentinel-pwa-v1";
const STATIC_ASSETS = [
  "./manifest.json",
  "./js/lightweight-charts.js",
  "./js/hls.min.js",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      cache.addAll(STATIC_ASSETS).catch(() => {})
    )
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  // Only handle same-origin requests (never cache third-party APIs/auth/streams)
  if (url.origin !== self.location.origin) return;

  // Cache-first for heavy immutable vendor libraries
  if (url.pathname.endsWith("lightweight-charts.js") || url.pathname.endsWith("hls.min.js")) {
    event.respondWith(
      caches.match(req).then((cached) =>
        cached ||
        fetch(req).then((resp) => {
          if (resp.ok) {
            const clone = resp.clone();
            caches.open(CACHE_NAME).then((c) => c.put(req, clone));
          }
          return resp;
        })
      )
    );
    return;
  }

  // Network-first with offline cache fallback for HTML, JS, CSS, JSON APIs
  event.respondWith(
    fetch(req)
      .then((resp) => {
        if (resp.ok && (req.url.includes("/data/terminal-snapshot.json") || req.url.includes("/api/v1/") || url.pathname.endsWith("/") || url.pathname.endsWith(".html") || url.pathname.endsWith(".css") || url.pathname.endsWith(".js"))) {
          const clone = resp.clone();
          caches.open(CACHE_NAME).then((c) => c.put(req, clone));
        }
        return resp;
      })
      .catch(() => caches.match(req))
  );
});
