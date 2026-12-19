/**
 * Grown rounds of a piece of any shape ("Grow like crochet"): every round is worked on
 * the one before, each stitch one stitch height further over the surface, so no stitch can
 * stretch. Where the growing edge meets itself (a side reached first, a part joined from the
 * side), the stitches there take shorter steps and crowd: the fabric gathers (`MeshRound.meets`).
 * @module core/mesh/grow
 */
import { add, cross, dot, length, normalize, scale, sub } from '../vector.js';
import { loopThrough } from './loops.js';
import { CLOSE_AT, firstRound, nextRound } from './stitching.js';
import { unionField, unionNormal } from './surface.js';

/**
 * @typedef {import('../vector.js').Vec3} Vec3
 * @typedef {import('../shape-geometry.js').Solid} Solid
 * @typedef {import('./stitching.js').MeshRound} MeshRound
 */

/** Points of round 1's line. */
const FIRST_SAMPLES = 48;
/** A step is blocked when it comes this close (stitch heights) to a stitch already made. */
const BLOCK = 0.8;
/** Shorter steps tried, in turn, when the full one is blocked (stitch heights). */
const SHORT_STEPS = [0.75, 0.5];
/** Step of a stitch whose shorter steps are blocked too: the fabric gathers there. */
const GATHER_STEP = 0.3;
/** Stitches either side along the round that are never in the way (its neighbours). */
const NEIGHBOURS = 3;
/** Growing stops when the line is shorter than this many stitches and getting shorter. */
const STOP_LENGTH = 8;
/** Growing stops when more than this share of a round can't step on at all (the end is reached). */
const STOP_MEETS = 0.8;
/** Closing rounds decrease by this many stitches ("(sc n, dec) x6"), at most by about half. */
const CLOSE_BY = 6;
/** At most this many rounds (a guard). */
const MAX_ROUNDS = 200;
/** Newton steps that bring a point onto the surface. */
const PROJECT_STEPS = 3;

/**
 * @param {Solid[]} solids the parts of the piece
 * @param {Vec3} start where the magic ring is, on the surface
 * @param {Pick<import('../pattern.js').Options, 'stitchWidth'|'stitchHeight'|'startCount'>} o
 * @returns {MeshRound[]}
 */
export function growRounds(solids, start, o) {
  const w = o.stitchWidth;
  const h = o.stitchHeight;
  const field = unionField(solids);
  const onSurface = (p) => {
    let q = p;
    for (let k = 0; k < PROJECT_STEPS; k++) {
      q = sub(q, scale(unionNormal(solids, q), field(q.x, q.y, q.z)));
    }
    return q;
  };
  let loop = firstLine(solids, start, (o.startCount * w) / (2 * Math.PI), onSurface);
  const rounds = [firstRound(loop, o.startCount, solids)];
  /** @type {Vec3[]} stitches of the rounds before the last */
  const older = [];
  let lastLength = loop.len;
  for (let k = 0; k < MAX_ROUNDS; k++) {
    const before = rounds[rounds.length - 1];
    const line = growLine(
      before.stitches.map((s) => s.pos),
      older,
      solids,
      h,
      onSurface,
    );
    older.push(...before.stitches.map((s) => s.pos));
    const next = loopThrough(line.pts);
    if (next.len < STOP_LENGTH * w && next.len < lastLength - w / 2) break;
    if (line.stuck > STOP_MEETS * before.count) break;
    lastLength = next.len;
    loop = next;
    // Where the edge has met itself, its stitches are decreased together, two into one.
    const most = Math.round(loop.len / w - line.stuck / 2);
    rounds.push({ ...nextRound(before, loop, solids, w, most), meets: line.meets });
  }
  closeEvenly(rounds, solids, o);
  return rounds;
}

/**
 * Close by rule after the last grown round, the usual way: about CLOSE_BY decreases a round, each
 * round drawn in evenly round its middle and one stitch height on (then onto the surface), until
 * few enough are left.
 * @param {MeshRound[]} rounds changed: the closing rounds are added
 * @param {Solid[]} solids
 * @param {Pick<import('../pattern.js').Options, 'stitchWidth'|'stitchHeight'>} o
 */
