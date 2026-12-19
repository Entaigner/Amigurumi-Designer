/**
 * Left/right pairs of shapes (arms, legs, ears). The two shapes of a pair share a `pair` value;
 * with symmetry on, changing one changes the other in mirror image (x → -x).
 * @module core/pairs
 */

/**
 * @typedef {import('./project.js').Project} Project
 * @typedef {import('./project.js').Shape} Shape
 */

/**
 * @param {Project} project
 * @param {string} id
 * @returns {Shape|null} the other shape of the pair, if `id` is paired
 */
export function partnerOf(project, id) {
  const shape = project.shapes.find((s) => s.id === id);
  if (!shape || !shape.pair) return null;
  return project.shapes.find((s) => s.id !== id && s.pair === shape.pair) || null;
}

/**
 * Make two shapes a pair.
 * @param {Project} project
 * @param {string} idA
 * @param {string} idB
 * @param {string} pairId
 * @returns {Project}
 */
export function linkPair(project, idA, idB, pairId) {
  return {
    ...project,
    shapes: project.shapes.map((s) => (s.id === idA || s.id === idB ? { ...s, pair: pairId } : s)),
  };
}

/**
 * Remove the `pair` of a shape (and so of its partner, which is then alone).
 * @param {Project} project
 * @param {string} pairId
 * @returns {Project}
 */
export function unlinkPair(project, pairId) {
  return {
    ...project,
    shapes: project.shapes.map((s) => {
      if (s.pair !== pairId) return s;
      const { pair: _removed, ...rest } = s;
      return rest;
    }),
  };
}

/**
 * The same change, as seen in a mirror: positions flip left/right, everything else is copied.
 * Names are not mirrored (each side keeps its own).
 * @param {Partial<Shape>} patch
 * @returns {Partial<Shape>}
 */
export function mirrorPatch(patch) {
  const out = {};
  if ('x' in patch) out.x = patch.x === 0 ? 0 : -patch.x;
  for (const key of ['y', 'z', 'r']) if (key in patch) out[key] = patch[key];
  if (patch.end) out.end = { ...patch.end, dx: -patch.end.dx };
  return out;
}
