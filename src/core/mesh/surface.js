/**
 * The joined surface of several solids as a triangle mesh ("surface nets" on a grid).
 * @module core/mesh/surface
 */
import {
  boundingRadius,
  bounds,
  centreOf,
  distanceField,
  distanceGradient,
} from '../shape-geometry.js';
import { normalize } from '../vector.js';

/**
 * @typedef {import('../vector.js').Vec3} Vec3
 * @typedef {import('../shape-geometry.js').Solid} Solid
 * @typedef {{verts: Vec3[], tris: [number, number, number][]}} Mesh
 */

/** Step of the numerical gradient (stitch units). */
const GRADIENT_STEP = 1e-4;
/** Times a vertex is pulled onto the surface along the gradient. */
const PROJECTION_STEPS = 3;
/** Cells kept around the solids so the surface is closed (grid cells). */
const MARGIN_CELLS = 3;
/** The 8 corners of a grid cell (offsets i, j, k) and its 12 edges (pairs of corners). */
const CORNERS = [0, 1, 2, 3, 4, 5, 6, 7].map((c) => [c & 1, (c >> 1) & 1, (c >> 2) & 1]);
const EDGES = [];
for (let a = 0; a < 8; a++) for (const bit of [1, 2, 4]) if (!(a & bit)) EDGES.push([a, a | bit]);

/** Grid points per side of a block that is skipped when it lies clearly away from the surface. */
const BLOCK = 4;

/**
 * Signed distance to the union of `solids` (negative inside).
 * @param {Solid[]} solids
 * @param {Vec3} p
 * @returns {number}
 */
export function unionDistance(solids, p) {
  return unionField(solids)(p.x, p.y, p.z);
}

/**
 * {@link unionDistance} as a function of plain coordinates, the solids worked out once.
 * @param {Solid[]} solids
 * @returns {(x: number, y: number, z: number) => number}
 */
export function unionField(solids) {
  const fields = solids.map(distanceField);
  // The ball around each plain shape: the distance to the shape is at least the distance to its
  // ball, so a shape whose ball is farther than the nearest found so far can't change the minimum
  // (compared squared, no root). Exactly the same result, with fewer shapes worked out.
  const balls = solids.map((s) => {
    if (s.outline) return null;
    const c = centreOf(s);
    return { x: c.x, y: c.y, z: c.z, r: boundingRadius(s) };
  });
  return (x, y, z) => {
    let m = Infinity;
    for (let i = 0; i < fields.length; i++) {
      const b = balls[i];
      if (b !== null && m !== Infinity) {
        const reach = m + b.r;
        if (reach > 0) {
          const dx = x - b.x;
          const dy = y - b.y;
          const dz = z - b.z;
          if (dx * dx + dy * dy + dz * dz > reach * reach) continue;
        }
      }
      const v = fields[i](x, y, z);
      if (v < m) m = v;
    }
    return m;
  };
}

/**
 * Outward unit normal of the union at `p` (gradient of {@link unionDistance}).
 * @param {Solid[]} solids
 * @param {Vec3} p
 * @returns {Vec3}
 */
export function unionNormal(solids, p) {
  let g = normalsOf.get(solids);
  if (!g) {
    g = {
      union: unionField(solids),
      fields: solids.map(distanceField),
      gradients: solids.map(distanceGradient),
    };
    normalsOf.set(solids, g);
  }
  // The nearest shape, and how much nearer than the next: away from a seam the union's gradient is
  // that shape's own (exact, from one pass over the shapes instead of six over the union); within
  // a few gradient steps of a seam the numerical one mixes both shapes, so there it is kept.
  let best = -1;
  let nearest = Infinity;
  let next = Infinity;
  for (let i = 0; i < g.fields.length; i++) {
    const v = g.fields[i](p.x, p.y, p.z);
    if (v < nearest) {
      next = nearest;
      nearest = v;
      best = i;
    } else if (v < next) next = v;
  }
  if (next - nearest > SEAM * GRADIENT_STEP) {
    const n = g.gradients[best](p.x, p.y, p.z);
    if (n) return n;
  }
  return fieldNormal(g.union, p);
}
/** Per list of solids: normals are asked for thousands of times per piece. */
const normalsOf = new WeakMap();
/** Gradient steps from a seam between two shapes within which the numerical normal is used. */
const SEAM = 4;

/** Unit gradient of `f` at `p` (central differences). */
function fieldNormal(f, p) {
  const e = GRADIENT_STEP;
  return normalize({
    x: f(p.x + e, p.y, p.z) - f(p.x - e, p.y, p.z),
    y: f(p.x, p.y + e, p.z) - f(p.x, p.y - e, p.z),
    z: f(p.x, p.y, p.z + e) - f(p.x, p.y, p.z - e),
  });
}

/**
 * The surface of the union of `solids` as triangles, vertices projected onto the surface.
 * @param {Solid[]} solids
 * @param {number} h grid spacing (stitch units)
 * @returns {Mesh}
 */
