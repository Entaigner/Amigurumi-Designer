/**
 * One short sentence about what a shape change did to the pattern, shown as a toast at the end
 * of a gesture ("Body + Head: now 31 rounds"). Pure.
 * @module ui/change-summary
 */
import { STRINGS } from './strings.js';

/**
 * @param {import('../core/pattern.js').Result|null} before
 * @param {import('../core/pattern.js').Result} after
 * @returns {string|null} null if no part's round count changed
 */
export function summarizeChange(before, after) {
  if (!before) return null;
  for (const part of after.parts) {
    const old = before.parts.find((p) => p.id === part.id);
    if (!old || old.rounds.length !== part.rounds.length) {
      return STRINGS.toast.roundsNow({ part: part.name, n: part.rounds.length });
    }
  }
  return null;
}
