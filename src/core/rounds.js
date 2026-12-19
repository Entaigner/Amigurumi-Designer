/**
 * Rounds of a part: stitch count per round, what is worked into the previous round (tokens),
 * the resulting stitches, and the written instruction for a round.
 * @module core/rounds
 */
import { TAU, circularMean } from './frame.js';
import { STITCHES } from './stitches.js';
import { countFit } from './stitch-limits.js';

/**
 * @typedef {import('./stitches.js').StitchType} StitchType
 * @typedef {import('./profile.js').Profile} Profile
 * @typedef {import('./pattern.js').Options} Options
 *
 * @typedef {object} Stitch
 * @property {StitchType} type current type (after edits)
 * @property {StitchType} base type as generated; only base 'sc' may be edited
 * @property {number} token index into `round.tokens`
 * @property {number[]} parents indices into the previous round's stitches ([] in round 1)
 * @property {number[]} [parentRounds] when the parents are not in the previous round (short
 *   rows): the 0-based round of each parent, parallel to `parents`
 * @property {number} [angle] radians around the part axis (pieces along an axis)
 * @property {import('./vector.js').Vec3} [pos] bent pieces: where the stitch is
 * @property {import('./vector.js').Vec3} [normal] bent pieces: outward
 * @property {import('./vector.js').Vec3} [tangent] bent pieces: along the round
 *
 * @typedef {object} Round
 * @property {number} index 1-based
 * @property {number} [s] arc length along the profile (pieces along an axis, as t, r, nt, nr)
 * @property {number} [t] position along the axis
 * @property {number} [r] radius
 * @property {number} [nt] outward normal, axis component
 * @property {number} [nr] outward normal, radial component
 * @property {import('./vector.js').Vec3[]} [ring] bent pieces: the round's line from its first
 *   stitch, evenly spaced
 * @property {import('./vector.js').Vec3} [centre] bent pieces: the middle of the round
 * @property {boolean} [turnAfter] the short row after it starts by turning at its end
 * @property {{dir: 1|-1, travel: number, turn: boolean, around: boolean}} [row] a row of a
 *   short-row corner (bent pieces): worked forward (1) or back (-1) along the columns, after
 *   `travel` sl sts, then turned when `turn`; `around`: a whole plain round
 * @property {number} count stitches in this round
 * @property {StitchType[]} [tokens] what is done into each stitch of the previous round
 * @property {Stitch[]} [stitches] stitches of this round (length === count)
 * @property {string} [text] instruction, e.g. "(2 sc, inc) x6"
 */

/** Fewest rounds a part is divided into. */
const MIN_ROUNDS = 3;
/** Rounds always worked before an appendage may stop at its host. */
const MIN_ROUNDS_BEFORE_STOP = 2;
/** Radius factor of each extra closing round. */
const CLOSING_RADIUS_FACTOR = 0.5;
/** The two stitches of an inc sit this fraction of a parent's width left and right of it. */
const INC_HALF_SPREAD = 1 / 4;
/**
 * Where the piece hardly widens or narrows (its size around changes by at most this fraction of a
 * snap from the round before), a round keeps the count of the round before while that count is
 * within half a snap and this fraction of a snap of its size: a tube whose radius lies at the edge
 * between two counts doesn't flip between them.
 */
const COUNT_HOLD = 1 / 8;

const snapRound = (x, o) => Math.max(o.snap, Math.round(x / o.snap) * o.snap);
const snapUp = (x, o) => Math.max(o.snap, Math.ceil(x / o.snap) * o.snap);

/**
 * Walk the profile one round at a time and decide the stitch count per round.
 * @param {Profile} profile
 * @param {Options} o
 * @param {boolean} closed close the end so the last hole can be pulled shut
 * @param {((t: number, r: number) => boolean) | null} stop true where a round must not be worked
 * @param {{s: number, count: number} | null} [start] begin with `count` stitches at arc length
 *   `s` (stitches picked up around a ring) instead of a magic ring at the start of the profile
 * @param {((t: number, prevT: number) => boolean) | null} [keep] true where a round keeps the
 *   count of the round before (`prevT`: where that round is), e.g. round a corner
 * @returns {{rounds: Round[], step: number, cut: boolean}}
 */
