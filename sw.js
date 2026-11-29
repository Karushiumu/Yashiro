/* おやしろ手帳 オフライン用の仕組み（service worker） */
var VER = 'oyashiro-app-5cc6cd440a';
var TILES = 'yashiro-tiles';
var FONTS = 'yashiro-fonts';
var MAX_TILES = 3000;
var SAVED = 'oyashiro-saved-tiles';
var SHELL = ['./', './index.html', './manifest.webmanifest', './icon-180.png', './icon-192.png', './icon-512.png',
  './fonts/zom-jp-400.woff2', './fonts/zom-jp-700.woff2', './fonts/zom-lat-400.woff2', './fonts/zom-lat-700.woff2', './fonts/yuji-jp.woff2', './fonts/yuji-lat.woff2'];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(VER).then(function (c) {
    return Promise.all(SHELL.map(function (u) { return fetch(new Request(u, { cache: 'reload' })).then(function (r) { if (r.ok) return c.put(u, r); }); }));
  }));
  // すぐには切りかえない。アプリの「開き直す」で切りかえる（はじめて入れたときだけ、すぐ使う）
  if (!self.registration.active) self.skipWaiting();
});

self.addEventListener('message', function (e) {
  if (e.data === 'skipWaiting') self.skipWaiting();
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (ks) {
    return Promise.all(ks.filter(function (k) { return k !== VER && k !== TILES && k !== FONTS && k !== SAVED; }).map(function (k) { return caches.delete(k); }));
  }));
  self.clients.claim();
});

function trimTiles() {
  return caches.open(TILES).then(function (c) {
    return c.keys().then(function (keys) {
      var extra = keys.length - MAX_TILES;
      if (extra <= 0) return;
      return Promise.all(keys.slice(0, extra).map(function (k) { return c.delete(k); }));
    });
  });
}

function tile(req) {
  return caches.open(SAVED).then(function (s) { return s.match(req.url); }).then(function (saved) {
    if (saved) return saved;
    return liveTile(req);
  });
}
function liveTile(req) {
  return caches.open(TILES).then(function (c) {
    return c.match(req.url).then(function (hit) {
      if (hit) return hit;
      // CORS で取れれば控えを残す。取れなければ、ふつうに表示だけする
      return fetch(req.url, { mode: 'cors' }).then(function (res) {
        if (res.ok) { c.put(req.url, res.clone()); if (Math.random() < 0.05) trimTiles(); }
        return res;
      }).catch(function () { return fetch(req); });
    });
  });
}

function cacheFirst(name, req) {
  return caches.open(name).then(function (c) {
    return c.match(req).then(function (hit) {
      return hit || fetch(req).then(function (res) { if (res.ok || res.type === 'opaque') c.put(req, res.clone()); return res; });
    });
  });
}

function shell(req) {
  return caches.open(VER).then(function (c) {
    return c.match(req, { ignoreSearch: true }).then(function (hit) {
      if (hit) return hit;
      return fetch(req).then(function (res) { if (res.ok) c.put(req, res.clone()); return res; })
        .catch(function () { return c.match('./index.html'); });
    });
  });
}

self.addEventListener('fetch', function (e) {
  if (e.request.method !== 'GET') return;
  var u = new URL(e.request.url);
  // 今昔マップ（ktgis.net）は決まりにより控えない：何もせず、ふつうに読みこませる
  if (u.hostname === 'ktgis.net') return;
  if (u.hostname === 'cyberjapandata.gsi.go.jp') { e.respondWith(tile(e.request)); return; }
  if (u.hostname === 'fonts.googleapis.com' || u.hostname === 'fonts.gstatic.com') { e.respondWith(cacheFirst(FONTS, e.request)); return; }
  if (u.origin === self.location.origin) { e.respondWith(shell(e.request)); }
});
