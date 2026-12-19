/**
 * Rounds from a smooth field: a harmonic function over the surface, 0 at the start and
 * 1 at the end. It has no other highs or lows, so on a closed surface its lines don't split, and on
 * straight parts they lie level. Each next round is the first line on which the tightest stitch
 * has room; what the rest of the round then has too much is filled by the corner's way
 * (`core/even-piece.js`). The idea of full rounds first, the gap filled after, is from Knit
 * Sketching (Kaspar et al. 2021, section 6).
 * @module core/mesh/smooth
 */
import { cross, dot, length, sub, add, scale } from '../vector.js';
import { closeEvenly } from './grow.js';
import { levelLoops } from './loops.js';
import { finishRound, firstRound, nextRound } from './stitching.js';

/**
 * @typedef {import('../vector.js').Vec3} Vec3
 * @typedef {import('./surface.js').Mesh} Mesh
 * @typedef {import('../shape-geometry.js').Solid} Solid
 * @typedef {import('./stitching.js').MeshRound} MeshRound
 */

/** Around the start and the end the field is held at 0 and 1, this far (stitch units). */
const POLE_RADIUS = 1;
/** Smallest weight of an edge: keeps the sums positive on the mesh's thin triangles. */
const MIN_WEIGHT = 0.02;
/** Conjugate gradient: at most this many steps, until the error has shrunk this much. */
const MAX_STEPS = 4000;
const TOLERANCE = 1e-10;
/** The tightest stitch of a round is this far from what it is worked into (stitch heights). */
const ROOM = 0.9;
/** First step along the field when looking for the next round; each next is this much longer. */
const FIRST_STEP = 0.002;
const STEP_GROWTH = 1.5;
/** Halvings of the step that overshot. */
const REFINE = 7;
/** Last value of the field that is looked at: past it lies the end's cap. */
const TOP = 0.9995;
/** Rounds shorter than this many stitches are left to the closing rounds. */
const SHORTEST = 5.5;
/** Halvings when looking for the first round. */
const FIRST_REFINE = 24;
/** A guard. */
const MAX_ROUNDS = 300;
/** Another line at a round's level this long (stitches) is a branch these rounds would leave out. */
const BRANCH_LENGTH = 4;

/**
 * The harmonic field on `mesh` (cotangent weights, conjugate gradients).
 * @param {Mesh} mesh
 * @param {Vec3} start
 * @param {Vec3} end
 * @returns {Float64Array} per vertex, 0 at the start … 1 at the end
 */
export function smoothField(mesh, start, end) {
  const { verts, tris } = mesh;
  const n = verts.length;
  const weights = new Map();
  const put = (a, b, c) => {
    const key = a < b ? a * n + b : b * n + a;
    weights.set(key, (weights.get(key) || 0) + Math.max(MIN_WEIGHT, c));
  };
  const cot = (o, p, q) => {
    const u = sub(verts[p], verts[o]);
    const v = sub(verts[q], verts[o]);
    return dot(u, v) / Math.max(1e-9, length(cross(u, v))) / 2;
  };
  for (const [a, b, c] of tris) {
    put(b, c, cot(a, b, c));
    put(a, c, cot(b, a, c));
    put(a, b, cot(c, a, b));
  }
  /** @type {[number, number][][]} */
  const around = Array.from({ length: n }, () => []);
  for (const [key, w] of weights) {
    const a = Math.floor(key / n);
    around[a].push([key - a * n, w]);
    around[key - a * n].push([a, w]);
  }
  const held = new Int8Array(n);
  verts.forEach((p, i) => {
    if (length(sub(p, start)) < POLE_RADIUS) held[i] = 1;
    else if (length(sub(p, end)) < POLE_RADIUS) held[i] = 2;
  });
  const diag = around.map((l) => l.reduce((s, [, w]) => s + w, 0));
  // The same neighbours in flat arrays, in the same order (the solver below runs hundreds of steps).
  const first = new Int32Array(n + 1);
  for (let i = 0; i < n; i++) first[i + 1] = first[i] + around[i].length;
  const nbr = new Int32Array(first[n]);
  const wt = new Float64Array(first[n]);
  for (let i = 0; i < n; i++) {
    around[i].forEach(([j, w], k) => {
      nbr[first[i] + k] = j;
      wt[first[i] + k] = w;
    });
  }
  const times = (x) => {
    const y = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      if (held[i]) continue;
      let s = diag[i] * x[i];
      for (let k = first[i]; k < first[i + 1]; k++) if (!held[nbr[k]]) s -= wt[k] * x[nbr[k]];
      y[i] = s;
    }
    return y;
  };
  const x = new Float64Array(n).fill(0.5);
  const right = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    if (!held[i]) for (const [j, w] of around[i]) if (held[j] === 2) right[i] += w;
  }
  const r = times(x).map((v, i) => right[i] - v);
  const z = r.map((v, i) => (held[i] ? 0 : v / diag[i]));
  const p = Float64Array.from(z);
  const inner = (a, b) => {
    let s = 0;
    for (let i = 0; i < a.length; i++) s += a[i] * b[i];
    return s;
  };
  let rz = inner(r, z);
  const limit = TOLERANCE * rz;
  for (let step = 0; step < MAX_STEPS && rz > limit; step++) {
    const q = times(p);
    const a = rz / inner(p, q);
    for (let i = 0; i < n; i++) {
      if (held[i]) continue;
      x[i] += a * p[i];
      r[i] -= a * q[i];
      z[i] = r[i] / diag[i];
    }
    const next = inner(r, z);
    const b = next / rz;
    rz = next;
    for (let i = 0; i < n; i++) p[i] = z[i] + b * p[i];
  }
  return x.map((v, i) => (held[i] === 1 ? 0 : held[i] === 2 ? 1 : v));
}

