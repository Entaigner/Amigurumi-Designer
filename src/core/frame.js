/**
 * Local coordinate frame of a part: an axis the rounds are stacked along plus two radial
 * directions. Points are addressed as (t along the axis, r from the axis, theta around it).
 * @module core/frame
 */
import { add, cross, normalize, scale } from './vector.js';

/** @typedef {import('./vector.js').Vec3} Vec3 */
/** @typedef {{origin: Vec3, axis: Vec3, u: Vec3, v: Vec3}} Frame */

/** Full turn in radians. */
export const TAU = Math.PI * 2;

/** Axes closer to vertical than this (|axis.y|) use +x as the round start direction. */
const VERTICAL_AXIS_LIMIT = 0.9;

/**
 * @param {Vec3} origin
 * @param {Vec3} axis direction the rounds advance in
 * @returns {Frame}
 */
export function makeFrame(origin, axis) {
  const a = normalize(axis);
  const vertical = Math.abs(a.y) > VERTICAL_AXIS_LIMIT;
  const helper = Math.abs(a.y) < VERTICAL_AXIS_LIMIT ? { x: 0, y: 1, z: 0 } : { x: 1, y: 0, z: 0 };
  // Vertical pieces: rounds start at +x (the viewer's right).
  const u = vertical ? { x: 1, y: 0, z: 0 } : normalize(cross(helper, a));
  const v = normalize(cross(a, u));
  return { origin, axis: a, u, v };
}

/**
 * Unit direction away from the axis at angle `theta`.
 * @param {Frame} frame
 * @param {number} theta radians
 * @returns {Vec3}
 */
export function radial(frame, theta) {
  return add(scale(frame.u, Math.cos(theta)), scale(frame.v, Math.sin(theta)));
}

/**
 * @param {Frame} frame
 * @param {number} t position along the axis
 * @param {number} r distance from the axis
 * @param {number} theta angle around the axis (radians)
 * @returns {Vec3}
 */
export function framePoint(frame, t, r, theta) {
  return add(add(frame.origin, scale(frame.axis, t)), scale(radial(frame, theta), r));
}

/**
 * Mean of angles on the circle (radians).
 * @param {number[]} angles
 * @returns {number}
 */
export function circularMean(angles) {
  let s = 0;
  let c = 0;
  for (const a of angles) {
    s += Math.sin(a);
    c += Math.cos(a);
  }
  return Math.atan2(s, c);
}
