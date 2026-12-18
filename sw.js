// Offline cache: network-first for the app shell so updates land, cache fallback when offline.
const CACHE = 'marble-race-v10';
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
