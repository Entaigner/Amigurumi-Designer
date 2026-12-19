/**
 * A part shaped by its outline, made into rows or rounds: rows one stitch high, or
 * rounds one stitch apart over the surface; each as many stitches as its width (rows) or way round
 * (rounds) wants, but never more than double or half the one before. Rows are shaped at their two
 * ends, rounds spread their increases and decreases. Every stitch has its place on the surface,
 * so the part is drawn, painted and sewn on like a bent piece. Pure.
 * @module core/outline-part
 */
import { attach } from './parts.js';
import { outlineFrame, pathsOf, sectionAt, surfaceAt } from './outline.js';
import { planRound } from './rounds.js';
import { rowRing } from './spine.js';
import { add, scale } from './vector.js';

/**
 * @typedef {import('./outline.js').OutlineSolid & {id: string, name?: string, join?: string}} OutlineBall
 * @typedef {{y: number, mid: number, half: number, depth: number, count: number, wanted: number}} Layer
 */

/** Narrower than this (stitches) a part starts in a magic ring; wider, on a chain. */
const POINT_WIDTH = 2.5;
/** Stitches in a magic ring. */
const RING = 6;
/** Points of a round's line. */
const RING_SAMPLES = 48;
/** Closing a closed top: about this many decreases a round, until this many stitches are left. */
const CLOSE_BY = 6;
const CLOSE_AT = 6;
/** The last rounds before a closed top may narrow faster than the outline (they close it). */
const CLOSING_ROUNDS = 3;
/** Arc points of the outline looked at when spacing rounds. */
const ARC_SAMPLES = 200;

/** The warning on rows or rounds the outline changes faster than (provisional). */
const TOO_FAST = (name, label) =>
  `In ${name}, the outline widens or narrows faster than crochet can at ${label}. Make that part of the outline less steep.`;

/** Ramanujan's perimeter of an ellipse. */
const perimeter = (a, b) => Math.PI * (3 * (a + b) - Math.sqrt((3 * a + b) * (a + 3 * b)));

/**
 * The rows or rounds of an outline part, bottom to top.
 * @param {OutlineBall} ball
 * @param {{stitchWidth: number, stitchHeight: number}} o
 * @returns {Layer[]}
 */
export function outlineLayers(ball, o) {
  const frame = outlineFrame(ball);
  const paths = pathsOf(ball);
  const rows = ball.worked === 'rows';
  const layers = [];
  for (const y of layerHeights(ball, frame, paths, o)) {
    const sec = sectionAt(ball, paths, y, frame);
    const wanted = Math.max(
      1,
      Math.round((rows ? 2 * sec.half : perimeter(sec.half, sec.depth)) / o.stitchWidth),
    );
    const before = layers.at(-1)?.count;
    let count;
    if (before !== undefined) count = Math.min(2 * before, Math.max(Math.ceil(before / 2), wanted));
    else if (!rows && 2 * sec.half < POINT_WIDTH * o.stitchWidth) count = RING;
    else count = rows ? wanted : Math.max(4, 2 * Math.round(wanted / 2));
    layers.push({ y, ...sec, count, wanted });
  }
  return layers;
}

/** Heights of the rows or rounds: rows one stitch high, rounds one stitch apart over the surface. */
function layerHeights(ball, frame, paths, o) {
  const h = o.stitchHeight;
  const flat = ball.section === 'flat1' || ball.section === 'flat2';
  if (ball.worked === 'rows' || flat) {
    const n = Math.max(1, Math.round(frame.length / h));
    return Array.from({ length: n }, (_, i) => ((i + 0.5) * frame.length) / n);
  }
  const arc = [0];
  let last = null;
  for (let i = 0; i <= ARC_SAMPLES; i++) {
    const y = (frame.length * i) / ARC_SAMPLES;
    const { half, depth } = sectionAt(ball, paths, y, frame);
    const x = (half + depth) / 2;
    if (last) arc.push(arc.at(-1) + Math.hypot(y - last.y, x - last.x));
    last = { y, x };
  }
  const total = arc.at(-1);
  const n = Math.max(1, Math.round(total / h));
  return Array.from({ length: n }, (_, k) => {
    const s = ((k + 0.5) * total) / n;
    const i = Math.max(
      1,
      arc.findIndex((v) => v >= s),
    );
    const f = (s - arc[i - 1]) / Math.max(1e-9, arc[i] - arc[i - 1]);
    return (frame.length * (i - 1 + f)) / ARC_SAMPLES;
  });
}

