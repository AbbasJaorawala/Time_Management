// Daylight service worker — caches the app shell so the installed
// Android app loads fast and works offline.
const CACHE = "daylight-v7";
const ASSETS = [
  "/",
  "/manifest.json",
  "/css/style.css",
  "/js/app.js",
  "/icons/icon.svg",
];

self.addEventListener("install", (e) => {
  e.waitUntil(
    caches.open(CACHE)
      .then((cache) => cache.addAll(ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys
          .filter((key) => key.startsWith("daylight-") && key !== CACHE)
          .map((key) => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET") return;

  e.respondWith((async () => {
    if (e.request.mode === "navigate") {
      try {
        const response = await fetch(e.request);
        if (response.ok) {
          const cache = await caches.open(CACHE);
          await cache.put(e.request, response.clone());
        }
        return response;
      } catch (error) {
        const cached = await caches.match(e.request);
        if (cached) return cached;
        throw error;
      }
    }

    const cached = await caches.match(e.request);
    return cached || fetch(e.request);
  })());
});
