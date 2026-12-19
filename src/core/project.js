/**
 * The project document (file format v4): the single source of truth. Everything else
 * is derived from it. Loading validates untrusted data and migrates older files (v1 to v3).
 * @module core/project
 */
import { connectCentreLine } from './connections.js';
import { dropOldJoins, fromStartOther, hierarchyOrder } from './migrate.js';
import { DEFAULT_FIRM } from './lines.js';
import { DEFAULTS } from './pattern.js';
import { assetIdsOf, parseDoc } from './pdf-doc.js';
import { isEditable } from './stitches.js';
import { parseOutline, SECTIONS, STARTING_OUTLINES, TOP_ENDS, WAYS } from './outline.js';
import { PATTERN_TEXT_MAX } from './pattern-texts.js';
import { stripMarks } from './text-marks.js';

/**
 * @typedef {{yarn: string, every: number}} Stripes every `every` rounds the other yarn
 * @typedef {'ball'|'egg'|'tube'|'cone'} ShapeKind
 * @typedef {{id: string, name: string, kind: ShapeKind, x: number, y: number, z: number, r: number,
 *   end?: import('./shape-geometry.js').ShapeEnd, pair?: string, yarn?: string, stripes?: Stripes,
 *   join?: string, with?: string, corners?: string, startFrom?: StartFrom, stuff?: Stuffing,
 *   madeName?: true}} Shape `madeName`: the app made the name up; the maker hasn't named it yet
 *   Position and radius in stitch units; y up, z towards the viewer. `end`: the other end of a
 *   shape with two ends, relative to (x, y, z), and its radius (none = a ball); `kind` only names
 *   the shape (core/shape-geometry). The two shapes of a
 *   left/right pair (e.g. the arms) share the same `pair` value. `yarn`: the part's yarn id
 *   (none = the main yarn). `join` (`SHAPE_JOINS`): 'piece' = in one group (crocheted in one
 *   piece) with the shape `with`; otherwise how the part, or the group it is the first part of
 *   (the one not connected to another), is sewn on (none = 'open', an open edge). `corners` (`SHAPE_CORNERS`, on the first
 *   part of a group; none = 'rows'): how the group's corners are worked. `startFrom`: on the first
 *   part of a piece (the one the others are connected to) or a part on its own, the part end it
 *   starts at (none, or not a free end: the usual start).
 *   `stuff` (on the first part of a piece; none = automatic): where it is stuffed and
 *   how firmly; no rounds = not stuffed.
 *   The order of the shapes says what is sewn onto what: each part or group onto the touching one
 *   above it in the list.
 * @typedef {{id: string, end: 0|1}} StartFrom a part end: `end` 0 = at the part's x, y, z (a
 *   ball: its bottom), 1 = at its `end`
 * @typedef {{at: number[], firm: number}} Stuffing `at`: the rounds after which the piece is
 *   stuffed (sorted, from 1); `firm`: how firmly, 0 (lightly) … 1 (very firmly)
 * @typedef {{shapeId: string, dir: [number, number, number], type: string}} ProjectEdit
 *   "The stitch where the surface is, seen from the shape's centre in direction dir, is a <type>."
 * @typedef {{id: string, name: string, color: string}} Yarn `color` is "#rrggbb"
 * @typedef {{shapeId: string, dir: [number, number, number], yarn: string, whole: boolean}}
 *   ColorEdit "The stitch (whole: its round) at that spot (as ProjectEdit) is in <yarn>."
 * @typedef {{title: string, created: string, modified: string}} ProjectMeta ISO dates
 * @typedef {{stitchWidth: number, stitchHeight: number, [key: string]: unknown}} ProjectSettings
 * @typedef {object} Project
 * @property {'amigurumi-project'} format
 * @property {5} version
 * @property {ProjectMeta} meta
 * @property {ProjectSettings} settings
 * @property {import('./pattern-texts.js').PatternTexts} [patternTexts] the maker's own words
 * @property {Shape[]} shapes
 * @property {ProjectEdit[]} edits
 * @property {Yarn[]} yarns the first one is the main yarn ("A")
 * @property {ColorEdit[]} colorEdits
 * @property {import('./pdf-doc.js').PdfDoc} [pdf] the PDF pages
 * @property {Record<string, string>} [assets] pictures the PDF pages use: id → PNG / JPEG data URL
 *   Reserved keys of later milestones (joins, colours, rows, …) are kept as they are.
 *
 * @typedef {{ok: true, project: Project, migrated: boolean}
 *   | {ok: false, error: 'not-a-project' | 'too-new' | 'empty'}} ParseResult
 */

