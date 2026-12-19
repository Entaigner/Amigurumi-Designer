/**
 * Stitch catalogue (US crochet terms).
 * @module core/stitches
 */

/**
 * @typedef {'sc'|'hdc'|'dc'|'blo'|'flo'|'bobble'|'popcorn'|'puff'} EditableType
 * @typedef {'mr'|'inc'|'dec'|'tr'|EditableType} StitchType
 * @typedef {object} StitchInfo
 * @property {string} label written in the pattern, e.g. "BLO sc"
 * @property {string} name explanation for the abbreviations list
 * @property {boolean} [editable] a plain sc may be replaced by it (same stitch count)
 * @property {boolean} [countable] written "3 hdc" instead of "hdc x3"
 * @property {boolean} [bumpy] pops out of the fabric (bobble family)
 */

/** @type {Readonly<Record<StitchType, StitchInfo>>} */
export const STITCHES = Object.freeze({
  mr: { label: 'sc', name: 'single crochet into the magic ring' },
  sc: { label: 'sc', name: 'single crochet', editable: true, countable: true },
  inc: { label: 'inc', name: '2 sc in the same stitch' },
  dec: { label: 'dec', name: 'invisible decrease (sc2tog through front loops)' },
  hdc: { label: 'hdc', name: 'half double crochet', editable: true, countable: true },
  dc: { label: 'dc', name: 'double crochet', editable: true, countable: true },
  tr: { label: 'tr', name: 'treble crochet', countable: true },
  blo: { label: 'BLO sc', name: 'sc in back loop only', editable: true, countable: true },
  flo: { label: 'FLO sc', name: 'sc in front loop only', editable: true, countable: true },
  bobble: {
    label: 'bobble',
    name: '5-dc bobble (5 dc together in one stitch)',
    editable: true,
    bumpy: true,
  },
  popcorn: { label: 'popcorn', name: '5-dc popcorn', editable: true, bumpy: true },
  puff: { label: 'puff', name: 'puff stitch (3 hdc-loops together)', editable: true, bumpy: true },
});

/**
 * Height of a stitch in sc heights, as worked (provisional).
 * @type {Readonly<Record<'sc'|'hdc'|'dc'|'tr', number>>}
 */
export const HEIGHT = Object.freeze({ sc: 1, hdc: 1.5, dc: 2, tr: 3 });

/** Types a plain sc can be changed into, in palette order. @type {readonly EditableType[]} */
export const EDITABLE_TYPES = Object.freeze([
  'sc',
  'hdc',
  'dc',
  'blo',
  'flo',
  'bobble',
  'popcorn',
  'puff',
]);

/** Order of the abbreviations list. */
const ABBREVIATION_ORDER = ['sc', 'inc', 'dec', 'hdc', 'dc', 'tr', ...EDITABLE_TYPES.slice(3)];

/**
 * @param {unknown} type
 * @returns {boolean} true if a plain sc may be changed into `type`
 */
export function isEditable(type) {
  return typeof type === 'string' && Object.hasOwn(STITCHES, type) && !!STITCHES[type].editable;
}

/**
 * Abbreviation lines for the stitch types used in a pattern.
 * @param {string[]} usedTypes
 * @returns {string[]} e.g. "bobble = 5-dc bobble (5 dc together in one stitch)"
 */
export function abbreviations(usedTypes) {
  return ABBREVIATION_ORDER.filter((t) => usedTypes.includes(t)).map(
    (t) => `${STITCHES[t].label} = ${STITCHES[t].name}`,
  );
}
