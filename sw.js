/* 单机游戏 PWA · 离线缓存
 * 首次打开（联网）时缓存全部资源；之后断网也能从主屏幕启动。
 * 更新版本时改 CACHE_NAME（v1.9-pwa-1 → 下一个）即可触发新缓存。
 */
const CACHE_NAME = 'gamehub-v1.9-pwa-1';
const ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/app.css',
  './js/core.js',
  './js/games/tetris.js',
  './js/games/snake.js',
  './js/games/gomoku.js',
  './js/games/xiangqi.js',
  './js/games/tank.js',
  './js/games/mahjong.js',
  './js/games/g2048.js',
  './js/games/minesweeper.js',
  './js/games/sudoku.js',
  './js/games/sokoban.js',
  './js/games/memory.js',
  './js/games/breakout.js',
  './icons/icon-180.png',
  './icons/icon-192.png',
  './icons/icon-512.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.endsWith('/sw.js')) return;

  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then((cached) => {
      if (cached) return cached;
      return fetch(req).then((resp) => {
        if (resp && resp.ok) {
          const copy = resp.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
        }
        return resp;
      }).catch(() => {
        if (req.mode === 'navigate') return caches.match('./index.html');
        return undefined;
      });
    })
  );
});
