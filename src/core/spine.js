/**
 * A piece whose parts form a chain (each part meets at most two others, end to end) is crocheted
 * along a spine: each part straight along its own middle line, in rounds as if it
 * were alone. A corner is worked one of these ways (the group chooses):
 * - `tall`: a round bend; its rounds keep their count and rise from sc on the inside to tr on the
 *   outside.
 * - `rows`: the first part stops at its sheet (its last round clear of the next part) and the
 *   next part starts at its own sheet; between them, short rows fan round the inside of the
 *   corner and follow the outline where the shapes overlap, so the joint keeps that shape.
 * - `bump`: like `rows` up to the sheets; between them, rounds whose count rises by 6 with
 *   increases on the outside half and falls back with decreases there.
 * @module core/spine
 */
import { TAU, makeFrame } from './frame.js';
import { unionField, unionNormal } from './mesh/surface.js';
import { sampleProfile } from './profile.js';
import { buildRounds, countsFromProfile, spread, stitchesOf } from './rounds.js';
import {
  alongLine,
  distanceField,
  ends,
  nearestOnAxis,
  onLine,
  overlap,
} from './shape-geometry.js';
import { add, cross, dot, length, normalize, scale, sub } from './vector.js';

/**
 * @typedef {import('./vector.js').Vec3} Vec3
 * @typedef {import('./pattern.js').Ball} Ball
 * @typedef {import('./pattern.js').Options} Options
 * @typedef {import('./parts.js').Part} Part
 * @typedef {import('./rounds.js').Round} Round
 * @typedef {import('./rounds.js').Stitch} Stitch
 *
 * @typedef {object} Link one part of a chain, its line turned to point along the chain
 * @property {Ball} part
 * @property {Vec3} from the end of its middle line where the chain comes in
 * @property {Vec3} to the end where the chain goes on (the same point for a ball)
 * @property {number} rFrom radius at `from`
 * @property {number} rTo radius at `to`
 * @property {Vec3} dir unit direction along the chain
 *
 * @typedef {object} ShortRow
 * @property {1|-1} dir forward or back along the columns
 * @property {number} travel sl sts before the first sc
 * @property {number[]} cols the column of each sc, in order
 * @property {boolean} around a whole plain round (no turn)
 *
 * @typedef {object} SpinePoint
 * @property {Vec3} p on the middle line
 * @property {Vec3} tangent the direction the rounds advance in
 * @property {Vec3} normal where angle 0 of a round is
 * @property {Vec3} binormal where angle 90° of a round is
 *
 * @typedef {'rows'|'bump'|'graded'} Corner how the corners of a chain are worked
 *
 * @typedef {object} Joint a short-row corner between part `k` and part `k + 1`
 * @property {number} k
 * @property {number} u working length of both sheets: the spine jumps from one to the other
 * @property {Vec3} pivot a point on the line where the two sheets meet (inside the corner)
 * @property {Vec3} axis unit direction of that line; turning by `theta` about it takes the
 *   first part's direction to the second's
 * @property {number} theta
 * @property {Vec3} normal angle 0 of a round at the first sheet
 * @property {Vec3} binormal angle 90° of a round at the first sheet
 * @property {(phi: number) => Vec3} centre middle of the fan's plane turned `phi` from sheet 1
 * @property {Ball[]} solids the two parts
 *
 * @typedef {object} ShortRow
 * @property {1|-1} dir forward or back along the columns
 * @property {number} travel sl sts before the first sc
 * @property {number[]} cols the column of each sc, in order
 * @property {boolean} around a whole plain round (no turn)
 *
 * @typedef {object} Spine
 * @property {number} length working length (along a bend: along its inside; the jump of a
 *   joint has none)
 * @property {(u: number) => SpinePoint} at
 * @property {(u: number) => number} radius
 * @property {Joint[]} joints
 * @property {string[]} warnings
 */

/**
 * Two parts meeting at a corner may differ in thickness by up to this factor; a thick part with
 * a thin one at an angle (a body and its neck) is not a corner of a tube.
 */
const SIMILAR = 1.5;
/** Corners turning less than this are worked straight on (radians). */
const STRAIGHT = (10 * Math.PI) / 180;
/** Corners turning more than this get short rows that grow, then shrink ({@link centredRows}). */
const RIGHT_ANGLE = Math.PI / 2 + 1e-6;
/** Below this length two points are one. */
const EPSILON = 1e-6;
/** Points along a round's line (for drawing), as for grown pieces. */
const RING_SAMPLES = 48;
/** Steps when looking for a sheet, and when following a ray to the outline (stitch units). */
const SEARCH_STEP = 0.05;
/** Bisection steps that refine a found sheet or outline point. */
const REFINE = 20;
/** Planes of a joint's fan, from sheet 1 to sheet 2. */
const FAN_PLANES = 24;
/** Points across a cross-section checked for being clear of the other part: radii × angles. */
const DISK_RADII = [0, 1 / 3, 2 / 3, 1];
const DISK_ANGLES = 24;
/** Rounds of times the sheets are moved apart until the pivot is clear of both. */
const PIVOT_TRIES = 50;

/** The ways of working a corner that can lack room, as named in {@link NO_ROOM}. */
const ROOM_NAMES = { bump: 'extra stitches' };
/** The note on a corner worked in short rows because the chosen way has no room (provisional). */
const NO_ROOM = (corner, from, to) =>
  `The corner between ${from} and ${to} has no room for ${ROOM_NAMES[corner]}, so it is worked in short rows.`;

const nameOf = (b) => b.name || 'Ball';
const isBall = (b) => !b.end || length(sub(ends(b).b, ends(b).a)) < EPSILON;

