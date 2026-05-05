"use strict";

const CACHE_NAME = "atmospad-static-v0.6.3";

const STATIC_ASSETS = [
  "./",
  "./index.html",
  "./styles/main.css",
  "./src/main.js",
  "./src/config/constants.js",
  "./src/config/defaults.js",
  "./src/config/notes.js",
  "./src/cloud/cloud-sync.js",
  "./src/ui/dom.js",
  "./src/utils/files.js",
  "./src/utils/format.js",
  "./src/utils/html.js",
  "./src/utils/math.js",
  "./manifest.webmanifest",
  "./assets/icons/icon.svg",
  "./assets/data/app-info.json",
  "./assets/data/cloud-config.json",
];

self.addEventListener("install", event => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache => cache.addAll(STATIC_ASSETS))
  );
  self.skipWaiting();
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", event => {
  const { request } = event;
  const url = new URL(request.url);

  if (request.method !== "GET") return;

  // Only handle same-origin requests; let cross-origin (Google APIs, Dropbox, etc.) pass through
  if (url.origin !== self.location.origin) return;

  // Don't cache ZIP or audio file responses fetched at runtime
  const ext = url.pathname.split(".").pop().toLowerCase();
  if (ext === "zip" || ["mp3", "wav", "ogg", "m4a", "aac", "flac", "webm"].includes(ext)) return;

  // Network-first for app-info.json so the version shown is always current when online
  if (url.pathname.endsWith("/assets/data/app-info.json")) {
    event.respondWith(
      fetch(request)
        .then(response => {
          if (response.ok) {
            const clone = response.clone();
            caches.open(CACHE_NAME).then(cache => cache.put(request, clone));
          }
          return response;
        })
        .catch(() => caches.match(request))
    );
    return;
  }

  // Cache-first for all other same-origin static assets
  event.respondWith(
    caches.match(request).then(cached => {
      if (cached) return cached;
      return fetch(request).then(response => {
        if (response.ok) {
          const clone = response.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(request, clone));
        }
        return response;
      });
    })
  );
});
