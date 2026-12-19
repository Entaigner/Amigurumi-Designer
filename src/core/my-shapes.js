/**
 * My shapes: a part or a whole group saved for later, with its yarns, stitches,
 * colours and stuffing, and put into any design again. A saved item is a small project of its
 * own, so it is stored and checked like a design file (core/project `parseProject`).
 * @module core/my-shapes
 */
import { itemIds } from './group-ops.js';
import { createProject, YARN_MAX } from './project.js';
import { bounds } from './shape-geometry.js';

/** @typedef {import('./project.js').Project} Project */
/** @typedef {import('./project.js').Shape} Shape */

/**
 * The item a shape belongs to (the part, or its whole group), as a project of its own.
 * Joins and pairs that point to shapes outside it are dropped; every shape names its yarn.
 * @param {Project} project
 * @param {string} id any shape of the item
 * @param {{name: string, now: string}} o
 * @returns {Project|null} null for an unknown id
 */
export function savedItem(project, id, { name, now }) {
  const ids = itemIds(project, id);
  if (!ids.length) return null;
  const inside = new Set(ids);
  const main = project.yarns[0].id;
  const shapes = project.shapes
    .filter((s) => inside.has(s.id))
    .map((s) => {
      const copy = /** @type {Shape} */ ({ ...s, yarn: s.yarn || main });
      if (copy.with && !inside.has(copy.with)) {
        delete copy.with;
        if (copy.join === 'piece') delete copy.join;
      }
      if (
        copy.pair &&
        !project.shapes.some((o) => o.id !== s.id && o.pair === s.pair && inside.has(o.id))
      ) {
        delete copy.pair;
      }
      if (copy.startFrom && !inside.has(copy.startFrom.id)) delete copy.startFrom;
      return copy;
    });
  const colorEdits = project.colorEdits.filter((e) => inside.has(e.shapeId));
  const used = new Set([...shapes.map((s) => s.yarn), ...colorEdits.map((e) => e.yarn)]);
  for (const s of shapes) if (s.stripes) used.add(s.stripes.yarn);
  return createProject({
    title: name,
    shapes,
    edits: project.edits.filter((e) => inside.has(e.shapeId)),
    yarns: project.yarns.filter((y) => used.has(y.id)),
    colorEdits,
    now,
  });
}

/** The middle of the box around some shapes. */
function middleOf(shapes) {
  const boxes = shapes.map(bounds);
  const mid = (k) =>
    (Math.min(...boxes.map((b) => b.min[k])) + Math.max(...boxes.map((b) => b.max[k]))) / 2;
  return { x: mid('x'), y: mid('y'), z: mid('z') };
}

/**
 * Put a saved item into a design: new ids, its yarns matched to the design's by colour (else
 * added; when there is no room, the main yarn), moved so its middle is at `at`, added at the end
 * of the parts (so it is sewn onto the touching part above it, like any new part).
 * @param {Project} project
 * @param {Project} saved
 * @param {{newId: () => string, at: {x: number, y: number, z: number}}} o
 * @returns {{project: Project, ids: string[]}}
 */
export function insertSaved(project, saved, { newId, at }) {
  if (!saved.shapes.length) return { project, ids: [] };
  const yarns = [...project.yarns];
  /** @type {Map<string, string>} */
  const yarnMap = new Map();
  for (const y of saved.yarns) {
    const same = yarns.find((o) => o.color.toLowerCase() === y.color.toLowerCase());
    if (same) yarnMap.set(y.id, same.id);
    else if (yarns.length < YARN_MAX) {
      const id = newId();
      yarns.push({ ...y, id });
      yarnMap.set(y.id, id);
    } else yarnMap.set(y.id, yarns[0].id);
  }
  const yarnOf = (id) => yarnMap.get(id) ?? yarns[0].id;
  const idMap = new Map(saved.shapes.map((s) => [s.id, newId()]));
  const pairMap = new Map();
  const pairOf = (p) => {
    if (!pairMap.has(p)) pairMap.set(p, `pair-${newId()}`);
    return pairMap.get(p);
  };
  const mid = middleOf(saved.shapes);
  const d = { x: at.x - mid.x, y: at.y - mid.y, z: at.z - mid.z };
  const round = (v) => Math.round(v * 100) / 100;
  const shapes = saved.shapes.map((s) => {
    const copy = /** @type {Shape} */ ({
      ...s,
      id: idMap.get(s.id),
      x: round(s.x + d.x),
      y: round(s.y + d.y),
      z: round(s.z + d.z),
      yarn: yarnOf(s.yarn),
    });
    if (s.with) copy.with = idMap.get(s.with);
    if (s.pair) copy.pair = pairOf(s.pair);
    if (s.startFrom) copy.startFrom = { ...s.startFrom, id: idMap.get(s.startFrom.id) };
    if (s.stripes) copy.stripes = { ...s.stripes, yarn: yarnOf(s.stripes.yarn) };
    return copy;
  });
  return {
    project: {
      ...project,
      yarns,
      shapes: [...project.shapes, ...shapes],
      edits: [
        ...project.edits,
        ...saved.edits.map((e) => ({ ...e, shapeId: idMap.get(e.shapeId) })),
      ],
      colorEdits: [
        ...project.colorEdits,
        ...saved.colorEdits.map((e) => ({
          ...e,
          shapeId: idMap.get(e.shapeId),
          yarn: yarnOf(e.yarn),
        })),
      ],
    },
    ids: shapes.map((s) => s.id),
  };
}
