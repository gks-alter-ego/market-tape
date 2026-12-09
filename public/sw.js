/* Keeps the shell available offline; briefings are fetched fresh when there is a connection. */
var SHELL = 'mt-shell-v2';
var FILES = ['./', 'index.html', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/favicon.svg'];
self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(SHELL).then(function (c) { return c.addAll(FILES); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== SHELL && k !== 'mt-data-v1'; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  if (url.origin !== location.origin) return;
  /* network first for the data and the page, so a new briefing or a new version shows up right away */
  var fresh = url.pathname.endsWith('/briefings.json') || req.mode === 'navigate' || url.pathname.endsWith('/index.html');
  if (fresh) {
    var bucket = url.pathname.endsWith('/briefings.json') ? 'mt-data-v1' : SHELL;
    e.respondWith(fetch(req).then(function (res) {
      var copy = res.clone();
      caches.open(bucket).then(function (c) { c.put(req, copy); });
      return res;
    }).catch(function () { return caches.match(req).then(function (m) { return m || caches.match('index.html'); }); }));
    return;
  }
  e.respondWith(caches.match(req).then(function (m) { return m || fetch(req); }));
});
