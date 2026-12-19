/**
 * Editing operations on a project. Each returns a new project and never mutates its input,
 * so the UI can keep snapshots for undo.
 * @module core/project-ops
 */
import { anchorFor } from './edits.js';
import { linkPair, mirrorPatch, partnerOf, unlinkPair } from './pairs.js';
import { mirrorOutline } from './outline-ops.js';
import { bounds, ends } from './shape-geometry.js';
import { connectedGroups, onCentreLine } from './connections.js';
import { DEFAULTS } from './pattern.js';
import {
  DEFAULT_SHAPE_NAME,
  DEFAULT_TITLE,
  DEFAULT_YARN_NAME,
  LENGTH_MAX,
  NAME_MAX,
  RADIUS_RANGE,
  TITLE_MAX,
  YARN_MAX,
} from './project.js';

/**
 * @typedef {import('./project.js').Project} Project
 * @typedef {import('./project.js').Shape} Shape
 * @typedef {import('./project.js').Yarn} Yarn
 * @typedef {import('./project.js').Stripes} Stripes
 * @typedef {import('./vector.js').Vec3} Vec3
 * @typedef {import('./pattern.js').Result} Result
 * @typedef {import('./geometry.js').StitchPoint} StitchPoint
 * @typedef {{partId: string, round: number, index: number}} StitchRef one stitch of the result
 */

/** Gap between a shape and its plain copy (stitch units). */
const COPY_GAP = 1;
/** Positions are kept to one decimal (stitch units). */
const POSITION_DECIMALS = 10;

/**
 * @param {number} v
 * @returns {number} `v` rounded to 0.1
 */
export const roundPosition = (v) => Math.round(v * POSITION_DECIMALS) / POSITION_DECIMALS;

/**
 * @param {Shape} shape
 * @returns {boolean} true if the shape (both its ends) sits on the vertical centre line
 */
export const isOnAxis = (shape) => onCentreLine(shape, DEFAULTS);

const withShapes = (project, shapes) => ({ ...project, shapes });

/**
 * Change some properties of a shape. Radius is clamped, non-finite positions are ignored,
 * names are cut (an empty name becomes the default). A new name is the maker's own: the shape is
 * no longer marked `madeName`, unless the patch says `madeName: true`. With `symmetry`, the partner
 * of a paired shape gets the mirrored change (see {@link mirrorPatch}; names are not mirrored).
 * @param {Project} project
 * @param {string} id
 * @param {Partial<Pick<Shape, 'name'|'x'|'y'|'z'|'r'|'madeName'>>} patch
 * @param {{symmetry?: boolean}} [options]
 * @returns {Project} the same project if `id` is unknown
 */
export function patchShape(project, id, patch, { symmetry = false } = {}) {
  const partner = symmetry ? partnerOf(project, id) : null;
  const patched = patchOne(project, id, patch);
  return partner ? patchOne(patched, partner.id, mirrorPatch(patch)) : patched;
}

function patchOne(project, id, patch) {
  if (!project.shapes.some((s) => s.id === id)) return project;
  const clean = {};
  for (const key of ['x', 'y', 'z']) {
    if (Number.isFinite(patch[key])) clean[key] = patch[key];
  }
  if (Number.isFinite(patch.r)) clean.r = clampRadius(patch.r);
  const named = typeof patch.name === 'string';
  if (named) clean.name = patch.name.slice(0, NAME_MAX) || DEFAULT_SHAPE_NAME;
  const made = named && patch.madeName === true;
  return withShapes(
    project,
    project.shapes.map((s) => {
      if (s.id !== id) return s;
      const { madeName: _was, ...rest } = s;
      const next = { ...(named ? rest : s), ...clean, ...scaledEnd(s, clean.r) };
      return made ? { ...next, madeName: true } : next;
    }),
  );
}

const clampRadius = (r) => Math.min(RADIUS_RANGE.max, Math.max(RADIUS_RANGE.min, r));

