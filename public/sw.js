/* Enchanted Night Garden — temporary zero-GPU rescue service worker.
 * Purges old heavy caches immediately and claims open clients. */
const CACHE = 'night-garden-v12';

self.addEventListener('install', function (event) {
    event.waitUntil(
        caches.open(CACHE)
            .then(function (cache) { return cache.addAll(['./', './index.html']).catch(function () {}); })
            .then(function () { return self.skipWaiting(); })
    );
});

self.addEventListener('activate', function (event) {
    event.waitUntil(
        caches.keys()
            .then(function (keys) {
                return Promise.all(keys.map(function (k) {
                    return k === CACHE ? null : caches.delete(k);
                }));
            })
            .then(function () { return self.clients.claim(); })
            .then(function () {
                return self.clients.matchAll({ type: 'window' }).then(function (list) {
                    return Promise.all(list.map(function (client) {
                        return client.navigate ? client.navigate(client.url).catch(function () {}) : null;
                    }));
                });
            })
    );
});

self.addEventListener('fetch', function (event) {
    if (event.request.method !== 'GET') return;
    event.respondWith(
        fetch(event.request).catch(function () {
            return caches.match('./index.html');
        })
    );
});
