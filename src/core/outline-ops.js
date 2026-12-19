/**
 * Changes to a part's outline: turning a part into a starting outline, giving a plain
 * shape an outline that looks the same, and setting a new outline from the outline editor. The
 * part keeps its start and direction; its length and widest half-width follow the outline.
 * With `symmetry` its partner changes too, mirrored.
 * @module core/outline-ops
 */
import { outlineFrame, STARTING_OUTLINES, WAYS } from './outline.js';
import { partnerOf } from './pairs.js';
import { RADIUS_RANGE } from './project.js';
import { alongLine, centreOf, widestRadius } from './shape-geometry.js';
import { add, cross, dot, length, normalize, scale, sub } from './vector.js';

/**
 * @typedef {import('./project.js').Project} Project
 * @typedef {import('./project.js').Shape} Shape
 * @typedef {import('./outline.js').Outline} Outline
 * @typedef {{outline?: Outline, length?: number, r?: number, section?: string, worked?: string,
 *   top?: string, curve?: number, spin?: number}} OutlineChange
 */

/** Starting outlines the old shapes don't cover, in menu order after them. */
export const OUTLINE_KINDS = Object.freeze(
  Object.keys(STARTING_OUTLINES).filter((k) => !['ball', 'egg', 'tube', 'cone'].includes(k)),
);
/** Keys an outline part has that a plain shape doesn't. */
const OUTLINE_KEYS = Object.freeze(['outline', 'section', 'worked', 'top', 'curve', 'spin']);
/** A flat starting outline is this many times as long as its widest half-width. */
const FLAT_LENGTH = 2;
/** Shortest and longest an outline part can be (stitch units). */
const LENGTH_RANGE = Object.freeze({ min: 1, max: 60 });
/** Points read off a plain shape when it gets an outline. */
const SAMPLES = 13;

const clamp = (v, { min, max }) => Math.min(max, Math.max(min, v));
const round2 = (v) => Math.round(v * 100) / 100;

/** A shape without its outline keys. */
export function plainShape(shape) {
  const out = { ...shape };
  for (const k of OUTLINE_KEYS) delete out[k];
  return out;
}

/** The direction a part points along and how long it is. */
function lineOf(shape) {
  if (shape.end) {
    const along = { x: shape.end.dx, y: shape.end.dy, z: shape.end.dz };
    return { dir: normalize(along), len: length(along) };
  }
  return { dir: { x: 0, y: 1, z: 0 }, len: 2 * shape.r };
}

/** A part from `start` along `dir`, `len` long, `r` at its widest. */
function placed(shape, start, dir, len, r) {
  const end = scale(dir, len);
  return {
    ...shape,
    x: round2(start.x),
    y: round2(start.y),
    z: round2(start.z),
    r: round2(r),
    end: { dx: round2(end.x), dy: round2(end.y), dz: round2(end.z), r: round2(r) },
  };
}

/**
 * A part as one of the starting outlines, around the same middle and along the same direction,
 * as wide at its widest.
 * @param {Shape} shape
 * @param {string} kind a key of STARTING_OUTLINES
 * @returns {Shape}
 */
export function asStartingOutline(shape, kind) {
  const start = STARTING_OUTLINES[kind];
  const r = clamp(widestRadius(shape), RADIUS_RANGE);
  const { dir, len } = lineOf(shape);
  const flat = start.section.startsWith('flat');
  const longest = flat ? FLAT_LENGTH * r : Math.max(len, r);
  const middle = centreOf(shape);
  const from = sub(middle, scale(dir, longest / 2));
  return {
    ...placed(plainShape(shape), from, dir, longest, r),
    kind,
    outline: structuredClone(start.outline),
    ...(start.section !== 'round' ? { section: start.section } : {}),
    ...(WAYS[start.section][0] !== 'rounds' ? { worked: WAYS[start.section][0] } : {}),
  };
}

/**
 * A plain shape (ball, egg, tube, cone) with an outline read off its own profile: it looks the
 * same, and its outline can now be changed point by point.
 * @param {Shape} shape
 * @returns {Shape} an outline part already stays as it is
 */
export function withOutline(shape) {
  if (shape.outline) return shape;
  const { dir } = lineOf(shape);
  const centre = centreOf(shape);
  const along = alongLine(shape, { origin: centre, axis: dir });
  const len = along.max - along.min;
  const widest = Math.max(widestRadius(shape), 1e-6);
  const right = Array.from({ length: SAMPLES }, (_, i) => {
    // Closer together near the ends, where round ends curve fast.
    const f = (1 - Math.cos((Math.PI * i) / (SAMPLES - 1))) / 2;
    return { y: round2(f), x: round2(along.radiusAt(along.min + f * len) / widest) };
  });
  const start = add(centre, scale(dir, along.min));
  return { ...placed(shape, start, dir, len, widest), outline: { right } };
}

