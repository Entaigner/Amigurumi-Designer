/**
 * The download build's pattern worker: its code is inside the page and started from a Blob URL,
 * which works for a page opened from disk (file://). Used in place of pattern-worker-start.js by
 * tools/vite-plugin-local.js.
 * @module ui/pattern-worker-start-local
 */
import PatternWorker from './pattern-worker.js?worker&inline';

/** @returns {Worker} */
export const startPatternWorker = () => new PatternWorker();
