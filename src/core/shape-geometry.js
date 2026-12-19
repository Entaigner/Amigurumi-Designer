/**
 * Geometry of one shape. A shape is the convex hull of two spheres: end A at its position with
 * radius `r`, and end B at `end` (relative to A) with radius `end.r`. Without `end` it is a ball.
 * Egg, tube and cone are the same description with different ends.
 * @module core/shape-geometry
 */
import {
  outlineField,
  outlineFrame,
  outlineSamples,
  pathsOf,
  sectionAt,
  widestOf,
} from './outline.js';
import { add, dot, length, scale, sub } from './vector.js';

/**
 * @typedef {import('./vector.js').Vec3} Vec3
 * @typedef {{dx: number, dy: number, dz: number, r: number}} ShapeEnd end B relative to end A
 * @typedef {{x: number, y: number, z: number, r: number, end?: ShapeEnd}} Solid
 * @typedef {{origin: Vec3, axis: Vec3}} Line `axis` is a unit vector
 */

/** Below this distance two ends are the same point (stitch units). */
const EPSILON = 1e-6;
/** Bisection steps when searching the surface along a direction. */
const SURFACE_STEPS = 40;
/** Points sampled along a two-ended shape to measure an overlap. */
const OVERLAP_SAMPLES = 9;

/**
 * @param {Solid} s
 * @returns {{a: Vec3, b: Vec3, ra: number, rb: number}}
 */
export function ends(s) {
  const a = { x: s.x, y: s.y, z: s.z };
  // An outline part's ends are narrow or flat; its width is `r` at the widest.
  if (!s.end) return { a, b: a, ra: s.r, rb: s.r };
  return {
    a,
    b: { x: s.x + s.end.dx, y: s.y + s.end.dy, z: s.z + s.end.dz },
    ra: s.r,
    rb: s.end.r,
  };
}

/**
 * @param {Solid} s
 * @returns {number} the radius of the thicker end (its widest round)
 */
export const widestRadius = (s) =>
  s.outline ? s.r * widestOf(s.outline) : Math.max(s.r, s.end ? s.end.r : 0);

/**
 * Midpoint between the two ends (the centre of a ball).
 * @param {Solid} s
 * @returns {Vec3}
 */
export function centreOf(s) {
  const { a, b } = ends(s);
  return scale(add(a, b), 0.5);
}

/**
 * Radius of the smallest ball around `centreOf(s)` that holds the shape.
 * @param {Solid} s
 * @returns {number}
 */
export function boundingRadius(s) {
  if (s.outline) {
    const { a, b } = ends(s);
    return length(sub(b, a)) / 2 + s.r * widestOf(s.outline);
  }
  const { a, b, ra, rb } = ends(s);
  return length(sub(b, a)) / 2 + Math.max(ra, rb);
}

/**
 * Axis-aligned box around the shape.
 * @param {Solid} s
 * @returns {{min: Vec3, max: Vec3}}
 */
export function bounds(s) {
  const { a, b } = ends(s);
  const [ra, rb] = s.outline
    ? [s.r * widestOf(s.outline), s.r * widestOf(s.outline)]
    : [s.r, s.end ? s.end.r : s.r];
  const lo = (k) => Math.min(a[k] - ra, b[k] - rb);
  const hi = (k) => Math.max(a[k] + ra, b[k] + rb);
  return {
    min: { x: lo('x'), y: lo('y'), z: lo('z') },
    max: { x: hi('x'), y: hi('y'), z: hi('z') },
  };
}

/**
 * Radius of a cross-section of the hull of two spheres on one axis: (0, ra) and (d, rb).
 * @param {number} ra
 * @param {number} rb
 * @param {number} d distance between the centres (≥ 0)
 * @param {number} t position along the axis (0 = centre of the first sphere)
 * @returns {number} 0 outside the shape; for d = 0 exactly the ball's `sqrt(ra² − t²)`
 */
export function radiusAlong(ra, rb, d, t) {
  const sphere = (r, u) => Math.sqrt(Math.max(0, r * r - u * u));
  if (d < EPSILON || ra >= d + rb) return sphere(ra, t);
  if (rb >= d + ra) return sphere(rb, t - d);
  // The tangent cone touches sphere A at t1 and sphere B at t2.
  const sin = (ra - rb) / d;
  const cos = Math.sqrt(1 - sin * sin);
  const t1 = ra * sin;
  const t2 = d + rb * sin;
  if (t <= t1) return sphere(ra, t);
  if (t >= t2) return sphere(rb, t - d);
  return ra * cos + ((rb - ra) * cos * (t - t1)) / (t2 - t1);
}

