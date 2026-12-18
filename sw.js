// Offline cache: network-first for the app shell so updates land, cache fallback when offline.
const CACHE = 'marble-race-v13';
const ASSETS = [
  './',
  'index.html',
  'css/style.css',
  'css/fonts.css',
  'css/tournament.css',
  'css/editor.css',
  'fonts/lilita-one.woff2',
  'fonts/nunito-var.woff2',
  'manifest.webmanifest',
  'icons/icon-180.png',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'js/config.js',
  'js/main.js',
  'js/ui.js',
  'js/physics.js',
  'js/race.js',
  'js/game.js',
  'js/tracks.js',
  'js/looks.js',
  'js/juice.js',
  'js/fx.js',
  'js/sky.js',
  'js/icons.js',
  'js/audio.js',
  'js/flags.js',
  'js/tournament.js',
  'js/uisfx.js',
  'js/hits.js',
  'js/custom.js',
  'js/editor.js',
  'js/months.js',
  'js/director.js',
  'js/states.js',
  // US state flags (public domain, rasterized to WebP)
  'flags/us/al.webp',
  'flags/us/ak.webp',
  'flags/us/az.webp',
  'flags/us/ar.webp',
  'flags/us/ca.webp',
  'flags/us/co.webp',
  'flags/us/ct.webp',
  'flags/us/de.webp',
  'flags/us/fl.webp',
  'flags/us/ga.webp',
  'flags/us/hi.webp',
  'flags/us/id.webp',
  'flags/us/il.webp',
  'flags/us/in.webp',
  'flags/us/ia.webp',
  'flags/us/ks.webp',
  'flags/us/ky.webp',
  'flags/us/la.webp',
  'flags/us/me.webp',
  'flags/us/md.webp',
  'flags/us/ma.webp',
  'flags/us/mi.webp',
  'flags/us/mn.webp',
  'flags/us/ms.webp',
  'flags/us/mo.webp',
  'flags/us/mt.webp',
  'flags/us/ne.webp',
  'flags/us/nv.webp',
  'flags/us/nh.webp',
  'flags/us/nj.webp',
  'flags/us/nm.webp',
  'flags/us/ny.webp',
  'flags/us/nc.webp',
  'flags/us/nd.webp',
  'flags/us/oh.webp',
  'flags/us/ok.webp',
  'flags/us/or.webp',
  'flags/us/pa.webp',
  'flags/us/ri.webp',
  'flags/us/sc.webp',
  'flags/us/sd.webp',
  'flags/us/tn.webp',
  'flags/us/tx.webp',
  'flags/us/ut.webp',
  'flags/us/vt.webp',
  'flags/us/va.webp',
  'flags/us/wa.webp',
  'flags/us/wv.webp',
  'flags/us/wi.webp',
  'flags/us/wy.webp',
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE)
      .then((c) => Promise.all(ASSETS.map((a) => c.add(a).catch(() => {}))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  e.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy));
        }
        return res;
      })
      // offline: cached copy; only page navigations fall back to index.html (never hand HTML to a JS import)
      .catch(() => caches.match(req, { ignoreSearch: true }).then((r) => r || (req.mode === 'navigate' ? caches.match('index.html') : Response.error()))),
  );
});
