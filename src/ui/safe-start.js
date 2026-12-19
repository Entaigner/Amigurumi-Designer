/**
 * Starting safely after an update: what the browser keeps between visits must never stop a new
 * version from starting.
 *
 * - View settings (panel layout, card place) carry a version, `VIEW_STATE_VERSION`. A version
 *   that changes how they are kept bumps it; older settings are then dropped (the panels go back
 *   to where they first were). Designs, My shapes and My looks are never dropped here: designs
 *   have their own versioned file format and migration (core/project, core/migrate).
 * - If the app fails to start, the view settings are put aside (kept under a backup key) and the
 *   page loads once more; if it fails again, a short message says so, with the error.
 * @module ui/safe-start
 */

/** Bump when the kept view settings change shape. */
export const VIEW_STATE_VERSION = 2;
const VERSION_KEY = 'amigurumi-designer/view-version';
/** The view settings: safe to drop, they only say where things are on screen. */
export const VIEW_KEYS = Object.freeze(['amigurumi-designer/dock', 'amigurumi-designer/part-card']);
const RETRY_KEY = 'amigurumi-designer/start-retry';

/** @param {Storage} store */
function dropViewState(store, backup) {
  for (const key of VIEW_KEYS) {
    const value = store.getItem(key);
    if (value !== null && backup) store.setItem(`${key}/backup`, value);
    store.removeItem(key);
  }
}

/**
 * Drops view settings of another version (call before the app starts).
 * @param {Storage} store
 * @returns {boolean} whether they were dropped
 */
export function migrateViewState(store) {
  try {
    if (store.getItem(VERSION_KEY) === String(VIEW_STATE_VERSION)) return false;
    dropViewState(store, false);
    store.setItem(VERSION_KEY, String(VIEW_STATE_VERSION));
    return true;
  } catch {
    return false; // storage blocked: nothing was kept either
  }
}

/**
 * Runs `start`; on a failure puts the view settings aside and loads the page once more.
 * @param {() => void} start
 * @param {{store: Storage, session: Storage, reload: () => void, report: (err: unknown) => void}} env
 */
export function safeStart(start, { store, session, reload, report }) {
  try {
    start();
    session.removeItem(RETRY_KEY);
  } catch (err) {
    let retried = true;
    try {
      retried = session.getItem(RETRY_KEY) === '1';
      if (!retried) {
        session.setItem(RETRY_KEY, '1');
        dropViewState(store, true);
      }
    } catch {
      // storage blocked: report instead of looping
    }
    if (retried) report(err);
    else reload();
    console.error(err);
  }
}
