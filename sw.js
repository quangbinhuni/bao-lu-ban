// Giữ phần vỏ và bản đồ trên máy để mở được khi mất mạng. Số liệu thiên tai không bao giờ lấy từ đây.
const CACHE = 'cbtt-1';
const FILES = ['./', 'index.html', 'style.css', 'app.js', 'config.js', 'manifest.webmanifest', 'icon.svg', 'ban-do/places.js', 'ban-do/points.js', 'ban-do/time.js', 'ban-do/hot.js', 'ban-do/country.js', 'ban-do/vnmap.js', 'ban-do/sky.js', 'ban-do/risk.js', 'ban-do/sources.js', 'ban-do/flood.js', 'ban-do/map.js', 'ban-do/satellite.js', 'ban-do/sos.js', 'maps/xa.json', 'maps/vn.json', 'maps/lethuy.png', 'maps/dongha.png', 'maps/donghoi.png', 'ban-tin/', 'ban-tin/index.html', 'ban-tin/app.js', 'ban-tin/style.css', 'src/parse.js', 'src/message.js', 'src/check.js', 'src/places.js', 'samples/mot-tinh.txt', 'samples/nhieu-tinh.txt', 'samples/bi-loi.txt'];
self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('cbtt-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  // Có mạng thì lấy bản mới; mất mạng hoặc quá bốn giây thì dùng bản đã giữ.
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const res = await fetch(e.request, { signal: AbortSignal.timeout(4000) });
      if (res.ok) cache.put(e.request, res.clone());
      return res;
    } catch { return (await cache.match(e.request, { ignoreSearch: true })) ?? Response.error(); }
  })());
});
