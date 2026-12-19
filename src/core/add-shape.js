/**
 * "+ Add": a new part of a plain shape (ball, egg, tube, cone), alone or as a mirrored pair. It is
 * placed touching the chosen part so it can be sewn on at once; nothing assumes what it is for.
 * The part card's Shape choice turns a part into another of these shapes.
 * @module core/add-shape
 */
import { asStartingOutline, OUTLINE_KINDS, plainShape, setOutline } from './outline-ops.js';
import { linkPair, partnerOf } from './pairs.js';
import { RADIUS_RANGE } from './project.js';
import { roundPosition } from './project-ops.js';
import { centreOf, surfacePoint, widestRadius } from './shape-geometry.js';
import { normalize, scale, sub } from './vector.js';

/**
 * @typedef {import('./project.js').Project} Project
 * @typedef {import('./project.js').Shape} Shape
 * @typedef {import('./project.js').ShapeKind} ShapeKind
 * @typedef {import('./vector.js').Vec3} Vec3
 */

/** The shapes "+ Add" offers, in menu order. */
export const ADD_KINDS = Object.freeze(
  /** @type {ShapeKind[]} */ (['ball', 'egg', 'tube', 'cone']),
);

/** Size unit of the first part of an empty design: a 36-st ball (stitch units). */
const FIRST_SIZE = 6;
/** Size unit of a part added with nothing chosen (stitch units). */
const LOOSE_SIZE = 3;
/** A new part is this fraction of the chosen part's radius. */
const SIZE_OF_CHOSEN = 0.5;
/** A new part reaches this fraction of its radius into the chosen part, to be sewn on. */
const OVERLAP = 0.4;
/** Gap between the middle and a mirrored pair added with nothing chosen (stitch units). */
const PAIR_GAP = 1;

/** Widest radius of each outline per size unit (see {@link shapeOutline}). */
const WIDEST_PER_UNIT = Object.freeze({ ball: 1, egg: 1, tube: 0.5, cone: 0.6 });
/** A ball this far from the middle (stitch units) turns into a shape pointing outwards. */
const OFF_MIDDLE = 0.5;

const clampRadius = (r) => roundPosition(Math.min(RADIUS_RANGE.max, Math.max(RADIUS_RANGE.min, r)));

/**
 * The outline of a shape, pointing up.
 * @param {ShapeKind} kind
 * @param {number} u size unit (stitch units)
 * @returns {{r: number, end?: import('./shape-geometry.js').ShapeEnd}}
 */
export function shapeOutline(kind, u) {
  const up = (length, r) => ({ dx: 0, dy: roundPosition(length), dz: 0, r: clampRadius(r) });
  switch (kind) {
    case 'egg':
      return { r: clampRadius(u), end: up(0.8 * u, 0.65 * u) };
    case 'tube':
      return { r: clampRadius(0.5 * u), end: up(2 * u, 0.5 * u) };
    case 'cone':
      return { r: clampRadius(0.6 * u), end: up(2 * u, RADIUS_RANGE.min) };
    default:
      return { r: clampRadius(u) };
  }
}

/**
 * The outline of a shape whose widest round has radius `widest`, pointing up.
 * @param {ShapeKind} kind
 * @param {number} widest
 */
const outlineFor = (kind, widest) => shapeOutline(kind, widest / WIDEST_PER_UNIT[kind]);

/**
 * Turn a part into another shape with the same widest round, middle point and direction. A ball
 * gets a direction: outwards when it is off the middle, else up. Everything else about the part
 * (name, yarn, joins, pair, stitches and paint) stays. With `symmetry` its partner changes too,
 * mirrored.
 * @param {Project} project
 * @param {string} id
 * @param {ShapeKind} kind
 * @param {{symmetry?: boolean}} [options]
 * @returns {Project} the same project for an unknown part or shape
 */
export function setShapeKind(project, id, kind, { symmetry = false } = {}) {
  const shape = project.shapes.find((s) => s.id === id);
  if (!shape || ![...ADD_KINDS, ...OUTLINE_KINDS].includes(kind)) return project;
  if (OUTLINE_KINDS.includes(kind)) {
    const outlined = asStartingOutline(shape, kind);
    const others = project.shapes.map((s) => (s.id === id ? outlined : s));
    return setOutline({ ...project, shapes: others }, id, {}, { symmetry });
  }
  const changed = reshaped(plainShape(shape), kind);
  const partner = symmetry ? partnerOf(project, id) : null;
  const mirrored = partner && {
    ...plainShape(partner),
    ...changed,
    id: partner.id,
    name: partner.name,
    x: -changed.x,
    ...(changed.end ? { end: { ...changed.end, dx: -changed.end.dx } } : {}),
  };
  if (mirrored && !mirrored.end) delete mirrored.end;
  const shapes = project.shapes.map((s) =>
    s.id === id ? changed : mirrored && s.id === mirrored.id ? mirrored : s,
  );
  return { ...project, shapes };
}

