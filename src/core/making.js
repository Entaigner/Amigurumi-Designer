/**
 * "See it made": the making of a toy as timed steps, read from its pattern. Each part
 * is crocheted stitch by stitch in pattern order, its notes in between; parts that are sewn on are
 * made beside the toy and moved into place, one after the other, once all parts are made. Last,
 * the toy is put on the table and settles (core/settling works out how).
 * @module core/making
 */
import { add, length, normalize, scale, sub } from './vector.js';

/**
 * @typedef {import('./vector.js').Vec3} Vec3
 * @typedef {import('./parts.js').Part} Part
 * @typedef {import('./geometry.js').StitchPoint} StitchPoint
 * @typedef {'slow'|'normal'|'fast'} Speed
 * @typedef {{stitch: number, note: number, sew: number, settle: number}} Times seconds per
 *   stitch, note, sewing, and for settling on the table
 *
 * @typedef {object} MakingStep
 * @property {'round'|'note'|'sew'|'settle'} kind
 * @property {string|null} partId null for settling
 * @property {number} line index into the part's `lines`, -1 for none (sewing, uncovered rounds)
 * @property {number} round 1-based round of a round step, else 0
 * @property {number} from round: its first stitch in the part's points; else stitches made so far
 * @property {number} to round: one past its last stitch; else `from`
 * @property {string} text note text or sewing instruction ('' for rounds)
 * @property {number} start seconds from the beginning
 * @property {number} length seconds
 *
 * @typedef {object} Making
 * @property {MakingStep[]} steps
 * @property {number} length seconds
 * @property {Array<{partId: string, name: string, start: number, end: number, total: number,
 *   stuff: {start: number, length: number}|null}>} parts in making order: when each is crocheted,
 *   its number of stitches, and its first stuffing note
 * @property {Map<string, Vec3>} away sewn-on parts: where they are made, from their place
 * @property {Times} times
 *
 * @typedef {object} MakingFrame
 * @property {number} step index of the current step (-1 when there are none)
 * @property {Map<string, number>} counts stitches shown per part
 * @property {Map<string, Vec3>} offsets sewn-on parts: how far from their place they are now
 * @property {{partId: string, index: number}|null} at the stitch just made
 * @property {Map<string, number>} fills per part how far it is stuffed (0…1): from its first
 *   stuffing note on; 0 (as crocheted) without one
 * @property {number|null} settle how far it has settled on the table (0…1), null before
 */

export const SPEEDS = /** @type {const} */ (['slow', 'normal', 'fast']);

/** Normal and Fast make all stitches in about this many seconds; Slow is one stitch at a time. */
const NORMAL_STITCHES_SECONDS = 45;
const FAST_STITCHES_SECONDS = 10;
const SLOW_STITCH_SECONDS = 1 / 3;
/** Seconds a note and a sewing-on are shown, per speed. */
const NOTE_SECONDS = { slow: 3, normal: 1.2, fast: 0.5 };
const SEW_SECONDS = { slow: 3, normal: 1.5, fast: 0.8 };
/** Settling on the table takes real time at every speed (it looks right only then). */
const SETTLE_SECONDS = 4;
/** A sewn-on part is made this far beside its place: twice its size plus a gap (stitch units). */
const AWAY_GAP = 2;
/** Where a part goes when it has the same centre as its host. */
const AWAY_DEFAULT = { x: 0, y: 0, z: 1 };

/**
 * @param {Speed} speed
 * @param {number} stitches all stitches of the toy
 * @returns {Times}
 */
export function timesFor(speed, stitches) {
  const n = Math.max(1, stitches);
  const stitch =
    speed === 'slow'
      ? SLOW_STITCH_SECONDS
      : (speed === 'fast' ? FAST_STITCHES_SECONDS : NORMAL_STITCHES_SECONDS) / n;
  return { stitch, note: NOTE_SECONDS[speed], sew: SEW_SECONDS[speed], settle: SETTLE_SECONDS };
}

/**
 * A part that is sewn on when the parts are put together.
 * @param {Part} part
 */
export const isSewnOn = (part) => !!part.attachment;

/** @param {StitchPoint[]} pts */
function centreOf(pts) {
  const sum = pts.reduce((s, p) => add(s, p), { x: 0, y: 0, z: 0 });
  return scale(sum, 1 / Math.max(1, pts.length));
}

/** Where a sewn-on part is made: away from its host by twice its size and a gap. */
function awayFrom(pts, hostPts) {
  const centre = centreOf(pts);
  const radius = Math.max(0, ...pts.map((p) => length(sub(p, centre))));
  const dir = sub(centre, centreOf(hostPts || []));
  const unit = hostPts && length(dir) > 1e-6 ? normalize(dir) : AWAY_DEFAULT;
  return scale(unit, 2 * radius + AWAY_GAP);
}

/**
 * The steps of making the toy.
 * @param {Part[]} parts in pattern order
 * @param {Map<string, StitchPoint[]>} points by part id ({@link stitchPoints})
 * @param {Times} times
 * @returns {Making}
 */
