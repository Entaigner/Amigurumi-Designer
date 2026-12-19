/**
 * Main entry of the pattern core: balls (+ stitch edits) → parts, rounds, stitches and the
 * written pattern in US terms. Pure and deterministic; the result is regenerated on every change.
 *
 * Units are stitch units (1 ≈ one sc wide / one round high); y is up, z points to the viewer.
 * @module core/pattern
 */
import { assignYarns, usedYarns } from './colors.js';
import { applyEdits } from './edits.js';
import { connectedGroups, lineOf } from './connections.js';
import { autoStuffing, buildLines } from './lines.js';
import { applyPatternTexts } from './pattern-texts.js';
import { lowest, makeMeshPiece, startKey, startPoints } from './mesh-part.js';
import { spineCorners, spinePiece } from './spine.js';
import { EVEN_WAYS, evenPiece } from './even-piece.js';
import { crowdedStitches } from './mesh/crowding.js';
import { makeOutlinePart, sewOutlinePart } from './outline-part.js';
import { STITCH_MAX, STITCH_MIN, holdPiece } from './stitch-limits.js';
import { UPRIGHT, makeAppendagePart, makeAxisPart, sewPiece } from './parts.js';
import { startPoint } from './geometry.js';
import { unionDistance } from './mesh/surface.js';
import { alongLine, centreOf, ends, nearestOnAxis, overlap } from './shape-geometry.js';
import { abbreviations } from './stitches.js';
import { dot, length, scale, sub } from './vector.js';

/**
 * @typedef {import('./vector.js').Vec3} Vec3
 * @typedef {import('./parts.js').Part} Part
 * @typedef {import('./edits.js').EditReport} EditReport
 * @typedef {import('./stitches.js').StitchType} StitchType
 *
 * @typedef {{id: string, name: string, x: number, y: number, z: number, r: number,
 *   end?: import('./shape-geometry.js').ShapeEnd, join?: string, corners?: string,
 *   connectedTo?: string, startFrom?: import('./project.js').StartFrom,
 *   stuff?: import('./project.js').Stuffing|'auto'}} Ball
 *   A ball, or with `end` a shape with two ends (core/shape-geometry). `connectedTo`: the part it
 *   is crocheted in one piece with. On a part not connected to another (a single part, or the
 *   first part of a piece): `join` how it is sewn on ('stuffed'; otherwise an open edge),
 *   `corners` how the piece's corners are worked (`SHAPE_CORNERS`; none: short rows),
 *   `startFrom` the part end the piece starts at, `stuff` where it is stuffed and how firmly.
 *   The order of the balls says what is sewn onto what: each part or piece is sewn
 *   onto the one before it that it touches most; touching none, it is a piece of its own.
 * @typedef {{ballId: string, dir: Vec3, type: string}} Edit
 *
 * @typedef {object} Options
 * @property {number} stitchWidth width of one sc
 * @property {number} stitchHeight height of one round
 * @property {number} snap stitch counts are rounded to multiples of this
 * @property {number} startCount stitches in the magic ring
 * @property {number} axisSnap balls closer than this to the centre line count as on it
 * @property {boolean} stagger shift increases on every other round (avoids the hexagon look)
 * @property {number} editReach an edit snaps to the nearest sc within this distance
 * @property {boolean} [rough] while a part is dragged: bent pieces from a coarser surface (faster;
 *   a round may be off by a stitch or two until the full pattern follows)
 *
 * @typedef {object} Result
 * @property {Part[]} parts in input order (by each part's first ball): what a part is sewn onto
 *   always comes before it
 * @property {Options} options
 * @property {EditReport[]} edits same length and order as the edits argument
 * @property {StitchType[]} usedTypes for the abbreviations ('mr' is reported as 'sc')
 * @property {import('./colors.js').ColorReport[]} colorEdits same order as `colors.edits`
 * @property {import('./colors.js').UsedYarn[]} yarns used yarns with letters ([] without colours)
 */

/** @type {Readonly<Options>} */
export const DEFAULTS = Object.freeze({
  stitchWidth: 1,
  stitchHeight: 1,
  snap: 6,
  startCount: 6,
  axisSnap: 0.75,
  stagger: true,
  editReach: 1.0,
  stitchMin: STITCH_MIN,
  stitchMax: STITCH_MAX,
});

/** Balls with a radius at or below this are ignored (stitch units). */
const MIN_BALL_RADIUS = 0.5;

