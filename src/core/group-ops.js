/**
 * Editing a whole item at once: a group (parts crocheted in one piece) or a part on
 * its own is moved, turned, copied, deleted, grouped and given its corner choice like one shape.
 * The group's settings live on its first part (`join` ≠ 'piece', see core/project). Each
 * operation returns a new project and never mutates its input.
 * @module core/group-ops
 */
import { partnerOf, unlinkPair } from './pairs.js';
import { bounds, centreOf, overlap } from './shape-geometry.js';
import { copyShapes, GROUP_KEYS, pieceIds, roundPosition } from './project-ops.js';
import { DEFAULT_FIRM, validStuff } from './project.js';
import { length, sub } from './vector.js';

/**
 * @typedef {import('./project.js').Project} Project
 * @typedef {import('./project.js').Shape} Shape
 * @typedef {import('./vector.js').Vec3} Vec3
 * @typedef {'spin'|'tipForward'|'tipSide'} TurnAxis around the up line, the left–right line
 *   (tips forward and back), the front–back line (tips to the sides)
 */

/** Turned positions are kept to 0.001: finer than 0.1, so repeated small turns don't drift. */
const TURN_DECIMALS = 1000;

/**
 * The shapes of the item a shape belongs to.
 * @param {Project} project
 * @param {string} id
 * @returns {string[]} in list order; empty for an unknown id
 */
export function itemIds(project, id) {
  const ids = pieceIds(project, id);
  return project.shapes.filter((s) => ids.has(s.id)).map((s) => s.id);
}

/** The first part of an item (the one not connected to another). */
const firstOf = (project, ids) =>
  project.shapes.find((s) => ids.includes(s.id) && s.join !== 'piece') ||
  project.shapes.find((s) => s.id === ids[0]);

/** The item of the first part's mirror partner, when it is another item. */
function partnerItem(project, ids) {
  const partner = partnerOf(project, firstOf(project, ids).id);
  return partner && !ids.includes(partner.id) ? itemIds(project, partner.id) : null;
}

/**
 * Move a whole item. With `symmetry` the item of its mirror partner moves the mirrored way.
 * @param {Project} project
 * @param {string} id any shape of the item
 * @param {Vec3} delta
 * @param {{symmetry?: boolean}} [options]
 * @returns {Project} the same project for an unknown id
 */
export function shiftItem(project, id, delta, { symmetry = false } = {}) {
  const ids = itemIds(project, id);
  if (!ids.length) return project;
  const other = symmetry && partnerItem(project, ids);
  const moves = new Map(ids.map((i) => [i, delta]));
  if (other) for (const i of other) moves.set(i, { ...delta, x: -delta.x });
  return {
    ...project,
    shapes: project.shapes.map((s) => {
      const d = moves.get(s.id);
      if (!d) return s;
      return {
        ...s,
        x: roundPosition(s.x + d.x),
        y: roundPosition(s.y + d.y),
        z: roundPosition(s.z + d.z),
      };
    }),
  };
}

/**
 * Turn a whole item about its middle. Its stitch and colour edits turn with it, so they stay on
 * the same spot. With `symmetry` the item of its mirror partner turns the mirrored way. With
 * `whole: false` only the shape `id` turns (a part chosen inside its group), and its partner shape.
 * @param {Project} project
 * @param {string} id any shape of the item
 * @param {TurnAxis} axis
 * @param {number} degrees positive: anticlockwise looking from +y / +x / +z towards the middle
 * @param {{symmetry?: boolean, whole?: boolean}} [options]
 * @returns {Project} the same project for an unknown id or no turn
 */
export function turnItem(project, id, axis, degrees, { symmetry = false, whole = true } = {}) {
  const ids = whole ? itemIds(project, id) : project.shapes.some((s) => s.id === id) ? [id] : [];
  if (!ids.length || !degrees) return project;
  const partner = !whole && symmetry && partnerOf(project, id);
  const other = whole ? symmetry && partnerItem(project, ids) : partner && [partner.id];
  return turnLists(project, ids, other || null, axis, degrees);
}

/**
 * Move these parts together. With `symmetry` their mirror partners move the mirrored way.
 * @param {Project} project
 * @param {string[]} ids
 * @param {Vec3} delta
 * @param {{symmetry?: boolean}} [options]
 * @returns {Project}
 */
export function shiftShapes(project, ids, delta, { symmetry = false } = {}) {
  const moves = new Map(ids.map((i) => [i, delta]));
  if (symmetry)
    for (const i of partnersOutside(project, ids)) moves.set(i, { ...delta, x: -delta.x });
  return {
    ...project,
    shapes: project.shapes.map((s) => {
      const d = moves.get(s.id);
      if (!d) return s;
      return {
        ...s,
        x: roundPosition(s.x + d.x),
        y: roundPosition(s.y + d.y),
        z: roundPosition(s.z + d.z),
      };
    }),
  };
}

/**
 * Turn these parts together about their common middle.
 * @param {Project} project
 * @param {string[]} ids
 * @param {TurnAxis} axis
 * @param {number} degrees
 * @param {{symmetry?: boolean}} [options]
 * @returns {Project}
 */
