/**
 * Parts shaped by their outline: a part's outline is drawn from its start (y 0)
 * to its end (y 1) on each side of its middle line (x, as a share of its widest half-width `r`).
 * Its cross-section turns the outline into a round, oval or flat part. This module holds the
 * outline itself: starting outlines, the drawn sides, where the part is (its frame), its surface
 * and the rows or rounds it is worked in. Pure.
 * @module core/outline
 */
import { add, cross, dot, length, normalize, scale } from './vector.js';

/**
 * @typedef {import('./vector.js').Vec3} Vec3
 * @typedef {{y: number, x: number, corner?: true}} OutlinePoint y 0…1 along the part, x 0…1 of `r`
 * @typedef {{right: OutlinePoint[], left?: OutlinePoint[]}} Outline no `left`: the same as the right
 * @typedef {'round'|'oval'|'flat2'|'flat1'} Section
 * @typedef {'rounds'|'rows'} Worked
 * @typedef {'closed'|'open'|'flat'} TopEnd
 * @typedef {{x: number, y: number, z: number, r: number, end?: {dx: number, dy: number, dz: number, r: number},
 *   outline: Outline, section?: Section, worked?: Worked, top?: TopEnd, curve?: number, spin?: number}} OutlineSolid
 * @typedef {{a: Vec3, u: Vec3, side: Vec3, face: Vec3, length: number, r: number}} OutlineFrame
 *   `u` along the part, `side` towards its right side, `face` out of its front
 */

export const SECTIONS = Object.freeze(['round', 'oval', 'flat2', 'flat1']);
export const TOP_ENDS = Object.freeze(['closed', 'open', 'flat']);
/** How each cross-section may be worked; the first is the usual way. */
export const WAYS = Object.freeze({
  round: ['rounds'],
  oval: ['rounds'],
  flat2: ['rounds', 'rows'],
  flat1: ['rows'],
});
/** How deep a round or oval cross-section is, as a share of its width. */
const DEPTH = { round: 1, oval: 0.6 };
/** Half the thickness of a flat part (stitch units): one layer, and two layers at least. */
const FLAT_ONE = 0.25;
const FLAT_TWO = 0.5;
/** A two-layer part is about this share of its half-width thick. */
const FLAT_TWO_SHARE = 0.22;
/** How far a flat part curves back at its edges, per stitch squared (at curve 1). */
const CURVE = 0.05;
/** Points of a side between two of its points. */
const SAMPLES = 12;
/** Most points on one side; outline coordinates are kept within these. */
const OUTLINE_POINTS_MAX = 40;
const X_MAX = 1.5;

const p = (y, x, corner = false) => (corner ? { y, x, corner: true } : { y, x });

/**
 * Starting outlines, in outline units (y 0…1, x 0…1). Ball, Egg, Tube and Cone are the old shapes.
 * @type {Readonly<Record<string, {outline: Outline, section: Section}>>}
 */
export const STARTING_OUTLINES = Object.freeze({
  ball: {
    section: 'round',
    outline: { right: [p(0, 0), p(0.17, 0.72), p(0.5, 1), p(0.83, 0.72), p(1, 0)] },
  },
  egg: {
    section: 'round',
    outline: { right: [p(0, 0), p(0.18, 0.8), p(0.5, 1), p(0.86, 0.68), p(1, 0)] },
  },
  tube: {
    section: 'round',
    outline: { right: [p(0, 0), p(0.08, 1, true), p(0.92, 1, true), p(1, 0)] },
  },
  cone: { section: 'round', outline: { right: [p(0, 0), p(0.08, 1, true), p(1, 0.1)] } },
  teardrop: { section: 'round', outline: { right: [p(0, 0), p(0.23, 1), p(0.46, 0.9), p(1, 0)] } },
  halfCircle: {
    section: 'flat2',
    outline: { right: [p(0, 1, true), p(0.43, 0.9), p(0.79, 0.53), p(1, 0)] },
  },
  leaf: { section: 'flat1', outline: { right: [p(0, 0), p(0.29, 1), p(0.64, 0.74), p(1, 0)] } },
  rectangle: { section: 'flat1', outline: { right: [p(0, 1, true), p(1, 1, true)] } },
  triangle: { section: 'flat1', outline: { right: [p(0, 1, true), p(1, 0.08, true)] } },
  wing: {
    section: 'flat1',
    outline: {
      right: [
        p(0, 0.25, true),
        p(0.18, 0.75),
        p(0.41, 1, true),
        p(0.53, 0.69, true),
        p(0.65, 0.88, true),
        p(0.76, 0.38, true),
        p(0.88, 0.62, true),
        p(1, 0, true),
      ],
      left: [p(0, 0.25, true), p(1, 0, true)],
    },
  },
});

/** The sides of an outline: both, the left being the right when it has none. */
const sidesOf = (outline) => ({ right: outline.right, left: outline.left ?? outline.right });

/**
 * A side as drawn: smooth through its points, sharp at corners.
 * @param {OutlinePoint[]} points
 * @returns {{y: number, x: number}[]}
 */
