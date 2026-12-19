/**
 * "Put on home screen": the browser's own prompt where there is one; on iPhone/iPad Safari a
 * card that shows the two taps, since Safari has no prompt.
 * @module ui/install
 */

/**
 * @returns {{available: () => boolean, isIos: () => boolean, prompt: () => Promise<void>}}
 *   `prompt` on iOS does nothing; the caller shows the help card instead
 */
export function createInstall() {
  let deferred = null;
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferred = e;
  });
  window.addEventListener('appinstalled', () => (deferred = null));

  const standalone = () =>
    window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const isIos = () =>
    /iphone|ipad|ipod/i.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

  return {
    available: () => !standalone() && (deferred !== null || isIos()),
    isIos: () => deferred === null && isIos(),
    async prompt() {
      if (!deferred) return;
      const event = deferred;
      deferred = null;
      await event.prompt();
    },
  };
}
