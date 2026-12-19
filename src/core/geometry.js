/**
 * 3D positions of stitches and rounds, for drawing and picking.
 * @module core/geometry
 */
import { TAU, framePoint, radial } from './frame.js';
import { add, cross, normalize, scale, sub } from './vector.js';

/**
 * @typedef {import('./vector.js').Vec3} Vec3
 * @typedef {import('./parts.js').Part} Part
 * @typedef {import('./rounds.js').Round} Round
 *
 * @typedef {Vec3 & {
 *   type: import('./stitches.js').StitchType,
 *   base: import('./stitches.js').StitchType,
 *   yarn: string|null,
 *   round: number,
 *   index: number,
 *   part: string,
 *   normal: Vec3,
 *   tangent: Vec3,
 *   parents: number[],
 * }} StitchPoint
 *   One stitch in 3D. `round` is 1-based, `index` is within its round, `parents` are indices
 *   into the same list; `[-1]` means the magic ring centre ({@link startPoint}).
 */

/** Default number of segments of a round outline. */
const RING_SAMPLES = 48;

/**
 * All stitches of a part in crochet order.
 * @param {Part} part
 * @returns {StitchPoint[]}
 */
export function stitchPoints(part) {
  const out = [];
  const starts = [];
  part.rounds.forEach((rd, k) => {
    const start = out.length;
    starts.push(start);
    rd.stitches.forEach((st, j) => {
      const { p, normal, tangent } = st.pos ? { p: st.pos, ...st } : onAxis(part, rd, st);
      out.push({
        x: p.x,
        y: p.y,
        z: p.z,
        type: st.type,
        base: st.base,
        yarn: st.yarn ?? null,
        round: rd.index,
        index: j,
        part: part.id,
        normal,
        tangent,
        parents:
          k === 0
            ? [-1]
            : st.parents.map((pi, n) => starts[st.parentRounds ? st.parentRounds[n] : k - 1] + pi),
      });
    });
  });
  return out;
}

/** Position, outward normal and working direction of a stitch on a part built along an axis. */
function onAxis(part, rd, st) {
  const dir = radial(part.frame, st.angle);
  return {
    p: add(add(part.frame.origin, scale(part.frame.axis, rd.t)), scale(dir, rd.r)),
    normal: normalize(add(scale(part.frame.axis, rd.nt), scale(dir, rd.nr))),
    tangent: normalize(cross(part.frame.axis, dir)),
  };
}

/**
 * Closed polyline along one round (`samples + 1` points, first = last), optionally scaled away
 * from the round's middle.
 * @param {Part} part
 * @param {Round} round
 * @param {number} [samples]
 * @param {number} [factor] 1 = on the round
 * @returns {Vec3[]}
 */
export function ringPoints(part, round, samples = RING_SAMPLES, factor = 1) {
  const out = [];
  for (let k = 0; k <= samples; k++) {
    if (!round.ring) {
      out.push(framePoint(part.frame, round.t, round.r * factor, (TAU * k) / samples));
      continue;
    }
    // A bent piece's round: its own line, evenly spaced points from its first stitch.
    const n = round.ring.length;
    const x = ((k % samples) / samples) * n;
    const i = Math.floor(x);
    const p = lerp(round.ring[i], round.ring[(i + 1) % n], x - i);
    out.push(add(round.centre, scale(sub(p, round.centre), factor)));
  }
  return out;
}

const lerp = (a, b, t) => add(a, scale(sub(b, a), t));

/**
 * The pole where round 1 starts (magic ring centre).
 * @param {Part} part
 * @returns {Vec3}
 */
export function startPoint(part) {
  if (part.startAt) return part.startAt;
  return add(part.frame.origin, scale(part.frame.axis, part.profile.pts[0].t));
}

/**
 * The pole at the end of the part (where a closed part is pulled shut).
 * @param {Part} part
 * @returns {Vec3}
 */
export function endPoint(part) {
  if (part.endAt) return part.endAt;
  const pts = part.profile.pts;
  return add(part.frame.origin, scale(part.frame.axis, pts[pts.length - 1].t));
}