/** A new size resizes the whole shape: its other end keeps its place and size in proportion. */
function scaledEnd(shape, r) {
  if (!shape.end || r === undefined) return {};
  const f = r / shape.r;
  const { dx, dy, dz } = shape.end;
  return { end: { dx: dx * f, dy: dy * f, dz: dz * f, r: clampRadius(shape.end.r * f) } };
}

/** Ends closer than this are not moved any closer (stitch units). */
const END_GAP_MIN = 0.5;

/**
 * Move one end of a two-ended shape and/or change its thickness; the other end keeps its place.
 * An end pulled further than `LENGTH_MAX` away stops there; a move onto the other end is ignored.
 * With `symmetry`, the partner's same end gets the mirrored change.
 * @param {Project} project
 * @param {string} id
 * @param {'a'|'b'} which 'a' = the shape's own place and radius, 'b' = its `end`
 * @param {{at?: Vec3, r?: number}} change the end's new place (world) and/or radius
 * @param {{symmetry?: boolean}} [options]
 * @returns {Project} the same project if nothing changed (a ball, an unknown id, a move too short)
 */
export function setEnd(project, id, which, { at, r }, { symmetry = false } = {}) {
  const partner = symmetry ? partnerOf(project, id) : null;
  const moved = setOneEnd(project, id, which, { at, r });
  if (!partner || moved === project) return moved;
  const mirrored = at && { ...at, x: at.x === 0 ? 0 : -at.x };
  return setOneEnd(moved, partner.id, which, { at: mirrored, r });
}

function setOneEnd(project, id, which, { at, r }) {
  const shape = project.shapes.find((s) => s.id === id);
  if (!shape?.end) return project;
  const e = ends(shape);
  let [a, b] = which === 'a' ? [at || e.a, e.b] : [e.a, at || e.b];
  const d = { x: b.x - a.x, y: b.y - a.y, z: b.z - a.z };
  const length = Math.hypot(d.x, d.y, d.z);
  if (length < END_GAP_MIN) return project;
  if (length > LENGTH_MAX) {
    const f = LENGTH_MAX / length;
    const fixed = which === 'a' ? b : a;
    const sign = which === 'a' ? -1 : 1;
    const pulled = {
      x: fixed.x + sign * d.x * f,
      y: fixed.y + sign * d.y * f,
      z: fixed.z + sign * d.z * f,
    };
    [a, b] = which === 'a' ? [pulled, b] : [a, pulled];
  }
  const radius = (v) => roundPosition(clampRadius(v));
  const ra = which === 'a' && r !== undefined ? radius(r) : shape.r;
  const rb = which === 'b' && r !== undefined ? radius(r) : shape.end.r;
  const [x, y, z] = [a.x, a.y, a.z].map(roundPosition);
  const end = {
    dx: roundPosition(b.x - x),
    dy: roundPosition(b.y - y),
    dz: roundPosition(b.z - z),
    r: rb,
  };
  return withShapes(
    project,
    project.shapes.map((s) => (s.id === id ? { ...s, x, y, z, r: ra, end } : s)),
  );
}

/**
 * The words the program puts into part names, in English; the app passes them in its language.
 * @typedef {{right: string, left: string, copy: string, mirror: string}} NameWords
 * @type {Readonly<NameWords>}
 */
const NAME_WORDS = Object.freeze({
  right: 'right',
  left: 'left',
  copy: 'copy',
  mirror: 'mirror',
});

const escapeRegExp = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Swap "right" and "left" in a name (in English and in `words`, keeping capitalisation), or mark
 * it as a mirror copy.
 * @param {string} name
 * @param {NameWords} [words]
 * @returns {string}
 */
export function mirrorName(name, words = NAME_WORDS) {
  const other = new Map();
  for (const [a, b] of [
    [NAME_WORDS.right, NAME_WORDS.left],
    [words.right, words.left],
  ]) {
    other.set(a.toLowerCase(), b);
    other.set(b.toLowerCase(), a);
  }
  const alternatives = [...other.keys()].map(escapeRegExp).join('|');
  const sides = new RegExp(`(?<!\\p{L})(${alternatives})(?!\\p{L})`, 'giu');
  const swapped = name.replace(sides, (word) => {
    const to = other.get(word.toLowerCase());
    return word[0] === word[0].toUpperCase() ? to[0].toUpperCase() + to.slice(1) : to;
  });
  return swapped !== name ? swapped : `${name} (${words.mirror})`;
}