/** `v` turned by `phi` about the unit axis `k` (right hand). */
function rotate(v, k, phi) {
  const c = Math.cos(phi);
  const s = Math.sin(phi);
  return add(add(scale(v, c), scale(cross(k, v), s)), scale(k, dot(k, v) * (1 - c)));
}

/**
 * The parts in chain order with their lines, from the lower end of the chain, or null when they
 * are not a chain: not all touching, a part touching three or more, two parts meeting at the
 * same end of a third.
 * @param {Ball[]} group at least two parts
 * @param {string} [startOn] the end part it starts on (default, or not an end part: the lower one)
 * @returns {{links: Link[]}|null}
 */
export function chainOf(group, startOn) {
  if (group.length < 2) return null;
  const near = new Map(group.map((b) => [b, group.filter((c) => c !== b && overlap(b, c) > 0)]));
  const tips = group.filter((b) => near.get(b).length === 1);
  if (group.some((b) => near.get(b).length > 2) || tips.length !== 2) return null;
  const order = (start) => {
    const out = [start];
    while (out.length < group.length) {
      const next = near.get(out.at(-1)).find((c) => !out.includes(c));
      if (!next) return null;
      out.push(next);
    }
    return out;
  };
  // Like a straight piece: from the lower end, unless it starts on the other end part.
  const parts = order(tips.find((b) => b.id === startOn) || lowerTip(tips));
  if (!parts) return null;
  const links = [];
  for (let i = 0; i < parts.length; i++) {
    const link = linkOf(parts[i], parts[i - 1], parts[i + 1], links[i - 1]);
    if (!link) return null;
    links.push(link);
  }
  return { links };
}

/** Of the two end parts of a chain, the one whose outer end is lower (then back, then left). */
function lowerTip(tips) {
  const tipOf = (b, other) => {
    const { a, b: e, ra, rb } = ends(b);
    const towards = nearestOnAxis(other, a);
    const aNear = length(sub(a, towards)) <= length(sub(e, nearestOnAxis(other, e)));
    const [far, r, near] = aNear ? [e, rb, a] : [a, ra, e];
    const dir =
      length(sub(far, near)) < EPSILON ? { x: 0, y: -1, z: 0 } : normalize(sub(far, near));
    return add(far, scale(dir, r));
  };
  const [p, q] = [tipOf(tips[0], tips[1]), tipOf(tips[1], tips[0])];
  const lower =
    Math.abs(p.y - q.y) > EPSILON
      ? p.y < q.y
      : Math.abs(p.z - q.z) > EPSILON
        ? p.z < q.z
        : p.x < q.x;
  return lower ? tips[0] : tips[1];
}

/**
 * One part's line along the chain.
 * @param {Ball} part
 * @param {Ball|undefined} prev
 * @param {Ball|undefined} next
 * @param {Link|undefined} prevLink
 * @returns {Link|null}
 */
function linkOf(part, prev, next, prevLink) {
  const { a, b, ra, rb } = ends(part);
  if (isBall(part)) {
    let dir;
    if (prev) {
      const q = nearestOnAxis(prev, a);
      dir = length(sub(a, q)) < EPSILON ? prevLink.dir : normalize(sub(a, q));
    } else {
      const q = nearestOnAxis(next, a);
      dir =
        length(sub(q, a)) < EPSILON
          ? normalize(sub(ends(next).b, ends(next).a))
          : normalize(sub(q, a));
    }
    return { part, from: a, to: a, rFrom: ra, rTo: ra, dir };
  }
  const away = (other, p) => length(sub(p, nearestOnAxis(other, p)));
  // Which end meets the part before (or, for the first part, which end meets the next one).
  const aFirst = prev ? away(prev, a) <= away(prev, b) : away(next, b) <= away(next, a);
  if (prev && next && away(next, b) <= away(next, a) !== aFirst) return null;
  const [from, to, rFrom, rTo] = aFirst ? [a, b, ra, rb] : [b, a, rb, ra];
  return { part, from, to, rFrom, rTo, dir: normalize(sub(to, from)) };
}

/**
 * Where the lines of two parts meet, or null when they don't meet end to end (a part joined at
 * the side of another).
 * @param {Link} p
 * @param {Link} q
 * @returns {{at: Vec3, p: Vec3, q: Vec3}|null} the middle, and the closest points on each line
 */
function cornerOf(p, q) {
  const c = dot(p.dir, q.dir);
  let at;
  let [onP, onQ] = [null, null];
  if (Math.acos(Math.min(1, Math.max(-1, c))) < STRAIGHT) {
    at = scale(add(p.to, q.from), 0.5);
  } else {
    // Closest points of the two (endless) lines.
    const w = sub(p.from, q.from);
    const d = dot(p.dir, w);
    const e = dot(q.dir, w);
    const den = 1 - c * c;
    const s = (c * e - d) / den;
    const t = (e - c * d) / den;
    onP = add(p.from, scale(p.dir, s));
    onQ = add(q.from, scale(q.dir, t));
    at = scale(add(onP, onQ), 0.5);
  }
  // A ball's line starts where it meets the other part, which may be outside the ball.
  const slack = isBall(p.part) || isBall(q.part) ? p.rTo + q.rFrom : 0;
  const fits =
    length(sub(at, p.to)) <= Math.max(p.rTo, slack) + EPSILON &&
    length(sub(at, q.from)) <= Math.max(q.rFrom, slack) + EPSILON;
  return fits ? { at, p: onP || at, q: onQ || at } : null;
}

