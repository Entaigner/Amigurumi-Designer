/**
 * Which stitches a brush or the eraser touches at one spot: one stitch, a small patch around it,
 * or its whole round. Pure (no DOM), so it is unit-tested.
 * @module ui/brush
 */

/**
 * @typedef {import('../core/geometry.js').StitchPoint} StitchPoint
 * @typedef {{partId: string, round: number, index: number}} StitchRef
 * @typedef {'stitch'|'patch'|'round'} BrushSize
 */

/** Brush sizes in the order the options bar shows them. */
export const BRUSH_SIZES = Object.freeze(['stitch', 'patch', 'round']);

/** A small patch reaches this far around the touched stitch (stitch units). */
export const PATCH_REACH = 1.5;

/**
 * @param {StitchRef} ref
 * @returns {string} key for de-duplicating the stitches of one stroke
 */
export const refKey = (ref) => `${ref.partId}/${ref.round}/${ref.index}`;

/**
 * @param {Map<string, StitchPoint[]>} points stitches by part id
 * @param {StitchRef} hit the stitch under the finger
 * @param {BrushSize} size
 * @returns {StitchRef[]} the touched stitches, all of the hit's part; [] if the hit is unknown
 */
export function brushTargets(points, hit, size) {
  const pts = points.get(hit.partId);
  const centre = pts && pts.find((p) => p.round === hit.round && p.index === hit.index);
  if (!centre) return [];
  const ref = (p) => ({ partId: hit.partId, round: p.round, index: p.index });
  if (size === 'round') return pts.filter((p) => p.round === hit.round).map(ref);
  if (size === 'patch') {
    const near = (p) => Math.hypot(p.x - centre.x, p.y - centre.y, p.z - centre.z) <= PATCH_REACH;
    return pts.filter(near).map(ref);
  }
  return [ref(centre)];
}
