"use strict";

// Refresh cached Holyrics discovery modules without changing the app release version.
const CACHE_NAME = "atmospad-static-v0.7.6-holyrics-dhcp-recovery";

const STATIC_ASSETS = [
  "./",
  "./index.html",
  "./styles/main.css",
  "./styles/base.css",
  "./styles/layout.css",
  "./styles/header.css",
  "./styles/menus.css",
  "./styles/controls.css",
  "./styles/pads.css",
  "./styles/holyrics.css",
  "./styles/utilities.css",
  "./src/main.js",
  "./src/audio/audio-engine.js",
  "./src/browser/connectivity.js",
  "./src/browser/fullscreen.js",
  "./src/browser/holyrics-qr-scanner.js",
  "./src/browser/media-session.js",
  "./src/browser/wake-lock.js",
  "./src/config/constants.js",
  "./src/config/defaults.js",
  "./src/config/notes.js",
  "./src/cloud/cloud-manager.js",
  "./src/cloud/cloud-sync.js",
  "./src/i18n/index.js",
  "./src/i18n/translations/en.js",
  "./src/i18n/translations/pt-BR.js",
  "./src/holyrics/holyrics-api-qr.js",
  "./src/holyrics/holyrics-discovery.js",
  "./src/holyrics/holyrics-client.js",
  "./src/input/events.js",
  "./src/input/gestures.js",
  "./src/pads/pad-backup.js",
  "./src/pads/pad-config.js",
  "./src/pads/pad-loader.js",
  "./src/pads/pad-parser.js",
  "./src/storage/indexed-db.js",
  "./src/storage/pad-storage.js",
  "./src/state/app-state.js",
  "./src/ui/app-info-ui.js",
  "./src/ui/dom.js",
  "./src/ui/holyrics-return-ui.js",
  "./src/ui/localized-ui.js",
  "./src/ui/menu-controller.js",
  "./src/ui/progress-ui.js",
  "./src/ui/render-menus.js",
  "./src/ui/render-pads.js",
  "./src/ui/render-settings.js",
  "./src/ui/toast.js",
  "./src/utils/files.js",
  "./src/utils/format.js",
  "./src/utils/html.js",
  "./src/utils/math.js",
  "./manifest.webmanifest",
  "./assets/icons/icon.svg",
  "./assets/data/app-info.json",
  "./assets/data/cloud-config.json",
  "./vendor/jsQR.js",
  "./vendor/jsQR.LICENSE.txt",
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