const PROJECT_FORMAT = 'amigurumi-project';
const PROJECT_VERSION = 8;
/** From this version on, parts are joined into one piece only when connected. */
const CONNECTIONS_VERSION = 3;
/** From this version on, the order of the shapes says what is sewn onto what. */
const HIERARCHY_VERSION = 4;
/** From this version on, a piece names the part end it starts at. */
const START_VERSION = 5;
/** From this version on, a piece without stuffing marks is stuffed automatically. */
const AUTO_STUFF_VERSION = 6;
/** Allowed shape radius (stitch units), for files and the editor alike. */
export const RADIUS_RANGE = Object.freeze({ min: 1, max: 20 });
/** Longest distance between the two ends of a shape (stitch units). */
export const LENGTH_MAX = 60;
/** Ends closer than this are one point: the shape is a ball (stitch units). */
const LENGTH_MIN = 0.05;
/** Names of shapes; all of them are described by two ends (core/shape-geometry). */
const SHAPE_KINDS = Object.freeze([
  'ball',
  'egg',
  'tube',
  'cone',
  ...Object.keys(STARTING_OUTLINES).filter((k) => !['ball', 'egg', 'tube', 'cone'].includes(k)),
]);
/** A part's turn about its own length, in degrees. */
const SPIN_RANGE = Object.freeze({ min: -180, max: 180 });
/** Allowed stitch width/height (stitch units). */
export const SETTING_RANGE = Object.freeze({ min: 0.5, max: 3 });
export const NAME_MAX = 40;
export const TITLE_MAX = 80;
export const ID_MAX = 40;
/** Most yarns in one design (letters A–Z). */
export const YARN_MAX = 26;
/** Stripes: a change every 1 to 4 rounds. */
export const STRIPE_RANGE = Object.freeze({ min: 1, max: 4 });
/** @type {Readonly<Yarn>} the yarn of a new design */
export const DEFAULT_YARN = Object.freeze({ id: 'yarn-a', name: 'Baby pink', color: '#f4b6c2' });
export const DEFAULT_YARN_NAME = 'Yarn';
/** Longest accepted date string. */
const DATE_MAX = 40;
export const DEFAULT_TITLE = 'Untitled design';
export const DEFAULT_SHAPE_NAME = 'Ball';
/** @type {Readonly<{stitchWidth: number, stitchHeight: number}>} */
export const DEFAULT_SETTINGS = Object.freeze({
  stitchWidth: DEFAULTS.stitchWidth,
  stitchHeight: DEFAULTS.stitchHeight,
});
const PATTERN_SETTING_KEYS = /** @type {const} */ (['stitchWidth', 'stitchHeight']);
/** How far a stitch may bunch (min) or stretch (max), share of an even stitch. */
export const LIMIT_RANGES = Object.freeze({
  stitchMin: Object.freeze({ min: 0.4, max: 0.95 }),
  stitchMax: Object.freeze({ min: 1.05, max: 2 }),
});
const KNOWN_KEYS = [
  'format',
  'version',
  'meta',
  'settings',
  'shapes',
  'edits',
  'yarns',
  'colorEdits',
  'pdf',
  'assets',
  'patternTexts',
];
/** Pictures of the PDF pages: at most this many, each at most this long. */
const ASSETS_MAX = 60;
export const ASSET_MAX_CHARS = 600_000;
const ASSET = /^data:image\/(png|jpeg);base64,[A-Za-z0-9+/=]+$/;
const COLOR_PATTERN = /^#[0-9a-f]{6}$/i;
/** How a part is joined ('piece' = in a group with another; the others: sewn on); none = 'open'. */
const SHAPE_JOINS = Object.freeze(['open', 'stuffed', 'piece']);
/** How the corners of a group are worked (core/spine); none = 'rows'. */
// 'graded' is marked for removal; not removed yet.
const SHAPE_CORNERS = Object.freeze(['rows', 'bump', 'graded']);
/** Corner ways that are gone: old name → the way such a file opens with. */
const OLD_CORNERS = Object.freeze({
  bend: 'rows',
  tall: 'rows',
  shaped: 'rows',
  heel: 'rows',
  even: 'rows',
});

