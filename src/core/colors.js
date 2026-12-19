/**
 * Yarn colours: which yarn every stitch is crocheted in. A part has a yarn (or the main yarn),
 * optionally stripes; colour edits paint single stitches or whole rounds on top. Like stitch edits,
 * colour edits are anchored to a spot on a ball's surface, so they survive moving and resizing.
 * @module core/colors
 */
import { stitchPoints } from './geometry.js';
import { radiusOnLine } from './parts.js';
import { nearestSolid, surfacePoint } from './shape-geometry.js';
import { length, normalize, sub } from './vector.js';

/**
 * @typedef {import('./parts.js').Part} Part
 * @typedef {import('./pattern.js').Ball} Ball
 * @typedef {import('./pattern.js').Options} Options
 * @typedef {import('./vector.js').Vec3} Vec3
 *
 * @typedef {{ballId: string, dir: Vec3, yarn: string, whole: boolean}} ColorEdit
 * @typedef {{yarns: Array<{id: string, name: string}>, edits: ColorEdit[]}} Colors
 *   `yarns[0]` is the main yarn
 * @typedef {{edit: number, applied: true, partId: string, round: number, index: number}
 *   | {edit: number, applied: false, reason: string}} ColorReport
 * @typedef {{id: string, letter: string, name: string}} UsedYarn
 */

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

/**
 * @param {number} index position in the design's yarn list
 * @returns {string} "A", "B", …
 */
export const yarnLetter = (index) => LETTERS[index] || '?';

/**
 * The ball a round of `part` belongs to: the widest ball at that height (pieces along an axis),
 * the ball nearest to most of its stitches (bent pieces).
 */
function roundOwner(part, round) {
  if (part.kind !== 'piece') return part.balls[0];
  if (part.shape === 'mesh') {
    const votes = new Map();
    for (const s of round.stitches) {
      const b = nearestSolid(part.balls, s.pos);
      votes.set(b, (votes.get(b) || 0) + 1);
    }
    return [...votes].reduce((a, b) => (b[1] > a[1] ? b : a))[0];
  }
  let best = part.balls[0];
  let bestRadius = -1;
  for (const b of part.balls) {
    const r = radiusOnLine(b, part.frame, round.t);
    if (r > bestRadius) {
      bestRadius = r;
      best = b;
    }
  }
  return best;
}

/**
 * Set `stitch.yarn` on every stitch of `parts` (mutates them).
 * @param {Part[]} parts
 * @param {Ball[]} balls
 * @param {Colors} colors
 * @param {Options} o
 * @param {{edit: {ballId: string, dir: Vec3}, at: {partId: string, round: number, index: number}}[]}
 *   [placed] stitch edits applied: a colour aimed exactly where one of them aims (the same part,
 *   the same direction) colours that stitch, so a bobble eye and its colour are one stitch
 * @returns {ColorReport[]} same length and order as `colors.edits`
 */
export function assignYarns(parts, balls, colors, o, placed = []) {
  const known = new Set(colors.yarns.map((y) => y.id));
  const main = colors.yarns[0].id;
  const yarnOf = (ball) => (known.has(ball.yarn) ? ball.yarn : main);

  for (const part of parts) {
    const counted = new Map();
    for (const rd of part.rounds) {
      const owner = roundOwner(part, rd);
      const k = counted.get(owner.id) || 0;
      counted.set(owner.id, k + 1);
      const st = owner.stripes;
      const striped = st && known.has(st.yarn) && Math.floor(k / st.every) % 2 === 1;
      const yarn = striped ? st.yarn : yarnOf(owner);
      for (const s of rd.stitches) s.yarn = yarn;
    }
  }

  const all = [];
  for (const part of parts) for (const s of stitchPoints(part)) all.push({ s, part });
  return colors.edits.map((e, i) => {
    const ball = balls.find((b) => b.id === e.ballId);
    if (!ball) return { edit: i, applied: false, reason: 'its part was deleted' };
    if (!known.has(e.yarn)) return { edit: i, applied: false, reason: 'its yarn was deleted' };
    const same = placed.find(({ edit }) => edit.ballId === e.ballId && sameDir(edit.dir, e.dir));
    if (same) {
      const part = parts.find((p) => p.id === same.at.partId);
      const rd = part.rounds[same.at.round - 1];
      if (e.whole) for (const s of rd.stitches) s.yarn = e.yarn;
      else rd.stitches[same.at.index].yarn = e.yarn;
      return { edit: i, applied: true, partId: part.id, round: rd.index, index: same.at.index };
    }
    const target = surfacePoint(ball, normalize(e.dir));
    let best = null;
    let bestDistance = o.editReach;
    for (const c of all) {
      const d = length(sub(c.s, target));
      if (d < bestDistance) {
        bestDistance = d;
        best = c;
      }
    }
    if (!best) return { edit: i, applied: false, reason: 'that spot is now inside another part' };
    const rd = best.part.rounds[best.s.round - 1];
    if (e.whole) for (const s of rd.stitches) s.yarn = e.yarn;
    else rd.stitches[best.s.index].yarn = e.yarn;
    return { edit: i, applied: true, partId: best.part.id, round: rd.index, index: best.s.index };
  });
}

/**
 * The yarns the stitches of `parts` use, in the order of the design's yarn list.
 * @param {Part[]} parts
 * @param {Colors} colors
 * @returns {UsedYarn[]}
 */
export function usedYarns(parts, colors) {
  const used = new Set();
  for (const p of parts) for (const rd of p.rounds) for (const s of rd.stitches) used.add(s.yarn);
  return colors.yarns
    .map((y, i) => ({ id: y.id, letter: yarnLetter(i), name: y.name }))
    .filter((y) => used.has(y.id));
}

/** Directions this close (after normalising) aim at the same spot. */
const SAME_DIR = 1e-6;
const sameDir = (a, b) => length(sub(normalize(a), normalize(b))) < SAME_DIR;