/** `shape` as the outline of `kind`, around the same middle and along the same direction. */
function reshaped(shape, kind) {
  const { r, end } = outlineFor(kind, widestRadius(shape));
  const { end: _old, ...rest } = shape;
  const centre = centreOf(shape);
  if (!end) return { ...rest, kind, ...place(centre, r) };
  const dir = shape.end
    ? normalize({ x: shape.end.dx, y: shape.end.dy, z: shape.end.dz })
    : Math.abs(centre.x) >= OFF_MIDDLE
      ? { x: Math.sign(centre.x), y: 0, z: 0 }
      : { x: 0, y: 1, z: 0 };
  const along = scale(dir, end.dy);
  const a = sub(centre, scale(along, 0.5));
  const placed = place(a, r, {
    dx: roundPosition(along.x),
    dy: roundPosition(along.y),
    dz: roundPosition(along.z),
    r: end.r,
  });
  return { ...rest, kind, ...placed };
}

/**
 * Add a part of `kind` (or a mirrored pair of them).
 * @param {Project} project
 * @param {{kind: ShapeKind, label: string, pair: boolean, chosenId: string|null, near: Vec3,
 *   newId: () => string, sides?: {right: string, left: string}}} options `label` names the part
 *   ("Tube"); `near` places it when nothing is chosen (the middle of the view; the first part of a
 *   design only takes its height); `sides` name the two of a pair (English when left out)
 * @returns {{project: Project, shapeIds: string[]}} the new shapes, the right one first
 */
export function addShape(
  project,
  { kind, label, pair, chosenId, near, newId, sides = { right: 'right', left: 'left' } },
) {
  const chosen = project.shapes.find((s) => s.id === chosenId) || null;
  const u = chosen ? chosen.r * SIZE_OF_CHOSEN : project.shapes.length ? LOOSE_SIZE : FIRST_SIZE;
  const outline = shapeOutline(kind, u);
  let shape;
  if (chosen) {
    // Outwards: to the right, or to the left for a part left of the middle.
    const side = centreOf(chosen).x < 0 ? -1 : 1;
    const dir = { x: side, y: 0, z: 0 };
    const touch = surfacePoint(chosen, dir);
    const a = { ...touch, x: touch.x + side * (1 - OVERLAP) * outline.r };
    const end = outline.end && { ...outline.end, dx: side * outline.end.dy, dy: 0 };
    shape = place(a, outline.r, end);
  } else {
    // The first part of a design sits on the middle line, so it is crocheted as a piece.
    const first = !project.shapes.length && !pair;
    const x = pair ? Math.max(Math.abs(near.x), u + PAIR_GAP) : first ? 0 : near.x;
    shape = place({ ...near, x, z: first ? 0 : near.z }, outline.r, outline.end);
  }

  const n = nextNumber(project, kind, label, sides);
  const base = { kind, ...shape };
  if (!pair) {
    const single = { id: newId(), name: `${label} ${n}`, madeName: true, ...base };
    return { project: { ...project, shapes: [...project.shapes, single] }, shapeIds: [single.id] };
  }
  const mirror = {
    ...base,
    x: -base.x,
    ...(base.end ? { end: { ...base.end, dx: -base.end.dx } } : {}),
  };
  const [right, left] = base.x >= 0 ? [base, mirror] : [mirror, base];
  const r = { id: newId(), name: `${label} ${n} ${sides.right}`, madeName: true, ...right };
  const l = { id: newId(), name: `${label} ${n} ${sides.left}`, madeName: true, ...left };
  const added = { ...project, shapes: [...project.shapes, r, l] };
  return { project: linkPair(added, r.id, l.id, r.id), shapeIds: [r.id, l.id] };
}

/** Position, radius and other end of a new part, rounded like every edit. */
function place(a, r, end) {
  return {
    x: roundPosition(a.x),
    y: roundPosition(a.y),
    z: roundPosition(a.z),
    r,
    ...(end ? { end } : {}),
  };
}

/** The first number n from (parts of that kind + 1) whose names "label n…" are all free. */
function nextNumber(project, kind, label, sides) {
  const taken = new Set(project.shapes.map((s) => s.name));
  let n = project.shapes.filter((s) => s.kind === kind).length + 1;
  const free = (k) =>
    ['', ` ${sides.right}`, ` ${sides.left}`].every((side) => !taken.has(`${label} ${k}${side}`));
  while (!free(n)) n++;
  return n;
}
