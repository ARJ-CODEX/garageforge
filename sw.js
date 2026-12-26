/* GarageForge offline service worker. Copyright (c) A.R.J.
   Stale-while-revalidate: the cached copy opens instantly offline, and a
   background fetch refreshes the cache so an updated deployment is picked
   up on the next launch instead of being pinned forever by cache-first. */
"use strict";
const CACHE = "garageforge-v10";
const CORE = ["./", "index.html", "arj-home.webp", "arj-donate.webp", "style.css", "core.js", "guide.js", "app.js",
  "manifest.webmanifest", "locale-en.js"];
const OPTIONAL = ["icon.svg", "icon-192.png", "icon-512.png",
  "icon-maskable-512.png", "apple-touch-icon.png", "favicon.ico"];
self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then(async (c) => {
    await c.addAll(CORE);
    /* A missing optional icon must not abort the whole offline install. */
    await Promise.allSettled(OPTIONAL.map((u) => c.add(u)));
  }).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET") return;
  const url = new URL(e.request.url);
  if (url.origin !== self.location.origin) return;
  e.respondWith(caches.open(CACHE).then(async (cache) => {
    const hit = await cache.match(e.request, { ignoreSearch: true });
    const network = fetch(e.request).then((res) => {
      if (res && res.ok) cache.put(e.request, res.clone()).catch(() => {});
      return res;
    }).catch(() => null);
    if (hit) { e.waitUntil(network.catch(() => {})); return hit; }
    const res = await network;
    if (res) return res;
    if (e.request.mode === "navigate") {
      const fallback = await cache.match("index.html");
      if (fallback) return fallback;
    }
    return new Response("Offline", { status: 503, statusText: "Offline" });
  }));
});
