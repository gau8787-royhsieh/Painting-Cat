/**
 * 小畫本記帳｜PWA Service Worker（資安強化版）
 * - 僅攔截同源 GET 請求，且僅快取 HTTP 200 且 type === 'basic' 的安全回應，防範快取汙染
 * - 不快取任何 Supabase API / Auth 憑證請求
 */
const CACHE_NAME = 'painting-cat-pro-v2.6.2';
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
  // 僅攔截同源 GET 靜態資源，不干擾 Supabase API / WebSocket
  if (event.request.method !== 'GET' || url.origin !== self.location.origin) {
    return;
  }

  event.respondWith(
    caches.match(event.request).then((cached) => {
      const networkFetch = fetch(event.request)
        .then((res) => {
          if (res && res.status === 200 && res.type === 'basic') {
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