/** `name`, or with " 2", " 3" … when that name is `taken`; the name returned is taken from then on. */
function freeName(name, taken) {
  let free = name.slice(0, NAME_MAX);
  for (let n = 2; taken.has(free); n++)
    free = `${name.slice(0, NAME_MAX - `${n}`.length - 1)} ${n}`;
  taken.add(free);
  return free;
}

/** Half the width along x of some shapes (one ball: its radius). */
function halfWidth(shapes) {
  const boxes = shapes.map(bounds);
  return (Math.max(...boxes.map((b) => b.max.x)) - Math.min(...boxes.map((b) => b.min.x))) / 2;
}

/**
 * Copy a shape with its stitch edits (see {@link copyShapes}).
 * @param {Project} project
 * @param {string} id
 * @param {{newId: string, mirror: boolean, words?: NameWords}} options
 * @returns {{project: Project, shapeId: string} | null} null if `id` is unknown
 */
export function duplicateShape(project, id, { newId, mirror, words }) {
  const copied = copyShapes(project, [id], { newId: () => newId, mirror, words });
  return copied && { project: copied.project, shapeId: newId };
}

/**
 * Copy shapes with their stitch edits, appended at the end. A mirror copy of shapes off the
 * centre line goes to the other side (x → -x, edits mirrored) and every source shape without a
 * partner yet becomes a pair with its copy. Otherwise the copy is placed next to the originals.
 * A copy's `with` and `startFrom` name the copy of their part when that is copied too. Copies never inherit a
 * `pair`. A plain copy is named "<name> copy" ("<name> copy 2" … when that is taken).
 * @param {Project} project
 * @param {string[]} ids
 * @param {{newId: () => string, mirror: boolean, words?: NameWords}} options `words`: for "copy"
 *   and the mirror's names (English when left out)
 * @returns {{project: Project, ids: string[]} | null} null if an id is unknown
 */
export function copyShapes(project, ids, { newId, mirror, words = NAME_WORDS }) {
  const sources = ids.map((id) => project.shapes.find((s) => s.id === id));
  if (!sources.length || sources.some((s) => !s)) return null;
  const mirrored = mirror && !sources.every(isOnAxis);
  const shift = roundPosition(halfWidth(sources) + COPY_GAP);
  const newIds = new Map(sources.map((s) => [s.id, newId()]));
  const taken = new Set(project.shapes.map((s) => s.name));
  const copies = sources.map((source) => {
    const { pair: _notCopied, ...plain } = source;
    const copy = { ...plain, id: newIds.get(source.id) };
    if (newIds.has(source.with)) copy.with = newIds.get(source.with);
    if (newIds.has(source.startFrom?.id)) {
      copy.startFrom = { ...source.startFrom, id: newIds.get(source.startFrom.id) };
    }
    if (!mirrored) {
      // A copy's name is made up ("Head copy") until the maker names it.
      const name = freeName(`${source.name} ${words.copy}`, taken);
      return { ...copy, x: roundPosition(source.x + shift), name, madeName: true };
    }
    // A mirror's name swaps right and left (made up if the source's was), else it is made up.
    const name = mirrorName(source.name, words);
    const { madeName: _source, ...unmarked } = copy;
    const made = source.madeName || name.endsWith(`(${words.mirror})`);
    return mirrorOutline(source, {
      ...unmarked,
      x: -source.x,
      ...(source.end ? { end: { ...source.end, dx: -source.end.dx } } : {}),
      name,
      ...(made ? { madeName: true } : {}),
    });
  });
  const copiedEdits = project.edits
    .filter((e) => newIds.has(e.shapeId))
    .map((e) => ({
      shapeId: newIds.get(e.shapeId),
      type: e.type,
      dir: mirrored ? [-e.dir[0], e.dir[1], e.dir[2]] : [...e.dir],
    }));
  let next = {
    ...project,
    shapes: [...project.shapes, ...copies],
    edits: [...project.edits, ...copiedEdits],
  };
  if (mirrored) {
    for (const source of sources) {
      const copyId = newIds.get(source.id);
      if (!source.pair) next = linkPair(next, source.id, copyId, copyId);
    }
  }
  return { project: next, ids: [...newIds.values()] };
}

