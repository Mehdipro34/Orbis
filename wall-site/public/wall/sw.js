const CACHE = "orbis-wall-shell-v1";
const FILES = ["/wall/","/wall/index.html","/wall/style.css","/wall/app.js","/wall/manifest.webmanifest","/orbis-icon.svg"];
self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((key) => key.startsWith("orbis-wall-") && key !== CACHE).map((key) => caches.delete(key)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.pathname.startsWith("/api/")) return;
  if (url.origin !== self.location.origin || !url.pathname.startsWith("/wall/") && url.pathname !== "/orbis-icon.svg") return;
  event.respondWith(caches.match(request).then((cached) => cached || fetch(request).then((response) => {
    if (response.ok) {
      const clone = response.clone();
      event.waitUntil(caches.open(CACHE).then((cache) => cache.put(request, clone)));
    }
    return response;
  })));
});