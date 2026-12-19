/**
 * Closed lines on a surface mesh where the walking distance has one value (the rounds), and
 * positions along them.
 * @module core/mesh/loops
 */
import { cross, dot, length, sub } from '../vector.js';
import { unionNormal } from './surface.js';

/**
 * @typedef {import('../vector.js').Vec3} Vec3
 * @typedef {import('../shape-geometry.js').Solid} Solid
 * @typedef {import('./surface.js').Mesh} Mesh
 *
 * @typedef {object} Loop
 * @property {Vec3[]} pts in order, walking so that the distance grows on the left
 * @property {number[]} cum arc length at each point; `cum[pts.length]` = `len`
 * @property {number} len
 * @property {Vec3} centre mean of the points
 */

/** Loops shorter than this are noise at the poles (stitch units). */
const MIN_LOOP_LENGTH = 3;
/** Fewest points of a loop. */
const MIN_LOOP_POINTS = 4;

const lerp = (a, b, t) => ({
  x: a.x + t * (b.x - a.x),
  y: a.y + t * (b.y - a.y),
  z: a.z + t * (b.z - a.z),
});

/**
 * The closed lines where the walking distance `d` equals `L`.
 * @param {Mesh} mesh
 * @param {Float64Array} d
 * @param {number} L
 * @param {Solid[]} solids for the outward normal (orientation)
 * @returns {Loop[]}
 */
export function levelLoops(mesh, d, L, solids) {
  const { verts } = mesh;
  const tris = crossing(mesh, d, L);
  const n = verts.length;
  const id = new Map();
  const pts = [];
  const farther = [];
  const adj = [];
  const point = (u, v) => {
    const key = u < v ? u * n + v : v * n + u;
    if (id.has(key)) return id.get(key);
    pts.push(lerp(verts[u], verts[v], (L - d[u]) / (d[v] - d[u])));
    farther.push(d[u] > d[v] ? verts[u] : verts[v]);
    adj.push([]);
    id.set(key, pts.length - 1);
    return pts.length - 1;
  };
  for (const t of tris) {
    const cut = [];
    for (let r = 0; r < 3; r++) {
      const u = t[r];
      const v = t[(r + 1) % 3];
      if (d[u] < L !== d[v] < L) cut.push(point(u, v));
    }
    if (cut.length === 2) {
      adj[cut[0]].push(cut[1]);
      adj[cut[1]].push(cut[0]);
    }
  }
  const seen = new Uint8Array(pts.length);
  const loops = [];
  for (let s = 0; s < pts.length; s++) {
    if (seen[s]) continue;
    const loop = [s];
    seen[s] = 1;
    let prev = -1;
    let cur = s;
    for (;;) {
      const next = adj[cur].find((x) => x !== prev && !seen[x]);
      if (next === undefined) break;
      seen[next] = 1;
      loop.push(next);
      prev = cur;
      cur = next;
    }
    if (loop.length < MIN_LOOP_POINTS) continue;
    const made = orient(
      loop.map((i) => pts[i]),
      loop.map((i) => farther[i]),
      solids,
    );
    if (made.len >= MIN_LOOP_LENGTH) loops.push(made);
  }
  return loops;
}

/** Buckets of field values for {@link crossing}. */
const BUCKETS = 512;
/** Per mesh and field: for each bucket of values, the triangles whose values reach into it. */
const bucketsOf = new WeakMap();

/**
 * The triangles of `mesh` that the level `L` of `d` may cut, in mesh order: the same ones
 * {@link levelLoops} would find going through all of them (rounds are looked for hundreds of times
 * on one field).
 */
function crossing(mesh, d, L) {
  let byField = bucketsOf.get(mesh);
  if (!byField) bucketsOf.set(mesh, (byField = new WeakMap()));
  let cache = byField.get(d);
  if (!cache) {
    let lo = Infinity;
    let hi = -Infinity;
    for (const v of d) {
      if (v < lo) lo = v;
      if (v > hi) hi = v;
    }
    if (!Number.isFinite(hi - lo)) {
      byField.set(d, { lo, hi });
      return mesh.tris;
    }
    const size = (hi - lo) / BUCKETS || 1;
    const at = (v) => Math.min(BUCKETS - 1, Math.max(0, Math.floor((v - lo) / size)));
    const buckets = Array.from({ length: BUCKETS }, () => []);
    mesh.tris.forEach(([a, b, c], k) => {
      const from = at(Math.min(d[a], d[b], d[c]));
      const to = at(Math.max(d[a], d[b], d[c]));
      for (let i = from; i <= to; i++) buckets[i].push(k);
    });
    cache = { lo, hi, at, buckets };
    byField.set(d, cache);
  }
  if (!Number.isFinite(cache.hi - cache.lo)) return mesh.tris;
  // A cut edge has one end below L and the other not: its triangle spans L.
  if (!(L > cache.lo && L <= cache.hi)) return [];
  const out = [];
  for (const k of cache.buckets[cache.at(L)]) {
    const [a, b, c] = mesh.tris[k];
    const below = (d[a] < L) + (d[b] < L) + (d[c] < L);
    if (below > 0 && below < 3) out.push(mesh.tris[k]);
  }
  return out;
}

/** A loop with arc lengths, turned so that forward × outward normal points to growing distance. */
function orient(raw, farther, solids) {
  let sign = 0;
  for (let i = 0; i < raw.length; i++) {
    const p = raw[i];
    const q = raw[(i + 1) % raw.length];
    sign += dot(cross(sub(q, p), unionNormal(solids, p)), sub(farther[i], p));
  }
  return loopThrough(sign < 0 ? [...raw].reverse() : raw);
}

/**
 * The closed line through `pts`, in their order.
 * @param {Vec3[]} pts
 * @returns {Loop}
 */
export function loopThrough(pts) {
  const cum = [0];
  for (let i = 1; i <= pts.length; i++) {
    cum.push(cum[i - 1] + length(sub(pts[i % pts.length], pts[i - 1])));
  }
  const mean = (q) => pts.reduce((s, p) => s + p[q], 0) / pts.length;
  return { pts, cum, len: cum[pts.length], centre: { x: mean('x'), y: mean('y'), z: mean('z') } };
}

/**
 * The point at arc length `s` (taken round the loop).
 * @param {Loop} loop
 * @param {number} s
 * @returns {Vec3}
 */
export function pointAt(loop, s) {
  const x = ((s % loop.len) + loop.len) % loop.len;
  let i = 0;
  while (i < loop.pts.length - 1 && loop.cum[i + 1] < x) i++;
  const t = (x - loop.cum[i]) / (loop.cum[i + 1] - loop.cum[i] || 1);
  return lerp(loop.pts[i], loop.pts[(i + 1) % loop.pts.length], t);
}

/**
 * Arc length of the point of `loop` nearest to `q`, and how far away it is.
 * @param {Loop} loop
 * @param {Vec3} q
 * @returns {{arc: number, d: number}}
 */
export function nearestArc(loop, q) {
  let best = Infinity;
  let arc = 0;
  for (let i = 0; i < loop.pts.length; i++) {
    const a = loop.pts[i];
    const ab = sub(loop.pts[(i + 1) % loop.pts.length], a);
    const l2 = dot(ab, ab) || 1;
    const t = Math.max(0, Math.min(1, dot(sub(q, a), ab) / l2));
    const dd = length(sub(lerp(a, loop.pts[(i + 1) % loop.pts.length], t), q));
    if (dd < best) {
      best = dd;
      arc = loop.cum[i] + t * Math.sqrt(l2);
    }
  }
  return { arc, d: best };
}