/**
 * @param {Ball[]} balls
 * @param {Partial<Options> | null} [options]
 * @param {Edit[]} [edits]
 * @param {import('./colors.js').Colors} [colors] without it, stitches have no yarn
 * @param {import('./pattern-texts.js').PatternTexts} [texts] the maker's own words
 * @returns {Result}
 */
export function generate(balls, options, edits, colors, texts) {
  const o = { ...DEFAULTS, ...(options || {}) };
  const valid = balls.filter((b) => b && b.r > MIN_BALL_RADIUS);
  const parts = makeParts(valid, o);
  const report = applyEdits(parts, valid, edits || [], o);
  const hasColors = !!colors && colors.yarns.length > 0;
  const placed = report
    .filter((r) => r.applied)
    .map((r) => ({ edit: (edits || [])[r.edit], at: r }));
  const colorReport = hasColors ? assignYarns(parts, valid, colors, o, placed) : [];
  const yarns = hasColors ? usedYarns(parts, colors) : [];
  // Colour changes are written only when the toy uses more than one yarn.
  const lettered = yarns.length > 1 ? yarns : null;
  for (const part of parts) {
    const stuff = firstPart(part.balls).stuff;
    part.stuff = stuff === 'auto' ? autoStuffing(part) : (stuff ?? null);
    part.stuffAuto = stuff === 'auto';
    buildLines(part, lettered);
    if (texts) applyPatternTexts(part, texts);
  }

  const used = new Set();
  for (const p of parts) {
    for (const rd of p.rounds) for (const t of rd.tokens) used.add(t === 'mr' ? 'sc' : t);
  }
  return { parts, options: o, edits: report, usedTypes: [...used], colorEdits: colorReport, yarns };
}

/**
 * The parts in input order, each made once what it is sewn onto is made. Connected
 * parts are always one piece, wherever they are ({@link buildPiece}); a piece too small
 * to crochet leaves its parts on their own. Each part or piece is sewn onto the one before it that
 * overlaps it most; one that touches none is a piece of its own, with a note unless it is first.
 * @param {Ball[]} balls
 * @param {Options} o
 * @returns {Part[]}
 */
function makeParts(balls, o) {
  const place = new Map(balls.map((b, i) => [b.id, i]));
  const firstOf = (group) => Math.min(...group.map((b) => place.get(b.id)));
  const items = connectedGroups(balls).sort((a, b) => firstOf(a) - firstOf(b));
  const made = [];
  for (let k = 0; k < items.length; k++) {
    const group = items[k];
    const host = hostOf(group, made);
    if (group.length > 1) {
      const piece = buildPiece(group, o, chooseStart(group, host));
      if (!piece) {
        items.splice(k + 1, 0, ...group.map((b) => [b]));
        continue;
      }
      if (host) sewPiece(piece, host, firstPart(group).join === 'stuffed' ? 'stuffed' : 'open');
      made.push(withStarts(piece, group));
    } else if (group[0].outline) {
      const part = makeOutlinePart(group[0], o);
      if (host)
        sewOutlinePart(part, host, group[0].join ?? 'open', (p) => unionDistance(host.balls, p));
      made.push(part);
    } else if (host) {
      made.push(makeAppendagePart(group[0], host, o));
    } else {
      const start = chooseStart(group, null);
      made.push(withStarts(makePiece(group, o, ownLine(group[0], o), start), group));
    }
    const part = made[made.length - 1];
    if (!host && made.length > 1) part.warnings.push(LONE_PIECE(part.name));
  }
  return made;
}

/**
 * The part made before that overlaps one of `group` most.
 * @param {Ball[]} group
 * @param {Part[]} made
 * @returns {Part|null} null when it touches none
 */
function hostOf(group, made) {
  let host = null;
  let best = 0;
  for (const q of made) {
    for (const hb of q.balls) {
      for (const b of group) {
        if (overlap(hb, b) > best) {
          best = overlap(hb, b);
          host = q;
        }
      }
    }
  }
  return host;
}

/**
 * Where a piece starts: the part end its first part's `startFrom` names; else, sewn
 * on, the part end farthest from what it is sewn onto; else null, the usual start (a straight
 * piece at the lower end of its line, a chain at its lower end part, a bent piece at its lowest
 * end).
 * @param {Ball[]} group
 * @param {Part|null} host
 * @returns {import('./mesh-part.js').StartPoint|null}
 */
function chooseStart(group, host) {
  const points = startPoints(group);
  const wanted = firstPart(group).startFrom;
  const named = wanted && points.find((p) => startKey(p) === startKey(wanted));
  if (named) return named;
  if (!host) return null;
  const away = (p) => unionDistance(host.balls, p.at);
  return points.reduce((p, q) => (away(q) > away(p) ? q : p));
}

