/* Lets Groceries open with no signal.

   Network first: every open asks the network for the current files, so an
   update shows on the next open. The saved copy is used only when the network
   fails or takes longer than SLOW.

   Other apps share this address, so this file opens only its own cache, by
   name, and answers only for its own files. It never lists or deletes caches. */
'use strict';

var CACHE = 'grocery-list';
var SLOW = 3000; // milliseconds
var FILES = ['./', 'manifest.json', 'icon.png'].map(function (f) {
  return new URL(f, self.location.href).href;
});

/* The whole file has to arrive before it counts, so a connection that stalls
   halfway is treated as slow. 'no-cache' makes the browser check with the
   server instead of trusting the copy it may hold for ten minutes. */
function fromNetwork(url) {
  return fetch(url, { cache: 'no-cache' }).then(function (res) {
    if (!res.ok) throw new Error('HTTP ' + res.status);
    return res.arrayBuffer().then(function (body) {
      return new Response(body, { headers: { 'Content-Type': res.headers.get('Content-Type') } });
    });
  });
}

function keep(url, res) {
  return caches.open(CACHE).then(function (c) { return c.put(url, res); });
}

function fromCache(url) {
  return caches.open(CACHE).then(function (c) { return c.match(url); });
}

self.addEventListener('install', function (event) {
  self.skipWaiting();
  event.waitUntil(Promise.all(FILES.map(function (url) {
    return fromNetwork(url).then(function (res) { return keep(url, res); });
  })));
});

self.addEventListener('fetch', function (event) {
  if (event.request.method !== 'GET') return;
  var u = new URL(event.request.url);
  var url = u.origin + u.pathname.replace(/\/index\.html$/, '/');
  if (FILES.indexOf(url) < 0) return;

  var fresh = fromNetwork(url);
  event.waitUntil(fresh.then(function (res) { return keep(url, res.clone()); }).catch(function () {}));

  var slow = new Promise(function (resolve) { setTimeout(resolve, SLOW); });
  event.respondWith(
    Promise.race([fresh, slow]).catch(function () {}).then(function (res) {
      return res || fromCache(url).catch(function () {}).then(function (saved) { return saved || fresh; });
    })
  );
});