export function turnShapes(project, ids, axis, degrees, { symmetry = false } = {}) {
  if (!ids.length || !degrees) return project;
  const other = symmetry ? partnersOutside(project, ids) : [];
  return turnLists(project, ids, other.length ? other : null, axis, degrees);
}

/** The mirror partners of these parts that aren't among them. */
function partnersOutside(project, ids) {
  const partners = ids.map((id) => partnerOf(project, id)?.id).filter(Boolean);
  return partners.filter((id) => !ids.includes(id));
}

/** Turn `ids` about their middle, and `other` about theirs the mirrored way. */
function turnLists(project, ids, other, axis, degrees) {
  const turns = new Map();
  const plan = (list, deg) => {
    const turn = turner(axis, deg, middleOf(project.shapes.filter((s) => list.includes(s.id))));
    for (const i of list) turns.set(i, turn);
  };
  plan(ids, degrees);
  // In a mirror (x → -x) a turn about y or z goes the other way, one about x the same.
  if (other) plan(other, axis === 'tipForward' ? degrees : -degrees);
  const turnDir = (shapeId, dir) => {
    const turn = turns.get(shapeId);
    if (!turn) return dir;
    const v = turn.vector({ x: dir[0], y: dir[1], z: dir[2] });
    return [v.x, v.y, v.z];
  };
  return {
    ...project,
    shapes: project.shapes.map((s) => {
      const turn = turns.get(s.id);
      if (!turn) return s;
      const at = turn.point(s);
      const turned = { ...s, x: at.x, y: at.y, z: at.z };
      if (s.end) {
        const e = turn.vector({ x: s.end.dx, y: s.end.dy, z: s.end.dz });
        turned.end = { dx: e.x, dy: e.y, dz: e.z, r: s.end.r };
      }
      return turned;
    }),
    edits: project.edits.map((e) =>
      turns.has(e.shapeId) ? { ...e, dir: turnDir(e.shapeId, e.dir) } : e,
    ),
    colorEdits: project.colorEdits.map((e) =>
      turns.has(e.shapeId) ? { ...e, dir: turnDir(e.shapeId, e.dir) } : e,
    ),
  };
}

/** The middle of the box around some shapes. */
function middleOf(shapes) {
  const boxes = shapes.map(bounds);
  const mid = (k) =>
    (Math.min(...boxes.map((b) => b.min[k])) + Math.max(...boxes.map((b) => b.max[k]))) / 2;
  return { x: mid('x'), y: mid('y'), z: mid('z') };
}

/**
 * A turn by `degrees` around `axis` through `centre`: for points (about the centre) and for
 * directions, both rounded to `TURN_DECIMALS`.
 * @returns {{point: (p: Vec3) => Vec3, vector: (v: Vec3) => Vec3}}
 */
function turner(axis, degrees, centre) {
  const a = (degrees * Math.PI) / 180;
  const [c, s] = [Math.cos(a), Math.sin(a)];
  const round = (v) => Math.round(v * TURN_DECIMALS) / TURN_DECIMALS || 0;
  const raw = {
    spin: (v) => ({ x: v.x * c + v.z * s, y: v.y, z: -v.x * s + v.z * c }),
    tipForward: (v) => ({ x: v.x, y: v.y * c - v.z * s, z: v.y * s + v.z * c }),
    tipSide: (v) => ({ x: v.x * c - v.y * s, y: v.x * s + v.y * c, z: v.z }),
  }[axis];
  const vector = (v) => {
    const r = raw(v);
    return { x: round(r.x), y: round(r.y), z: round(r.z) };
  };
  return {
    vector,
    point: (p) => {
      const r = raw(sub(p, centre));
      return {
        x: round(centre.x + r.x),
        y: round(centre.y + r.y),
        z: round(centre.z + r.z),
      };
    },
  };
}

/**
 * Copy a whole item with its edits (core/project-ops `copyShapes`): a mirror copy goes to the
 * other side and its parts are paired with the originals.
 * @param {Project} project
 * @param {string} id any shape of the item
 * @param {{newId: () => string, mirror: boolean, words?: import('./project-ops.js').NameWords}} options
 * @returns {{project: Project, ids: string[]} | null} null for an unknown id
 */
export function copyItem(project, id, options) {
  const ids = itemIds(project, id);
  return ids.length ? copyShapes(project, ids, options) : null;
}

/**
 * Delete a whole item with its edits. With `symmetry` its mirror partner's item goes too; a pair
 * left with one shape is unlinked.
 * @param {Project} project
 * @param {string} id any shape of the item
 * @param {{symmetry?: boolean}} [options]
 * @returns {Project}
 */
export function deleteItem(project, id, { symmetry = false } = {}) {
  const ids = itemIds(project, id);
  if (!ids.length) return project;
  const other = symmetry && partnerItem(project, ids);
  const gone = new Set([...ids, ...(other || [])]);
  let next = {
    ...project,
    shapes: project.shapes.filter((s) => !gone.has(s.id)),
    edits: project.edits.filter((e) => !gone.has(e.shapeId)),
    colorEdits: project.colorEdits.filter((e) => !gone.has(e.shapeId)),
  };
  const counts = new Map();
  for (const s of next.shapes) if (s.pair) counts.set(s.pair, (counts.get(s.pair) || 0) + 1);
  for (const [pair, n] of counts) if (n < 2) next = unlinkPair(next, pair);
  return next;
}