/**
 * Remove a shape and its stitch and colour edits. With `symmetry` its partner goes too; without, the
 * partner stays as a single shape. Shapes connected to a removed one take over its connection (a
 * neck between body and head: the head is then connected to the body), or lose theirs.
 * @param {Project} project
 * @param {string} id
 * @param {{symmetry?: boolean}} [options]
 * @returns {Project}
 */
export function deleteShape(project, id, { symmetry = false } = {}) {
  const shape = project.shapes.find((s) => s.id === id);
  const partner = partnerOf(project, id);
  const gone = new Set([id, ...(symmetry && partner ? [partner.id] : [])]);
  const byId = new Map(project.shapes.map((s) => [s.id, s]));
  const reconnect = (s) => {
    let target = s.with;
    const passed = new Set();
    while (gone.has(target) && !passed.has(target)) {
      passed.add(target);
      target = byId.get(target).with;
    }
    if (gone.has(target)) target = undefined;
    if (target === s.with) return s;
    const { with: _gone, join, ...rest } = s;
    if (target && target !== s.id) return { ...rest, ...(join ? { join } : {}), with: target };
    // The group's first part went: this part leads now and takes over the group's settings.
    const first = byId.get(passedFirst(byId, s.with, gone));
    return first ? { ...rest, ...groupSettings(first) } : rest;
  };
  const next = {
    ...project,
    shapes: project.shapes.filter((s) => !gone.has(s.id)).map(reconnect),
    edits: project.edits.filter((e) => !gone.has(e.shapeId)),
    colorEdits: project.colorEdits.filter((e) => !gone.has(e.shapeId)),
  };
  return partner && !symmetry ? unlinkPair(next, shape.pair) : next;
}

/**
 * Remove all stitch edits of one shape.
 * @param {Project} project
 * @param {string} shapeId
 * @returns {Project}
 */
export function clearEdits(project, shapeId) {
  return { ...project, edits: project.edits.filter((e) => e.shapeId !== shapeId) };
}

/**
 * Change several stitches to `type` (one undo step). Only plain sc stitches can change;
 * 'sc' removes their edits.
 * @param {Project} project
 * @param {Result} result generated from exactly this project (edit report indices)
 * @param {Map<string, StitchPoint[]>} pointsByPart stitch points of `result`, by part id
 * @param {StitchRef[]} targets
 * @param {string} type an editable stitch type
 * @returns {Project | null} null if no target can change
 */
export function setStitchTypes(project, result, pointsByPart, targets, type) {
  const find = (t) =>
    (pointsByPart.get(t.partId) || []).find((p) => p.round === t.round && p.index === t.index);
  const editable = targets
    .map((t) => ({ ref: t, point: find(t) }))
    .filter(({ point }) => point && point.base === 'sc');
  if (!editable.length) return null;

  const key = (t) => `${t.partId}|${t.round}|${t.index}`;
  const wanted = new Set(editable.map(({ ref }) => key(ref)));
  const replaced = new Set(
    result.edits.filter((r) => r.applied && wanted.has(key(r))).map((r) => r.edit),
  );
  const edits = project.edits.filter((_, i) => !replaced.has(i));
  if (type !== 'sc') {
    for (const { ref, point } of editable) {
      const part = result.parts.find((p) => p.id === ref.partId);
      const { ballId, dir } = anchorFor(part, point);
      edits.push({ shapeId: ballId, dir: [dir.x, dir.y, dir.z], type });
    }
  }
  return { ...project, edits };
}

/**
 * Add a yarn at the end of the yarn list.
 * @param {Project} project
 * @param {Yarn} yarn `color` is "#rrggbb"; an empty name becomes "Yarn"
 * @returns {Project | null} null when the design already has `YARN_MAX` yarns
 */
