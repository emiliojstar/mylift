// Funciona sin conexión. Sube VERSION en cada publicación para que se actualice.
const VERSION = 'mylift-v9';
const FILES = ['./', 'index.html', 'manifest.webmanifest', 'css/app.css',
  ...['app', 'db', 'logic', 'ui', 'charts', 'train', 'day', 'exercise', 'exercise-form', 'progress', 'body', 'settings', 'story', 'avatar', 'health', 'healthfile'].map(n => `js/${n}.js`),
  ...['400', '500', '600'].map(w => `fonts/barlow-latin-${w}-normal.woff2`),
  ...['600', '700'].map(w => `fonts/barlow-condensed-latin-${w}-normal.woff2`),
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png'];

self.addEventListener('install', e => e.waitUntil(
  caches.open(VERSION).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('mylift-') && k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(hit => hit || fetch(e.request)));
});