const isNumber = (v) => typeof v === 'number' && Number.isFinite(v);
/** A shape's `corners` key when the value is known (old names renamed). */
const cornersOf = (c) => {
  const corners = Object.hasOwn(OLD_CORNERS, c) ? OLD_CORNERS[c] : c;
  return SHAPE_CORNERS.includes(corners) ? { corners } : {};
};
/** A shape's `stuff` key when it has valid marks. */
const stuffOf = (v) => {
  const stuff = validStuff(v);
  return stuff ? { stuff } : {};
};
/** A shape's `startFrom` key when it names a part end. */
const startFromOf = (v) =>
  isObject(v) && typeof v.id === 'string' && v.id && (v.end === 0 || v.end === 1)
    ? { startFrom: { id: cut(v.id, ID_MAX), end: v.end } }
    : {};
const isObject = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);
const clamp = (v, range) => Math.min(range.max, Math.max(range.min, v));
const cut = (s, max) => stripMarks(s).slice(0, max);

/** Stuffing marks per piece at most, the highest round one can name. */
export const STUFF_MAX = 12;
const STUFF_ROUND_MAX = 999;
export { DEFAULT_FIRM };

/**
 * Stuffing marks as they may be stored (no rounds: the user's "not stuffed"),
 * or null when not stuffing marks.
 * @param {unknown} v
 * @returns {Stuffing|null}
 */
export function validStuff(v) {
  if (!isObject(v) || !Array.isArray(v.at)) return null;
  const rounds = v.at.filter((n) => Number.isInteger(n) && n >= 1 && n <= STUFF_ROUND_MAX);
  const at = [...new Set(rounds)].sort((a, b) => a - b).slice(0, STUFF_MAX);
  return { at, firm: isNumber(v.firm) ? clamp(v.firm, { min: 0, max: 1 }) : DEFAULT_FIRM };
}

/**
 * A new, empty-metadata project.
 * @param {{title?: string, shapes?: Shape[], edits?: ProjectEdit[], yarns?: Yarn[],
 *   colorEdits?: ColorEdit[], now: string}} init
 *   `now` is an ISO date string (passed in so this stays pure)
 * @returns {Project}
 */
export function createProject({
  title = DEFAULT_TITLE,
  shapes = [],
  edits = [],
  yarns = [{ ...DEFAULT_YARN }],
  colorEdits = [],
  now,
}) {
  return {
    format: PROJECT_FORMAT,
    version: PROJECT_VERSION,
    meta: { title, created: now, modified: now },
    settings: { ...DEFAULT_SETTINGS },
    shapes,
    edits,
    yarns,
    colorEdits,
  };
}

/**
 * Validate (and if needed migrate) data from a file or storage. Never throws.
 * @param {unknown} data parsed JSON
 * @param {string} now ISO date for missing metadata
 * @returns {ParseResult}
 */
