/**
 * Walking distance over a surface mesh from a start point: one Dijkstra pass in which every newly
 * fixed vertex also updates the third corner of its triangles by unfolding them into the plane
 * (fast marching).
 * @module core/mesh/walk
 */
import { cross, dot, length, sub } from '../vector.js';

/**
 * @typedef {import('../vector.js').Vec3} Vec3
 * @typedef {import('./surface.js').Mesh} Mesh
 */

/** Near the start the surface is almost flat: straight distance is used (stitch units). */
const FLAT_RADIUS = 1.2;

/** A small binary heap of [distance, vertex] pairs. */
class Heap {
  constructor() {
    /** @type {[number, number][]} */
    this.items = [];
  }
  get size() {
    return this.items.length;
  }
  /** @param {[number, number]} x */
  push(x) {
    const h = this.items;
    h.push(x);
    let i = h.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (h[p][0] <= h[i][0]) break;
      [h[p], h[i]] = [h[i], h[p]];
      i = p;
    }
  }
  /** @returns {[number, number]} */
  pop() {
    const h = this.items;
    const top = h[0];
    const last = h.pop();
    if (h.length) {
      h[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        let m = i;
        if (l < h.length && h[l][0] < h[m][0]) m = l;
        if (l + 1 < h.length && h[l + 1][0] < h[m][0]) m = l + 1;
        if (m === i) break;
        [h[m], h[i]] = [h[i], h[m]];
        i = m;
      }
    }
    return top;
  }
}

/**
 * Distance at C reached across the edge AB whose corners have distances `da` and `db`: the
 * triangle is unfolded into the plane and the front is treated as straight.
 * @returns {number} Infinity when the front doesn't pass through the edge
 */
function unfold(A, B, C, da, db) {
  const AB = sub(B, A);
  const AC = sub(C, A);
  const c = length(AB);
  if (c < 1e-12) return Infinity;
  const cx = dot(AC, AB) / c;
  const cy = length(cross(AB, AC)) / c;
  const sx = (da * da - db * db + c * c) / (2 * c);
  const s2 = da * da - sx * sx;
  if (s2 < 0 || cy < 1e-12) return Infinity;
  const sy = -Math.sqrt(s2);
  const x0 = sx + ((cx - sx) * -sy) / (cy - sy);
  return x0 >= 0 && x0 <= c ? Math.hypot(cx - sx, cy - sy) : Infinity;
}

/**
 * @param {Mesh} mesh
 * @param {Vec3} start a point on (or near) the surface
 * @returns {Float64Array} walking distance of every vertex (Infinity where unreachable)
 */
export function walkingDistance(mesh, start) {
  const { verts, tris } = mesh;
  const n = verts.length;
  /** @type {number[][]} triangles of each vertex */
  const around = Array.from({ length: n }, () => []);
  tris.forEach((t, i) => t.forEach((v) => around[v].push(i)));
  const d = new Float64Array(n).fill(Infinity);
  const fixed = new Uint8Array(n);
  const heap = new Heap();
  let nearest = 0;
  for (let i = 0; i < n; i++) {
    const e = length(sub(verts[i], start));
    if (e < length(sub(verts[nearest], start))) nearest = i;
    if (e < FLAT_RADIUS) d[i] = e;
  }
  d[nearest] = Math.min(d[nearest], length(sub(verts[nearest], start)));
  for (let i = 0; i < n; i++) if (d[i] < Infinity) heap.push([d[i], i]);
  const relax = (u, du) => {
    if (du < d[u]) {
      d[u] = du;
      heap.push([du, u]);
    }
  };
  while (heap.size) {
    const [dv, v] = heap.pop();
    if (fixed[v] || dv > d[v]) continue;
    fixed[v] = 1;
    for (const ti of around[v]) {
      const t = tris[ti];
      for (const u of t) if (!fixed[u]) relax(u, dv + length(sub(verts[u], verts[v])));
      const [a, b] = t.filter((x) => x !== v);
      if (fixed[a] && !fixed[b]) relax(b, unfold(verts[v], verts[a], verts[b], dv, d[a]));
      if (fixed[b] && !fixed[a]) relax(a, unfold(verts[v], verts[b], verts[a], dv, d[b]));
    }
  }
  return d;
}
