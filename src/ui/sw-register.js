/**
 * Offline support: registers the service worker in production builds.
 * @module ui/sw-register
 */

/**
 * Register ./sw.js; failures only lose offline use, so they are logged, not shown.
 * When a new version's service worker takes over a page that an older one served, the page
 * reloads once: the old page's code would otherwise keep running against the new files (its
 * cache is gone and its lazily loaded parts no longer exist). The design is autosaved, so the
 * reload keeps it.
 */
export function registerServiceWorker() {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  // On a first visit the first worker takes over the page too: that one is not an update.
  let firstTakeover = !navigator.serviceWorker.controller;
  let reloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (firstTakeover) {
      firstTakeover = false;
      return;
    }
    if (reloaded) return;
    reloaded = true;
    window.location.reload();
  });
  navigator.serviceWorker
    .register('./sw.js')
    .catch((err) => console.warn('Offline mode unavailable:', err));
}
