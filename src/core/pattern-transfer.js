/**
 * A pattern result sent between the page and the pattern worker. A message can't
 * carry functions, and a part's profile has three; they are left out on the way and rebuilt from
 * the samples on arrival, so the result is the same as one made on the page.
 * @module core/pattern-transfer
 */
import { profileFromPoints } from './profile.js';

/**
 * @param {import('./pattern.js').Result} result
 * @returns {import('./pattern.js').Result} a copy whose parts' profiles hold only `pts` and
 *   `length` (the rest is shared with `result`)
 */
export function packResult(result) {
  return {
    ...result,
    parts: result.parts.map((part) =>
      part.profile
        ? { ...part, profile: { pts: part.profile.pts, length: part.profile.length } }
        : part,
    ),
  };
}

/**
 * Undo {@link packResult} on a received result: each profile gets its functions back. Changes
 * `packed` in place.
 * @param {import('./pattern.js').Result} packed
 * @returns {import('./pattern.js').Result} `packed`
 */
export function unpackResult(packed) {
  for (const part of packed.parts) {
    if (part.profile) part.profile = profileFromPoints(part.profile.pts);
  }
  return packed;
}
