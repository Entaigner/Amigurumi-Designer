/**
 * Stitches of a round of a piece of any shape, on the round's line: evenly spaced (all stitches
 * are about one size), each worked into the stitches of the round before it lies over, so
 * increases and decreases go where the shape needs them. Only sc / inc / dec. Shared
 * by smooth rounds (`smooth.js`) and grown rounds (`grow.js`).
 * @module core/mesh/stitching
 */
import { normalize, sub } from '../vector.js';
import { nearestArc, pointAt } from './loops.js';
import { unionNormal } from './surface.js';

/**
 * @typedef {import('../vector.js').Vec3} Vec3
 * @typedef {import('../shape-geometry.js').Solid} Solid
 * @typedef {import('../stitches.js').StitchType} StitchType
 * @typedef {import('./loops.js').Loop} Loop
 *
 * @typedef {object} MeshStitch
 * @property {StitchType} type
 * @property {StitchType} base
 * @property {number} token index into the round's tokens
 * @property {number[]} parents indices into the previous round's stitches ([] in round 1)
 * @property {Vec3} pos on the surface
 * @property {Vec3} normal outward
 * @property {Vec3} tangent along the round, in working direction
 *
 * @typedef {object} MeshRound
 * @property {number} index 1-based
 * @property {number} count
 * @property {StitchType[]} tokens what is done into each stitch of the previous round
 * @property {Vec3[]} ring the round's line, RING_SAMPLES points evenly round from its first stitch
 * @property {Vec3} centre
 * @property {MeshStitch[]} stitches
 * @property {boolean} [closing] smooth rounds: closes the piece by rule, nothing to fill
 * @property {number} [meets] grown rounds: stitches whose step was blocked (the fabric gathers)
 */

/** Closing rounds decrease until at most this many stitches are left. */
export const CLOSE_AT = 6;
/** Fewest new stitches per stitch of the round before (a round can't shrink by half or more). */
const MIN_DENSITY = 0.55;
/** A round's stitches are tried this far (stitches) either way along it, in SHIFT_STEP steps. */
const START_SHIFT = 4;
const SHIFT_STEP = 0.5;
/** Cost of an inc or dec over an sc that reaches as far (squared stitch units): prefers sc. */
const SHAPING_COST = 0.4;
/** Inc and dec are moved from where they would reach further than this (stitch units) … */
const FAR_REACH = 1.1;
/** … at this cost per squared stitch past it: taller stitches can't make those. */
const FAR_COST = 30;
/** Arc distance used for a stitch's direction (stitch units). */
const TANGENT_STEP = 0.1;
/** Points of a round's ring (for drawing). */
const RING_SAMPLES = 48;

/**
 * Round 1: `n` sc in a magic ring, evenly on `loop`.
 * @param {Loop} loop
 * @param {number} n
 * @param {Solid[]} solids
 * @returns {MeshRound}
 */
export function firstRound(loop, n, solids) {
  return makeRound(1, loop, 0, Array(n).fill('mr'), solids, () => []);
}

/**
 * The round after `before` on `loop`: as many stitches as fit along it (at most twice, at least
 * about half as many as before, and at most `most`), each worked into what it lies over.
 * @param {MeshRound} before
 * @param {Loop} loop
 * @param {Solid[]} solids
 * @param {number} width stitch width
 * @param {number} [most]
 * @returns {MeshRound}
 */
export function nextRound(before, loop, solids, width, most = Infinity, bare = false) {
  const np = before.count;
  const want = Math.round(loop.len / width);
  const n = Math.max(Math.ceil(MIN_DENSITY * np), Math.min(2 * np, most, want));
  const { tokens, s0 } = alignRound(
    before.stitches.map((s) => s.pos),
    loop,
    n,
  );
  return makeRound(before.index + 1, loop, s0, tokens, solids, parentWalk(tokens, 0, np), bare);
}

/**
 * A round made `bare` by {@link nextRound} (only where its stitches are and what they are worked
 * into, for trying levels) with everything else: the same as made in full.
 * @param {MeshRound & {bare: {loop: Loop, s0: number, solids: Solid[]}}} round
 * @returns {MeshRound}
 */
export function finishRound(round) {
  const { loop, s0, solids } = round.bare;
  const { bare: _bare, ...rest } = round;
  return {
    ...rest,
    stitches: round.stitches.map((st, j) => {
      const s = s0 + (j * loop.len) / round.count;
      return { ...st, ...dress(loop, s, st.pos, solids) };
    }),
    ring: ringOf(loop, s0),
  };
}

/** A stitch's normal and tangent. */
const dress = (loop, s, pos, solids) => ({
  normal: unionNormal(solids, pos),
  tangent: normalize(sub(pointAt(loop, s + TANGENT_STEP), pointAt(loop, s - TANGENT_STEP))),
});

