/**
 * The grid: lines through the middle of the design in all three directions and three
 * see-through sheets with a light grid, to line parts up. The sizes are worked out without the 3D
 * library, so they can be tested on their own.
 * @module ui/scene/guides
 */
import { boundingRadius, centreOf } from '../../core/shape-geometry.js';

/** Distance between grid lines, and every how many a stronger line (stitch units). */
export const GRID_STEP = 2;
export const GRID_MAJOR = 10;
/** Smallest half-size of a sheet, and room left around the design (stitch units). */
export const GRID_MIN_HALF = 20;
const GRID_MARGIN = 4;
/** How see-through the sheets and their lines are (0 = invisible). */
const SHEET_OPACITY = 0.06;
const MINOR_OPACITY = 0.18;
const MAJOR_OPACITY = 0.32;

/**
 * Half the size of the sheets: room for every shape, rounded up to a stronger line.
 * @param {import('../../core/project.js').Shape[]} shapes
 * @returns {number}
 */
export function gridHalf(shapes) {
  let far = 0;
  for (const s of shapes) {
    const c = centreOf(s);
    const r = boundingRadius(s);
    far = Math.max(far, Math.abs(c.x) + r, Math.abs(c.y) + r, Math.abs(c.z) + r);
  }
  const half = Math.ceil((far + GRID_MARGIN) / GRID_MAJOR) * GRID_MAJOR;
  return Math.max(GRID_MIN_HALF, half);
}

/** The two directions a sheet spans, as indexes of x, y, z. */
const SPANS = { xy: [0, 1], yz: [2, 1], xz: [0, 2] };

/**
 * The grid lines of one sheet, from -half to half every {@link GRID_STEP}, as pairs of end points
 * (x, y, z, x, y, z per line). The line through the middle is left out: the axis lines draw it.
 * @param {number} half
 * @param {'xy'|'yz'|'xz'} plane
 * @returns {{minor: number[], major: number[]}}
 */
export function gridSegments(half, plane) {
  const [u, v] = SPANS[plane];
  const out = { minor: [], major: [] };
  const point = (a, b) => {
    const p = [0, 0, 0];
    p[u] = a;
    p[v] = b;
    return p;
  };
  for (let k = -half; k <= half; k += GRID_STEP) {
    if (k === 0) continue;
    const list = k % GRID_MAJOR === 0 ? out.major : out.minor;
    list.push(...point(k, -half), ...point(k, half), ...point(-half, k), ...point(half, k));
  }
  return out;
}

/**
 * The grid as 3D objects: three sheets with their lines, and the left–right and front–back lines
 * (the up–down one is the scene's centre line).
 * @param {typeof import('three')} THREE
 * @param {{axis: string}} colors
 * @returns {{group: import('three').Group, update: (half: number) => void}}
 */
export function createGuides(THREE, colors) {
  const group = new THREE.Group();
  const sheetMaterial = new THREE.MeshBasicMaterial({
    color: colors.axis,
    transparent: true,
    opacity: SHEET_OPACITY,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const lineMaterial = (opacity) =>
    new THREE.LineBasicMaterial({
      color: colors.axis,
      transparent: true,
      opacity,
      depthWrite: false,
    });
  const minorMaterial = lineMaterial(MINOR_OPACITY);
  const majorMaterial = lineMaterial(MAJOR_OPACITY);
  const axisMaterial = new THREE.LineDashedMaterial({
    color: colors.axis,
    dashSize: 0.8,
    gapSize: 0.6,
  });
  let built = 0;

  function update(half) {
    if (half === built) return;
    built = half;
    for (const child of [...group.children]) {
      child.geometry.dispose();
      group.remove(child);
    }
    const lines = (flat, material) => {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(flat, 3));
      return new THREE.LineSegments(geometry, material);
    };
    for (const plane of ['xy', 'yz', 'xz']) {
      const sheet = new THREE.Mesh(new THREE.PlaneGeometry(2 * half, 2 * half), sheetMaterial);
      if (plane === 'yz') sheet.rotation.y = Math.PI / 2;
      if (plane === 'xz') sheet.rotation.x = -Math.PI / 2;
      sheet.renderOrder = 1;
      const { minor, major } = gridSegments(half, plane);
      group.add(sheet, lines(minor, minorMaterial), lines(major, majorMaterial));
    }
    const axes = lines([-half, 0, 0, half, 0, 0, 0, 0, -half, 0, 0, half], axisMaterial);
    axes.computeLineDistances();
    group.add(axes);
  }

  return { group, update };
}