export function addYarn(project, { id, name, color }) {
  if (project.yarns.length >= YARN_MAX) return null;
  const yarn = { id, name: cleanYarnName(name), color: color.toLowerCase() };
  return { ...project, yarns: [...project.yarns, yarn] };
}

const cleanYarnName = (name) => String(name).trim().slice(0, NAME_MAX) || DEFAULT_YARN_NAME;

/**
 * Rename a yarn or change its colour.
 * @param {Project} project
 * @param {string} id
 * @param {{name?: string, color?: string}} patch
 * @returns {Project}
 */
export function patchYarn(project, id, patch) {
  const clean = {};
  if (typeof patch.name === 'string') clean.name = cleanYarnName(patch.name);
  if (typeof patch.color === 'string') clean.color = patch.color.toLowerCase();
  return { ...project, yarns: project.yarns.map((y) => (y.id === id ? { ...y, ...clean } : y)) };
}

/**
 * Remove a yarn. Parts in it go back to the main yarn, stripes and painted spots in it go.
 * Removing the main yarn makes the next yarn the main yarn.
 * @param {Project} project
 * @param {string} id
 * @returns {Project | null} null for the last yarn (a design always has one)
 */
export function deleteYarn(project, id) {
  if (project.yarns.length <= 1 || !project.yarns.some((y) => y.id === id)) return null;
  const shapes = project.shapes.map((shape) => {
    const { yarn, stripes, ...rest } = shape;
    return {
      ...rest,
      ...(yarn && yarn !== id ? { yarn } : {}),
      ...(stripes && stripes.yarn !== id ? { stripes } : {}),
    };
  });
  return {
    ...project,
    yarns: project.yarns.filter((y) => y.id !== id),
    shapes,
    colorEdits: project.colorEdits.filter((e) => e.yarn !== id),
  };
}

/**
 * Fill a part with a yarn (and optionally stripes); its painted spots are removed. With
 * `symmetry` its partner gets the same.
 * @param {Project} project
 * @param {string} id
 * @param {{yarn: string, stripes?: Stripes | null}} fill
 * @param {{symmetry?: boolean}} [options]
 * @returns {Project}
 */
export function fillShape(project, id, { yarn, stripes = null }, { symmetry = false } = {}) {
  const partner = symmetry ? partnerOf(project, id) : null;
  const ids = new Set([id, ...(partner ? [partner.id] : [])]);
  const shapes = project.shapes.map((shape) => {
    if (!ids.has(shape.id)) return shape;
    const { stripes: _old, ...rest } = shape;
    return { ...rest, yarn, ...(stripes ? { stripes: { ...stripes } } : {}) };
  });
  return {
    ...project,
    shapes,
    colorEdits: project.colorEdits.filter((e) => !ids.has(e.shapeId)),
  };
}

/** What a group's first part says for the whole group. */
export const GROUP_KEYS = Object.freeze(['join', 'corners', 'startFrom', 'stuff']);

/**
 * The group settings of a shape that is a group's first part.
 * @param {Shape} first
 * @returns {Partial<Shape>}
 */
function groupSettings(first) {
  return Object.fromEntries(
    GROUP_KEYS.filter((k) => first[k] !== undefined && first[k] !== 'piece').map((k) => [
      k,
      first[k],
    ]),
  );
}

/**
 * The shape (among `gone`) at the end of the connections from `id`: a group's removed first part.
 * @param {Map<string, Shape>} byId
 * @param {string} id
 * @param {Set<string>} gone
 * @returns {string|undefined}
 */
function passedFirst(byId, id, gone) {
  const passed = new Set();
  let at = id;
  while (gone.has(at) && !passed.has(at)) {
    passed.add(at);
    const s = byId.get(at);
    if (s.join !== 'piece' || !s.with) return at;
    at = s.with;
  }
  return undefined;
}