/**
 * The tokens of a row from `prev` stitches: `start` / `end` stitches more (inc) or fewer (dec) at
 * its two ends, sc between.
 * @param {number} prev
 * @param {number} start
 * @param {number} end
 * @returns {import('./stitches.js').StitchType[]}
 */
export function rowTokens(prev, start, end) {
  const ends = (d) => (d > 0 ? Array(d).fill('inc') : Array(-d).fill('dec'));
  const used = (d) => (d > 0 ? d : -2 * d);
  let [a, b] = [start, end];
  // Not enough stitches to decrease that much: less at the ends.
  while (used(a) + used(b) > prev && (a < 0 || b < 0)) {
    if (a < b) a++;
    else b++;
  }
  const middle = Math.max(0, prev - used(a) - used(b));
  return [...ends(a), ...Array(middle).fill('sc'), ...ends(b)];
}

/**
 * The part.
 * @param {OutlineBall} ball
 * @param {{stitchWidth: number, stitchHeight: number}} o
 * @returns {import('./parts.js').Part}
 */
export function makeOutlinePart(ball, o) {
  const frame = outlineFrame(ball);
  const rows = ball.worked === 'rows';
  const layers = outlineLayers(ball, o);
  const top = ball.top ?? 'closed';
  const rounds = [];
  const warnings = [];
  let ends = null;
  layers.forEach((layer, k) => {
    const prev = rounds.at(-1);
    let tokens;
    if (!prev) tokens = Array(layer.count).fill(rows ? 'sc' : layer.count === RING ? 'mr' : 'sc');
    else if (rows) {
      const leftEnd = Math.round((layer.mid - layer.half) / o.stitchWidth);
      const next = { leftEnd, rightEnd: leftEnd + layer.count };
      const fromLeft = k % 2 === 1;
      const growLeft = ends.leftEnd - next.leftEnd;
      const growRight = next.rightEnd - ends.rightEnd;
      tokens = rowTokens(prev.count, ...(fromLeft ? [growLeft, growRight] : [growRight, growLeft]));
    } else tokens = planRound(prev.count, layer.count, k + 1, { stagger: true }).tokens;
    if (rows) {
      const leftEnd = Math.round((layer.mid - layer.half) / o.stitchWidth);
      const made = tokens.reduce((n, t) => n + (t === 'inc' ? 2 : 1), 0);
      ends = { leftEnd, rightEnd: leftEnd + made };
    }
    rounds.push(makeLayer(ball, frame, layer, k, tokens, prev, rows));
    // Narrowing fast into a closed top is closing it, not a fault.
    const closing = !rows && top === 'closed' && k >= layers.length - CLOSING_ROUNDS;
    const off = rounds.at(-1).count - layer.wanted;
    if (k && Math.abs(off) > 1 && !(closing && off > 0))
      warnings.push(TOO_FAST(ball.name || 'Part', `${rows ? 'Row' : 'Rnd'} ${k + 1}`));
  });
  // A closed top is closed by rule: about 6 decreases a round until few stitches are left.
  while (!rows && top === 'closed' && rounds.at(-1).count > CLOSE_AT) {
    const n = rounds.at(-1).count;
    const next = Math.max(Math.ceil(n / 2), n - CLOSE_BY);
    const layer = { ...layers.at(-1), y: frame.length, half: 0, depth: 0, count: next };
    const tokens = planRound(n, next, rounds.length + 1, { stagger: true }).tokens;
    rounds.push(makeLayer(ball, frame, layer, rounds.length, tokens, rounds.at(-1), false));
  }
  const start = rows ? 'rows' : rounds[0].tokens[0] === 'mr' ? 'ring' : 'foundation';
  const finish = rows ? 'open' : top;
  const flat = ball.section === 'flat1' || ball.section === 'flat2';
  return {
    id: ball.id,
    name: ball.name || 'Part',
    kind: 'piece',
    shape: 'mesh',
    outline: true,
    worked: rows ? 'rows' : 'rounds',
    flat,
    twoPieces: rows && ball.section === 'flat2',
    closed: finish === 'closed',
    start,
    finish,
    balls: [ball],
    rounds,
    startAt: frame.a,
    endAt: add(frame.a, scale(frame.u, frame.length)),
    startDir: scale(frame.u, -1),
    startOn: ball.id,
    startId: ball.id,
    warnings: warnings.slice(0, 1),
  };
}