export function closeEvenly(rounds, solids, o) {
  const w = o.stitchWidth;
  const h = o.stitchHeight;
  const field = unionField(solids);
  const onSurface = (p) => {
    let q = p;
    for (let k = 0; k < PROJECT_STEPS; k++) {
      q = sub(q, scale(unionNormal(solids, q), field(q.x, q.y, q.z)));
    }
    return q;
  };
  let last = rounds[rounds.length - 1];
  while (last.count > CLOSE_AT) {
    const n = last.count;
    const next = Math.max(Math.ceil(n / 2), n - CLOSE_BY);
    const pts = last.stitches.map((s) => s.pos);
    const middle = scale(pts.reduce(add), 1 / n);
    const outward = normalize(last.stitches.map((s) => s.normal).reduce(add));
    const inwards = ((n - next) * w) / (2 * Math.PI);
    const on = scale(outward, Math.sqrt(Math.max(0, h * h - inwards * inwards)));
    const line = pts.map((p) => onSurface(add(add(middle, scale(sub(p, middle), next / n)), on)));
    last = nextRound(last, loopThrough(line), solids, w, next);
    rounds.push(last);
  }
}

/**
 * Round 1's line: a circle of radius `r` round `start` on the surface, in the working direction
 * (the next rounds grow on its left, seen from outside).
 */
function firstLine(solids, start, r, onSurface) {
  const n = unionNormal(solids, start);
  const e1 = normalize(cross(n, Math.abs(n.x) < 0.9 ? { x: 1, y: 0, z: 0 } : { x: 0, y: 1, z: 0 }));
  const e2 = cross(n, e1);
  const pts = Array.from({ length: FIRST_SAMPLES }, (_, i) => {
    const a = (-2 * Math.PI * i) / FIRST_SAMPLES;
    return onSurface(add(start, add(scale(e1, r * Math.cos(a)), scale(e2, r * Math.sin(a)))));
  });
  return loopThrough(pts);
}

/**
 * The line one stitch height on from the stitches `P` of a round (in working order): each moves
 * to its left over the surface, away from the round before; a step that would come too close to
 * a stitch already made (or to the far side of this round) is shortened. The line is then evened
 * out along itself once.
 * @param {Vec3[]} P
 * @param {Vec3[]} older stitches of the rounds before
 * @param {Solid[]} solids
 * @param {number} h stitch height
 * @param {(p: Vec3) => Vec3} onSurface
 * @returns {{pts: Vec3[], meets: number, stuck: number}} `meets`: stitches whose full step was
 *   blocked; `stuck`: those whose shorter steps were blocked too
 */
function growLine(P, older, solids, h, onSurface) {
  const m = P.length;
  const at = (i) => P[(i + m) % m];
  let up = P.map((p, i) => normalize(cross(unionNormal(solids, p), sub(at(i + 1), at(i - 1)))));
  for (let pass = 0; pass < 2; pass++) {
    up = up.map((u, i) => normalize(add(scale(u, 2), add(up[(i + 1) % m], up[(i - 1 + m) % m]))));
  }
  const full = P.map((p, i) => onSurface(add(p, scale(up[i], h))));
  const ring = (i, j) => Math.min(Math.abs(i - j), m - Math.abs(i - j));
  const blocked = (q, i) =>
    older.some((o) => length(sub(q, o)) < BLOCK * h) ||
    full.some((o, j) => ring(i, j) > NEIGHBOURS && length(sub(q, o)) < BLOCK * h);
  let meets = 0;
  let stuck = 0;
  const pts = full.map((q, i) => {
    if (!blocked(q, i)) return q;
    meets++;
    for (const t of SHORT_STEPS) {
      const s = onSurface(add(P[i], scale(up[i], t * h)));
      if (!blocked(s, i)) return s;
    }
    stuck++;
    return onSurface(add(P[i], scale(up[i], GATHER_STEP * h)));
  });
  // Even the line out along itself (not outwards, which would shrink it).
  const even = pts.map((c, i) => {
    const a = pts[(i + 1) % m];
    const b = pts[(i - 1 + m) % m];
    const along = normalize(sub(a, b));
    const off = sub(scale(add(a, b), 0.5), c);
    return onSurface(add(c, scale(along, dot(off, along) / 2)));
  });
  return { pts: even, meets, stuck };
}