/**
 * The ids crocheted in one piece with a part (itself included), through 'piece' connections in
 * either direction.
 * @param {Project} project
 * @param {string} id
 * @returns {Set<string>} empty for an unknown id
 */
export function pieceIds(project, id) {
  const balls = project.shapes.map((s) => ({
    id: s.id,
    connectedTo: s.join === 'piece' ? s.with : undefined,
  }));
  const group = connectedGroups(balls).find((g) => g.some((b) => b.id === id));
  return new Set(group ? group.map((b) => b.id) : []);
}

/**
 * Let the piece whose first part is `id` start at a part end, or at the usual place again.
 * @param {Project} project
 * @param {string} id the first part of the piece (core/pattern `Part.startId`)
 * @param {import('./project.js').StartFrom|null} start one of the piece's `starts`; null: as usual
 * @returns {Project} unchanged for an unknown part
 */
export function setStartFrom(project, id, start) {
  if (!project.shapes.some((s) => s.id === id)) return project;
  const shapes = project.shapes.map((s) => {
    if (s.id !== id) return s;
    const { startFrom: _, ...rest } = s;
    return start ? { ...rest, startFrom: { id: start.id, end: start.end } } : rest;
  });
  return { ...project, shapes };
}

/**
 * Move the shapes `ids` (together, in their own order) just before the first of `targetIds`, or
 * just after the last of them. The order of the shapes is the order of the pieces and of the parts
 * made separately in the pattern.
 * @param {Project} project
 * @param {string[]} ids the parts of the piece or part that moves
 * @param {string[]} targetIds the parts of the piece or part it goes next to
 * @param {boolean} [after] after the target instead of before it
 * @returns {Project} unchanged when nothing moves
 */
export function moveEntry(project, ids, targetIds, after = false) {
  const moving = new Set(ids);
  const block = project.shapes.filter((s) => moving.has(s.id));
  const rest = project.shapes.filter((s) => !moving.has(s.id));
  const targets = rest.flatMap((s, i) => (targetIds.includes(s.id) ? [i] : []));
  if (!block.length || !targets.length) return project;
  const at = after ? Math.max(...targets) + 1 : Math.min(...targets);
  const shapes = [...rest.slice(0, at), ...block, ...rest.slice(at)];
  return shapes.every((s, i) => s === project.shapes[i]) ? project : { ...project, shapes };
}

/**
 * Move a part to the front of its group: just before the group's earliest part, so the
 * group keeps its place among the others and nothing is sewn differently. Its settings stay on the
 * part the others are joined onto. A bent group's name and id follow the order of its parts, so a
 * PDF pattern block limited to it is pointed at the new id.
 * @param {Project} project
 * @param {string} id
 * @param {Result} result generated from exactly this project
 * @returns {Project|null} null for an unknown part, one not in a group or already first
 */
export function moveToGroupFront(project, id, result) {
  const ids = pieceIds(project, id);
  const first = project.shapes.find((s) => ids.has(s.id));
  if (ids.size < 2 || first.id === id) return null;
  const moving = project.shapes.find((s) => s.id === id);
  const rest = project.shapes.filter((s) => s !== moving);
  const at = rest.indexOf(first);
  const shapes = [...rest.slice(0, at), moving, ...rest.slice(at)];
  const piece = result.parts.find((part) => part.balls.some((b) => b.id === id));
  const from = piece?.shape === 'mesh' ? piece.id : null;
  const to = shapes
    .filter((s) => ids.has(s.id))
    .map((s) => s.id)
    .join('+');
  const pdf = from && project.pdf ? renamePdfPart(project.pdf, from, to) : project.pdf;
  return { ...project, shapes, ...(pdf ? { pdf } : {}) };
}

/**
 * The PDF with every pattern block limited to part `from` showing part `to` instead.
 * @param {import('./pdf-doc.js').PdfDoc} pdf
 * @param {string} from
 * @param {string} to
 * @returns {import('./pdf-doc.js').PdfDoc}
 */