export function sidePath(points) {
  const out = [points[0]];
  for (let i = 0; i + 1 < points.length; i++) {
    const [a, b] = [points[i], points[i + 1]];
    // A corner, or the end of the side, keeps the curve from bending through it.
    const before = a.corner || i === 0 ? a : points[i - 1];
    const after = b.corner || i + 2 >= points.length ? b : points[i + 2];
    for (let k = 1; k <= SAMPLES; k++) {
      const t = k / SAMPLES;
      out.push({
        y: catmull(before.y, a.y, b.y, after.y, t),
        x: catmull(before.x, a.x, b.x, after.x, t),
      });
    }
  }
  return out;
}

function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return (
    0.5 *
    (2 * p1 +
      (p2 - p0) * t +
      (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
      (3 * p1 - p0 - 3 * p2 + p3) * t3)
  );
}

/**
 * Distance of a side from the middle line at `y` (0 outside the side's height).
 * @param {{y: number, x: number}[]} path from {@link sidePath}
 * @param {number} y
 */
function sideAt(path, y) {
  for (let i = 0; i + 1 < path.length; i++) {
    const [a, b] = [path[i], path[i + 1]];
    if ((y >= a.y && y <= b.y) || (y <= a.y && y >= b.y)) {
      const t = b.y === a.y ? 0 : (y - a.y) / (b.y - a.y);
      return Math.max(0, a.x + (b.x - a.x) * t);
    }
  }
  return 0;
}

/**
 * Where an outline part is: from its start `a` along `u` for `length`, its right side towards
 * `side` (turned by `spin` degrees about `u`), its front towards `face`.
 * @param {OutlineSolid} s
 * @returns {OutlineFrame}
 */
export function outlineFrame(s) {
  const a = { x: s.x, y: s.y, z: s.z };
  const along = s.end ? { x: s.end.dx, y: s.end.dy, z: s.end.dz } : { x: 0, y: 1, z: 0 };
  const len = Math.max(length(along), 1e-6);
  const u = scale(along, 1 / len);
  // The right side faces the viewer's right when the part stands up and isn't turned.
  const ref = Math.abs(u.z) < 0.9 ? { x: 0, y: 0, z: 1 } : { x: 1, y: 0, z: 0 };
  const base = normalize(cross(u, ref));
  const turn = ((s.spin ?? 0) * Math.PI) / 180;
  const other = cross(base, u);
  const side = add(scale(base, Math.cos(turn)), scale(other, Math.sin(turn)));
  return { a, u, side, face: cross(side, u), length: len, r: s.r };
}

/**
 * The cross-section at `y` (stitch units along the part): its middle (towards the right side),
 * half-width and half-depth.
 * @param {OutlineSolid} s
 * @param {{right: {y: number, x: number}[], left: {y: number, x: number}[]}} paths
 * @param {number} y
 */
export function sectionAt(s, paths, y, frame = outlineFrame(s)) {
  const f = Math.min(1, Math.max(0, y / frame.length));
  const [l, r] = [sideAt(paths.left, f) * frame.r, sideAt(paths.right, f) * frame.r];
  const half = (l + r) / 2;
  return { mid: (r - l) / 2, half, depth: depthOf(s.section ?? 'round', half) };
}

/** Half the depth of a cross-section of half-width `half`. */
function depthOf(section, half) {
  if (section === 'flat1') return FLAT_ONE;
  if (section === 'flat2') return Math.max(FLAT_TWO, FLAT_TWO_SHARE * half);
  return half * DEPTH[section];
}

/** Worked out once per outline: its sides' paths, and its surface's distance. */
const pathCache = new WeakMap();
const fieldCache = new WeakMap();

/** The paths of a part's two sides. */
export const pathsOf = (s) => {
  let paths = pathCache.get(s.outline);
  if (!paths) {
    const { right, left } = sidesOf(s.outline);
    paths = { right: sidePath(right), left: sidePath(left) };
    pathCache.set(s.outline, paths);
  }
  return paths;
};

/**
 * A point of the surface: at `y` along the part, `angle` round its cross-section (0 = the right
 * side, π/2 = the front), with its outward normal and the direction round the cross-section.
 * @returns {{p: Vec3, normal: Vec3, round: Vec3}}
 */
export function surfaceAt(s, frame, section, y, angle) {
  const { mid, half, depth } = section;
  const [c, sn] = [Math.cos(angle), Math.sin(angle)];
  const x = mid + half * c;
  const bend = flatCurve(s, x);
  const p = add(
    add(add(frame.a, scale(frame.u, y)), scale(frame.side, x)),
    scale(frame.face, depth * sn - bend),
  );
  const normal = normalize(
    add(scale(frame.side, c * depth), scale(frame.face, sn * Math.max(half, 1e-6))),
  );
  const round = normalize(add(scale(frame.side, -half * sn), scale(frame.face, depth * c)));
  return { p, normal, round };
}

/** How far a flat part curves back at `x` from its middle line. */
const flatCurve = (s, x) =>
  (s.section === 'flat1' || s.section === 'flat2') && s.curve ? CURVE * s.curve * x * x : 0;