/** The round's line: RING_SAMPLES points evenly round from its first stitch. */
const ringOf = (loop, s0) =>
  Array.from({ length: RING_SAMPLES }, (_, i) => pointAt(loop, s0 + (i * loop.len) / RING_SAMPLES));

/**
 * Parents of each new stitch, from the tokens worked into the round before starting at `first`.
 * @returns {() => number[][]}
 */
function parentWalk(tokens, first, np) {
  return () => {
    const out = [];
    let p = ((first % np) + np) % np;
    for (const t of tokens) {
      if (t === 'dec') {
        out.push([p, (p + 1) % np]);
        p = (p + 2) % np;
      } else {
        out.push([p]);
        if (t === 'inc') out.push([p]);
        p = (p + 1) % np;
      }
    }
    return out;
  };
}

/** @returns {MeshRound} */
function makeRound(index, loop, s0, tokens, solids, parentsOf, bare = false) {
  const parents = parentsOf();
  const tokenOf = [];
  tokens.forEach((t, ti) => {
    tokenOf.push(ti);
    if (t === 'inc') tokenOf.push(ti);
  });
  const count = tokens[0] === 'mr' ? tokens.length : parents.length;
  const stitches = Array.from({ length: count }, (_, j) => {
    const s = s0 + (j * loop.len) / count;
    const pos = pointAt(loop, s);
    const type = tokens[tokenOf[j] ?? j];
    const st = { type, base: type, token: tokenOf[j] ?? j, parents: parents[j] || [], pos };
    return bare ? st : { ...st, ...dress(loop, s, pos, solids) };
  });
  if (bare)
    return { index, count, tokens, centre: loop.centre, stitches, bare: { loop, s0, solids } };
  return { index, count, tokens, ring: ringOf(loop, s0), centre: loop.centre, stitches };
}

/**
 * A round of `n` evenly spaced stitches on `loop` (all stitches about one size), each worked into
 * the stitch(es) of the round before it lies over. It starts over the start of the round before:
 * there, and slid up to START_SHIFT stitches either way, whichever reaches least far
 * (`alignTokens`).
 * @param {Vec3[]} prev the stitches of the round before, in working order
 * @param {Loop} loop the new round's line
 * @param {number} n its stitches, between half and twice `prev.length`
 * @returns {{tokens: StitchType[], s0: number}} `tokens` consume exactly `prev.length` stitches
 *   and make `n`; `s0`: arc of the first new stitch
 */
export function alignRound(prev, loop, n) {
  const step = loop.len / n;
  const start = nearestArc(loop, prev[0]).arc;
  // From the middle outwards: the best start is usually near the middle, so the others can stop
  // early (they can't beat it). Of equally good starts the leftmost wins, as when tried in order.
  let best = null;
  for (const d of SHIFTS) {
    const s0 = start + d * step;
    const next = Array.from({ length: n }, (_, j) => pointAt(loop, s0 + j * step));
    const left = best !== null && d < best.d;
    const r = alignTokens(prev, next, best ? best.cost : Infinity, left);
    if (!best || r.cost < best.cost || (r.cost === best.cost && left)) best = { ...r, s0, d };
  }
  return { tokens: best.tokens, s0: best.s0 };
}

/**
 * The sc / inc / dec sequence whose stitches reach least far: sum of squared distances to their
 * parents, plus SHAPING_COST per inc or dec. New stitch 0 goes into old stitch 0. Exact (dynamic
 * programming over old × new stitches).
 * @param {Vec3[]} prev
 * @param {Vec3[]} next
 * @param {number} [bound] stop as soon as the cost is sure to be at least this
 * @param {boolean} [tieWins] stop only once it is sure to be more than `bound`
 * @returns {{tokens: StitchType[]|null, cost: number}} tokens null (cost Infinity) when stopped
 */