/**
 * Radius of the piece at point `p` on part `k`'s stretch of the spine: the part's own radius (a
 * tube goes on at full radius past an end that meets a corner) or that of a neighbour the point
 * lies inside, whichever is bigger.
 */
function radiusOn(links, k, p) {
  let r = ownRadius(links, k, p);
  for (const n of [links[k - 1], links[k + 1]]) {
    if (!n) continue;
    const nl = { origin: n.from, axis: n.dir };
    const at = onLine(nl, p);
    const nr = alongLine(n.part, nl).radiusAt(at.t);
    if (at.r <= nr) r = Math.max(r, nr);
  }
  return r;
}

/** Part `k`'s own radius at `p` (a tube goes on at full radius past an end at a corner). */
function ownRadius(links, k, p) {
  const own = links[k];
  const line = { origin: own.from, axis: own.dir };
  let t = onLine(line, p).t;
  if (!isBall(own.part)) {
    const span = length(sub(own.to, own.from));
    if (k > 0) t = Math.max(t, 0);
    if (k < links.length - 1) t = Math.min(t, span);
  }
  return alongLine(own.part, line).radiusAt(t);
}

/**
 * Distance from `c` along `dir` to the first cross-section of part `k` (perpendicular to `dir`)
 * that lies wholly outside `other`, or null when there is none within `max`.
 */
function sheetDistance(links, k, c, dir, other, max) {
  const field = distanceField(other);
  const frame = makeFrame(c, dir);
  const clear = (d) => {
    const o = add(c, scale(dir, d));
    const r = ownRadius(links, k, o);
    for (const f of DISK_RADII) {
      for (let i = 0; i < (f ? DISK_ANGLES : 1); i++) {
        const a = (TAU * i) / DISK_ANGLES;
        const p = add(
          o,
          scale(add(scale(frame.u, Math.cos(a)), scale(frame.v, Math.sin(a))), r * f),
        );
        if (field(p.x, p.y, p.z) < -EPSILON) return false;
      }
    }
    return true;
  };
  let hi = null;
  for (let d = 0; d <= max + EPSILON; d += SEARCH_STEP) {
    if (clear(d)) {
      hi = d;
      break;
    }
  }
  if (hi === null) return null;
  let lo = Math.max(0, hi - SEARCH_STEP);
  if (hi === 0 || clear(lo)) return hi === 0 ? 0 : lo;
  for (let i = 0; i < REFINE; i++) {
    const m = (lo + hi) / 2;
    if (clear(m)) hi = m;
    else lo = m;
  }
  return Math.min(hi, max);
}

/**
 * The spine of a chain.
 * @param {{links: Link[]}} chain
 * @returns {Spine|null} null when the parts don't meet end to end or fold back, or a corner is
 *   not one of a tube: at a ball (a ball turns by itself), or between a thick and a thin part
 */
function buildSpine(chain) {
  return rowSpine(chain);
}

/** The corners of a chain, the tips of its middle line, and the direction of each stretch. */
function linesOf(links) {
  const last = links.length - 1;
  const corners = [];
  for (let k = 0; k < last; k++) {
    const c = cornerOf(links[k], links[k + 1]);
    if (!c) return null;
    corners.push(c);
  }
  const startTip = sub(links[0].from, scale(links[0].dir, links[0].rFrom));
  const endTip = add(links[last].to, scale(links[last].dir, links[last].rTo));
  const pts = [startTip, ...corners.map((c) => c.at), endTip];
  const dirs = [];
  for (let k = 0; k <= last; k++) {
    const d = sub(pts[k + 1], pts[k]);
    if (length(d) < EPSILON || dot(d, links[k].dir) <= 0) return null;
    dirs.push(normalize(d));
  }
  return { last, corners, startTip, endTip, pts, dirs };
}

/**
 * Short-row corners: each part straight along its own line up to its sheet; at each corner the
 * spine jumps from the first part's sheet to the next part's, the joint between them made of
 * short rows. Also null when a part is too short to reach its sheet.
 * @param {{links: Link[]}} chain
 * @returns {Spine|null}
 */
