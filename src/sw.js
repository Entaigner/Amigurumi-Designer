// Service worker template: the build fills in the version and file list
// (tools/vite-plugin-precache.js) and emits it as dist/sw.js. Not bundled.
// After the first visit the whole app works offline.

const CACHE_PREFIX = 'amigurumi-';
const VERSION = __VERSION__;
const PRECACHE = __PRECACHE__;
const CACHE = CACHE_PREFIX + VERSION;
const INDEX = './';

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll([INDEX, ...PRECACHE]))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith(CACHE_PREFIX) && k !== CACHE)
            .map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  if (request.mode === 'navigate') {
    // Network first: one reload after a release always gets the new page, and with it the new
    // code (its files have new names). Offline, or when the network is too slow, the cached page.
    event.respondWith(
      networkFirst(request).catch(() =>
        caches
          .match(request, { ignoreSearch: true })
          .then((hit) => hit || caches.match(INDEX))
          .then((hit) => hit || fetch(request)),
      ),
    );
    return;
  }
  event.respondWith(caches.match(request).then((hit) => hit || fetch(request)));
});

/** How long a page request may wait for the network before the cached page is used (ms). */
const NETWORK_WAIT_MS = 4000;

/**
 * The page from the network (not the HTTP cache), or a rejection when offline or slow. By URL:
 * a navigation request itself cannot be fetched with other options.
 */
function networkFirst(request) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('slow network')), NETWORK_WAIT_MS);
    fetch(request.url, { cache: 'no-store', credentials: 'same-origin' }).then(
      (response) => {
        clearTimeout(timer);
        if (response.ok) resolve(response);
        else reject(new Error(`HTTP ${response.status}`));
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      },
    );
  });
}