/**
 * Signed distance from `p` to the shape's surface (negative inside).
 * @param {Vec3} p
 * @param {Solid} s
 * @returns {number}
 */
export function signedDistance(p, s) {
  return distanceField(s)(p.x, p.y, p.z);
}

/**
 * The shape's signed distance as a function of plain coordinates, with everything that doesn't
 * depend on the point worked out once (for the many calls of core/mesh).
 * @param {Solid} s
 * @returns {(x: number, y: number, z: number) => number}
 */
export function distanceField(s) {
  if (s.outline) return outlineField(s);
  const { a, b, ra, rb } = ends(s);
  const d = length(sub(b, a));
  const ball = (c, r) => (x, y, z) => Math.hypot(x - c.x, y - c.y, z - c.z) - r;
  if (d < EPSILON || ra >= d + rb) return ball(a, ra);
  if (rb >= d + ra) return ball(b, rb);
  const { x: ux, y: uy, z: uz } = scale(sub(b, a), 1 / d);
  const sin = (ra - rb) / d;
  const cos = Math.sqrt(1 - sin * sin);
  return (x, y, z) => {
    const px = x - a.x;
    const py = y - a.y;
    const pz = z - a.z;
    const t = px * ux + py * uy + pz * uz;
    const q = Math.hypot(px - ux * t, py - uy * t, pz - uz * t);
    // Which part is nearest: k < 0 the cap of A, k > cos·d the cap of B, else the cone.
    const k = cos * t - sin * q;
    if (k < 0) return Math.hypot(t, q) - ra;
    if (k > cos * d) return Math.hypot(t - d, q) - rb;
    return t * sin + q * cos - ra;
  };
}

/**
 * The exact gradient of {@link distanceField}: the outward unit normal of the shape's own surface
 * through the point, or null where it isn't simply defined (outline shapes, on the axis, at the
 * centre); then the caller works it out numerically.
 * @param {Solid} s
 * @returns {(x: number, y: number, z: number) => Vec3|null}
 */
export function distanceGradient(s) {
  if (s.outline) return () => null;
  const { a, b, ra, rb } = ends(s);
  const d = length(sub(b, a));
  const awayFrom = (c) => (x, y, z) => {
    const px = x - c.x;
    const py = y - c.y;
    const pz = z - c.z;
    const l = Math.sqrt(px * px + py * py + pz * pz);
    return l > GRADIENT_MIN ? { x: px / l, y: py / l, z: pz / l } : null;
  };
  if (d < EPSILON || ra >= d + rb) return awayFrom(a);
  if (rb >= d + ra) return awayFrom(b);
  const { x: ux, y: uy, z: uz } = scale(sub(b, a), 1 / d);
  const sin = (ra - rb) / d;
  const cos = Math.sqrt(1 - sin * sin);
  const capA = awayFrom(a);
  const capB = awayFrom(b);
  // The same parts as in distanceField: the cap of A, the cap of B, or the cone between.
  return (x, y, z) => {
    const px = x - a.x;
    const py = y - a.y;
    const pz = z - a.z;
    const t = px * ux + py * uy + pz * uz;
    const rx = px - ux * t;
    const ry = py - uy * t;
    const rz = pz - uz * t;
    const q = Math.sqrt(rx * rx + ry * ry + rz * rz);
    const k = cos * t - sin * q;
    if (k < 0) return capA(x, y, z);
    if (k > cos * d) return capB(x, y, z);
    if (q < GRADIENT_MIN) return null;
    return {
      x: sin * ux + (cos * rx) / q,
      y: sin * uy + (cos * ry) / q,
      z: sin * uz + (cos * rz) / q,
    };
  };
}
/** Below this distance from a centre or the axis the gradient's direction is left to the caller. */
const GRADIENT_MIN = 1e-9;

/**
 * The solid whose surface is nearest to `p`.
 * @template {Solid} T
 * @param {T[]} solids not empty
 * @param {Vec3} p
 * @returns {T}
 */
