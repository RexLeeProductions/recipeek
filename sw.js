// Keeps Recipeek working offline. AI model files are cached by the AI libraries themselves.
const VERSION = 'recipeek-v9';
const SHELL = ['./', 'index.html', 'styles.css', 'manifest.webmanifest', 'icon.svg', 'icon-192.png', 'icon-512.png',
  'app.js', 'db.js', 'nutrition.js', 'parse.js', 'meals.js', 'vision.js', 'samples.js', 'fractions.js', 'install.js',
  'unlock.js', 'codes.js', 'whatsnew.js'];
const CDN = ['cdn.jsdelivr.net', 'tessdata.projectnaptha.com'];

self.addEventListener('install', e => e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('recipeek-') && k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim())));

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  if (url.origin === location.origin) {
    // app files: network first so updates arrive, cache when offline
    e.respondWith(fetch(e.request).then(r => { const copy = r.clone(); caches.open(VERSION).then(c => c.put(e.request, copy)); return r; }).catch(() => caches.match(e.request, { ignoreSearch: true })));
  } else if (CDN.includes(url.hostname)) {
    // libraries are pinned to a version, so a cached copy never goes stale
    e.respondWith(caches.match(e.request).then(hit => hit || fetch(e.request).then(r => { if (r.ok) { const copy = r.clone(); caches.open(VERSION + '-lib').then(c => c.put(e.request, copy)); } return r; })));
  }
});