export function parseProject(data, now) {
  if (!isObject(data)) return { ok: false, error: 'not-a-project' };
  const isV1 = data.format === undefined && Array.isArray(data.balls);
  if (!isV1) {
    if (data.format !== PROJECT_FORMAT || !Array.isArray(data.shapes)) {
      return { ok: false, error: 'not-a-project' };
    }
    if (!isNumber(data.version) || data.version > PROJECT_VERSION) {
      return { ok: false, error: 'too-new' };
    }
  }
  const yarns = validateYarns(isV1 ? [] : data.yarns);
  const yarnIds = new Set(yarns.map((y) => y.id));
  const version = isV1 ? 1 : data.version;
  const listed = isV1 ? data.balls.map(v1Shape) : data.shapes;
  const valid = validateShapes(listed, yarnIds, {
    oldJoins: version < HIERARCHY_VERSION,
    oldStarts: version < START_VERSION,
  });
  // No parts is an empty design; parts that are all broken is not a design.
  if (!valid.length && listed.length) return { ok: false, error: 'empty' };
  // Older files merged the centre line automatically: connect it, so the pattern stays the same.
  const connected = version < CONNECTIONS_VERSION ? connectCentreLine(valid) : valid;
  // Older files chose what a part is sewn onto by size: put each host first, so it stays.
  const older = version < HIERARCHY_VERSION;
  const ordered = older ? dropOldJoins(hierarchyOrder(connected)) : connected;
  // Older files could only start a piece at its other end: name that end.
  const started = version < START_VERSION ? fromStartOther(ordered) : ordered;
  // Older files had no automatic stuffing: a piece without marks stays not stuffed.
  const shapes = version < AUTO_STUFF_VERSION ? keepNoStuffing(started) : started;
  const rawEdits = Array.isArray(data.edits) ? data.edits : [];
  const project = {
    ...(isV1 ? {} : unknownKeys(data, KNOWN_KEYS)),
    format: PROJECT_FORMAT,
    version: PROJECT_VERSION,
    meta: validateMeta(isV1 ? {} : data.meta, now),
    settings: validateSettings(isV1 ? {} : data.settings),
    shapes,
    edits: validateEdits(isV1 ? rawEdits.map(v1Edit) : rawEdits),
    yarns,
    colorEdits: validateColorEdits(isV1 ? [] : data.colorEdits, yarnIds),
    ...(isV1 ? {} : parsePdfWithAssets(data.pdf, data.assets)),
    ...(isV1 ? {} : validatePatternTexts(data.patternTexts)),
  };
  return { ok: true, project, migrated: older || version < AUTO_STUFF_VERSION };
}

/**
 * @param {Project} project
 * @returns {string} JSON text for a project file
 */
export function serializeProject(project) {
  return JSON.stringify(project, null, 2);
}

/**
 * Map a project to the pattern core's input. Edits keep their order, so `EditReport.edit`
 * indices of the result refer to `project.edits`.
 * @param {Project} project
 * @returns {{balls: import('./pattern.js').Ball[], options: Partial<import('./pattern.js').Options>,
 *   edits: import('./pattern.js').Edit[], colors: import('./colors.js').Colors,
 *   texts: import('./pattern-texts.js').PatternTexts|undefined}}
 */
export function toPatternInput(project) {
  const options = {};
  for (const key of PATTERN_SETTING_KEYS) options[key] = project.settings[key];
  for (const key of Object.keys(LIMIT_RANGES)) {
    if (project.settings[key] !== undefined) options[key] = project.settings[key];
  }
  return {
    balls: project.shapes.map((shape) => {
      const { id, name, x, y, z, r, end, yarn, stripes, join, corners, startFrom, stuff } = shape;
      const { outline, section, worked, top, curve, spin } = shape;
      const connected = join === 'piece' && shape.with;
      return {
        id,
        name,
        x,
        y,
        z,
        r,
        ...(end ? { end: { ...end } } : {}),
        ...(yarn ? { yarn } : {}),
        ...(stripes ? { stripes: { ...stripes } } : {}),
        ...(join ? { join } : {}),
        ...(corners ? { corners } : {}),
        ...(connected ? { connectedTo: shape.with } : {}),
        ...(startFrom ? { startFrom: { ...startFrom } } : {}),
        stuff: stuff ? { at: [...stuff.at], firm: stuff.firm } : 'auto',
        ...(outline ? { outline: structuredClone(outline), section: section ?? 'round' } : {}),
        ...(outline ? { worked: worked ?? 'rounds', top: top ?? 'closed' } : {}),
        ...(outline && curve ? { curve } : {}),
        ...(outline && spin ? { spin } : {}),
      };
    }),
    options,
    texts: project.patternTexts,
    edits: project.edits.map((e) => ({
      ballId: e.shapeId,
      dir: { x: e.dir[0], y: e.dir[1], z: e.dir[2] },
      type: e.type,
    })),
    colors: {
      yarns: project.yarns.map(({ id, name }) => ({ id, name })),
      edits: project.colorEdits.map((e) => ({
        ballId: e.shapeId,
        dir: { x: e.dir[0], y: e.dir[1], z: e.dir[2] },
        yarn: e.yarn,
        whole: e.whole,
      })),
    },
  };
}

