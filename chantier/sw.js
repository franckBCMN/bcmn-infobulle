// BCMN Chantier — service worker : l'application fonctionne sans réseau une fois ouverte une première fois.
const VERSION = "bcmn-chantier-v13";
const COEUR = ["./", "./index.html", "./manifest.webmanifest", "./icone-192.png", "./icone-512.png", "./icone-masquable-512.png",
  "./apple-touch-icon.png", "./favicon.png", "./demo_chantier.ifc", "../logo-bcmn.png"];
const CDN = [
  "https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js",
  "https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/controls/OrbitControls.js",
  "https://cdn.jsdelivr.net/npm/web-ifc@0.0.81/web-ifc-api.js",
  "https://cdn.jsdelivr.net/npm/web-ifc@0.0.81/web-ifc.wasm",
  "https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js",
  "https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.js"
];
self.addEventListener("install", e => {
  e.waitUntil(caches.open(VERSION).then(async c => {
    await c.addAll(COEUR);
    await Promise.all(CDN.map(u => c.add(new Request(u, { mode: "cors" })).catch(() => {})));
  }).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith("bcmn-chantier") && n !== VERSION && n !== "bcmn-partage").map(n => caches.delete(n)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", e => {
  const r = e.request, u = new URL(r.url);
  // « Partager » depuis WhatsApp (Android) : les fichiers sont gardés le temps que l'appli les lise
  if (r.method === "POST" && u.origin === location.origin && u.searchParams.has("partage")) {
    e.respondWith((async () => {
      try { const fd = await r.formData(), c = await caches.open("bcmn-partage");
        for (const k of await c.keys()) await c.delete(k);
        let i = 0; for (const f of fd.getAll("fichiers")) if (f && typeof f === "object" && f.size) await c.put(new Request("./partage/" + (i++)), new Response(f, { headers: { "content-type": f.type || "application/octet-stream", "x-nom": encodeURIComponent(f.name || "fichier") } }));
      } catch (err) {}
      return Response.redirect("./?partage=1", 303);
    })());
    return;
  }
  if (r.method !== "GET") return;
  // Bibliothèques (versions figées) : cache d'abord
  if (u.hostname === "cdn.jsdelivr.net") {
    e.respondWith(caches.match(r).then(m => m || fetch(r).then(rep => { if (rep.ok) caches.open(VERSION).then(c => c.put(r, rep.clone())); return rep; })));
    return;
  }
  if (u.origin !== location.origin) return;
  // Pages de l'application : réseau d'abord (mises à jour), cache si hors ligne
  // retour de connexion (?code=) ou lien de projet (?projet=) : jamais mis en cache
  if (u.search && (r.mode === "navigate" || u.pathname.endsWith("/"))) { e.respondWith(fetch(r).catch(() => caches.match("./index.html"))); return; }
  if (r.mode === "navigate" || u.pathname.endsWith(".html") || u.pathname.endsWith("/")) {
    e.respondWith(fetch(r).then(rep => { if (rep.ok) caches.open(VERSION).then(c => c.put(r, rep.clone())); return rep; })
      .catch(() => caches.match(r).then(m => m || caches.match("./index.html"))));
    return;
  }
  // Le reste (icônes, démo) : cache puis mise à jour en arrière-plan
  e.respondWith(caches.match(r).then(m => { const net = fetch(r).then(rep => { if (rep.ok) caches.open(VERSION).then(c => c.put(r, rep.clone())); return rep; }).catch(() => m); return m || net; }));
});
