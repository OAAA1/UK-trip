// Fresh copy first, saved copy when the signal is weak. Map pictures and other sites are left alone.
const CACHE = "list-v2";
const CORE = ["./", "shops.js", "app.js", "lib/leaflet.js", "lib/leaflet.css", "manifest.webmanifest", "icons/icon-192.png"];
self.addEventListener("install", e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE.map(u => new Request(u, { cache: "reload" })))).then(() => self.skipWaiting())));
self.addEventListener("activate", e => e.waitUntil((async () => {
  const old = (await caches.keys()).filter(k => k !== CACHE && /^(uk-trip|list)-/.test(k));
  await Promise.all(old.map(k => caches.delete(k)));
  await self.clients.claim();
  if (old.some(k => k.startsWith("uk-trip"))) for (const w of await self.clients.matchAll({ type: "window" })) w.navigate(self.registration.scope).catch(() => {});
})()));
self.addEventListener("fetch", e => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin) return;
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    const key = e.request.mode === "navigate" ? "./" : e.request;
    const hit = await c.match(key, { ignoreSearch: true });
    const net = fetch(e.request.url, { cache: "no-cache" }).then(r => { if (r.ok && (e.request.mode !== "navigate" || u.href.split(/[?#]/)[0] === self.registration.scope)) c.put(key, r.clone()); return r; });
    if (!hit) return net;
    return Promise.race([net.catch(() => hit), new Promise(r => setTimeout(() => r(hit), 3000))]);
  })());
});
