/**
 * Small 3D vector helpers on plain `{x, y, z}` objects (stitch units).
 * @module core/vector
 */

/** @typedef {{x: number, y: number, z: number}} Vec3 */

/** @param {Vec3} a @param {Vec3} b @returns {Vec3} */
export const add = (a, b) => ({ x: a.x + b.x, y: a.y + b.y, z: a.z + b.z });

/** @param {Vec3} a @param {Vec3} b @returns {Vec3} */
export const sub = (a, b) => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });

/** @param {Vec3} a @param {number} s @returns {Vec3} */
export const scale = (a, s) => ({ x: a.x * s, y: a.y * s, z: a.z * s });

/** @param {Vec3} a @param {Vec3} b @returns {number} */
export const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;

/** @param {Vec3} a @param {Vec3} b @returns {Vec3} */
export const cross = (a, b) => ({
  x: a.y * b.z - a.z * b.y,
  y: a.z * b.x - a.x * b.z,
  z: a.x * b.y - a.y * b.x,
});

/**
 * Plain square root rather than Math.hypot, whose guard against overflow is never needed for
 * stitch coordinates and makes it several times slower in V8 (this runs millions of times).
 * @param {Vec3} a
 * @returns {number}
 */
export const length = (a) => Math.sqrt(a.x * a.x + a.y * a.y + a.z * a.z);

/**
 * Unit vector in the direction of `a`; the zero vector is returned unchanged.
 * @param {Vec3} a
 * @returns {Vec3}
 */
export function normalize(a) {
  const l = length(a) || 1;
  return { x: a.x / l, y: a.y / l, z: a.z / l };
}
