// 离线缓存：同一版本的所有文件一起缓存、一起更新，避免新旧代码混用；没网时也能打开。
// VER 由 上传到GitHub.bat 在每次上传时自动改成当前时间。
const VER = 'hb-20261221-0027';
const FILES = ['./', 'index.html', 'manifest.json', 'icon-180.png', 'icon-512.png',
  'js/levels.js', 'js/core.js', 'js/touch.js', 'js/world-art.js', 'js/figure.js', 'js/weapons.js', 'js/game.js', 'js/save.js', 'js/main.js'];
const FONTS = 'hb-fonts';

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VER).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('hb-') && k !== VER && k !== FONTS).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request; if (req.method !== 'GET') return;
  const u = new URL(req.url);
  if (u.origin === location.origin) {
    e.respondWith(caches.open(VER).then(async c => {
      const hit = await c.match(req, { ignoreSearch: true }) || (req.mode === 'navigate' ? await c.match('index.html') : null);
      if (hit) return hit;
      const res = await fetch(req); if (res.ok) c.put(req, res.clone()); return res;
    }));
  } else if (/fonts\.(googleapis|gstatic)\.com$/.test(u.hostname)) {
    e.respondWith(caches.open(FONTS).then(async c => { const hit = await c.match(req); if (hit) return hit; const res = await fetch(req); c.put(req, res.clone()); return res; }));
  }
});