/**
 * Put `otherId`'s item into the group of `id`; they don't have to touch. The joining item's
 * connections are turned round so `otherId` leads, and `otherId` is connected to the part of
 * the group it overlaps most (else the nearest). The joining shapes move to just after the
 * group in the list; the settings of their old first part are dropped.
 * @param {Project} project
 * @param {string} id
 * @param {string} otherId
 * @returns {Project|null} null for an unknown id or when they are one group already
 */
export function groupShapes(project, id, otherId) {
  const group = itemIds(project, id);
  const joining = itemIds(project, otherId);
  if (!group.length || !joining.length || group.includes(otherId)) return null;
  const byId = new Map(project.shapes.map((s) => [s.id, s]));
  const other = byId.get(otherId);
  const distance = (s) => length(sub(centreOf(s), centreOf(other)));
  const target = group
    .map((g) => byId.get(g))
    .reduce((best, s) => {
      const [a, b] = [overlap(s, other), overlap(best, other)];
      return a > b || (a === b && distance(s) < distance(best)) ? s : best;
    });
  // The path from `otherId` to its old first part; each link on it is turned round.
  const path = [otherId];
  for (let s = other; s.join === 'piece' && s.with; s = byId.get(s.with)) path.push(s.with);
  const reversed = new Map(path.slice(1).map((sid, i) => [sid, path[i]]));
  const lead = (s, to) => {
    const plain = Object.fromEntries(Object.entries(s).filter(([k]) => !GROUP_KEYS.includes(k)));
    return { ...plain, join: 'piece', with: to };
  };
  const changed = project.shapes.map((s) => {
    if (s.id === otherId) return lead(s, target.id);
    if (reversed.has(s.id)) return lead(s, reversed.get(s.id));
    return s;
  });
  const moving = changed.filter((s) => joining.includes(s.id));
  const rest = changed.filter((s) => !joining.includes(s.id));
  const at = Math.max(...group.map((g) => rest.findIndex((s) => s.id === g))) + 1;
  return { ...project, shapes: [...rest.slice(0, at), ...moving, ...rest.slice(at)] };
}

/**
 * Choose how an item is sewn on; stored on its first part ('open' = no key). With `symmetry` the
 * item of its mirror partner gets the same.
 * @param {Project} project
 * @param {string} id any shape of the item
 * @param {'open'|'stuffed'} join
 * @param {{symmetry?: boolean}} [options]
 * @returns {Project} the same project for an unknown id or another value
 */
export function setSewing(project, id, join, { symmetry = false } = {}) {
  const ids = itemIds(project, id);
  if (!ids.length || !['open', 'stuffed'].includes(join)) return project;
  const other = symmetry && partnerItem(project, ids);
  const firsts = new Set([firstOf(project, ids), ...(other ? [firstOf(project, other)] : [])]);
  return {
    ...project,
    shapes: project.shapes.map((s) => {
      if (!firsts.has(s)) return s;
      const { join: _old, ...rest } = s;
      return join === 'stuffed' ? { ...rest, join } : rest;
    }),
  };
}

/**
 * Set where an item is stuffed and how firmly; stored on its first part ('auto' = no
 * key: stuffed automatically). With `symmetry` the item of its mirror partner gets
 * the same.
 * @param {Project} project
 * @param {string} id any shape of the item
 * @param {import('./project.js').Stuffing|null|'auto'} stuff null or no rounds: not stuffed
 * @param {{symmetry?: boolean}} [options]
 * @returns {Project} the same project for an unknown id
 */
export function setStuffing(project, id, stuff, { symmetry = false } = {}) {
  const ids = itemIds(project, id);
  if (!ids.length) return project;
  const valid = stuff === 'auto' ? null : validStuff(stuff) || { at: [], firm: DEFAULT_FIRM };
  const other = symmetry && partnerItem(project, ids);
  const firsts = new Set([firstOf(project, ids), ...(other ? [firstOf(project, other)] : [])]);
  return {
    ...project,
    shapes: project.shapes.map((s) => {
      if (!firsts.has(s)) return s;
      const { stuff: _old, ...rest } = s;
      return valid ? { ...rest, stuff: { at: [...valid.at], firm: valid.firm } } : rest;
    }),
  };
}

/**
 * Choose how a group's corners are worked; stored on its first part ('rows' = no key).
 * @param {Project} project
 * @param {string} id any shape of the group
 * @param {import('./spine.js').Corner} corners
 * @returns {Project} the same project for an unknown id
 */
export function setCorners(project, id, corners) {
  const ids = itemIds(project, id);
  if (!ids.length) return project;
  const first = firstOf(project, ids);
  return {
    ...project,
    shapes: project.shapes.map((s) => {
      if (s !== first) return s;
      const { corners: _old, ...rest } = s;
      return corners === 'rows' ? rest : { ...rest, corners };
    }),
  };
}
