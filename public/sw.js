/* StopAddress — Service Worker (офлайн PWA)
   Каверный кэш: при каждом обновлении кода меняем версию — activate удалит старый кэш.
   Только кэш удаляется; IndexedDB (адресная книга) не трогается никогда. */
const CACHE = 'stopaddress-v2';
const CORE = [
  '/',
  '/index.html',
  '/manifest.json',
  '/icon-192.png',
  '/icon-512.png',
  '/favicon-32x32.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(CORE)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
      .then(() => {
        // Сообщаем открытым вкладкам, что обновился — они перезагрузятся
        self.clients.matchAll({ type: 'window' }).then((list) => {
          list.forEach((client) => client.postMessage({ type: 'SW_UPDATED' }));
        });
      })
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // только свои ресурсы

  // sw.js и manifest.json всегда из сети (чтобы обновления доходили)
  const base = url.pathname;
  if (base === '/sw.js' || base === '/manifest.json') {
    event.respondWith(fetch(req));
    return;
  }

  // Навигация (страница) — сеть к кэша: свежий при онлайн, кэш при офлайн
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((cache) => cache.put('/index.html', copy));
          }
          return res;
        })
        .catch(() => caches.match('/index.html').then((m) => m || caches.match('/')))
    );
    return;
  }

  // Остальные свои ресурсы — кэш к сети (свежие с фоновым обновлением)
  event.respondWith(
    caches.match(req).then((cached) => {
      const fresh = fetch(req)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((cache) => cache.put(req, copy));
          }
          return res;
        })
        .catch(() => cached);
      return cached || fresh;
    })
  );
});