export function countsFromProfile(profile, o, closed, stop, start = null, keep = null) {
  const from = start ? start.s : 0;
  const n = Math.max(MIN_ROUNDS, Math.round((profile.length - from) / o.stitchHeight));
  const step = (profile.length - from) / n;
  const rounds = [];
  let prev = 0;
  let cut = false;
  // From a magic ring, rounds sit between the two ends; from a start round, round 1 is at the
  // start and the last one a step before the end.
  const last = start ? n : n - 1;
  for (let i = 1; i <= last; i++) {
    const s = start ? from + (i - 1) * step : i * step;
    const { t, r } = profile.at(s);
    if (stop && rounds.length >= MIN_ROUNDS_BEFORE_STOP && stop(t, r)) {
      cut = true;
      break;
    }
    let count;
    if (i === 1) count = start ? start.count : o.startCount;
    else if (keep && keep(t, rounds[rounds.length - 1].t)) count = prev;
    else {
      const size = (TAU * r) / o.stitchWidth;
      const before = (TAU * rounds[rounds.length - 1].r) / o.stitchWidth;
      const hold =
        Math.abs(size - before) <= o.snap * COUNT_HOLD &&
        Math.abs(size - prev) <= o.snap * (1 / 2 + COUNT_HOLD);
      count = hold ? prev : snapRound(size, o);
      count = countFit(count, r, o);
      count = Math.min(count, prev * 2); // at most "inc in every st"
      count = Math.max(count, snapUp(Math.ceil(prev / 2), o)); // at most "dec every 2 sts"
    }
    rounds.push({ index: rounds.length + 1, s, t, r, count, ...profile.normalAt(s) });
    prev = count;
  }
  if (closed && !cut) {
    // Make sure the hole at the end is small enough to pull shut.
    while (prev > 2 * o.startCount) {
      const last = rounds[rounds.length - 1];
      prev = snapUp(Math.ceil(prev / 2), o);
      rounds.push({
        index: rounds.length + 1,
        s: last.s,
        t: last.t,
        r: last.r * CLOSING_RADIUS_FACTOR,
        count: prev,
        nt: last.nt,
        nr: last.nr,
      });
    }
  }
  return { rounds, step, cut };
}

/** Spread `d` marks evenly over `total` slots, rotated by `offset`. */
export function spread(total, d, offset) {
  const marks = new Array(total).fill(false);
  for (let j = 0; j < total; j++) {
    const k = (j + offset) % total;
    marks[j] = Math.floor(((k + 1) * d) / total) > Math.floor((k * d) / total);
  }
  return marks;
}

/** "2 sc, inc", "hdc x3" … for a token run without repetition grouping. */
export function formatTokens(tokens) {
  const out = [];
  for (let i = 0; i < tokens.length;) {
    let j = i;
    while (j < tokens.length && tokens[j] === tokens[i]) j++;
    const k = j - i;
    const st = STITCHES[tokens[i]];
    if (st.countable) out.push(k > 1 ? `${k} ${st.label}` : st.label);
    else out.push(k > 1 ? `${st.label} x${k}` : st.label);
    i = j;
  }
  return out.join(', ');
}

/**
 * Written instruction for one round's tokens.
 * @param {StitchType[]} tokens
 * @returns {string} e.g. "sc in each st around", "(2 sc, inc) x6", "sc, bobble, 4 sc"
 */
export function describeTokens(tokens) {
  const total = tokens.length;
  if (tokens.every((t) => t === tokens[0])) {
    if (tokens[0] === 'dec') return `dec x${total}`;
    return `${STITCHES[tokens[0]].label} in each st around`;
  }
  for (let p = 1; p < total; p++) {
    if (total % p) continue;
    let periodic = true;
    for (let j = p; j < total && periodic; j++) periodic = tokens[j] === tokens[j % p];
    if (periodic) return `(${formatTokens(tokens.slice(0, p))}) x${total / p}`;
  }
  return formatTokens(tokens);
}

