// 更新したら V を上げる
const V = 'oami-1', F = ['./', 'index.html', 'map.json', 'vendor/three.min.js', 'icon-192.png', 'icon-512.png', 'manifest.webmanifest', ...['main', 'lib', 'world', 'cars', 'cockpit', 'sky', 'traffic'].map(n => `js/${n}.js`)];
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(F)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== V).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => { if (e.request.method === 'GET' && new URL(e.request.url).origin === location.origin) e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(r => r || fetch(e.request))); });
