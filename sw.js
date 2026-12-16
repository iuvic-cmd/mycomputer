// Кэш оболочки приложения: запускается без сети, но файлы Диска всегда берутся из интернета.
// При каждом релизе повышайте версию CACHE.
const CACHE = 'mycomputer-v9';
const SHELL = ['./', 'index.html', 'manifest.webmanifest', 'apple-touch-icon.png', 'icon-192.png', 'icon-512.png', 'favicon.png', 'vendor/jszip.min.js'];
const OPTIONAL = ['vendor/xlsx.full.min.js'];   // SheetJS (для .xls/.ods): кэшируется, только если файл лежит в репозитории
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(async c => { await c.addAll(SHELL); await Promise.all(OPTIONAL.map(u => c.add(u).catch(() => {}))); }));
  self.skipWaiting();
});
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n !== CACHE).map(n => caches.delete(n)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const c = r.clone(); caches.open(CACHE).then(x => x.put(e.request, c)); } return r; }).catch(() => caches.match(e.request)));
});