function rowSpine({ links }) {
  const lines = linesOf(links);
  if (!lines) return null;
  const { last, corners, startTip, endTip, pts } = lines;
  // A part at a real corner is worked along its own line; across a gentle turn the stretches
  // go through the middle point.
  const turning = (k) => {
    const c = corners[k];
    return c && c.p !== c.at;
  };
  const dirs = lines.dirs.map((d, k) => (turning(k - 1) || turning(k) ? links[k].dir : d));

  // Each stretch k runs straight from `starts[k]` to `stops[k]`.
  const starts = [startTip];
  const stops = [];
  const frame0 = makeFrame(startTip, dirs[0]);
  const normals = [frame0.u];
  const binormals = [frame0.v];
  const turns = [];
  for (const [k, { at: c, p: cp, q: cq }] of corners.entries()) {
    const [e1, e2] = [dirs[k], dirs[k + 1]];
    const theta = Math.acos(Math.min(1, Math.max(-1, dot(e1, e2))));
    if (theta < STRAIGHT) {
      stops.push(c);
      starts.push(c);
      normals.push(normals[k]);
      binormals.push(binormals[k]);
      continue;
    }
    const [a, b] = [ownRadius(links, k, c), ownRadius(links, k + 1, c)];
    const tube = !isBall(links[k].part) && !isBall(links[k + 1].part);
    if (!tube || Math.max(a, b) > SIMILAR * Math.min(a, b)) return null;
    const room1 = dot(sub(cp, starts[k]), e1);
    const room2 = dot(sub(pts[k + 2], cq), e2);
    let d1 = sheetDistance(links, k, cp, scale(e1, -1), links[k + 1].part, room1);
    let d2 = sheetDistance(links, k + 1, cq, e2, links[k].part, room2);
    if (d1 === null || d2 === null) return null;
    // The line where the sheets meet (the pivot) must not run through either cross-section:
    // its distance from each sheet's middle (lambda, mu) is at least that sheet's radius.
    const sin = Math.sin(theta);
    const sheet1 = () => sub(cp, scale(e1, d1));
    const sheet2 = () => add(cq, scale(e2, d2));
    for (let i = 0; i < PIVOT_TRIES; i++) {
      const gap = sub(sheet2(), sheet1());
      const lambda = dot(gap, e2) / sin;
      const mu = dot(gap, e1) / sin;
      const r1 = ownRadius(links, k, sheet1());
      const r2 = ownRadius(links, k + 1, sheet2());
      if (lambda >= r1 - EPSILON && mu >= r2 - EPSILON) break;
      if (lambda < r1) d2 += (r1 - lambda) * sin;
      if (mu < r2) d1 += (r2 - mu) * sin;
    }
    if (d1 > room1 + EPSILON || d2 > room2 + EPSILON) return null;
    const c1 = sheet1();
    const c2 = sheet2();
    // Inside the corner, at right angles to the first part, in the plane of both.
    const in1 = normalize(sub(e2, scale(e1, Math.cos(theta))));
    const pivot = add(c1, scale(in1, dot(sub(c2, c1), e2) / sin));
    const axis = normalize(cross(e1, e2));
    stops.push(c1);
    starts.push(c2);
    normals.push(rotate(normals[k], axis, theta));
    binormals.push(rotate(binormals[k], axis, theta));
    turns.push({ k, pivot, axis, theta, c1, c2 });
  }
  stops.push(endTip);

  const pieces = [];
  let u = 0;
  for (let k = 0; k <= last; k++) {
    const run = Math.max(0, dot(sub(stops[k], starts[k]), dirs[k]));
    pieces.push({ k, u0: u, u1: u + run, p0: starts[k], e: dirs[k] });
    u += run;
  }
  const total = u;
  const pieceAt = (w) => pieces.find((pc) => w <= pc.u1) || pieces[last];
  function at(w) {
    const pc = pieceAt(Math.min(Math.max(w, 0), total));
    const x = Math.min(Math.max(w - pc.u0, 0), pc.u1 - pc.u0);
    return {
      p: add(pc.p0, scale(pc.e, x)),
      tangent: pc.e,
      normal: normals[pc.k],
      binormal: binormals[pc.k],
    };
  }
  const radius = (w) => radiusOn(links, pieceAt(Math.min(Math.max(w, 0), total)).k, at(w).p);

  const joints = turns.map(({ k, pivot, axis, theta, c1, c2 }) => {
    // The fan's middle turns from the middle of sheet 1 to that of sheet 2 about the pivot.
    const split = (v) => {
      const along = dot(v, axis);
      return { along, across: sub(v, scale(axis, along)) };
    };
    const [v1, v2] = [split(sub(c1, pivot)), split(sub(c2, pivot))];
    const [l1, l2] = [length(v1.across), length(v2.across)];
    const centre = (phi) => {
      const f = phi / theta;
      return add(
        add(pivot, scale(axis, v1.along + (v2.along - v1.along) * f)),
        scale(normalize(rotate(v1.across, axis, phi)), l1 + (l2 - l1) * f),
      );
    };
    return {
      k,
      u: pieces[k].u1,
      pivot,
      axis,
      theta,
      normal: normals[k],
      binormal: binormals[k],
      centre,
      solids: [links[k].part, links[k + 1].part],
    };
  });
  return { length: total, at, radius, joints, warnings: [] };
}

/**
 * The corners of a chain of parts, or null when the parts are not a chain whose corners can be
 * worked (as for short rows).
 * @param {Ball[]} group
 * @param {string} [startOn] the end part it starts on (default: the lower one)
 * @returns {{at: Vec3, from: string, to: string}[]|null} the middle of each corner, in chain order
 */
export function spineCorners(group, startOn) {
  const chain = chainOf(group, startOn);
  const spine = chain && rowSpine(chain);
  if (!spine) return null;
  return spine.joints.map((j) => ({
    at: j.centre(j.theta / 2),
    from: nameOf(chain.links[j.k].part),
    to: nameOf(chain.links[j.k + 1].part),
  }));
}

/** Point of a round at angle `angle`, `r` from the spine at `u`. */
function pointAt(spine, u, r, angle) {
  const s = spine.at(u);
  const radial = add(scale(s.normal, Math.cos(angle)), scale(s.binormal, Math.sin(angle)));
  return { p: add(s.p, scale(radial, r)), radial, s };
}

/**
 * Where the plane of a joint's fan turned `phi` from sheet 1 meets the outline of the two parts,
 * at round angle `angle`: from the plane's middle outwards to the surface, never past the pivot.
 * @param {Joint} joint
 * @param {(x: number, y: number, z: number) => number} field the parts' signed distance
 * @param {number} phi
 * @param {number} angle
 * @returns {Vec3}
 */