/**
 * Give a piece the places it can start (`starts`) and the one it starts at (`startKey`).
 * @param {Part} piece
 * @param {Ball[]} group its parts
 * @returns {Part} the piece
 */
function withStarts(piece, group) {
  const points = startPoints(group);
  const begin = startPoint(piece);
  const used = points.reduce((p, q) =>
    length(sub(q.at, begin)) < length(sub(p.at, begin)) ? q : p,
  );
  piece.starts = points.map((p) => ({
    id: p.id,
    end: p.end,
    key: startKey(p),
    label: startLabel(p, group),
    at: p.at,
  }));
  piece.startKey = startKey(used);
  return piece;
}

/**
 * A start point in crochet words (provisional): "wide end" / "narrow end" of a single part,
 * else "bottom of Cone 1".
 * @param {import('./mesh-part.js').StartPoint} p
 * @param {Ball[]} group
 * @returns {string}
 */
function startLabel(p, group) {
  const ball = group.find((b) => b.id === p.id);
  if (group.length === 1) {
    const { ra, rb } = ends(ball);
    if (Math.abs(ra - rb) >= SAME_ENDS) {
      return (p.end ? rb > ra : ra > rb) ? 'wide end' : 'narrow end';
    }
  }
  return `${sideWord(p.outward)} of ${ball.name || 'Ball'}`;
}

/** Parts closer to one line than this are in line: a straight piece (stitch units). */
const LINE_EXACT = 0.01;
/** Steps that find the closest points of two parts' middle lines. */
const BRIDGE_STEPS = 4;

/** The warning on a part connected to one it doesn't touch. */
const NOT_TOUCHING = (name, other) =>
  `${name} doesn't touch ${other}. Move them together; the pattern treats them as joined.`;

/**
 * Tubes that join the parts of a piece which don't touch the rest of it, so the piece is one
 * surface, and the warning for each (connected parts are always one piece). Each loose
 * cluster of touching parts is joined to the part reached from the first part, by its connection
 * when there is one, else where they are closest.
 * @param {Ball[]} group
 * @returns {{solids: Ball[], warnings: string[]}}
 */
function bridgesOf(group) {
  const solids = [];
  const warnings = [];
  let reached = touching(group, [firstPart(group)]);
  while (reached.length < group.length) {
    const linked = (b, c) => b.connectedTo === c.id || c.connectedTo === b.id;
    let pair = null;
    for (const b of group) {
      if (reached.includes(b)) continue;
      for (const c of reached) {
        const better =
          !pair ||
          (linked(b, c) && !linked(...pair)) ||
          (linked(b, c) === linked(...pair) && overlap(b, c) > overlap(...pair));
        if (better) pair = [b, c];
      }
    }
    const [b, c] = pair;
    solids.push(bridge(b, c));
    warnings.push(NOT_TOUCHING(b.name || 'This part', c.name || 'the other part'));
    reached = touching(group, [...reached, b]);
  }
  return { solids, warnings };
}

/**
 * The parts of `group` reached from `from` through parts that touch.
 * @param {Ball[]} group
 * @param {Ball[]} from
 * @returns {Ball[]} in group order
 */
function touching(group, from) {
  const reached = new Set(from);
  for (let grew = true; grew;) {
    grew = false;
    for (const b of group) {
      if (reached.has(b) || ![...reached].some((r) => overlap(r, b) > 0)) continue;
      reached.add(b);
      grew = true;
    }
  }
  return group.filter((b) => reached.has(b));
}

/**
 * A tube from part `b` to part `c` between the closest points of their middle lines.
 * @param {Ball} b
 * @param {Ball} c
 * @returns {Ball}
 */
function bridge(b, c) {
  let p = centreOf(b);
  let q = nearestOnAxis(c, p);
  for (let k = 0; k < BRIDGE_STEPS; k++) {
    p = nearestOnAxis(b, q);
    q = nearestOnAxis(c, p);
  }
  const r = Math.max(1, Math.min(b.r, c.r) / 2);
  const { x: dx, y: dy, z: dz } = sub(q, p);
  return { id: `bridge:${b.id}`, name: '', ...p, r, end: { dx, dy, dz, r } };
}