/** Where a stitch's parents are, in the round before. */
export const parentsMiddle = (before, st) =>
  scale(st.parents.map((i) => before.stitches[i].pos).reduce(add), 1 / st.parents.length);

/**
 * @param {Mesh} mesh
 * @param {Float64Array} field from {@link smoothField}
 * @param {Solid[]} solids
 * @param {Pick<import('../pattern.js').Options, 'stitchWidth'|'stitchHeight'|'startCount'>} o
 * @returns {MeshRound[]} [] when the field gives no first round, or the piece forks
 */
export function smoothRounds(mesh, field, solids, o) {
  const loopAt = (level) => {
    const all = levelLoops(mesh, field, level, solids);
    return all.length ? all.reduce((a, b) => (a.len >= b.len ? a : b)) : null;
  };
  const forksAt = (level) =>
    levelLoops(mesh, field, level, solids).filter((l) => l.len >= BRANCH_LENGTH * o.stitchWidth)
      .length > 1;
  let [lo, hi] = [0, 1 / 2];
  for (let i = 0; i < FIRST_REFINE; i++) {
    const m = (lo + hi) / 2;
    const l = loopAt(m);
    if (l && l.len >= o.startCount * o.stitchWidth) hi = m;
    else lo = m;
  }
  const firstLoop = loopAt(hi);
  if (!firstLoop) return [];
  const rounds = [firstRound(firstLoop, o.startCount, solids)];
  let level = hi;
  for (let k = 0; k < MAX_ROUNDS; k++) {
    const before = rounds[rounds.length - 1];
    const tryAt = (l) => {
      const loop = loopAt(l);
      if (!loop) return null;
      // Bare: only the round that is kept gets its normals and tangents (below).
      const round = nextRound(before, loop, solids, o.stitchWidth, Infinity, true);
      let room = Infinity;
      for (const st of round.stitches) {
        room = Math.min(room, length(sub(st.pos, parentsMiddle(before, st))));
      }
      return { round, room, len: loop.len };
    };
    let [a, b] = [level, level];
    let found = null;
    for (let step = FIRST_STEP; b < TOP; step *= STEP_GROWTH) {
      b = Math.min(TOP, b + step);
      const got = tryAt(b);
      if (!got) break;
      if (got.room >= ROOM * o.stitchHeight) {
        found = got;
        break;
      }
      a = b;
    }
    if (!found) break;
    for (let i = 0; i < REFINE; i++) {
      const m = (a + b) / 2;
      const got = tryAt(m);
      if (got && got.room >= ROOM * o.stitchHeight) {
        found = got;
        b = m;
      } else a = m;
    }
    if (found.len < SHORTEST * o.stitchWidth) break;
    if (forksAt(b)) return [];
    rounds.push(finishRound(found.round));
    level = b;
  }
  const open = rounds.length;
  closeEvenly(rounds, solids, o);
  for (const rd of rounds.slice(open)) rd.closing = true;
  return rounds;
}