/**
 * Shapes of a file from before automatic stuffing: those without marks get "not stuffed".
 * @param {Shape[]} shapes
 * @returns {Shape[]}
 */
function keepNoStuffing(shapes) {
  return shapes.map((s) => (s.stuff ? s : { ...s, stuff: { at: [], firm: DEFAULT_FIRM } }));
}

// ---------- validation ----------

/** Keys this version does not know, kept for forward compatibility (never `__proto__`). */
function unknownKeys(data, known) {
  return Object.fromEntries(
    Object.entries(data).filter(([k]) => !known.includes(k) && k !== '__proto__'),
  );
}

/**
 * The PDF pages and the pictures they use; an unusable document is dropped with its
 * pictures, pictures it doesn't use are dropped.
 * @returns {{pdf?: import('./pdf-doc.js').PdfDoc, assets?: Record<string, string>}}
 */
export function parsePdfWithAssets(rawDoc, rawAssets) {
  const all = isObject(rawAssets) ? rawAssets : {};
  const valid = Object.keys(all)
    .filter(
      (id) =>
        id !== '__proto__' &&
        typeof all[id] === 'string' &&
        all[id].length <= ASSET_MAX_CHARS &&
        ASSET.test(all[id]),
    )
    .slice(0, ASSETS_MAX);
  const pdf = parseDoc(rawDoc, new Set(valid));
  if (!pdf) return {};
  const used = assetIdsOf(pdf);
  const assets = Object.fromEntries(valid.filter((id) => used.has(id)).map((id) => [id, all[id]]));
  return { pdf, ...(Object.keys(assets).length ? { assets } : {}) };
}

/**
 * The project without its pictures (for undo steps: pictures never change, so they are kept once).
 * @param {Project} project
 * @returns {Project}
 */
export function withoutAssets(project) {
  const { assets: _assets, ...rest } = project;
  return rest;
}

/**
 * The project with the pictures its PDF pages use, taken from `pool`.
 * @param {Project} project
 * @param {Map<string, string>} pool picture id → data URL
 * @returns {Project}
 */
export function withAssets(project, pool) {
  const rest = withoutAssets(project);
  const ids = project.pdf ? [...assetIdsOf(project.pdf)].filter((id) => pool.has(id)) : [];
  return ids.length
    ? { ...rest, assets: Object.fromEntries(ids.map((id) => [id, pool.get(id)])) }
    : rest;
}

function v1Shape(ball) {
  return isObject(ball) ? { ...ball, kind: 'ball' } : ball;
}

function v1Edit(edit) {
  if (!isObject(edit) || !isObject(edit.dir)) return null;
  return { shapeId: edit.ballId, dir: [edit.dir.x, edit.dir.y, edit.dir.z], type: edit.type };
}

/**
 * @param {unknown[]} list
 * @param {Set<string>} yarnIds
 * @param {{oldJoins: boolean, oldStarts: boolean}} old also accept the ways of joining of version 3
 *   and "start at the other end" of version 4 (core/migrate replaces them)
 */
function validateShapes(list, yarnIds, { oldJoins, oldStarts }) {
  const joins = oldJoins ? [...SHAPE_JOINS, 'together', 'fromBody'] : SHAPE_JOINS;
  const seen = new Set();
  const shapes = [];
  list.forEach((s, i) => {
    if (
      !isObject(s) ||
      !SHAPE_KINDS.includes(s.kind) ||
      !isNumber(s.x) ||
      !isNumber(s.y) ||
      !isNumber(s.r)
    ) {
      return;
    }
    let id = typeof s.id === 'string' && s.id ? cut(s.id, ID_MAX) : `shape-${i}`;
    if (seen.has(id)) id = cut(`${id}-${i}`, ID_MAX);
    seen.add(id);
    shapes.push({
      id,
      name: typeof s.name === 'string' ? cut(s.name, NAME_MAX) : DEFAULT_SHAPE_NAME,
      ...(s.madeName === true ? { madeName: true } : {}),
      kind: s.kind,
      x: s.x,
      y: s.y,
      z: isNumber(s.z) ? s.z : 0,
      r: clamp(s.r, RADIUS_RANGE),
      ...validEnd(s.end),
      ...(typeof s.pair === 'string' && s.pair ? { pair: cut(s.pair, ID_MAX) } : {}),
      ...(yarnIds.has(s.yarn) ? { yarn: s.yarn } : {}),
      ...(joins.includes(s.join) ? { join: s.join } : {}),
      ...cornersOf(s.corners),
      ...(validStripes(s.stripes, yarnIds)
        ? { stripes: { yarn: s.stripes.yarn, every: s.stripes.every } }
        : {}),
      ...(typeof s.with === 'string' && s.with ? { with: cut(s.with, ID_MAX) } : {}),
      ...(oldStarts && s.startOther === true ? { startOther: true } : {}),
      ...startFromOf(s.startFrom),
      ...stuffOf(s.stuff),
      ...outlineOf(s),
    });
  });
  return dropBrokenConnections(dropBrokenPairs(shapes));
}