/** Grown pieces with this share of their stitches crowded are worth working the other way. */
const CROWDED_SHARE = 0.02;
/** Crowded like this, a grown piece isn't kept even if the other way bends the stitch limits. */
const TOO_CROWDED_SHARE = 0.05;
/** Crowded like this, whichever way it is worked: the maker hears about it. */
const PILED_UP_SHARE = 0.2;
/** The warning on such a piece (provisional). */
const PILED_UP = (name) =>
  `In ${name}, many stitches pile up where the rounds run into each other. Choose another Beginning for it, or sew its parts together.`;

/**
 * A grown piece, or the other way of working it when the growing edge met itself so that stitches
 * pile up, and the other way has fewer of them. While a finger moves a part it stays grown (fast).
 * @param {Part|null} grown
 * @param {() => Part|null} other
 * @param {Options} o
 * @returns {Part|null}
 */
function lessCrowded(grown, other, o) {
  if (!grown || o.rough) return grown;
  const stitches = grown.rounds.reduce((sum, rd) => sum + rd.stitches.length, 0);
  const crowded = crowdedStitches(grown);
  if (crowded < CROWDED_SHARE * stitches) return grown;
  const even = other();
  if (even) {
    holdPiece(even, o);
    if (crowdedStitches(even) < crowded) {
      if (crowded >= TOO_CROWDED_SHARE * stitches || !even.warnings.length) return even;
      holdPiece(grown, o);
      if (grown.warnings.length) return even;
      return grown;
    }
  }
  if (crowded >= PILED_UP_SHARE * stitches) grown.warnings.push(PILED_UP(grown.name));
  return grown;
}

/**
 * A piece of connected parts: straight along their line when they are exactly in one line and
 * touch, along each part's line with bends at the corners when they form a chain (core/spine),
 * else grown over their surface (joined by tubes where they don't touch).
 * @param {Ball[]} group
 * @param {Options} o
 * @param {import('./mesh-part.js').StartPoint|null} [start] where it starts (null: as usual)
 * @returns {Part|null} null only when the parts are too small to crochet
 */
function buildPiece(group, o, start = null) {
  const first = firstPart(group);
  const bridges = bridgesOf(group);
  const line = bridges.solids.length ? null : lineOf(group, { ...o, axisSnap: LINE_EXACT });
  if (!line) {
    // A chain of parts: along each part's own line, or on smooth rounds; else grown over the whole
    // surface.
    const corners = first.corners || 'rows';
    const chained = !bridges.solids.length;
    const startAt = start || lowest(startPoints(group));
    // Only a chain with corners: the smooth field follows one line, a fork would lose a branch.
    const smooth = EVEN_WAYS.includes(corners) && chained && spineCorners(group, start?.id)?.length;
    const bent =
      (smooth && evenPiece(group, o, first, startAt, corners)) ||
      (chained && spinePiece(group, o, first, corners === 'bump' ? 'bump' : 'rows', start?.id)) ||
      lessCrowded(
        makeMeshPiece(group, o, first, bridges.solids, startAt),
        () =>
          EVEN_WAYS.includes(corners) && chained
            ? evenPiece(group, o, first, startAt, corners)
            : null,
        o,
      );
    if (!bent) return null;
    holdPiece(bent, o);
    bent.startNote = startNote(bent);
    bent.warnings.push(...bridges.warnings);
    return bent;
  }
  // Along the line from its lower end, as the piece is named and crocheted.
  const inLine = [...group].sort((a, b) => alongLine(a, line).min - alongLine(b, line).min);
  const piece = makePiece(inLine, o, line, start);
  piece.startId = first.id;
  return piece;
}

/** The note on a part that touches none of the parts before it in the list. */
const LONE_PIECE = (name) =>
  `${name} is crocheted as a piece of its own: it doesn't touch a part above it in the list that it could be sewn onto.`;

/** Ends whose radii differ by less than this look the same: no start line (stitch units). */
const SAME_ENDS = 0.25;

/** The line the other way round: the piece starts at its other end. */
const reversed = (line) => ({ origin: line.origin, axis: scale(line.axis, -1) });

/**
 * The first part of a connected group: the one that isn't connected to another part of it.
 * @param {Ball[]} group
 * @returns {Ball}
 */
function firstPart(group) {
  const ids = new Set(group.map((b) => b.id));
  return group.find((b) => !ids.has(b.connectedTo) || b.connectedTo === b.id) || group[0];
}

/**
 * Where the piece starts, in crochet words (wording provisional), or null when both ends
 * look the same (a ball, an even tube) and the choice makes no difference.
 * @param {Part} piece
 * @returns {string|null}
 */
