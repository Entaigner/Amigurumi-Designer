/**
 * The finished toy settling: the pieces are stuffed in the hand, then the toy comes
 * down as a whole onto an invisible ground while fabric, stuffing and seams go on working; there
 * is no gravity on the fabric, so it neither slumps nor tips. Worked out step by step (a few per drawn frame) and kept frame by
 * frame, so playing it back and going back and forth costs nothing.
 * @module core/settling
 */
import { buildCloth, stepCloth } from './cloth.js';

/**
 * @typedef {import('./parts.js').Part} Part
 * @typedef {import('./geometry.js').StitchPoint} StitchPoint
 * @typedef {import('./vector.js').Vec3} Vec3
 * @typedef {import('./cloth.js').Cloth} Cloth
 *
 * @typedef {object} Settling
 * @property {Cloth} cloth
 * @property {Float32Array[]} frames positions after each step; frame 0 is the design
 * @property {Map<string, {from: number, size: number}>} ranges each part's points in a frame
 * @property {number|null} ground height of the invisible ground, once the toy has been let go
 * @property {number} drop how far the toy has come down
 */

/** Steps (1/60 s) the pieces are stuffed in the hand, then coming down and settling. */
export const IN_HAND = 60;
export const ON_TABLE = 240;
/** Frames in all: the design, then one per step. */
export const FRAMES = IN_HAND + ON_TABLE + 1;
/** How far the toy falls to the ground (stitch units), and how fast (stitch units / s²). */
export const FALL = 3;
const FALL_SPEED = 15;
/** Steps per second. */
const STEP_RATE = 60;

/**
 * @param {Part[]} parts
 * @param {Map<string, StitchPoint[]>} points by part id
 * @param {Parameters<typeof buildCloth>[2]} [options]
 * @returns {Settling}
 */
export function createSettling(parts, points, options) {
  const cloth = buildCloth(parts, points, options);
  cloth.gravity = false;
  const total = cloth.pos.length / 3;
  const ranges = new Map(
    cloth.bodies.map((b, k) => [
      b.partId,
      { from: b.from, size: (cloth.bodies[k + 1]?.from ?? total) - b.from },
    ]),
  );
  return {
    cloth,
    frames: [Float32Array.from(cloth.pos)],
    ranges,
    ground: null,
    drop: 0,
  };
}

/** @param {Settling} s @returns {number} frames worked out so far */
export const framesReady = (s) => s.frames.length;

/**
 * Work out up to `steps` more steps.
 * @param {Settling} s
 * @param {number} steps
 * @returns {boolean} whether it is all worked out
 */
export function workSettling(s, steps) {
  const { cloth, frames } = s;
  for (let k = 0; k < steps && frames.length < FRAMES; k++) {
    if (frames.length === IN_HAND + 1) s.ground = lowestOf(cloth.pos) - FALL;
    stepCloth(cloth);
    const frame = Float32Array.from(cloth.pos);
    if (s.ground !== null) {
      const t = (frames.length - IN_HAND) / STEP_RATE;
      s.drop = Math.min((FALL_SPEED * t * t) / 2, lowestOf(frame) - s.ground);
      for (let i = 1; i < frame.length; i += 3) frame[i] -= s.drop;
    }
    frames.push(frame);
  }
  return frames.length >= FRAMES;
}

/** @param {ArrayLike<number>} pos x, y, z of each point @returns {number} the lowest y */
function lowestOf(pos) {
  let low = Infinity;
  for (let i = 1; i < pos.length; i += 3) low = Math.min(low, pos[i]);
  return low;
}

/**
 * Where a part's points are at frame k: its stitches, then its centre and end points.
 * @param {Settling} s
 * @param {string} partId
 * @param {number} k
 * @returns {Vec3[]|null} null while frame k is not worked out (or the part has no points)
 */
export function partShape(s, partId, k) {
  const frame = s.frames[k];
  const range = s.ranges.get(partId);
  if (!frame || !range) return null;
  return Array.from({ length: range.size }, (_, j) => {
    const i = 3 * (range.from + j);
    return { x: frame[i], y: frame[i + 1], z: frame[i + 2] };
  });
}