function outlinePoint(joint, field, phi, angle) {
  const c = joint.centre(phi);
  const flat = add(scale(joint.normal, Math.cos(angle)), scale(joint.binormal, Math.sin(angle)));
  const dir = rotate(flat, joint.axis, phi);
  const toPivot = sub(joint.pivot, c);
  const across = sub(toPivot, scale(joint.axis, dot(toPivot, joint.axis)));
  const towards = dot(dir, normalize(across));
  const limit = towards > EPSILON ? length(across) / towards : Infinity;
  const outside = (rho) => {
    const p = add(c, scale(dir, rho));
    return field(p.x, p.y, p.z) >= 0;
  };
  let hi = SEARCH_STEP;
  while (hi < limit && !outside(hi)) hi += SEARCH_STEP;
  if (hi >= limit) return add(c, scale(dir, limit));
  let lo = hi - SEARCH_STEP;
  for (let i = 0; i < REFINE; i++) {
    const m = (lo + hi) / 2;
    if (outside(m)) hi = m;
    else lo = m;
  }
  return add(c, scale(dir, lo));
}

/**
 * A polyline with the point at a fraction of its length. */
function pathOf(points) {
  const sums = [0];
  for (let i = 1; i < points.length; i++)
    sums.push(sums[i - 1] + length(sub(points[i], points[i - 1])));
  const total = sums.at(-1);
  return {
    length: total,
    /** @param {number} f 0…1 @returns {{p: Vec3, dir: Vec3}} */
    at(f) {
      const s = f * total;
      let i = 1;
      while (i < points.length - 1 && sums[i] < s) i++;
      const span = sums[i] - sums[i - 1];
      const x = span > EPSILON ? (s - sums[i - 1]) / span : 0;
      const d = sub(points[i], points[i - 1]);
      return { p: add(points[i - 1], scale(d, x)), dir: normalize(d) };
    },
  };
}

/** Plain rounds for what every column needs, and what each column needs on top. */
function fullRounds(need) {
  const all = Math.min(...need);
  const rows = Array.from({ length: all }, () => ({
    dir: /** @type {1|-1} */ (1),
    travel: 0,
    cols: need.map((_, c) => c),
    around: true,
  }));
  return { rows, left: need.map((x) => x - all) };
}

/**
 * Short rows that get shorter, added to `rows` until no column needs more (`left`, counted
 * down): from column `at` in direction `dir`, sl st over columns that need nothing more, then sc
 * while the columns still need rows, then turn; after a turn the first stitch goes into the last
 * one made.
 * @param {number[]} left
 * @param {ShortRow[]} rows
 * @param {number} at
 * @param {1|-1} dir
 * @param {number} travel sl sts before the first row's stitches (counted on from there)
 * @returns {number} the column of the last stitch
 */
function shrinkRows(left, rows, at, dir, travel) {
  const n = left.length;
  const wrap = (c) => (c + n) % n;
  while (left.some((x) => x > 0)) {
    let c = at;
    while (left[c] === 0) {
      travel++;
      c = wrap(c + dir);
    }
    const cols = [];
    while (left[c] > 0 && cols.length < n) {
      cols.push(c);
      left[c]--;
      c = wrap(c + dir);
    }
    rows.push({ dir, travel, cols, around: false });
    at = cols.at(-1);
    dir = /** @type {1|-1} */ (-dir);
    travel = 0;
  }
  return at;
}

/**
 * The rows that give each column its number of extra stitches. What every column needs is
 * worked as plain rounds; the rest as short rows back and forth that get shorter, starting
 * forward at the edge of the wedge (reached with slip stitches from column 0).
 * @param {number[]} need extra stitches per column, around the round
 * @returns {{rows: ShortRow[], end: number}} `end`: the column of the last stitch
 */
export function shortRows(need) {
  const n = need.length;
  const { rows, left } = fullRounds(need);
  const at = left.findIndex((x, c) => x > 0 && left[(c - 1 + n) % n] === 0);
  if (at < 0) return { rows, end: n - 1 };
  return { rows, end: shrinkRows(left, rows, at, 1, at) };
}

/**
 * Like {@link shortRows}, but when the wedge is nearer going back, the first row starts by turning
 * at the end of the round before and works back to it, so few slip stitches are needed.
 * @param {number[]} need extra stitches per column, around the round
 * @returns {{rows: ShortRow[], end: number}} `end`: the column of the last stitch
 */
export function nearestRows(need) {
  const n = need.length;
  const { rows, left } = fullRounds(need);
  const forward = left.findIndex((x, c) => x > 0 && left[(c - 1 + n) % n] === 0);
  if (forward < 0 || rows.length) return shortRows(need);
  const edge = left.findIndex((x, c) => x > 0 && left[(c + 1) % n] === 0);
  const back = n - 1 - edge;
  if (back >= forward) return shortRows(need);
  return { rows, end: shrinkRows(left, rows, edge, -1, back) };
}

/**
 * Like {@link shortRows}, but the short rows first get longer, then shorter, so each column's
 * rows lie round the middle of the corner (for corners of more than a right angle, where rows
 * that only get shorter pull neighbouring stitches far apart). The first row is worked forward
 * over the columns round the one that needs most; each next row turns, goes back over the row
 * before and on past its start over the columns that now need rows (a row only grows at the end
 * it finishes at). Then the rows get shorter as in {@link shortRows}.
 * @param {number[]} need extra stitches per column, around the round
 * @returns {{rows: ShortRow[], end: number}} `end`: the column of the last stitch
 */