function startNote(piece) {
  if (piece.balls.length > 1) {
    const { ball, outward } = startSide(piece);
    return `Start at the ${sideWord(outward)} of ${ball.name || 'Ball'}.`;
  }
  const e = ends(piece.balls[0]);
  if (Math.abs(e.ra - e.rb) < SAME_ENDS) return null;
  const startR = dot(sub(e.b, e.a), piece.frame.axis) > 0 ? e.ra : e.rb;
  return startR > Math.min(e.ra, e.rb) ? 'Start at the wide end.' : 'Start at the narrow end.';
}

/**
 * The part a piece of several parts starts on, and the direction its start faces.
 * @param {Part} piece
 * @returns {{ball: Ball, outward: import('./vector.js').Vec3}}
 */
function startSide(piece) {
  if (piece.shape === 'mesh') {
    return { ball: piece.balls.find((b) => b.id === piece.startOn), outward: piece.startDir };
  }
  const at = (b) => alongLine(b, piece.frame).min;
  const ball = piece.balls.reduce((a, b) => (at(b) < at(a) ? b : a));
  return { ball, outward: scale(piece.frame.axis, -1) };
}

/** "bottom", "top", "front", "back", "right side" or "left side" (viewer's right = +x). */
function sideWord(v) {
  if (Math.abs(v.y) >= UPRIGHT) return v.y < 0 ? 'bottom' : 'top';
  if (Math.abs(v.z) >= Math.abs(v.x)) return v.z > 0 ? 'front' : 'back';
  return v.x > 0 ? 'right side' : 'left side';
}

/**
 * A piece along `line`, the other way round when `start` is at its far end, with where it starts.
 * Its id and the order of its parts don't change when it is turned round.
 * @param {Ball[]} group in order along the line
 * @param {Options} o
 * @param {import('./shape-geometry.js').Line} line
 * @param {import('./mesh-part.js').StartPoint|null} start null: at the lower end of the line
 * @returns {Part}
 */
function makePiece(group, o, line, start) {
  const spans = group.map((b) => alongLine(b, line));
  const middle = (Math.min(...spans.map((s) => s.min)) + Math.max(...spans.map((s) => s.max))) / 2;
  const turned = !!start && dot(sub(start.at, line.origin), line.axis) > middle;
  const piece = makeAxisPart(group, o, turned ? reversed(line) : line);
  piece.startId = group[0].id;
  piece.startNote = startNote(piece);
  return piece;
}

/**
 * The line a part crocheted on its own is worked along: the centre line when it is on it, else
 * its own line from its lower end (a ball: upwards through its centre).
 * @param {Ball} b
 * @param {Options} o
 * @returns {import('./shape-geometry.js').Line}
 */
function ownLine(b, o) {
  return lineOf([b], o) || { origin: centreOf(b), axis: { x: 0, y: 1, z: 0 } };
}

/**
 * Stitches in the widest round of a single ball of radius `r`: "about N stitches round".
 * @param {number} r stitch units
 * @param {Partial<Options>} [options]
 * @returns {number}
 */
export function roundCountForRadius(r, options) {
  const [part] = generate([{ id: 'size', name: '', x: 0, y: 0, z: 0, r }], options, []).parts;
  return part ? Math.max(...part.rounds.map((rd) => rd.count)) : 0;
}

/**
 * The radius of a ball whose widest round has `n` stitches (the inverse of
 * {@link roundCountForRadius} for multiples of the snap).
 * @param {number} n stitches
 * @param {Partial<Options>} [options]
 * @returns {number} stitch units, not clamped
 */
export function radiusForRoundCount(n, options) {
  return (n * { ...DEFAULTS, ...options }.stitchWidth) / (2 * Math.PI);
}

/**
 * The whole pattern as plain text, including sewing instructions and abbreviations.
 * @param {Result} result
 * @returns {string}
 */
export function patternText(result) {
  const out = [];
  if (result.yarns.length) {
    out.push('Materials: ' + result.yarns.map((y) => `${y.letter} ${y.name}`).join(' · '), '');
  }
  for (const p of result.parts) {
    out.push(p.name.toUpperCase());
    for (const l of p.lines) out.push(l.kind === 'round' ? `${l.label}: ${l.text}` : l.text);
    if (p.attachment) out.push(p.attachment.text);
    out.push('');
  }
  out.push(
    'Abbreviations (US): ' + abbreviations(result.usedTypes).join(' · ') + ' · st(s) = stitch(es)',
  );
  return out.join('\n');
}
