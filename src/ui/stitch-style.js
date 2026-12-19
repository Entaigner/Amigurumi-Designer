/**
 * How each stitch type looks in the 3D views.
 * @module ui/stitch-style
 */

/**
 * @typedef {object} StitchStyle
 * @property {string} color
 * @property {[number, number, number]} size along the round, up, outwards (stitch units)
 * @property {number} lift pushed out of the surface (stitch units)
 */

/** @type {Record<string, StitchStyle>} */
const STYLES = {
  mr: { color: '#7c3aed', size: [0.3, 0.3, 0.3], lift: 0 },
  sc: { color: '#6b7280', size: [0.3, 0.3, 0.3], lift: 0 },
  inc: { color: '#16a34a', size: [0.3, 0.3, 0.3], lift: 0 },
  dec: { color: '#ea580c', size: [0.3, 0.3, 0.3], lift: 0 },
  hdc: { color: '#0891b2', size: [0.28, 0.45, 0.28], lift: 0 },
  dc: { color: '#2563eb', size: [0.26, 0.62, 0.26], lift: 0 },
  tr: { color: '#4f46e5', size: [0.24, 0.85, 0.24], lift: 0 },
  blo: { color: '#ca8a04', size: [0.38, 0.18, 0.3], lift: 0 },
  flo: { color: '#92400e', size: [0.38, 0.18, 0.3], lift: 0 },
  bobble: { color: '#db2777', size: [0.55, 0.55, 0.5], lift: 0.3 },
  popcorn: { color: '#be123c', size: [0.62, 0.62, 0.55], lift: 0.35 },
  puff: { color: '#c026d3', size: [0.5, 0.55, 0.4], lift: 0.2 },
};

/**
 * @param {string} type
 * @returns {StitchStyle} the sc style for unknown types
 */
export function stitchStyle(type) {
  return STYLES[type] || STYLES.sc;
}