export function centredRows(need) {
  const n = need.length;
  const { rows, left } = fullRounds(need);
  // Rows each column wants while the rows get longer; the longest ones come last.
  const up = left.map((x) => Math.floor(x / 2));
  const most = Math.max(...up);
  if (most === 0) return shortRows(need);
  const wrap = (c) => ((c % n) + n) % n;
  const peak = left.indexOf(Math.max(...left));
  const joins = (offset, row) => up[wrap(peak + offset)] >= most - row + 1;
  let [lo, hi] = [0, 0];
  const grow = (row, side) => {
    while (hi - lo + 1 < n && joins(side > 0 ? hi + 1 : lo - 1, row)) {
      if (side > 0) hi++;
      else lo--;
    }
  };
  const span = () => Array.from({ length: hi - lo + 1 }, (_, j) => wrap(peak + lo + j));
  grow(1, 1);
  grow(1, -1);
  /** @type {1|-1} */
  let dir = 1;
  let cols = span();
  rows.push({ dir, travel: wrap(peak + lo), cols, around: false });
  for (let row = 2; row <= most; row++) {
    dir = /** @type {1|-1} */ (-dir);
    grow(row, dir);
    cols = dir > 0 ? span() : span().reverse();
    rows.push({ dir, travel: 0, cols, around: false });
  }
  for (const row of rows.slice(-most)) for (const c of row.cols) left[c]--;
  return { rows, end: shrinkRows(left, rows, cols.at(-1), /** @type {1|-1} */ (-dir), 0) };
}

/**
 * A row's line for drawing: round its stitches, spaced evenly along it from the first; or there
 * and back along a short row.
 */
export function rowRing(stitches, around) {
  const there = stitches.map((s) => s.pos);
  if (around) {
    const line = pathOf([...there, there[0]]);
    return Array.from({ length: RING_SAMPLES }, (_, i) => line.at(i / RING_SAMPLES).p);
  }
  const loop = [...there, ...there.slice(1, -1).reverse()];
  return Array.from(
    { length: RING_SAMPLES },
    (_, i) => loop[Math.floor((i * loop.length) / RING_SAMPLES)],
  );
}

export const mean = (ps) =>
  scale(
    ps.reduce((m, p) => add(m, p), { x: 0, y: 0, z: 0 }),
    1 / ps.length,
  );

/**
 * Number what stitches are worked into: `from` (stitches) becomes `parents` and `parentRounds`.
 * @param {Round[]} rounds
 * @returns {{flat: Map<Stitch, number>}} `flat`: each stitch's number in the whole piece
 */
export function nameParents(rounds) {
  const where = new Map();
  const flat = new Map();
  let number = 0;
  rounds.forEach((rd, k) =>
    rd.stitches.forEach((st, i) => {
      where.set(st, { k, i });
      flat.set(st, number++);
    }),
  );
  for (const rd of rounds) {
    for (const st of /** @type {(Stitch & {from?: Stitch[]})[]} */ (rd.stitches)) {
      if (!st.from) continue;
      st.parents = st.from.map((p) => where.get(p).i);
      st.parentRounds = st.from.map((p) => where.get(p).k);
      delete st.from;
    }
  }
  return { flat };
}

/**
 * Put the short rows of a joint between the last round before it (`b`) and the first round after
 * it, which then starts where the rows end; the rounds after that are worked out again from
 * there. Column c is stitch c of round b.
 * @returns {{rows: Round[], tris: Stitch[][]}|null} the rows, and the fabric between the columns
 *   from round b to the round after; null when there is no round after the joint
 */
function workJoint(rounds, b, joint, spine, step, o) {
  const before = rounds[b];
  const after = rounds[b + 1];
  if (!after || after.count !== before.count) return null;
  const n = before.count;
  const field = unionField(joint.solids);
  const fan = Array.from({ length: FAN_PLANES + 1 }, (_, i) => (joint.theta * i) / FAN_PLANES);
  const paths = before.stitches.map((st, c) => {
    const from = pointAt(spine, before.t, before.r, st.angle).p;
    const to = pointAt(spine, after.t, after.r, after.stitches[c].angle).p;
    return pathOf([from, ...fan.map((phi) => outlinePoint(joint, field, phi, st.angle)), to]);
  });
  const need = paths.map((p) => Math.max(0, Math.round(p.length / step) - 1));
  const { rows, end } = (joint.theta > RIGHT_ANGLE ? centredRows : shortRows)(need);

  const columns = before.stitches.map((st) => [st]);
  const rowRounds = rows.map((row, i) => {
    const stitches = row.cols.map((c, j) => {
      const level = columns[c].length;
      const { p, dir } = paths[c].at(level / (need[c] + 1));
      const normal = unionNormal(joint.solids, p);
      /** @type {Stitch & {from: Stitch[]}} */
      const st = {
        type: 'sc',
        base: 'sc',
        token: j,
        parents: [],
        from: [columns[c].at(-1)],
        pos: p,
        normal,
        tangent: normalize(cross(dir, normal)),
      };
      columns[c].push(st);
      return st;
    });
    const turn = !row.around && (i < rows.length - 1 || row.dir < 0);
    return {
      index: 0,
      row: { dir: row.dir, travel: row.travel, turn, around: row.around },
      count: stitches.length,
      tokens: stitches.map(() => 'sc'),
      stitches,
      ring: rowRing(stitches, row.around),
      centre: mean(stitches.map((s) => s.pos)),
    };
  });

  // The round after: from the last stitch (after a turn) or the one after it, forward.
  const lastRow = rows.at(-1);
  const start = !lastRow ? 0 : lastRow.dir < 0 ? end : (end + 1) % n;
  const old = after.stitches;
  after.stitches = old.map((_, i) => {
    const c = (start + i) % n;
    const st = { ...old[c], token: i, parents: [], from: [columns[c].at(-1)] };
    columns[c].push(st);
    return st;
  });
  buildRounds({ rounds }, o, b + 2);

  // The fabric between neighbouring columns.
  const tris = [];
  for (let c = 0; c < n; c++) zip(columns[c], columns[(c + 1) % n], tris);
  return { rows: rowRounds, tris };
}