/**
 * Signed distance from a point to an outline part's surface (negative inside). Approximate:
 * exact on the middle of flat faces and round sides, close elsewhere; enough for touching and
 * for finding the surface.
 * @param {OutlineSolid} s
 * @returns {(x: number, y: number, z: number) => number}
 */
export function outlineField(s) {
  const known = fieldCache.get(s);
  if (known) return known;
  const field = makeField(s);
  fieldCache.set(s, field);
  return field;
}

function makeField(s) {
  const frame = outlineFrame(s);
  const paths = pathsOf(s);
  const inside = (y, xs, zs) => {
    const { mid, half, depth } = sectionAt(s, paths, y, frame);
    const dz = zs + flatCurve(s, xs);
    if (half < 1e-3) return Math.hypot(xs - mid, dz);
    const [ex, ez] = [(xs - mid) / half, dz / depth];
    const k = Math.hypot(ex, ez);
    if (k < 1e-9) return -Math.min(half, depth);
    const grad = Math.hypot(ex / half, ez / depth) / k;
    return (k - 1) / grad;
  };
  return (x, y, z) => {
    const v = { x: x - frame.a.x, y: y - frame.a.y, z: z - frame.a.z };
    const t = dot(v, frame.u);
    const [xs, zs] = [dot(v, frame.side), dot(v, frame.face)];
    const tc = Math.min(frame.length, Math.max(0, t));
    const across = inside(tc, xs, zs);
    const off = t - tc;
    if (!off) return across;
    return across < 0 ? Math.abs(off) : Math.hypot(off, across);
  };
}

/**
 * Points through an outline part with how far its surface is round each, for measuring overlaps:
 * the middle of each cross-section along it.
 * @param {OutlineSolid} s
 * @returns {{c: Vec3, r: number}[]}
 */
export function outlineSamples(s, along = 9, across = 5) {
  const frame = outlineFrame(s);
  const paths = pathsOf(s);
  const out = [];
  for (let i = 0; i < along; i++) {
    const y = (frame.length * i) / (along - 1);
    const { mid, half, depth } = sectionAt(s, paths, y, frame);
    for (let j = 0; j < across; j++) {
      const x = mid + half * (across === 1 ? 0 : (2 * j) / (across - 1) - 1) * 0.8;
      const c = add(
        add(add(frame.a, scale(frame.u, y)), scale(frame.side, x)),
        scale(frame.face, -flatCurve(s, x)),
      );
      out.push({ c, r: Math.min(depth, half) });
    }
  }
  return out;
}

/** The widest a part's outline gets, on either side (outline units). */
export const widestOf = (outline) =>
  Math.max(...[...outline.right, ...(outline.left ?? [])].map((q) => q.x));

/**
 * An outline as read from a file, or null when it isn't one: 2 to 40 points per side,
 * starting at y 0 and ending at y 1, heights rising, all within range.
 * @param {unknown} raw
 * @returns {Outline|null}
 */
export function parseOutline(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const side = (list) => {
    if (!Array.isArray(list) || list.length < 2 || list.length > OUTLINE_POINTS_MAX) return null;
    const pts = [];
    for (const q of list) {
      if (!q || !Number.isFinite(q.x) || !Number.isFinite(q.y)) return null;
      const point = { y: Math.min(1, Math.max(0, q.y)), x: Math.min(X_MAX, Math.max(0, q.x)) };
      if (pts.length && point.y < pts.at(-1).y) return null;
      pts.push(q.corner === true ? { ...point, corner: true } : point);
    }
    pts[0] = { ...pts[0], y: 0 };
    pts[pts.length - 1] = { ...pts.at(-1), y: 1 };
    return pts;
  };
  const right = side(/** @type {any} */ (raw).right);
  if (!right) return null;
  const rawLeft = /** @type {any} */ (raw).left;
  if (rawLeft === undefined || rawLeft === null) return { right };
  const left = side(rawLeft);
  return left ? { right, left } : { right };
}

/** Steps of the drawn surface: round each cross-section, and along per stitch of length. */
const MESH_AROUND = 40;
const MESH_ALONG = 2;

/**
 * The surface of an outline part as triangles, for drawing and picking.
 * @param {OutlineSolid} s
 * @returns {{positions: number[], indices: number[]}} world coordinates, three per point
 */
export function outlineMesh(s) {
  const frame = outlineFrame(s);
  const paths = pathsOf(s);
  const steps = Math.max(4, Math.ceil(frame.length * MESH_ALONG));
  const positions = [];
  for (let j = 0; j <= steps; j++) {
    const y = (frame.length * j) / steps;
    const sec = sectionAt(s, paths, y, frame);
    for (let i = 0; i <= MESH_AROUND; i++) {
      const { p } = surfaceAt(s, frame, sec, y, (2 * Math.PI * i) / MESH_AROUND);
      positions.push(p.x, p.y, p.z);
    }
  }
  const indices = [];
  for (let j = 0; j < steps; j++)
    for (let i = 0; i < MESH_AROUND; i++) {
      const a = j * (MESH_AROUND + 1) + i;
      const b = a + MESH_AROUND + 1;
      indices.push(a, a + 1, b, a + 1, b + 1, b);
    }
  return { positions, indices };
}
