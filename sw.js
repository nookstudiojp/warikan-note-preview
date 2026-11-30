'use strict';

const cachePrefix = 'nook-warikan-shell-';
const cacheName = cachePrefix + 'v1';
const shell = [
  './', 'index.html', 'help.html', 'style.css', 'app.js', 'settlement.js',
  'share.js', 'receipt.js', 'result-image.js', 'tutorial.js', 'qr-encoder.js',
  'backup.js', 'pwa.js', 'manifest.webmanifest', 'app-icon.png',
  'icon-180.png', 'icon-192.png', 'icon-512.png'
];
const shellUrls = new Set(shell.map(path => new URL(path, self.registration.scope).href));

self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName).then(cache =>
    cache.addAll([...shellUrls].map(url => new Request(url, { cache: 'reload' })))));
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith(cachePrefix) && key !== cacheName)
      .map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', event => {
  if (event.data?.type === 'SKIP_WAITING') event.waitUntil(self.skipWaiting());
});

async function refresh(cache, request, key) {
  const response = await fetch(request, { cache: 'no-cache' });
  if (response.ok) await cache.put(key, response.clone()).catch(() => {});
  return response;
}

self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  url.search = '';
  if (request.method !== 'GET' || !shellUrls.has(url.href)) return;

  const cache = caches.open(cacheName);
  const network = () => cache.then(store => refresh(store, request, url.href));
  if (request.mode === 'navigate' || url.pathname.endsWith('.html')) {
    event.respondWith(network().catch(async () => (await cache).match(url.href)));
    return;
  }
  if (['script', 'style'].includes(request.destination) || /\.(js|css)$/.test(url.pathname)) {
    const revalidation = network();
    event.waitUntil(revalidation.catch(() => {}));
    event.respondWith(cache.then(async store => (await store.match(url.href)) ?? revalidation));
  } else {
    event.respondWith(cache.then(async store => (await store.match(url.href)) ?? network()));
  }
});