export function nearestSolid(solids, p) {
  let best = solids[0];
  let bestDistance = Infinity;
  for (const s of solids) {
    const d = Math.abs(signedDistance(p, s));
    if (d < bestDistance) {
      bestDistance = d;
      best = s;
    }
  }
  return best;
}

/**
 * The point of the surface seen from `centreOf(s)` in direction `dir`.
 * @param {Solid} s
 * @param {Vec3} dir unit vector
 * @returns {Vec3}
 */
export function surfacePoint(s, dir) {
  const c = centreOf(s);
  if (!s.end) return add(c, scale(dir, s.r));
  let lo = 0;
  let hi = boundingRadius(s);
  for (let i = 0; i < SURFACE_STEPS; i++) {
    const m = (lo + hi) / 2;
    if (signedDistance(add(c, scale(dir, m)), s) < 0) lo = m;
    else hi = m;
  }
  return add(c, scale(dir, (lo + hi) / 2));
}

/**
 * How deep two shapes overlap (positive) or how far apart they are (negative). Exact when one of
 * them is a ball; otherwise sampled along both (the hull is the union of balls along its axis).
 * @param {Solid} a
 * @param {Solid} b
 * @returns {number}
 */
export function overlap(a, b) {
  const into = (from, to) => {
    if (from.outline)
      return Math.max(...outlineSamples(from).map(({ c, r }) => r - signedDistance(c, to)));
    const e = ends(from);
    const n = from.end ? OVERLAP_SAMPLES : 1;
    let best = -Infinity;
    for (let i = 0; i < n; i++) {
      const f = n === 1 ? 0 : i / (n - 1);
      const c = add(e.a, scale(sub(e.b, e.a), f));
      best = Math.max(best, e.ra + (e.rb - e.ra) * f - signedDistance(c, to));
    }
    return best;
  };
  if (!a.end && !a.outline) return into(a, b);
  if (!b.end && !b.outline) return into(b, a);
  return Math.max(into(a, b), into(b, a));
}

/**
 * Where the shape lies along a line it is on: the span of positions and the cross-section radius.
 * @param {Solid} s
 * @param {Line} line
 * @returns {{min: number, max: number, radiusAt: (t: number) => number}}
 */
export function alongLine(s, line) {
  if (s.outline) return outlineAlong(s, line);
  const { a, b, ra, rb } = ends(s);
  const ta = dot(sub(a, line.origin), line.axis);
  const tb = dot(sub(b, line.origin), line.axis);
  const [t0, r0, t1, r1] = ta <= tb ? [ta, ra, tb, rb] : [tb, rb, ta, ra];
  return {
    min: Math.min(t0 - r0, t1 - r1),
    max: Math.max(t0 + r0, t1 + r1),
    radiusAt: (t) => radiusAlong(r0, r1, t1 - t0, t - t0),
  };
}

/**
 * Position (along the axis) and distance from the axis of `p`.
 * @param {Line} line
 * @param {Vec3} p
 * @returns {{t: number, r: number}}
 */
export function onLine(line, p) {
  const v = sub(p, line.origin);
  const t = dot(v, line.axis);
  return { t, r: length(sub(v, scale(line.axis, t))) };
}

/**
 * Closest point to `p` on the segment between the shape's ends.
 * @param {Solid} s
 * @param {Vec3} p
 * @returns {Vec3}
 */
export function nearestOnAxis(s, p) {
  const { a, b } = ends(s);
  const ab = sub(b, a);
  const l2 = dot(ab, ab);
  if (l2 < EPSILON) return a;
  const f = Math.min(1, Math.max(0, dot(sub(p, a), ab) / l2));
  return add(a, scale(ab, f));
}

/**
 * An outline part along a line (its own middle line): its span and the half-width round it, as if
 * it were round.
 */
function outlineAlong(s, line) {
  const frame = outlineFrame(s);
  const paths = pathsOf(s);
  const ta = dot(sub(frame.a, line.origin), line.axis);
  const sign = dot(frame.u, line.axis) >= 0 ? 1 : -1;
  const tb = ta + sign * frame.length;
  return {
    min: Math.min(ta, tb),
    max: Math.max(ta, tb),
    radiusAt: (t) => sectionAt(s, paths, (t - ta) * sign, frame).half,
  };
}