/**
 * The fabric between two neighbouring columns of stitches (bottom to top, `left` first in the
 * round), zipped by height: triangles facing outwards, added to `tris`.
 * @param {Stitch[]} left
 * @param {Stitch[]} right
 * @param {Stitch[][]} tris
 */
export function zip(left, right, tris) {
  const [L, R] = [left, right];
  const h = (col, i) => i / (col.length - 1);
  let [i, j] = [0, 0];
  while (i < L.length - 1 || j < R.length - 1) {
    if (j === R.length - 1 || (i < L.length - 1 && h(L, i + 1) <= h(R, j + 1))) {
      tris.push([R[j], L[i + 1], L[i]]);
      i++;
    } else {
      tris.push([L[i], R[j], R[j + 1]]);
      j++;
    }
  }
}

/**
 * The paths round a joint: from round `before` at a round angle, over the fan's outline, to
 * round `after` at the same angle.
 * @returns {(angle: number) => ReturnType<typeof pathOf>}
 */
function cornerPaths(joint, spine, before, after) {
  const field = unionField(joint.solids);
  const fan = Array.from({ length: FAN_PLANES + 1 }, (_, i) => (joint.theta * i) / FAN_PLANES);
  return (angle) =>
    pathOf([
      pointAt(spine, before.t, before.r, angle).p,
      ...fan.map((phi) => outlinePoint(joint, field, phi, angle)),
      pointAt(spine, after.t, after.r, angle).p,
    ]);
}

/** Per stitch of a round before a joint: whether it is on the outside (faces away from the pivot). */
function outsideOf(joint, round) {
  const toPivot = sub(joint.pivot, joint.centre(0));
  const inward = normalize(sub(toPivot, scale(joint.axis, dot(toPivot, joint.axis))));
  return round.stitches.map(
    (st) =>
      dot(
        add(scale(joint.normal, Math.cos(st.angle)), scale(joint.binormal, Math.sin(st.angle))),
        inward,
      ) < 0,
  );
}

/**
 * Increases or decreases on the outside of a corner: tokens for the next round. They are spread
 * evenly over the outside stitches, counted round from the first one after an inside stitch; a
 * dec never spans the start of the round.
 * @param {boolean[]} outside per stitch of the round before: on the outside half
 * @param {number} d the change of count (negative: decreases)
 * @returns {{tokens: import('./stitches.js').StitchType[], outside: boolean[]}} the tokens, and
 *   per new stitch whether it is on the outside
 */
export function bumpTokens(outside, d) {
  const n = outside.length;
  const first = outside.findIndex((out, i) => out && !outside[(i + n - 1) % n]);
  const region = [];
  for (let i = first; first >= 0 && outside[i % n] && region.length < n; i++) region.push(i % n);
  const k = region.length;
  /** @type {(string|null)[]} the token that starts at each stitch; null: taken by a dec */
  const slot = new Array(n).fill('sc');
  if (d > 0) spread(k, Math.min(d, k), 0).forEach((inc, j) => inc && (slot[region[j]] = 'inc'));
  if (d < 0) {
    const decs = Math.min(-d, Math.floor(k / 2));
    for (let offset = 0; offset < k; offset++) {
      const marks = spread(k - decs, decs, offset);
      const at = [];
      let j = 0;
      for (const dec of marks) {
        at.push([region[j], dec]);
        j += dec ? 2 : 1;
      }
      if (at.some(([i, dec]) => dec && i === n - 1)) continue;
      for (const [i, dec] of at) {
        if (!dec) continue;
        slot[i] = 'dec';
        slot[(i + 1) % n] = null;
      }
      break;
    }
  }
  const tokens = [];
  const flags = [];
  slot.forEach((token, i) => {
    if (token === null) return;
    tokens.push(token);
    flags.push(...new Array(token === 'inc' ? 2 : 1).fill(outside[i]));
  });
  return { tokens: /** @type {any} */ (tokens), outside: flags };
}

/**
 * The rounds of a bump between the last round before a joint (`b`) and the first round after it:
 * their count rises by 6 per round with increases on the outside half, up to the extra width the
 * middle of the corner needs, and falls back to the round's count in the last one. Each stitch
 * lies on the shape at its round's share of the way along its column's path round the corner;
 * the round after is worked out again from the last one.
 * @returns {{rows: Round[], tris: Stitch[][]}|null} the rounds (as `rows` for the caller); null
 *   when there is no round after the joint
 */
