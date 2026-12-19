/**
 * One small 3D yarn shape per stitch type, in a local "stitch box":
 *   x: across the stitch (-0.5 … 0.5, along the round)
 *   y: up (0 = top of the parent stitch it is worked into, 1 = its own top)
 *   z: outwards (away from the stuffing)
 * Each instance is stretched into place with a matrix, so each shape is built once and the GPU
 * draws thousands of copies (InstancedMesh).
 * @module ui/scene/yarn-templates
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const v = (x, y, z) => new THREE.Vector3(x, y, z);
/** Yarn thickness in stitch-box units: neighbouring stitches touch like real fabric. */
const YARN_RADIUS = 0.15;
/** Tube resolution per quality: segments along the curve, segments around the yarn. */
const RESOLUTION = { low: { along: 10, around: 4 }, high: { along: 20, around: 6 } };

// Real amigurumi from the outside: rows of "V"s, each topped by a sideways chain loop.
const TOP_LOOP = [v(-0.5, 1, 0), v(0, 1.07, 0.2), v(0.5, 1, 0), v(0, 0.96, -0.18)];
const V_LEGS = [
  v(-0.38, 0.97, 0.1),
  v(-0.16, 0.5, 0.2),
  v(0, 0.06, 0.1),
  v(0.16, 0.5, 0.2),
  v(0.38, 0.97, 0.1),
];

/** A yarn-over wrapped around the legs (hdc / dc / tr). */
function wrap(y, tilt) {
  return [v(-0.32, y - tilt, 0.24), v(0, y, 0.3), v(0.32, y + tilt, 0.24), v(0, y, -0.04)];
}

/** Bobble / popcorn / puff: several loops pulled outwards. */
function bulge(loops, out, spread) {
  const curves = [];
  for (let k = 0; k < loops; k++) {
    const x = (k / (loops - 1) - 0.5) * spread;
    curves.push({
      pts: [
        v(x * 0.25, 0.05, 0.08),
        v(x * 0.9, 0.3, out * 0.7),
        v(x, 0.55, out),
        v(x * 0.6, 0.85, out * 0.6),
        v(x * 0.2, 0.97, 0.12),
      ],
      closed: false,
    });
  }
  return curves;
}

const SHAPES = {
  sc: () => [
    { pts: TOP_LOOP, closed: true },
    { pts: V_LEGS, closed: false },
  ],
  hdc: () => [...SHAPES.sc(), { pts: wrap(0.5, 0), closed: true }],
  dc: () => [
    ...SHAPES.sc(),
    { pts: wrap(0.38, 0.06), closed: true },
    { pts: wrap(0.66, 0.06), closed: true },
  ],
  tr: () => [
    ...SHAPES.sc(),
    { pts: wrap(0.3, 0.05), closed: true },
    { pts: wrap(0.52, 0.05), closed: true },
    { pts: wrap(0.74, 0.05), closed: true },
  ],
  // BLO leaves the front loop as a ridge below the stitch.
  blo: () => [
    ...SHAPES.sc(),
    { pts: [v(-0.5, 0.02, 0.22), v(0, 0, 0.3), v(0.5, 0.02, 0.22)], closed: false },
  ],
  flo: () => SHAPES.sc(),
  bobble: () => [{ pts: TOP_LOOP, closed: true }, ...bulge(5, 1.25, 0.85)],
  popcorn: () => [
    { pts: TOP_LOOP.map((p) => p.clone().setZ(p.z + 0.25)), closed: true },
    ...bulge(5, 1.5, 0.95),
  ],
  puff: () => [{ pts: TOP_LOOP, closed: true }, ...bulge(3, 0.9, 0.65)],
};
/** Stitches that look like sc in yarn. */
const ALIAS = { mr: 'sc', inc: 'sc', dec: 'sc' };

const cache = new Map();

/**
 * Which template a stitch type uses.
 * @param {string} type
 * @returns {string}
 */
export function yarnShapeKey(type) {
  return SHAPES[type] ? type : ALIAS[type] || 'sc';
}

/**
 * Cached template geometry. Callers must not dispose it.
 * @param {string} type
 * @param {'low'|'high'} quality
 * @returns {THREE.BufferGeometry}
 */
export function yarnGeometry(type, quality) {
  const key = `${yarnShapeKey(type)}|${quality}`;
  if (!cache.has(key)) {
    const { along, around } = RESOLUTION[quality];
    const tubes = SHAPES[yarnShapeKey(type)]().map(
      (c) =>
        new THREE.TubeGeometry(
          new THREE.CatmullRomCurve3(c.pts, c.closed, 'centripetal'),
          along,
          YARN_RADIUS,
          around,
          c.closed,
        ),
    );
    cache.set(key, mergeGeometries(tubes));
    tubes.forEach((g) => g.dispose());
  }
  return cache.get(key);
}
