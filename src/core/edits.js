/**
 * Stitch edits: "the stitch at this spot of this ball's surface is a <type>". Anchored to the
 * ball (not to round/stitch numbers) so edits survive moving, resizing and merging shapes.
 * Only count-neutral changes of a plain sc are allowed.
 * @module core/edits
 */
import { STITCHES, isEditable } from './stitches.js';
import { stitchPoints } from './geometry.js';
import { centreOf, nearestSolid, surfacePoint } from './shape-geometry.js';
import { length, normalize, sub } from './vector.js';

/**
 * @typedef {import('./vector.js').Vec3} Vec3
 * @typedef {import('./parts.js').Part} Part
 * @typedef {import('./geometry.js').StitchPoint} StitchPoint
 * @typedef {import('./pattern.js').Ball} Ball
 * @typedef {import('./pattern.js').Edit} Edit
 * @typedef {import('./pattern.js').Options} Options
 *
 * @typedef {{edit: number, applied: true, partId: string, round: number, index: number}
 *   | {edit: number, applied: false, reason: string}} EditReport
 *   `edit` is the index into the edits passed to `generate`.
 */

/**
 * Where on which ball a stitch sits → anchor for an edit of that stitch.
 * @param {Part} part
 * @param {StitchPoint} stitch
 * @returns {{ballId: string, dir: Vec3}}
 */
export function anchorFor(part, stitch) {
  const best = nearestSolid(part.balls, stitch);
  return { ballId: best.id, dir: normalize(sub(stitch, centreOf(best))) };
}

/**
 * Apply edits to the generated parts (mutates their stitches and tokens).
 * Each edit goes to the nearest plain sc within `o.editReach`; an inc/dec right at the spot
 * just nudges it one stitch over.
 * @param {Part[]} parts
 * @param {Ball[]} balls
 * @param {Edit[]} edits
 * @param {Options} o
 * @returns {EditReport[]} same length and order as `edits`
 */
export function applyEdits(parts, balls, edits, o) {
  const report = [];
  if (!edits || !edits.length) return report;
  const all = [];
  for (const part of parts) for (const s of stitchPoints(part)) all.push({ s, part });
  edits.forEach((e, i) => {
    const ball = balls.find((b) => b.id === e.ballId);
    if (!ball) {
      report.push({ edit: i, applied: false, reason: 'its part was deleted' });
      return;
    }
    if (!isEditable(e.type)) {
      report.push({ edit: i, applied: false, reason: 'unknown stitch' });
      return;
    }
    const target = surfacePoint(ball, normalize(e.dir));
    let best = null;
    let bestDistance = o.editReach;
    let nearest = null;
    let nearestDistance = o.editReach;
    for (const c of all) {
      const d = length(sub(c.s, target));
      if (d < nearestDistance) {
        nearestDistance = d;
        nearest = c;
      }
      if (c.s.base === 'sc' && d < bestDistance) {
        bestDistance = d;
        best = c;
      }
    }
    if (!best) {
      const reason = nearest
        ? `that spot is now a ${STITCHES[nearest.s.base].label}`
        : 'that spot is now inside another part';
      report.push({ edit: i, applied: false, reason });
      return;
    }
    const rd = best.part.rounds[best.s.round - 1];
    const st = rd.stitches[best.s.index];
    st.type = e.type;
    rd.tokens[st.token] = e.type;
    report.push({
      edit: i,
      applied: true,
      partId: best.part.id,
      round: rd.index,
      index: best.s.index,
    });
  });
  return report;
}