/**
 * A part's outline and how it is made; {} when it has none. Only what differs from the
 * usual is kept.
 */
function outlineOf(s) {
  const outline = parseOutline(s.outline);
  if (!outline) return {};
  const section = SECTIONS.includes(s.section) ? s.section : 'round';
  const worked = WAYS[section].includes(s.worked) ? s.worked : WAYS[section][0];
  return {
    outline,
    ...(section !== 'round' ? { section } : {}),
    ...(worked !== 'rounds' ? { worked } : {}),
    ...(TOP_ENDS.includes(s.top) && s.top !== 'closed' ? { top: s.top } : {}),
    ...(isNumber(s.curve) && s.curve > 0 ? { curve: Math.min(1, s.curve) } : {}),
    ...(isNumber(s.spin) && s.spin !== 0 ? { spin: clamp(s.spin, SPIN_RANGE) } : {}),
  };
}

/**
 * The other end of a shape: finite numbers, radius in range, length at most `LENGTH_MAX`.
 * @returns {{end: import('./shape-geometry.js').ShapeEnd} | {}} {} = none (a ball)
 */
function validEnd(end) {
  if (!isObject(end) || ![end.dx, end.dy, end.dz, end.r].every(isNumber)) return {};
  const length = Math.hypot(end.dx, end.dy, end.dz);
  if (length < LENGTH_MIN) return {};
  const f = Math.min(1, LENGTH_MAX / length);
  return {
    end: { dx: end.dx * f, dy: end.dy * f, dz: end.dz * f, r: clamp(end.r, RADIUS_RANGE) },
  };
}

/**
 * `with` must name another shape and belongs to a 'piece' join, which needs it. A connection that
 * would close a circle is dropped (from the later shape in file order).
 */
function dropBrokenConnections(shapes) {
  const ids = new Set(shapes.map((s) => s.id));
  const cleaned = shapes.map((s) => {
    const { with: other, join, ...rest } = s;
    const keepWith = join === 'piece' && other !== undefined && other !== s.id && ids.has(other);
    const keepJoin = join !== undefined && (join !== 'piece' || keepWith);
    return { ...rest, ...(keepJoin ? { join } : {}), ...(keepWith ? { with: other } : {}) };
  });
  const linked = new Map();
  const reaches = (from, to) => {
    for (let id = from; id !== undefined; id = linked.get(id)) if (id === to) return true;
    return false;
  };
  return cleaned.map((s) => {
    if (s.join !== 'piece') return s;
    if (reaches(s.with, s.id)) {
      const { join: _dropped, with: _gone, ...rest } = s;
      return rest;
    }
    linked.set(s.id, s.with);
    return s;
  });
}

/** A left/right pair needs exactly two shapes; other `pair` values are removed. */
function dropBrokenPairs(shapes) {
  const counts = new Map();
  for (const s of shapes) if (s.pair) counts.set(s.pair, (counts.get(s.pair) || 0) + 1);
  return shapes.map((s) => {
    if (!s.pair || counts.get(s.pair) === 2) return s;
    const { pair: _dropped, ...rest } = s;
    return rest;
  });
}

function validateEdits(list) {
  return list
    .filter(
      (e) => isObject(e) && typeof e.shapeId === 'string' && validDir(e.dir) && isEditable(e.type),
    )
    .map((e) => ({ shapeId: cut(e.shapeId, ID_MAX), dir: [...e.dir], type: e.type }));
}

