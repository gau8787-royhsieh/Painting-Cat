/**
 * 小畫本記帳｜PWA Service Worker
 * 採用 Stale-While-Revalidate 策略快取靜態資源，讓手機在無網路環境下也能秒開記帳
 */
const CACHE_NAME = 'painting-cat-pro-v2.1';
const PRECACHE_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './css/style.css',
  './js/config.js',
  './js/constants.js',
  './js/utils.js',
  './js/storage.js',
  './js/supabaseSync.js',
  './js/dnd.js',
  './js/charts.js',
  './js/illustrations.js',
  './js/app.js',
  './supabase/schema.sql',
  './icons/app-icon.png',
  './icons/icon-192.png',
  './icons/app-icon.svg',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE_ASSETS))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  // 僅攔截同源 GET 靜態請求，不干擾 Supabase API / WebSocket
  if (event.request.method !== 'GET' || url.origin !== self.location.origin) {
    return;
  }

  event.respondWith(
    caches.match(event.request).then((cached) => {
      const networkFetch = fetch(event.request)
        .then((res) => {
          if (res && res.status === 200) {
            const clone = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
          }
          return res;
        })
        .catch(() => cached);
      return cached || networkFetch;
    })
  );
});
