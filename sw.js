// Giữ phần vỏ và bản đồ trên máy: lần sau mở ra ngay, và mở được cả khi mất mạng. Số liệu thiên tai không bao giờ lấy từ đây.
// Tên kho lấy từ nội dung các tệp (tools/pages.mjs tự ghi), nên sửa tệp nào thì máy người dùng cũng tải lại trọn bộ.
const CACHE = 'cbtt-8526a55ad8';
const FILES = ['./', 'vi/', 'en/', 'manifest.webmanifest', 'manifest-en.webmanifest', 'icon.svg', 'app.js', 'config.js', 'ban-do/lang.js', 'ban-do/places.js', 'ban-do/points.js', 'ban-do/time.js', 'ban-do/hot.js', 'ban-do/country.js', 'ban-do/khung.js', 'ban-do/prone.js', 'ban-do/fire.js', 'ban-do/vnmap.js', 'ban-do/sky.js', 'ban-do/risk.js', 'ban-do/forecast.js', 'ban-do/favorites.js', 'ban-do/sources.js', 'ban-do/sos.js', 'ban-do/water.js', 'ban-do/flood.js', 'ban-do/map.js', 'ban-do/satellite.js', 'maps/xa.json', 'maps/vn.json', 'maps/ngap/xa.json', 'maps/lethuy.png', 'maps/dongha.png', 'maps/donghoi.png', 'ban-tin/', 'bulletin/', 'ban-tin/app.js', 'ban-tin/text.js', 'src/parse.js', 'src/message.js', 'src/check.js', 'src/places.js', 'samples/mot-tinh.txt', 'samples/nhieu-tinh.txt', 'samples/bi-loi.txt'];
self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'no-cache' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('cbtt-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const kept = await cache.match(e.request, { ignoreSearch: true }); if (kept) return kept;
    const res = await fetch(e.request); if (res.ok) cache.put(e.request, res.clone()); return res;
  })());
});