/**
 * Give a part a new outline or new outline settings.
 * @param {Project} project
 * @param {string} id
 * @param {OutlineChange} change `length` and `r` in stitch units
 * @param {{symmetry?: boolean}} [options]
 * @returns {Project}
 */
export function setOutline(project, id, change, { symmetry = false } = {}) {
  const shape = project.shapes.find((s) => s.id === id);
  if (!shape) return project;
  const changed = changeOne(withOutline(shape), change);
  const partner = symmetry ? partnerOf(project, id) : null;
  const mirrored = partner && mirror(changed, partner);
  const shapes = project.shapes.map((s) =>
    s.id === id ? changed : mirrored && s.id === mirrored.id ? mirrored : s,
  );
  return { ...project, shapes };
}

function changeOne(shape, change) {
  const { dir, len } = lineOf(shape);
  const start = { x: shape.x, y: shape.y, z: shape.z };
  const next = placed(
    shape,
    start,
    dir,
    Number.isFinite(change.length) ? clamp(change.length, LENGTH_RANGE) : len,
    Number.isFinite(change.r) ? clamp(change.r, RADIUS_RANGE) : shape.r,
  );
  const out = { ...next, ...(change.outline ? { outline: structuredClone(change.outline) } : {}) };
  for (const key of ['section', 'worked', 'top', 'curve', 'spin']) {
    if (change[key] !== undefined) out[key] = change[key];
  }
  const section = out.section ?? 'round';
  if (!WAYS[section].includes(out.worked ?? 'rounds')) out.worked = WAYS[section][0];
  if (out.worked === 'rounds') delete out.worked;
  if (out.section === 'round') delete out.section;
  if (out.top === 'closed') delete out.top;
  if (!out.curve) delete out.curve;
  if (!out.spin) delete out.spin;
  return out;
}

/** The partner of `shape` as its mirror image across the middle. */
function mirror(shape, partner) {
  return mirrorOutline(shape, {
    ...plainShape(partner),
    kind: shape.kind,
    x: -shape.x,
    y: shape.y,
    z: shape.z,
    r: shape.r,
    end: { ...shape.end, dx: -shape.end.dx },
  });
}

/**
 * `target`, already placed as the mirror image (x → -x) of `source`, with `source`'s outline
 * mirrored too: the outline's sides swap and the part turns so its right side points where the
 * mirror of `source`'s left side points. So every point of it, front and curve included, is the
 * mirror of a point of `source`, whichever way the part points. A `source` without an outline
 * gives `target` unchanged.
 * @param {Shape} source
 * @param {Shape} target
 * @returns {Shape}
 */
export function mirrorOutline(source, target) {
  if (!source.outline) return target;
  const out = { ...plainShape(target) };
  for (const k of OUTLINE_KEYS) if (k in source) out[k] = structuredClone(source[k]);
  const { right, left } = source.outline;
  if (left) out.outline = { right: structuredClone(left), left: structuredClone(right) };
  const side = outlineFrame(source).side;
  const wanted = { x: side.x, y: -side.y, z: -side.z };
  const unturned = outlineFrame({ ...out, spin: 0 });
  const other = cross(unturned.side, unturned.u);
  const degrees = (Math.atan2(dot(wanted, other), dot(wanted, unturned.side)) * 180) / Math.PI;
  const spin = Math.round(degrees * 1000) / 1000;
  delete out.spin;
  return spin === 0 ? out : { ...out, spin: spin === -180 ? 180 : spin };
}

/**
 * The outline of a part in stitch units, for the outline editor: points from its start, `x` from
 * its middle line.
 * @param {Shape} shape an outline part
 */
export function outlineInStitches(shape) {
  const { len } = lineOf(shape);
  const scaleSide = (pts) => pts.map((q) => ({ ...q, y: q.y * len, x: q.x * shape.r }));
  return {
    right: scaleSide(shape.outline.right),
    left: shape.outline.left ? scaleSide(shape.outline.left) : null,
  };
}

/**
 * An outline in stitch units back as an outline change: its height is the part's length, its
 * widest point the part's widest half-width.
 * @param {{right: {y: number, x: number, corner?: true}[], left: {y: number, x: number, corner?: true}[]|null}} sides
 * @returns {OutlineChange}
 */
export function outlineFromStitches(sides) {
  const all = [...sides.right, ...(sides.left ?? [])];
  const height = Math.max(LENGTH_RANGE.min, ...all.map((q) => q.y));
  const widest = Math.max(RADIUS_RANGE.min, ...all.map((q) => q.x));
  const norm = (pts) =>
    pts.map((q) => ({
      y: round2(q.y / height),
      x: round2(q.x / widest),
      ...(q.corner ? { corner: true } : {}),
    }));
  const outline = { right: norm(sides.right), ...(sides.left ? { left: norm(sides.left) } : {}) };
  outline.right[outline.right.length - 1].y = 1;
  if (outline.left) outline.left[outline.left.length - 1].y = 1;
  return { outline, length: height, r: widest };
}