const validDir = (d) =>
  Array.isArray(d) && d.length === 3 && d.every(isNumber) && d.some((v) => v !== 0);

function validStripes(st, yarnIds) {
  return (
    isObject(st) &&
    yarnIds.has(st.yarn) &&
    Number.isInteger(st.every) &&
    st.every >= STRIPE_RANGE.min &&
    st.every <= STRIPE_RANGE.max
  );
}

/** At least one yarn (the main yarn), at most `YARN_MAX`, unique ids. */
function validateYarns(list) {
  const seen = new Set();
  const yarns = [];
  (Array.isArray(list) ? list : []).forEach((y, i) => {
    if (!isObject(y) || typeof y.color !== 'string' || !COLOR_PATTERN.test(y.color)) return;
    if (yarns.length >= YARN_MAX) return;
    let id = typeof y.id === 'string' && y.id ? cut(y.id, ID_MAX) : `yarn-${i}`;
    if (seen.has(id)) id = cut(`${id}-${i}`, ID_MAX);
    seen.add(id);
    const name =
      typeof y.name === 'string' && y.name.trim() ? cut(y.name, NAME_MAX) : DEFAULT_YARN_NAME;
    yarns.push({ id, name, color: y.color.toLowerCase() });
  });
  return yarns.length ? yarns : [{ ...DEFAULT_YARN }];
}

function validateColorEdits(list, yarnIds) {
  return (Array.isArray(list) ? list : [])
    .filter(
      (e) => isObject(e) && typeof e.shapeId === 'string' && validDir(e.dir) && yarnIds.has(e.yarn),
    )
    .map((e) => ({
      shapeId: cut(e.shapeId, ID_MAX),
      dir: [...e.dir],
      yarn: e.yarn,
      whole: e.whole === true,
    }));
}

function validateMeta(meta, now) {
  const m = isObject(meta) ? meta : {};
  const date = (v) => (typeof v === 'string' && v && v.length <= DATE_MAX ? v : now);
  return {
    title: typeof m.title === 'string' && m.title.trim() ? cut(m.title, TITLE_MAX) : DEFAULT_TITLE,
    created: date(m.created),
    modified: date(m.modified),
  };
}

function validateSettings(settings) {
  const s = isObject(settings)
    ? unknownKeys(settings, [...PATTERN_SETTING_KEYS, ...Object.keys(LIMIT_RANGES)])
    : {};
  for (const [key, range] of Object.entries(LIMIT_RANGES)) {
    if (isObject(settings) && isNumber(settings[key])) s[key] = clamp(settings[key], range);
  }
  for (const key of PATTERN_SETTING_KEYS) {
    s[key] =
      isObject(settings) && isNumber(settings[key])
        ? clamp(settings[key], SETTING_RANGE)
        : DEFAULT_SETTINGS[key];
  }
  return s;
}

/**
 * The maker's own pattern texts from a file; broken ones are dropped.
 * @param {*} raw
 * @returns {{patternTexts?: import('./pattern-texts.js').PatternTexts}}
 */
function validatePatternTexts(raw) {
  if (!isObject(raw)) return {};
  const text = (t) => typeof t === 'string' && t.trim() !== '';
  const id = (v) => typeof v === 'string' && v !== '';
  const clean = (t) => cut(t, PATTERN_TEXT_MAX);
  const changed = (Array.isArray(raw.changed) ? raw.changed : [])
    .filter((c) => isObject(c) && id(c.shapeId) && id(c.key) && text(c.text))
    .map((c) => ({
      shapeId: cut(c.shapeId, ID_MAX),
      key: cut(c.key, ID_MAX),
      text: clean(c.text),
    }));
  const added = (Array.isArray(raw.added) ? raw.added : [])
    .filter((a) => isObject(a) && id(a.id) && id(a.shapeId) && text(a.text) && isNumber(a.after))
    .map((a) => ({
      id: cut(a.id, ID_MAX),
      shapeId: cut(a.shapeId, ID_MAX),
      after: Math.max(0, Math.round(a.after)),
      ...(id(a.afterKey) ? { afterKey: cut(a.afterKey, 2 * ID_MAX) } : {}),
      text: clean(a.text),
    }));
  return changed.length || added.length ? { patternTexts: { changed, added } } : {};
}