export function planMaking(parts, points, times) {
  /** @type {MakingStep[]} */
  const steps = [];
  let clock = 0;
  const push = (step, seconds) => {
    steps.push({ ...step, start: clock, length: seconds });
    clock += seconds;
  };
  const made = [];
  for (const part of parts) {
    const pts = points.get(part.id) || [];
    /** round → [first, end) in pts */
    const ranges = new Map();
    pts.forEach((p, i) => {
      const r = ranges.get(p.round);
      if (r) r[1] = i + 1;
      else ranges.set(p.round, [i, i + 1]);
    });
    const start = clock;
    let count = 0;
    const done = new Set();
    let stuff = null;
    const round = (rd, line) => {
      const range = ranges.get(rd);
      if (!range || done.has(rd)) return;
      done.add(rd);
      const [from, to] = range;
      push(
        { kind: 'round', partId: part.id, line, round: rd, from, to, text: '' },
        (to - from) * times.stitch,
      );
      count = to;
    };
    (part.lines || []).forEach((l, li) => {
      if (l.kind === 'note') {
        const note = { kind: 'note', partId: part.id, line: li, round: 0, from: count, to: count };
        if (l.stuff && !stuff) stuff = { start: clock, length: times.note };
        push({ ...note, text: l.text }, times.note);
      } else for (let rd = l.from; rd <= l.to; rd++) round(rd, li);
    });
    for (const rd of ranges.keys()) round(rd, -1);
    made.push({ partId: part.id, name: part.name, start, end: clock, total: pts.length, stuff });
  }
  const away = new Map();
  for (const part of parts) {
    if (!isSewnOn(part)) continue;
    const pts = points.get(part.id) || [];
    away.set(part.id, awayFrom(pts, points.get(part.attachment.hostId)));
    const sew = { kind: 'sew', partId: part.id, line: -1, round: 0, from: pts.length };
    push({ ...sew, to: pts.length, text: part.attachment.text }, times.sew);
  }
  if (steps.length) {
    const settle = { kind: 'settle', partId: null, line: -1, round: 0, from: 0, to: 0, text: '' };
    push(settle, times.settle);
  }
  return { steps, length: clock, parts: made, away, times };
}

/** Index of the step running at time t (the last one starting at or before it). */
function stepAt(steps, t) {
  let lo = 0;
  let hi = steps.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (steps[mid].start <= t) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

const smooth = (f) => f * f * (3 - 2 * f);
const clamp01 = (f) => Math.min(1, Math.max(0, f));

/**
 * What is made at time t.
 * @param {Making} making
 * @param {number} t seconds (clamped to the making)
 * @returns {MakingFrame}
 */
export function frameAt(making, t) {
  const time = Math.min(Math.max(t, 0), making.length);
  const counts = new Map();
  const offsets = new Map();
  const fills = new Map();
  if (!making.steps.length) return { step: -1, counts, offsets, at: null, fills, settle: null };
  const k = stepAt(making.steps, time);
  const step = making.steps[k];
  const finished = time >= making.length;
  let at = null;
  for (const p of making.parts) {
    if (finished || time >= p.end) counts.set(p.partId, p.total);
    else if (time < p.start || p.partId !== step.partId) counts.set(p.partId, 0);
    else if (step.kind === 'round') {
      const n = Math.floor((time - step.start) / making.times.stitch) + 1;
      const shown = Math.min(step.to, step.from + n);
      counts.set(p.partId, shown);
      at = { partId: p.partId, index: shown - 1 };
    } else counts.set(p.partId, step.from);
  }
  for (const [id, away] of making.away) {
    const sew = making.steps.find((s) => s.kind === 'sew' && s.partId === id);
    const f = finished ? 1 : clamp01((time - sew.start) / sew.length);
    offsets.set(id, scale(away, 1 - smooth(f)));
  }
  for (const p of making.parts) {
    // Not stuffed: it keeps its crocheted shape (0) until the toy is put on the table.
    const { stuff } = p;
    if (!stuff) fills.set(p.partId, 0);
    else if (finished) fills.set(p.partId, 1);
    else fills.set(p.partId, smooth(clamp01((time - stuff.start) / stuff.length)));
  }
  const last = making.steps[making.steps.length - 1];
  const settle =
    last.kind === 'settle' && time >= last.start
      ? finished
        ? 1
        : clamp01((time - last.start) / last.length)
      : null;
  return { step: k, counts, offsets, at, fills, settle };
}

/**
 * Where time t is, as a step and how far into it: the same place after a change of speed.
 * @param {Making} making
 * @param {number} t
 * @returns {{step: number, f: number}}
 */
export function positionOf(making, t) {
  if (!making.steps.length) return { step: 0, f: 0 };
  if (t >= making.length) return { step: making.steps.length - 1, f: 1 };
  const k = stepAt(making.steps, Math.max(0, t));
  const s = making.steps[k];
  return { step: k, f: s.length ? clamp01((t - s.start) / s.length) : 0 };
}

/**
 * @param {Making} making
 * @param {{step: number, f: number}} position from {@link positionOf}
 * @returns {number} seconds
 */
export function timeOf(making, { step, f }) {
  const s = making.steps[step];
  return s ? s.start + f * s.length : 0;
}

/**
 * When a round of a part starts being made.
 * @param {Making} making
 * @param {string} partId
 * @param {number} round 1-based
 * @returns {number|null} seconds, null if that round isn't made
 */
export function timeOfRound(making, partId, round) {
  const s = making.steps.find(
    (x) => x.kind === 'round' && x.partId === partId && x.round === round,
  );
  return s ? s.start : null;
}
