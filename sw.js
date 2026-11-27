const scope = new URL(self.registration.scope);
const cachePrefix = `emodrom:${scope.href}:`;
const cacheName = `${cachePrefix}v2`;
const shell = new URL("index.html", scope).href;
const assets = new Set([
  "index.html",
  "style.css",
  "game.js",
  "manifest.webmanifest",
  "icons/apple-touch-icon.png",
  "icons/icon-192.png",
  "icons/icon-512.png",
].map((file) => new URL(file, scope).href));

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    await cache.addAll([...assets].map((url) => new Request(url, { cache: "reload" })));
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names
      .filter((name) => name.startsWith(cachePrefix) && name !== cacheName)
      .map((name) => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== scope.origin) return;

  const isStartPage = request.mode === "navigate" && url.pathname === scope.pathname;
  const cachedURL = isStartPage ? shell : url.href;
  if (!assets.has(cachedURL)) return;

  event.respondWith((async () => {
    const cache = await caches.open(cacheName);
    return (await cache.match(cachedURL)) ?? fetch(request);
  })());
});
