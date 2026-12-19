/**
 * Which parts are crocheted in one piece. The one rule: parts are joined into one
 * piece only when the user connected them (`join: 'piece'` with `with`). Files from before the rule
 * merged overlapping balls on the centre line automatically; `connectCentreLine` turns that into
 * connections, so they keep their pattern.
 * @module core/connections
 */
import { DEFAULTS } from './pattern.js';
import { CENTRE_LINE } from './parts.js';
import { alongLine, ends, onLine, overlap } from './shape-geometry.js';
import { length, normalize, sub } from './vector.js';

/**
 * @typedef {import('./pattern.js').Ball} Ball
 * @typedef {import('./pattern.js').Options} Options
 * @typedef {import('./project.js').Shape} Shape
 * @typedef {import('./shape-geometry.js').Line} Line
 */

/** Balls on the axis whose ranges overlap by more than this are merged (stitch units). */
const MERGE_TOLERANCE = 0.01;

/** Below this distance two points are the same (stitch units). */
const EPSILON = 1e-6;

/**
 * Both ends of the part are on the vertical centre line.
 * @param {import('./shape-geometry.js').Solid} ball
 * @param {Pick<Options, 'axisSnap'>} o
 * @returns {boolean}
 */
export function onCentreLine(ball, o) {
  const { a, b } = ends(ball);
  return Math.hypot(a.x, a.z) <= o.axisSnap && Math.hypot(b.x, b.z) <= o.axisSnap;
}

/**
 * The line all the parts' ends lie on (within `axisSnap`): the centre line when they are all on
 * it, otherwise the line through the two ends farthest apart, pointing from the lower one.
 * @param {Ball[]} balls
 * @param {Pick<Options, 'axisSnap'>} o
 * @returns {Line|null} null when they are not in one line
 */
export function lineOf(balls, o) {
  if (balls.every((b) => onCentreLine(b, o))) return CENTRE_LINE;
  const points = balls.flatMap((b) => {
    const e = ends(b);
    return [e.a, e.b];
  });
  let p = points[0];
  let q = points[0];
  for (const u of points) {
    for (const v of points) if (length(sub(v, u)) > length(sub(q, p))) [p, q] = [u, v];
  }
  if (length(sub(q, p)) < EPSILON) return null;
  const below = (u, v) => u.y < v.y || (u.y === v.y && (u.x < v.x || (u.x === v.x && u.z < v.z)));
  if (below(q, p)) [p, q] = [q, p];
  const line = { origin: p, axis: normalize(sub(q, p)) };
  return points.every((u) => onLine(line, u).r <= o.axisSnap) ? line : null;
}

/**
 * Parts on `line` whose spans along it overlap, grouped.
 * @template {Ball} T
 * @param {T[]} balls all on the line
 * @param {Line} line
 * @returns {T[][]} each group sorted along the line, groups along the line
 */
function lineGroups(balls, line) {
  const spans = new Map(balls.map((b) => [b, alongLine(b, line)]));
  const sorted = [...balls].sort((a, b) => spans.get(a).min - spans.get(b).min);
  const groups = [];
  let top = -Infinity;
  for (const b of sorted) {
    const { min, max } = spans.get(b);
    if (groups.length && min < top - MERGE_TOLERANCE) {
      groups[groups.length - 1].push(b);
      top = Math.max(top, max);
    } else {
      groups.push([b]);
      top = max;
    }
  }
  return groups;
}

/**
 * Parts on the centre line whose heights overlap, grouped; others are left out.
 * @template {Ball} T
 * @param {T[]} balls
 * @param {Pick<Options, 'axisSnap'>} o
 * @returns {T[][]} each group sorted bottom → top, groups bottom → top
 */
export function centreLineGroups(balls, o) {
  return lineGroups(
    balls.filter((b) => onCentreLine(b, o)),
    CENTRE_LINE,
  );
}

/**
 * Connect what the centre line used to merge: in every group of two or more, each shape but the
 * lowest is joined `'piece'` with the earlier shape it overlaps most.
 * @param {Shape[]} shapes
 * @param {Pick<Options, 'axisSnap'>} [o]
 * @returns {Shape[]} same order; shapes outside such groups are unchanged
 */
export function connectCentreLine(shapes, o = DEFAULTS) {
  const links = new Map();
  for (const group of centreLineGroups(shapes, o)) {
    group.slice(1).forEach((s, i) => {
      const earlier = group.slice(0, i + 1);
      const best = earlier.reduce((a, b) => (overlap(b, s) > overlap(a, s) ? b : a));
      links.set(s, best.id);
    });
  }
  return shapes.map((s) => (links.has(s) ? { ...s, join: 'piece', with: links.get(s) } : s));
}

/**
 * Balls joined by `connectedTo` links, as groups. Links to unknown balls or to the ball itself are
 * ignored; cycles do no harm.
 * @param {Ball[]} balls
 * @returns {Ball[][]} every ball in exactly one group; groups and members in input order
 */
export function connectedGroups(balls) {
  const parent = new Map(balls.map((b) => [b.id, b.id]));
  const find = (id) => {
    while (parent.get(id) !== id) id = parent.get(id);
    return id;
  };
  for (const b of balls) {
    if (b.connectedTo && b.connectedTo !== b.id && parent.has(b.connectedTo)) {
      const [x, y] = [find(b.id), find(b.connectedTo)];
      if (x !== y) parent.set(y, x);
    }
  }
  const groups = new Map();
  for (const b of balls) {
    const root = find(b.id);
    if (!groups.has(root)) groups.set(root, []);
    groups.get(root).push(b);
  }
  return [...groups.values()];
}
