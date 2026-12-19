/**
 * The pattern worker: makes the pattern of a whole design away from the page, so the
 * page keeps running while a big example is worked out. It runs the same `generate` as the page.
 * Message in: {@link Job}; message out: {@link Answer}.
 * @module ui/pattern-worker
 */
import { meshCacheEntries } from '../core/mesh/mesh-rounds.js';
import { generate } from '../core/pattern.js';
import { packResult } from '../core/pattern-transfer.js';

/**
 * @typedef {object} PatternInput what `generate` is made from (`toPatternInput` of a project)
 * @property {import('../core/pattern.js').Ball[]} balls
 * @property {Partial<import('../core/pattern.js').Options>} options
 * @property {import('../core/pattern.js').Edit[]} edits
 * @property {import('../core/colors.js').Colors} [colors]
 * @property {import('../core/pattern-texts.js').PatternTexts} [texts]
 */
/** @typedef {{id: number, input: PatternInput}} Job */
/**
 * @typedef {object} Answer
 * @property {number} id the job's
 * @property {import('../core/pattern.js').Result} result packed ({@link packResult})
 * @property {[string, import('../core/mesh/mesh-rounds.js').MeshResult][]} cache the pieces made, for
 *   the page's own cache
 */

/**
 * @param {Job} job
 * @returns {Answer}
 */
export function answer({ id, input }) {
  const { balls, options, edits, colors, texts } = input;
  const result = generate(balls, options, edits, colors, texts);
  return { id, result: packResult(result), cache: meshCacheEntries() };
}

// In the worker; a test only imports answer().
if (typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope) {
  self.onmessage = (e) => self.postMessage(answer(e.data));
}