function renamePdfPart(pdf, from, to) {
  const rename = (e) =>
    e.kind === 'pattern' && e.parts?.includes(from)
      ? { ...e, parts: e.parts.map((p) => (p === from ? to : p)) }
      : e;
  return {
    ...pdf,
    pages: pdf.pages.map((page) => ({ ...page, elements: page.elements.map(rename) })),
  };
}

/**
 * Take a part out of its piece: it is made separately and sewn on with an open edge. Parts
 * connected to it take over its piece connection, or are made separately too when it had none.
 * Its mirror partner is not changed.
 * @param {Project} project
 * @param {string} id
 * @returns {Project|null} null for an unknown part or one not in a piece with others
 */
export function separateShape(project, id) {
  const shape = project.shapes.find((s) => s.id === id);
  if (!shape || pieceIds(project, id).size < 2) return null;
  const passOn = shape.join === 'piece' ? shape.with : undefined;
  const open = ({ join: _old, with: _with, ...rest }) => rest;
  const shapes = project.shapes.map((s) => {
    if (s.id === id) return passOn ? open(s) : s;
    if (s.join !== 'piece' || s.with !== id) return s;
    // Without the first part, what hung on it leads its own group, with the group's settings.
    return passOn ? { ...s, with: passOn } : { ...open(s), ...groupSettings(shape) };
  });
  return { ...project, shapes };
}

/**
 * Paint several stitches (`whole`: their whole rounds) in a yarn, or with `yarn` null remove the
 * paint there (one undo step). Painted spots already on the targets are replaced.
 * @param {Project} project
 * @param {Result} result generated from exactly this project (colour report indices)
 * @param {Map<string, StitchPoint[]>} pointsByPart stitch points of `result`, by part id
 * @param {StitchRef[]} targets
 * @param {string | null} yarn
 * @param {{whole?: boolean}} [options]
 * @returns {Project | null} null if nothing changes
 */
export function setYarns(project, result, pointsByPart, targets, yarn, { whole = false } = {}) {
  const find = (t) =>
    (pointsByPart.get(t.partId) || []).find((p) => p.round === t.round && p.index === t.index);
  const found = targets.map((t) => ({ ref: t, point: find(t) })).filter(({ point }) => point);
  if (!found.length) return null;

  const roundKey = (t) => `${t.partId}|${t.round}`;
  const stitchKey = (t) => `${t.partId}|${t.round}|${t.index}`;
  const key = whole ? roundKey : stitchKey;
  const wanted = new Set(found.map(({ ref }) => key(ref)));
  const replaced = new Set(
    result.colorEdits
      .filter(
        (r) => r.applied && wanted.has(key(r)) && (whole || !project.colorEdits[r.edit].whole),
      )
      .map((r) => r.edit),
  );
  if (yarn === null && !replaced.size) return null;
  const colorEdits = project.colorEdits.filter((_, i) => !replaced.has(i));
  if (yarn !== null) {
    const seen = new Set();
    for (const { ref, point } of found) {
      if (seen.has(key(ref))) continue;
      seen.add(key(ref));
      const part = result.parts.find((p) => p.id === ref.partId);
      const { ballId, dir } = anchorFor(part, point);
      colorEdits.push({ shapeId: ballId, dir: [dir.x, dir.y, dir.z], yarn, whole });
    }
  }
  return { ...project, colorEdits };
}

/**
 * Remove all painted spots of one shape.
 * @param {Project} project
 * @param {string} shapeId
 * @returns {Project}
 */
export function clearColorEdits(project, shapeId) {
  return { ...project, colorEdits: project.colorEdits.filter((e) => e.shapeId !== shapeId) };
}

/**
 * Rename the design. The title is trimmed and cut; an empty title becomes the default.
 * @param {Project} project
 * @param {string} title
 * @returns {Project}
 */
export function setTitle(project, title) {
  const clean = String(title).trim().slice(0, TITLE_MAX) || DEFAULT_TITLE;
  return { ...project, meta: { ...project.meta, title: clean } };
}

/**
 * @param {Project} project
 * @param {string} now ISO date
 * @returns {Project} with `meta.modified` set
 */
export function touch(project, now) {
  return { ...project, meta: { ...project.meta, modified: now } };
}
