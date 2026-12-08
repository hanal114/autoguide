/* 오토가이드 서비스워커 — 화면은 항상 최신(네트워크 우선), 디자인 파일은 빠르게(캐시 우선) */
const V = '__VERSION__';
const STATIC = 'ag-static-' + V, PAGES = 'ag-pages-' + V;
const PRE = ['/offline', '/style.css?v=' + V, '/app.js?v=' + V, '/img/logo-navy.png', '/img/logo-white.png', '/img/icon-192.png', '/img/favicon.svg'];
self.addEventListener('install', e => { e.waitUntil(caches.open(STATIC).then(c => c.addAll(PRE)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== STATIC && k !== PAGES).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== location.origin) return;
  if (/^\/(admin|my|partner|quote|logout|login|find|uploads|video\/.*\.mp4)/.test(u.pathname)) return; // 개인 화면·영상은 캐시하지 않음
  if (/^\/(style\.css|app\.js|img\/|video\/.*\.jpg)/.test(u.pathname)) {
    e.respondWith(caches.match(r).then(hit => hit || fetch(r).then(res => { if (res.ok) { const c = res.clone(); caches.open(STATIC).then(x => x.put(r, c)); } return res; })));
    return;
  }
  if (r.mode === 'navigate') {
    e.respondWith(fetch(r).then(res => { if (res.ok) { const c = res.clone(); caches.open(PAGES).then(x => x.put(r, c)); } return res; })
      .catch(() => caches.match(r).then(hit => hit || caches.match('/offline'))));
  }
});
