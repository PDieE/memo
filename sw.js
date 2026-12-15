const scope = new URL(self.registration.scope);
const cachePrefix = 'memo-pwa:' + scope.pathname + ':';
const cacheName = cachePrefix + 'v1';
const home = new URL('./', scope);
const index = new URL('index.html', scope);
const assets = new Set(
  ['manifest.webmanifest', 'memo-192.png', 'memo-512.png'].map(
    (path) => new URL(path, scope).href,
  ),
);

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    await cache.addAll([...assets, home.href].map((url) => new Request(url, {
      cache: 'reload',
    })));
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names
      .filter((name) => name.startsWith(cachePrefix) && name !== cacheName)
      .map((name) => caches.delete(name)));
    await self.clients.claim();
  })());
});

async function loadMemo(request) {
  try {
    const response = await fetch(request, { cache: 'no-cache' });
    if (response.status < 500) {
      if (response.ok && response.headers.get('content-type')?.includes('text/html')) {
        const cache = await caches.open(cacheName).catch(() => null);
        await cache?.put(home.href, response.clone()).catch(() => {});
      }
      return response;
    }
  } catch {
    // The cached page is used when the connection is unavailable.
  }

  const cached = await caches.match(home.href, { cacheName });
  return cached || Response.error();
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (request.mode === 'navigate' && url.origin === scope.origin
      && (url.pathname === home.pathname || url.pathname === index.pathname)) {
    event.respondWith(loadMemo(request));
  } else if (assets.has(url.href)) {
    event.respondWith((async () => {
      const cached = await caches.match(request, { cacheName });
      return cached || fetch(request);
    })());
  }
});
