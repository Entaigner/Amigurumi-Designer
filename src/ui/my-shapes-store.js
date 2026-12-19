/**
 * My shapes on this device: saved parts and groups, each a small project, checked
 * like a design file when read. Storage may be blocked; then the list is just empty.
 * @module ui/my-shapes-store
 */
import { parseProject } from '../core/project.js';

const KEY = 'amigurumi-designer/my-shapes';
/** At most this many saved items. */
export const MY_SHAPES_MAX = 60;

/** @typedef {{id: string, name: string, project: import('../core/project.js').Project}} SavedShape */

/**
 * The saved items that are valid designs.
 * @param {unknown} raw parsed storage value
 * @param {string} now
 * @returns {SavedShape[]}
 */
function readMyShapes(raw, now) {
  if (!Array.isArray(raw)) return [];
  const list = [];
  for (const item of raw.slice(0, MY_SHAPES_MAX)) {
    if (!item || typeof item !== 'object' || typeof item.id !== 'string') continue;
    const parsed = parseProject(item.project, now);
    if (!parsed.ok || !parsed.project.shapes.length) continue;
    list.push({
      id: item.id.slice(0, 40),
      name: parsed.project.meta.title,
      project: parsed.project,
    });
  }
  return list;
}

/** @param {string} now @returns {SavedShape[]} */
export function loadMyShapes(now) {
  try {
    const raw = localStorage.getItem(KEY);
    return readMyShapes(raw ? JSON.parse(raw) : null, now);
  } catch {
    return [];
  }
}

/** @param {SavedShape[]} list @returns {boolean} kept */
export function storeMyShapes(list) {
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
    return true;
  } catch {
    return false;
  }
}

/** The `format` of a My shapes file. */
const MY_SHAPES_FORMAT = 'amigurumi-my-shapes';

/**
 * The contents of a My shapes file: all saved items, to keep or to move to another device.
 * @param {SavedShape[]} list
 * @returns {{format: string, version: 1, shapes: Array<{id: string, project: object}>}}
 */
export function myShapesFile(list) {
  return {
    format: MY_SHAPES_FORMAT,
    version: 1,
    shapes: list.map((s) => ({ id: s.id, project: s.project })),
  };
}

/**
 * The saved items in a My shapes file, checked like design files.
 * @param {unknown} data parsed file contents
 * @param {string} now
 * @returns {SavedShape[]|null} null if it isn't a My shapes file
 */
export function readMyShapesFile(data, now) {
  if (!data || typeof data !== 'object' || data.format !== MY_SHAPES_FORMAT) return null;
  return readMyShapes(data.shapes, now);
}

/**
 * Add items from a file to My shapes: ones already there (same id) are skipped, and no more than
 * MY_SHAPES_MAX are kept.
 * @param {SavedShape[]} current
 * @param {SavedShape[]} incoming
 * @returns {{list: SavedShape[], added: number, same: number, noRoom: number}}
 */
export function mergeMyShapes(current, incoming) {
  const list = [...current];
  const ids = new Set(current.map((s) => s.id));
  let added = 0;
  let same = 0;
  let noRoom = 0;
  for (const item of incoming) {
    if (ids.has(item.id)) same += 1;
    else if (list.length >= MY_SHAPES_MAX) noRoom += 1;
    else {
      list.push(item);
      ids.add(item.id);
      added += 1;
    }
  }
  return { list, added, same, noRoom };
}

/**
 * @param {string} date ISO date or time
 * @returns {string} e.g. "my-shapes-2026-11-12.json"
 */
export function myShapesFileName(date) {
  return `my-shapes-${date.slice(0, 10)}.json`;
}
