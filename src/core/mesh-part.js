/**
 * A piece of connected parts that are not in one line (bent, bumpy): its rounds come from the
 * walking-distance engine (core/mesh) instead of a profile along an axis.
 * @module core/mesh-part
 */
import { meshRounds } from './mesh/mesh-rounds.js';
import { unionDistance } from './mesh/surface.js';
import { ends, nearestOnAxis, nearestSolid } from './shape-geometry.js';
import { add, dot, length, normalize, scale, sub } from './vector.js';

/**
 * @typedef {import('./vector.js').Vec3} Vec3
 * @typedef {import('./pattern.js').Ball} Ball
 * @typedef {import('./pattern.js').Options} Options
 * @typedef {import('./parts.js').Part} Part
 */

const DOWN = { x: 0, y: -1, z: 0 };
/** Below this length the two ends of a part are one point (a ball). */
const EPSILON = 1e-6;
/** An end closer than this to another part (or inside it) is where they meet, not a free end. */
const POLE_CLEAR = 0.5;
/** A ball's side away from the others is a start point of its own when it is this far from its
 * bottom (cos 45°). */
const OTHER_SIDE = Math.SQRT1_2;

/**
 * A place a piece can start: the free end of one of its parts.
 * @typedef {{id: string, end: 0|1, at: Vec3, outward: Vec3}} StartPoint `end` 0 = the end at the
 *   part's x, y, z (a ball: its bottom), 1 = the other end (a ball: its side away from the parts
 *   it is joined to)
 */

/**
 * Where a piece can start: every part end (a ball: its bottom, and its side away from the other
 * parts) that is not inside or against another part; all of them when none is free.
 * @param {Ball[]} group
 * @returns {StartPoint[]}
 */
export function startPoints(group) {
  const poles = group.flatMap((s) => {
    const { a, b, ra, rb } = ends(s);
    if (length(sub(b, a)) < EPSILON) {
      const bottom = { s, id: s.id, end: 0, at: add(a, scale(DOWN, ra)), outward: DOWN };
      const away = awayFrom(group, s);
      if (!away || dot(away, DOWN) > OTHER_SIDE) return [bottom];
      return [bottom, { s, id: s.id, end: 1, at: add(a, scale(away, ra)), outward: away }];
    }
    const u = normalize(sub(b, a));
    return [
      { s, id: s.id, end: 0, at: add(a, scale(u, -ra)), outward: scale(u, -1) },
      { s, id: s.id, end: 1, at: add(b, scale(u, rb)), outward: u },
    ];
  });
  const outside = poles.filter(
    (p) =>
      unionDistance(
        group.filter((o) => o !== p.s),
        p.at,
      ) > POLE_CLEAR,
  );
  return (outside.length ? outside : poles).map(({ id, end, at, outward }) => ({
    id,
    end: /** @type {0|1} */ (end),
    at,
    outward,
  }));
}

/**
 * The direction from the nearest other part of `group` to the centre of ball `s`.
 * @param {Ball[]} group
 * @param {Ball} s
 * @returns {Vec3|null} null when it is alone or the nearest part runs through its centre
 */
function awayFrom(group, s) {
  const c = ends(s).a;
  const near = group
    .filter((o) => o !== s)
    .map((o) => sub(c, nearestOnAxis(o, c)))
    .reduce((p, q) => (p && length(p) <= length(q) ? p : q), null);
  return near && length(near) > EPSILON ? normalize(near) : null;
}

/**
 * The lowest start point, like a straight piece starts at its lower end; level ones: the one at
 * the back, then the left.
 * @param {StartPoint[]} points at least one
 * @returns {StartPoint}
 */
export function lowest(points) {
  const lower = (p, q) =>
    Math.abs(p.at.y - q.at.y) > EPSILON
      ? p.at.y < q.at.y
      : Math.abs(p.at.z - q.at.z) > EPSILON
        ? p.at.z < q.at.z
        : p.at.x < q.at.x;
  return points.reduce((p, q) => (lower(q, p) ? q : p));
}

/**
 * @param {{id: string, end: number}} p
 * @returns {string} the key of a start point, `id:end`
 */
export const startKey = (p) => `${p.id}:${p.end}`;

/**
 * One closed piece from connected parts that are not in one line, starting at `start`.
 * @param {Ball[]} group the parts
 * @param {Options} o
 * @param {Ball} first the part the others are connected to
 * @param {Ball[]} [bridges] tubes that join parts which don't touch (part of the surface only)
 * @param {StartPoint} [start] default: the {@link lowest} of the {@link startPoints}
 * @returns {Part|null} null when there are no rounds (parts too small)
 */
export function makeMeshPiece(group, o, first, bridges = [], start = lowest(startPoints(group))) {
  const solids = [...group, ...bridges];
  const { at, outward } = start;
  const { rounds, endAt } = meshRounds(solids, at, o);
  if (!rounds.length) return null;
  return {
    id: group.map((b) => b.id).join('+'),
    name: group.map((b) => b.name || 'Ball').join(' + '),
    kind: 'piece',
    shape: 'mesh',
    closed: true,
    start: 'ring',
    finish: 'closed',
    balls: group,
    rounds: /** @type {any} */ (rounds),
    startAt: at,
    endAt,
    startDir: outward,
    startOn: nearestSolid(group, at).id,
    warnings: [],
    startId: first.id,
  };
}
