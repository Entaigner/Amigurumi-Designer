/**
 * Starts the pattern worker from its own file next to the page. The download build
 * (`npm run build:local`) swaps in pattern-worker-start-local.js, since a page opened from disk
 * may not start a worker from a file.
 * @module ui/pattern-worker-start
 */

/** @returns {Worker} */
export const startPatternWorker = () =>
  new Worker(new URL('./pattern-worker.js', import.meta.url), { type: 'module' });