function workBump(rounds, b, joint, spine, step, o) {
  const before = rounds[b];
  const after = rounds[b + 1];
  if (!after || after.count !== before.count) return null;
  const n = before.count;
  const pathAt = cornerPaths(joint, spine, before, after);
  let outside = outsideOf(joint, before);
  if (outside.every(Boolean) || !outside.some(Boolean)) return null;

  const paths = before.stitches.map((st) => pathAt(st.angle));
  const m = Math.max(2, Math.round(paths.reduce((s, p) => s + p.length, 0) / n / step) - 1);
  const middle = pathOf(
    Array.from({ length: RING_SAMPLES + 1 }, (_, i) => pathAt((TAU * i) / RING_SAMPLES).at(0.5).p),
  );
  const width = (TAU * before.r) / n;
  const most = Math.max(6, 6 * Math.round((middle.length / width - n) / 6));
  // The outside arc of round b: from half a stitch before its first outside stitch to half a
  // stitch after its last.
  const gap = TAU / n;
  const firstOut = outside.findIndex((out, i) => out && !outside[(i + n - 1) % n]);
  const arcStart = before.stitches[firstOut].angle - gap / 2;
  const arc = outside.filter(Boolean).length * gap;

  let prev = before.stitches;
  let count = n;
  const made = [];
  for (let j = 1; j <= m; j++) {
    const next = n + Math.min(6 * j, 6 * (m - j), most);
    const planned = bumpTokens(outside, next - count);
    const stitches = stitchesOf(planned.tokens, prev);
    const outs = stitches.filter((_, i) => planned.outside[i]);
    const start = outs.findIndex((st) => {
      const i = stitches.indexOf(st);
      return !planned.outside[(i + stitches.length - 1) % stitches.length];
    });
    outs.forEach((st, i) => {
      st.angle = arcStart + ((((i - start + outs.length) % outs.length) + 0.5) * arc) / outs.length;
    });
    const f = j / (m + 1);
    for (const st of stitches) {
      const { p, dir } = pathAt(st.angle).at(f);
      const normal = unionNormal(joint.solids, p);
      Object.assign(st, { pos: p, normal, tangent: normalize(cross(dir, normal)) });
    }
    made.push({
      index: 0,
      placed: true,
      t: before.t,
      r: before.r,
      count: stitches.length,
      tokens: planned.tokens,
      stitches,
      ring: rowRing(stitches, true),
      centre: mean(stitches.map((s) => s.pos)),
    });
    prev = stitches;
    outside = planned.outside;
    count = stitches.length;
  }
  rounds.splice(b + 1, 0, ...made);
  buildRounds({ rounds }, o, b + 1 + m);
  rounds.splice(b + 1, m);
  return { rows: /** @type {any} */ (made), tris: [] };
}

/**
 * One closed piece crocheted along the spine of a chain of parts, from the far end of one of its
 * end parts.
 * @param {Ball[]} group
 * @param {Options} o
 * @param {Ball} first the part the others are connected to
 * @param {Corner} [corner] how the corners are worked
 * @param {string} [startOn] the end part it starts on (default: the lower one)
 * @returns {Part|null} null when the parts are not a chain (or too small to crochet)
 */
export function spinePiece(group, o, first, corner = 'rows', startOn = undefined) {
  const chain = chainOf(group, startOn);
  const spine = chain && buildSpine(chain);
  if (!spine) return null;
  const { links } = chain;
  const profile = sampleProfile(0, spine.length, spine.radius);
  const across = (t, prevT) => spine.joints.some((j) => prevT <= j.u && t > j.u);
  const { rounds, step } = countsFromProfile(profile, o, true, null, null, across);
  if (!rounds.length) return null;
  buildRounds({ rounds }, o);

  const corners = [];
  const tris = [];
  const warnings = [...spine.warnings];
  for (const joint of spine.joints) {
    const b = rounds.findLastIndex((rd) => !rd.row && rd.t <= joint.u);
    const work = corner === 'bump' ? workBump : workJoint;
    let worked = b >= 0 && work(rounds, b, joint, spine, step, o);
    let kind = corner === 'bump' ? 'bump' : 'rows';
    // A bump without room: short rows, so the corner never leaves a gap.
    if (b >= 0 && !worked?.rows?.length && work !== workJoint) {
      worked = workJoint(rounds, b, joint, spine, step, o);
      if (worked?.rows.length) {
        warnings.push(
          NO_ROOM(corner, nameOf(links[joint.k].part), nameOf(links[joint.k + 1].part)),
        );
        kind = 'rows';
      }
    }
    if (!worked || !worked.rows.length) continue;
    rounds.splice(b + 1, 0, ...worked.rows);
    tris.push(...worked.tris);
    corners.push({
      kind,
      k: joint.k,
      first: worked.rows.find((rd) => rd.row && !rd.row.around) || worked.rows[0],
      last: worked.last || worked.rows.at(-1),
      from: nameOf(links[joint.k].part),
      to: nameOf(links[joint.k + 1].part),
    });
  }

  rounds.forEach((rd, k) => {
    rd.index = k + 1;
    if (rd.row || rd.placed) return;
    rd.stitches.forEach((st) => {
      const { p, radial, s } = pointAt(spine, rd.t, rd.r, st.angle);
      st.pos = p;
      st.normal = normalize(add(scale(s.tangent, rd.nt), scale(radial, rd.nr)));
      st.tangent = normalize(cross(s.tangent, radial));
    });
    const first = rd.stitches[0].angle;
    rd.ring = Array.from(
      { length: RING_SAMPLES },
      (_, i) => pointAt(spine, rd.t, rd.r, first + (TAU * i) / RING_SAMPLES).p,
    );
    rd.centre = spine.at(rd.t).p;
  });
  // Stitches worked into rounds other than the one before: name their rounds.
  const { flat } = nameParents(rounds);

  return {
    id: group.map((b) => b.id).join('+'),
    name: group.map(nameOf).join(' + '),
    kind: 'piece',
    shape: 'mesh',
    closed: true,
    start: 'ring',
    finish: 'closed',
    balls: group,
    rounds: /** @type {any} */ (rounds),
    startAt: spine.at(0).p,
    endAt: spine.at(spine.length).p,
    startDir: scale(spine.at(0).tangent, -1),
    startOn: links[0].part.id,
    warnings,
    startId: first.id,
    corners: corners.map((c) => ({
      kind: c.kind,
      fromRound: c.first.index,
      toRound: c.last.index,
      from: c.from,
      to: c.to,
    })),
    jointSurface: tris.flatMap((t) => t.map((st) => flat.get(st))),
  };
}