/** One row or round with its stitches on the surface. */
function makeLayer(ball, frame, layer, k, tokens, prev, rows) {
  const m = prev ? prev.stitches.length : 0;
  // A row is worked back over the row before, from its last stitch; a round goes on round.
  let at = rows ? m - 1 : 0;
  const step = rows ? -1 : 1;
  const out = [];
  tokens.forEach((t, ti) => {
    if (!prev) {
      out.push({ t, ti, parents: [] });
      return;
    }
    const p = ((at % m) + m) % m;
    if (t === 'dec') {
      out.push({ t, ti, parents: [p, (((p + step) % m) + m) % m] });
      at += 2 * step;
    } else {
      out.push({ t, ti, parents: [p] });
      if (t === 'inc') out.push({ t, ti, parents: [p] });
      at += step;
    }
  });
  const n = out.length;
  const fromLeft = k % 2 === 1;
  const stitches = out.map((s, j) => {
    let place;
    if (rows) {
      const f = (j + 0.5) / n;
      const x = fromLeft ? -1 + 2 * f : 1 - 2 * f;
      // A row lies across the front of the part.
      place = surfaceAt(ball, frame, layer, layer.y, Math.acos(Math.max(-1, Math.min(1, x))));
      place = { ...place, round: scale(frame.side, fromLeft ? 1 : -1) };
    } else place = surfaceAt(ball, frame, layer, layer.y, (2 * Math.PI * (j + 0.5)) / n);
    return {
      type: s.t,
      base: s.t,
      token: s.ti,
      parents: s.parents,
      pos: place.p,
      normal: place.normal,
      tangent: place.round,
    };
  });
  const ring = rows
    ? rowRing(stitches, false)
    : Array.from(
        { length: RING_SAMPLES },
        (_, i) => surfaceAt(ball, frame, layer, layer.y, (2 * Math.PI * i) / RING_SAMPLES).p,
      );
  const centre = scale(
    stitches.reduce((sum, st) => add(sum, st.pos), { x: 0, y: 0, z: 0 }),
    1 / stitches.length,
  );
  return {
    index: k + 1,
    count: n,
    tokens,
    ring,
    centre,
    stitches,
    ...(rows && k > 0
      ? { row: { dir: fromLeft ? 1 : -1, travel: 0, turn: true, around: false } }
      : {}),
  };
}

/**
 * Sew an outline part onto its host along its row or round nearest the host.
 * @param {import('./parts.js').Part} part
 * @param {import('./parts.js').Part} host
 * @param {string} join
 * @param {(p: import('./vector.js').Vec3) => number} away distance from the host
 */
export function sewOutlinePart(part, host, join, away) {
  const reach = (rd) => Math.min(...rd.stitches.map((st) => away(st.pos)));
  const nearest = part.rounds.reduce((a, b) => (reach(b) < reach(a) ? b : a));
  const points = nearest.stitches.map((st) => st.pos);
  const centre = scale(points.reduce(add), 1 / points.length);
  part.host = host.id;
  part.join = join;
  part.seam = { points, count: nearest.count, centre };
  attach(part, host);
}
