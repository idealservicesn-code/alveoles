/* Service worker : garde l'application sur le téléphone pour qu'elle s'ouvre sans réseau.
   Changez VERSION à chaque mise à jour pour forcer le rafraîchissement. */
const VERSION = "collecte-v14";
const SHELL = ["./", "./index.html", "./config.js", "./supabase.js", "./manifest.webmanifest", "./icon-192.png", "./icon-512.png", "./gestion.js", "./qrcode.js", "./rapport.js", "./qedit.js"];
self.addEventListener("install", e => { e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL))); self.skipWaiting(); });
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k)))));
  self.clients.claim();
});
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET") return;
  const u = new URL(e.request.url);
  const same = u.origin === self.location.origin;
  const fonts = /fonts\.(googleapis|gstatic)\.com$/.test(u.hostname);
  if (!same && !fonts) return; // les appels à Supabase passent toujours par le réseau
  e.respondWith(caches.open(VERSION).then(async cache => {
    const hit = await cache.match(e.request, { ignoreSearch: same });
    const net = fetch(e.request).then(r => { if (r.ok || r.type === "opaque") cache.put(e.request, r.clone()); return r; }).catch(() => hit);
    return hit || net; // réponse immédiate depuis le téléphone, mise à jour en arrière-plan
  }));
});