function alignTokens(prev, next, bound = Infinity, tieWins = false) {
  const m = prev.length;
  const n = next.length;
  const w = n + 1;
  // Flat arrays and every distance worked out once: this runs for every round tried (thousands
  // of times for a big piece). The sums are the same, in the same order, as cell by cell. The
  // tables are kept between calls (see `tables`): making new ones each time was a third of this.
  const cells = m * n;
  if (tables.cells < cells) {
    tables.cells = cells;
    tables.toPrev = new Float64Array(cells);
    tables.farPrev = new Float64Array(cells);
    tables.toMid = new Float64Array(cells);
  }
  const { toPrev, farPrev, toMid } = tables;
  const size = (m + 1) * w;
  if (tables.size < size) {
    tables.size = size;
    tables.cost = new Float64Array(size);
    tables.via = new Uint8Array(size);
  }
  // `via`: the token that led to each cell (1 sc, 2 inc, 3 dec), written wherever a cost is.
  const { cost, via } = tables;
  cost.fill(Infinity, 0, size);
  cost[0] = 0;
  const relax = (from, to, c, t) => {
    if (cost[from] + c >= cost[to]) return;
    cost[to] = cost[from] + c;
    via[to] = t;
  };
  // The distances are worked out a row at a time, just before the walk needs them (this row and
  // the next), so a start that stops early skips the rest.
  let filled = 0;
  for (let i = 0; i < m; i++) {
    for (const need = Math.min(i + 1, m - 1); filled <= need; filled++)
      fillRow(prev, next, filled, toPrev, farPrev, toMid);
    for (let j = 0; j < n; j++) {
      const at = i * w + j;
      if (cost[at] === Infinity) continue;
      const k = i * n + j;
      const here = toPrev[k];
      relax(at, at + w + 1, here, 1);
      if (j + 1 < n) {
        const on = toPrev[k + 1];
        relax(at, at + w + 2, here + on + SHAPING_COST + farPrev[k] + farPrev[k + 1], 2);
      }
      if (i + 1 < m) {
        const other = farPrev[k + n];
        relax(at, at + 2 * w + 1, toMid[k] + SHAPING_COST + farPrev[k] + other, 3);
      }
    }
    // Every way on from here passes row i + 1 or (by a dec) row i + 2, whose costs are known or,
    // in row i + 2, can only still drop through row i + 1; costs only grow along a way.
    if (bound < Infinity) {
      const low = lowestFrom(cost, (i + 1) * w, Math.min(m, i + 2) * w + n);
      if (low > bound || (low === bound && !tieWins)) return STOPPED;
    }
  }
  const tokens = [];
  for (let i = m, j = n; i > 0;) {
    const t = via[i * w + j];
    tokens.push(t === 3 ? 'dec' : t === 2 ? 'inc' : 'sc');
    i -= t === 3 ? 2 : 1;
    j -= t === 2 ? 2 : 1;
  }
  return { tokens: tokens.reverse(), cost: cost[m * w + n] };
}

/**
 * Row `i` of alignTokens' distance tables: from old stitch `i` to every new stitch, squared, its
 * extra cost when it reaches far, and from the midpoint of old stitches `i` and `i + 1`. Whether
 * there is a next old stitch (and their midpoint) is settled once per row, not per cell.
 * @param {Vec3[]} prev
 * @param {Vec3[]} next
 * @param {number} i
 * @param {Float64Array} toPrev
 * @param {Float64Array} farPrev
 * @param {Float64Array} toMid
 */
function fillRow(prev, next, i, toPrev, farPrev, toMid) {
  const n = next.length;
  const row = i * n;
  const p = prev[i];
  const q = prev[i + 1];
  if (q) {
    const mx = (p.x + q.x) * 0.5;
    const my = (p.y + q.y) * 0.5;
    const mz = (p.z + q.z) * 0.5;
    for (let j = 0; j < n; j++) {
      const v = next[j];
      const dx = v.x - p.x;
      const dy = v.y - p.y;
      const dz = v.z - p.z;
      const d = dx * dx + dy * dy + dz * dz;
      toPrev[row + j] = d;
      farPrev[row + j] = far(d);
      const ex = v.x - mx;
      const ey = v.y - my;
      const ez = v.z - mz;
      toMid[row + j] = ex * ex + ey * ey + ez * ez;
    }
  } else {
    for (let j = 0; j < n; j++) {
      const v = next[j];
      const dx = v.x - p.x;
      const dy = v.y - p.y;
      const dz = v.z - p.z;
      const d = dx * dx + dy * dy + dz * dz;
      toPrev[row + j] = d;
      farPrev[row + j] = far(d);
    }
  }
}

/** The start shifts alignRound tries (in stitches), from the middle outwards. */
const SHIFTS = Object.freeze(
  Array.from(
    { length: (2 * START_SHIFT) / SHIFT_STEP + 1 },
    (_, i) => -START_SHIFT + i * SHIFT_STEP,
  ).sort((a, b) => Math.abs(a) - Math.abs(b) || a - b),
);

/** What alignTokens gives when it stops early. */
const STOPPED = Object.freeze({ tokens: null, cost: Infinity });

/**
 * The lowest of `a[from…to]` (both included).
 * @param {Float64Array} a
 * @param {number} from
 * @param {number} to
 * @returns {number}
 */
function lowestFrom(a, from, to) {
  let low = Infinity;
  for (let c = from; c <= to; c++) if (a[c] < low) low = a[c];
  return low;
}

/**
 * alignTokens' tables, kept between calls and made bigger only when a call needs more cells. Only
 * the part a call uses is read, and each call writes it before reading it (the costs are reset).
 */
const tables = {
  cells: 0,
  size: 0,
  toPrev: new Float64Array(0),
  farPrev: new Float64Array(0),
  toMid: new Float64Array(0),
  cost: new Float64Array(0),
  via: new Uint8Array(0),
};

/** Extra cost of a stitch reaching this far (squared distance) past FAR_REACH. */
const far = (squared) => FAR_COST * Math.max(0, Math.sqrt(squared) - FAR_REACH) ** 2;
