/* ===========================================================
   CUTATOO — sw.js (basic app-shell cache)
=========================================================== */
const CACHE_NAME = "ccutatoo-v.2";
const SHELL_FILES = [
  "./",
  "./index.html",
  "./css/styles.css",
  "./js/db.js",
  "./js/app.js",
  "./js/pipeline.js",
  "./js/editor.js",
  "./js/fileformat.js",
  "./js/export.js",
  "./js/page-home.js",
  "./js/page-projects.js",
  "./js/page-create.js",
  "./js/page-menu.js",
  "./js/pwa-install.js",
  "./js/tools/tool-filters.js",
  "./js/tools/tool-crop.js",
  "./js/tools/tool-resize.js",
  "./js/tools/tool-rotate.js",
  "./js/tools/tool-border.js",
  "./js/tools/tool-text.js",
  "./js/vendor/jszip.min.js",
  "./manifest.json",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(SHELL_FILES)).catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  event.respondWith(
    caches.match(event.request).then((cached) => {
      if (cached) return cached;
      return fetch(event.request).catch(() => cached);
    })
  );
});
