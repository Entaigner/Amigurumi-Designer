/**
 * Ids for new project elements. Unique enough within one project; deliberately not
 * `crypto.randomUUID`, which is missing when the app is served over plain http on a LAN.
 * @module core/ids
 */

/** Random base-36 characters appended to each id. */
const RANDOM_CHARS = 4;
const BASE = 36;
let counter = 0;

/**
 * @param {string} [prefix]
 * @returns {string} e.g. "s-lq3k9x2a-7-f3k1"
 */
export function createId(prefix = 's') {
  counter += 1;
  const random = Math.random()
    .toString(BASE)
    .slice(2, 2 + RANDOM_CHARS)
    .padEnd(RANDOM_CHARS, '0');
  return `${prefix}-${Date.now().toString(BASE)}-${counter.toString(BASE)}-${random}`;
}
