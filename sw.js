/* Plate offline: the app itself opens from the cache (and updates in the
   background); your data still syncs through Supabase when online. */
const CACHE = "plate-v11";
const CORE = ["./", "./index.html", "./foods.json", "./manifest.json", "./plate-icon-180.png", "./plate-icon.svg",
  "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.min.js",
  "https://cdn.jsdelivr.net/npm/@zxing/library@0.21.3/umd/index.min.js"];
self.addEventListener("install", e => { e.waitUntil(caches.open(CACHE).then(c => Promise.all(CORE.map(u => c.add(u).catch(() => {})))).then(() => self.skipWaiting())); });
self.addEventListener("activate", e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith("plate-v") && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener("fetch", e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== "GET") return;
  // live data: always the network (Supabase, Open Food Facts)
  if (/supabase\.co$|openfoodfacts\.org$/.test(url.hostname)) return;
  const fromNet = fetch(req).then(res => { if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); } return res; });
  // the page: network first so updates show, cache when offline
  if (req.mode === "navigate") { e.respondWith(fromNet.catch(() => caches.match(req).then(r => r || caches.match("./index.html")))); return; }
  // everything else: cache first, refreshed in the background
  e.respondWith(caches.match(req).then(hit => { if (hit) { fromNet.catch(() => {}); return hit; } return fromNet; }));
});
