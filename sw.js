// 電波がなくても遊べるように、ゲームの中身を端末に残す。
// つながるときは必ず新しい版を取りに行き、だめなときだけ残した物を使う（古い版が出続けないように）。
const CACHE = 'yuki-2';
const FILES = ['./', 'style.css', 'manifest.webmanifest', 'assets/icon.png', 'assets/icon-512.png', 'vendor/three.slim.js',
  ...['main', 'config', 'sim', 'view', 'make', 'audio', 'i18n', 'lesson', 'card', 'daily', 'ads', 'app', 'build'].map(n => `src/${n}.js`)];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('yuki-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const q = e.request;
  if (q.method !== 'GET' || !q.url.startsWith(self.registration.scope)) return;
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    try {
      const r = await fetch(q);
      if (r.ok && r.status === 200) e.waitUntil(c.put(q.mode === 'navigate' ? './' : q, r.clone()));
      return r;
    } catch (err) {
      const old = await c.match(q.mode === 'navigate' ? './' : q, { ignoreSearch: true });
      if (old) return old; throw err;
    }
  })());
});
