/**
 * Symmetric stitch changes: a stitch tapped on one side also changes its mirror stitch, on the
 * same piece (e.g. a cheek of the head) or on the partner of a left/right pair.
 * @module core/symmetry
 */
import { partnerOf } from './pairs.js';

/**
 * @typedef {import('./project.js').Project} Project
 * @typedef {import('./pattern.js').Result} Result
 * @typedef {import('./geometry.js').StitchPoint} StitchPoint
 * @typedef {import('./project-ops.js').StitchRef} StitchRef
 */

/** A mirror stitch must lie this close to the mirrored position (stitch units). */
export const MIRROR_REACH = 0.75;

/**
 * The targets plus their mirror stitches (x → -x), without duplicates.
 * @param {Project} project
 * @param {Result} result
 * @param {Map<string, StitchPoint[]>} pointsByPart
 * @param {StitchRef[]} targets
 * @returns {StitchRef[]}
 */
export function mirrorStitchTargets(project, result, pointsByPart, targets) {
  const key = (t) => `${t.partId}|${t.round}|${t.index}`;
  const out = new Map(targets.map((t) => [key(t), t]));
  for (const t of targets) {
    const point = (pointsByPart.get(t.partId) || []).find(
      (p) => p.round === t.round && p.index === t.index,
    );
    const mirrorPart = point && mirrorPartId(project, result, t.partId);
    if (!mirrorPart) continue;
    const mirror = nearest(pointsByPart.get(mirrorPart) || [], {
      x: -point.x,
      y: point.y,
      z: point.z,
    });
    if (mirror) {
      const ref = { partId: mirrorPart, round: mirror.round, index: mirror.index };
      out.set(key(ref), ref);
    }
  }
  return [...out.values()];
}

/** The same piece for pieces on the centre line, the partner's part for a paired appendage. */
function mirrorPartId(project, result, partId) {
  const part = result.parts.find((p) => p.id === partId);
  if (!part) return null;
  if (part.kind === 'piece') return part.id;
  const partner = partnerOf(project, part.balls[0].id);
  return partner && result.parts.some((p) => p.id === partner.id) ? partner.id : null;
}

function nearest(points, target) {
  let best = null;
  let bestDistance = MIRROR_REACH;
  for (const p of points) {
    const d = Math.hypot(p.x - target.x, p.y - target.y, p.z - target.z);
    if (d < bestDistance) {
      bestDistance = d;
      best = p;
    }
  }
  return best;
}
