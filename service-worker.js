// TeachWave service worker: offline app shell, never caches /api.
const VERSION = "tw-v2.0.0";
const SHELL = [
  "./", "index.html", "manifest.json",
  "assets/css/app.css",
  "assets/js/boot.js", "assets/js/main.js", "assets/js/api.js", "assets/js/config.js", "assets/js/icons.js", "assets/js/render.js",
  "assets/js/store.js", "assets/js/docx.js", "assets/js/zip.js", "assets/js/cbt.js", "assets/js/sync.js",
  "assets/samples/lesson_note.json", "assets/samples/scheme.json", "assets/samples/exam.json", "assets/samples/differentiate.json", "assets/samples/parent.json",
  "icons/icon.svg", "icons/icon-192.png", "icons/icon-512.png",
];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== location.origin || url.pathname.includes("/api/")) return; // network only
  if (req.mode === "navigate") {
    // network-first for the page so updates arrive; fall back to cached shell offline
    e.respondWith(fetch(req).then((r) => { const copy = r.clone(); caches.open(VERSION).then((c) => c.put("index.html", copy)); return r; }).catch(() => caches.match("index.html")));
    return;
  }
  // stale-while-revalidate for static assets
  e.respondWith(caches.match(req).then((hit) => {
    const net = fetch(req).then((r) => { if (r.ok) { const copy = r.clone(); caches.open(VERSION).then((c) => c.put(req, copy)); } return r; }).catch(() => hit);
    return hit || net;
  }));
});