export function surfaceMesh(solids, h) {
  const lo = { x: Infinity, y: Infinity, z: Infinity };
  const hi = { x: -Infinity, y: -Infinity, z: -Infinity };
  for (const s of solids) {
    const b = bounds(s);
    for (const q of ['x', 'y', 'z']) {
      lo[q] = Math.min(lo[q], b.min[q] - MARGIN_CELLS * h);
      hi[q] = Math.max(hi[q], b.max[q] + MARGIN_CELLS * h);
    }
  }
  const nx = Math.ceil((hi.x - lo.x) / h) + 1;
  const ny = Math.ceil((hi.y - lo.y) / h) + 1;
  const nz = Math.ceil((hi.z - lo.z) / h) + 1;
  const at = (i, j, k) => i + nx * (j + ny * k);
  const f = unionField(solids);
  const val = new Float64Array(nx * ny * nz);
  // A block whose middle is farther from the surface than its half diagonal plus one cell diagonal
  // has one sign throughout (the distance changes no faster than the point moves), and none of its
  // points is a corner of a cell the surface crosses: they all get the middle's value.
  const reach = (((BLOCK - 1) / 2) * h + h) * Math.sqrt(3);
  for (let k0 = 0; k0 < nz; k0 += BLOCK)
    for (let j0 = 0; j0 < ny; j0 += BLOCK)
      for (let i0 = 0; i0 < nx; i0 += BLOCK) {
        const [i1, j1, k1] = [
          Math.min(i0 + BLOCK, nx),
          Math.min(j0 + BLOCK, ny),
          Math.min(k0 + BLOCK, nz),
        ];
        const middle = f(
          lo.x + ((i0 + i1 - 1) / 2) * h,
          lo.y + ((j0 + j1 - 1) / 2) * h,
          lo.z + ((k0 + k1 - 1) / 2) * h,
        );
        const far = Math.abs(middle) > reach;
        for (let k = k0; k < k1; k++)
          for (let j = j0; j < j1; j++)
            for (let i = i0; i < i1; i++)
              val[at(i, j, k)] = far ? middle : f(lo.x + i * h, lo.y + j * h, lo.z + k * h);
      }

  // One vertex per cell the surface passes through: the mean of its edge crossings.
  const cell = (i, j, k) => i + (nx - 1) * (j + (ny - 1) * k);
  const vid = new Int32Array((nx - 1) * (ny - 1) * (nz - 1)).fill(-1);
  const verts = [];
  const v = new Float64Array(8);
  for (let k = 0; k < nz - 1; k++)
    for (let j = 0; j < ny - 1; j++)
      for (let i = 0; i < nx - 1; i++) {
        const first = at(i, j, k);
        let inside = 0;
        for (let c = 0; c < 8; c++) {
          v[c] = val[first + CORNERS[c][0] + nx * (CORNERS[c][1] + ny * CORNERS[c][2])];
          if (v[c] < 0) inside++;
        }
        if (inside === 0 || inside === 8) continue;
        let sx = 0;
        let sy = 0;
        let sz = 0;
        let m = 0;
        for (const [a, b] of EDGES) {
          if (v[a] < 0 === v[b] < 0) continue;
          const t = v[a] / (v[a] - v[b]);
          const pa = CORNERS[a];
          const pb = CORNERS[b];
          sx += pa[0] + t * (pb[0] - pa[0]);
          sy += pa[1] + t * (pb[1] - pa[1]);
          sz += pa[2] + t * (pb[2] - pa[2]);
          m++;
        }
        let p = {
          x: lo.x + (i + sx / m) * h,
          y: lo.y + (j + sy / m) * h,
          z: lo.z + (k + sz / m) * h,
        };
        for (let it = 0; it < PROJECTION_STEPS; it++) {
          const away = f(p.x, p.y, p.z);
          const g = fieldNormal(f, p);
          p = { x: p.x - away * g.x, y: p.y - away * g.y, z: p.z - away * g.z };
        }
        vid[cell(i, j, k)] = verts.length;
        verts.push(p);
      }

  // Two triangles across every grid edge the surface crosses.
  const tris = [];
  const quad = (c) => {
    if (c.some((x) => x < 0)) return;
    tris.push([c[0], c[1], c[2]], [c[0], c[2], c[3]]);
  };
  const ids = (cells) => cells.map((c) => vid[c]);
  for (let k = 1; k < nz - 1; k++)
    for (let j = 1; j < ny - 1; j++)
      for (let i = 1; i < nx - 1; i++) {
        const a = val[at(i, j, k)] < 0;
        if (a !== val[at(i + 1, j, k)] < 0)
          quad(ids([cell(i, j - 1, k - 1), cell(i, j, k - 1), cell(i, j, k), cell(i, j - 1, k)]));
        if (a !== val[at(i, j + 1, k)] < 0)
          quad(ids([cell(i - 1, j, k - 1), cell(i, j, k - 1), cell(i, j, k), cell(i - 1, j, k)]));
        if (a !== val[at(i, j, k + 1)] < 0)
          quad(ids([cell(i - 1, j - 1, k), cell(i, j - 1, k), cell(i, j, k), cell(i - 1, j, k)]));
      }
  return { verts, tris };
}