/**
 * Plan how to get from `prev` stitches to `next` stitches in one round.
 * @param {number} prev
 * @param {number} next
 * @param {number} roundNo 1-based; even rounds are staggered when `o.stagger`
 * @param {Options} o
 * @returns {{tokens: StitchType[], text: string}}
 */
export function planRound(prev, next, roundNo, o) {
  let tokens;
  const staggered = o.stagger && roundNo % 2 === 0;
  if (next === prev) tokens = new Array(prev).fill('sc');
  else if (next > prev) {
    const d = next - prev;
    const offset = staggered ? Math.floor(prev / d / 2) : 0;
    tokens = spread(prev, d, offset).map((m) => (m ? 'inc' : 'sc'));
  } else {
    const d = prev - next;
    const total = prev - d;
    const offset = staggered ? Math.floor(total / d / 2) : 0;
    tokens = spread(total, d, offset).map((m) => (m ? 'dec' : 'sc'));
  }
  return { tokens, text: describeTokens(tokens) };
}

/**
 * The stitches a round's tokens make over the stitches of the round before: each with its parents
 * and its parents' angle (an inc's two stitches a little apart, a dec between its two parents).
 * @param {StitchType[]} tokens
 * @param {Stitch[]} prev
 * @returns {Stitch[]}
 */
export function stitchesOf(tokens, prev) {
  const m = prev.length;
  const angleOf = (i) => prev[i % m].angle;
  const stitches = [];
  let q = 0;
  tokens.forEach((token, ti) => {
    if (token === 'inc') {
      const a = angleOf(q);
      const w = (TAU / m) * INC_HALF_SPREAD;
      stitches.push({ type: 'inc', base: 'inc', token: ti, parents: [q % m], angle: a - w });
      stitches.push({ type: 'inc', base: 'inc', token: ti, parents: [q % m], angle: a + w });
      q += 1;
    } else if (token === 'dec') {
      stitches.push({
        type: 'dec',
        base: 'dec',
        token: ti,
        parents: [q % m, (q + 1) % m],
        angle: circularMean([angleOf(q), angleOf(q + 1)]),
      });
      q += 2;
    } else {
      stitches.push({ type: token, base: token, token: ti, parents: [q % m], angle: angleOf(q) });
      q += 1;
    }
  });
  return stitches;
}

/**
 * Fill `tokens` and `stitches` of every round. Each stitch knows its parents in the previous
 * round and an angle, so stitches line up in columns like real crochet.
 * @param {{rounds: Round[]}} part
 * @param {Options} o
 * @param {number} [from] the first round to work out; the rounds before stay as they are
 */
export function buildRounds(part, o, from = 0) {
  const rounds = part.rounds;
  rounds.forEach((rd, k) => {
    if (k < from) return;
    if (k === 0) {
      rd.tokens = new Array(rd.count).fill('mr');
      rd.stitches = rd.tokens.map((_, j) => ({
        type: 'mr',
        base: 'mr',
        token: j,
        parents: [],
        angle: (TAU * j) / rd.count,
      }));
      return;
    }
    rd.tokens = planRound(rounds[k - 1].count, rd.count, rd.index, o).tokens;
    rd.stitches = spaceEvenly(stitchesOf(rd.tokens, rounds[k - 1].stitches));
  });
}

/**
 * Space a round's stitches evenly, keeping the columns as close to their parents as possible.
 * @param {Stitch[]} stitches with their parents' angles (see {@link stitchesOf})
 * @returns {Stitch[]} the same stitches
 */
function spaceEvenly(stitches) {
  const n = stitches.length;
  const offset = circularMean(stitches.map((s, j) => s.angle - (TAU * j) / n));
  stitches.forEach((s, j) => {
    s.angle = offset + (TAU * j) / n;
  });
  return stitches;
}
