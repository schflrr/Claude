/* Spot Me service worker: opens instantly and works on a bad gym connection.
   Pages: network first, falling back to the saved copy. Our own files and fonts: served from the
   saved copy at once and refreshed in the background. Anything else (the database, sign-in) is never cached. */
const CACHE = "spotme-v4";
const SHELL = ["/", "/css/style-kit.css", "/css/spotme.css", "/js/config.js", "/js/halftone.js", "/js/board.js", "/js/api.js",
  "/js/train.js", "/js/online.js", "/js/app.js", "/js/levels.js", "/js/standards.js", "/js/workouts.js", "/manifest.webmanifest", "/icons/icon-192.png"];
const FONTS = ["fonts.googleapis.com", "fonts.gstatic.com"];

self.addEventListener("install", (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  const req = e.request; if (req.method !== "GET") return;
  const url = new URL(req.url);
  const mine = url.origin === location.origin, font = FONTS.includes(url.hostname);
  if (!mine && !font) return;
  if (req.mode === "navigate") {
    e.respondWith(fetch(req).then((r) => { const copy = r.clone(); caches.open(CACHE).then((c) => c.put("/", copy)); return r; })
      .catch(() => caches.match("/")));
    return;
  }
  e.respondWith(caches.open(CACHE).then(async (c) => {
    const hit = await c.match(req);
    const fresh = fetch(req).then((r) => { if (r.ok || r.type === "opaque") c.put(req, r.clone()); return r; }).catch(() => hit);
    return hit || fresh;
  }));
});
