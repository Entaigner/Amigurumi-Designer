/**
 * Stitches have one size. A stitch may stretch or bunch only as far as the design's
 * limits allow (`stitchMin`, `stitchMax`: share of an even stitch):
 * - {@link countFit}: the stitches a round needs so they are not too far apart;
 * - {@link holdStitches}: stitches of a bent piece slide along the drawn surface to even out; the
 *   shape never changes for them. What still doesn't fit gets a warning.
 * @module core/stitch-limits
 */
import { crowdedStitches } from './mesh/crowding.js';
import { unionField, unionNormal } from './mesh/surface.js';
import { HEIGHT } from './stitches.js';
import { add, cross, length, normalize, scale, sub } from './vector.js';

export const STITCH_MIN = 0.8;
export const STITCH_MAX = 1.3;
const limitsOf = (o) => ({ lo: o.stitchMin ?? STITCH_MIN, hi: o.stitchMax ?? STITCH_MAX });

/** Rounds of evening out; it stops earlier once everything is within the limits. */
const PASSES = 80;
/** Aim a little inside the limits. */
const MARGIN = 0.01;
/** Links further out than this share past a limit count as outside it. */
const NOTICE = 0.03;
/** A round's last stitch and the next round's first are at most this far apart (stitches). */
const JOIN_MAX = 1.9;
/** Points of a round's drawn line. */
const RING_SAMPLES = 48;
/** A piece gets a warning when more than this share of its links stays outside the limits. */
const WARN_SHARE = 0.03;
/** Fewer links than this outside the limits never get a warning, however small the piece. */
const WARN_FEWEST = 6;
/** Sliding may put this share of the stitches on top of others, no more. */
const ON_TOP_SHARE = 0.02;
/** Stitches that share what they are worked into. */
const INC_TYPES = new Set(['inc']);

/**
 * The stitches of a round of radius `r`: `count` when they fit (next stitch `lo`…`hi` stitches
 * away), else the other multiple of the snap, else as many as fit.
 * @param {number} count
 * @param {number} r
 * @param {import('./pattern.js').Options} o
 * @returns {number}
 */
export function countFit(count, r, o) {
  const { lo, hi } = limitsOf(o);
  const w = o.stitchWidth;
  if (r < w / 2) return count;
  const apart = (c) => (2 * r * Math.sin(Math.PI / c)) / w;
  const fits = (c) => apart(c) <= hi && (apart(c) >= lo || c <= o.startCount);
  if (fits(count)) return count;
  const other = apart(count) > hi ? count + o.snap : count - o.snap;
  if (other >= o.startCount && fits(other)) return other;
  return Math.max(o.startCount, Math.round(Math.PI / Math.asin(w / (2 * r))));
}

/** A closed line through `pts`, smooth (Catmull-Rom), `samples` evenly spaced points from the first. */
function smoothRing(pts, samples) {
  // Few stitches round: a smooth line, not a hexagon. Many: straight from stitch to stitch.
  const dense = pts.length < 12 ? catmull(pts, samples * 4) : pts;
  const sums = [0];
  dense.forEach((p, i) => sums.push(sums[i] + length(sub(dense[(i + 1) % dense.length], p))));
  const total = sums.at(-1);
  let j = 0;
  return Array.from({ length: samples }, (_, k) => {
    const s = (k * total) / samples;
    while (sums[j + 1] < s) j++;
    const f = (s - sums[j]) / Math.max(1e-9, sums[j + 1] - sums[j]);
    return add(dense[j], scale(sub(dense[(j + 1) % dense.length], dense[j]), f));
  });
}

function catmull(pts, samples) {
  const n = pts.length;
  const c = (a, b, d, e, t) =>
    0.5 *
    (2 * b +
      (d - a) * t +
      (2 * a - 5 * b + 4 * d - e) * t * t +
      (3 * b - a - 3 * d + e) * t * t * t);
  return Array.from({ length: samples }, (_, k) => {
    const x = (k * n) / samples;
    const i = Math.floor(x);
    const t = x - i;
    const [p0, p1, p2, p3] = [-1, 0, 1, 2].map((d) => pts[(i + d + n) % n]);
    return {
      x: c(p0.x, p1.x, p2.x, p3.x, t),
      y: c(p0.y, p1.y, p2.y, p3.y, t),
      z: c(p0.z, p1.z, p2.z, p3.z, t),
    };
  });
}

/** All stitches of a bent piece in crochet order, with the flat numbers of their parents. */
function flatStitches(part) {
  const starts = [];
  const flat = [];
  part.rounds.forEach((rd, k) => {
    starts.push(flat.length);
    for (const st of rd.stitches) {
      const parents =
        k === 0
          ? []
          : st.parents.map((pi, n) => starts[st.parentRounds ? st.parentRounds[n] : k - 1] + pi);
      flat.push({ st, parents, p: st.pos });
    }
  });
  return flat;
}

/** Stitches closer than this (stitch units) that aren't linked lie on top of each other. */
const ON_TOP = 0.3;

/**
 * Pairs of stitches on top of each other that aren't linked (next in a round, or worked into).
 * @param {import('./vector.js').Vec3[]} at
 * @param {{a: number, b: number}[]} links
 * @param {{a: number, b: number}[]} joins
 * @returns {number}
 */
function stacked(at, links, joins) {
  const tied = new Set();
  for (const l of [...links, ...joins]) tied.add(l.a < l.b ? `${l.a},${l.b}` : `${l.b},${l.a}`);
  const c = (v) => Math.floor(v / ON_TOP);
  const key = (x, y, z) => `${x},${y},${z}`;
  const cell = new Map();
  at.forEach((p, i) => {
    const k = key(c(p.x), c(p.y), c(p.z));
    if (!cell.has(k)) cell.set(k, []);
    cell.get(k).push(i);
  });
  let n = 0;
  at.forEach((p, i) => {
    for (let a = -1; a <= 1; a++)
      for (let b = -1; b <= 1; b++)
        for (let d = -1; d <= 1; d++)
          for (const j of cell.get(key(c(p.x) + a, c(p.y) + b, c(p.z) + d)) ?? [])
            if (j > i && !tied.has(`${i},${j}`) && length(sub(p, at[j])) < ON_TOP) n++;
  });
  return n;
}

/**
 * Even out a bent piece's stitches within the limits WITHOUT leaving the drawn shape: links
 * outside the limits are shortened or lengthened in turn, but a stitch only slides along the
 * surface, at the same height over it as where it started. So the shape stays;
 * what can't fit that way isn't forced: it counts as outside and gets a warning.
 * @param {import('./parts.js').Part} part a piece whose stitches have places (`pos`); changed
 * @param {import('./pattern.js').Options} o
 * @returns {{outside: number, total: number}} links still outside the limits
 */
function holdStitches(part, o) {
  const flat = flatStitches(part);
  const pts = flat.map((f) => f.p);
  const { lo, hi } = limitsOf(o);
  const field = unionField(part.balls);
  const height = pts.map((p) => field(p.x, p.y, p.z));
  const settle = (i) => {
    let q = pts[i];
    for (let k = 0; k < 2; k++) {
      q = sub(q, scale(unionNormal(part.balls, q), field(q.x, q.y, q.z) - height[i]));
    }
    pts[i] = q;
  };
  const dist = (l) => length(sub(pts[l.a], pts[l.b]));
  const links = [];
  const joins = [];
  const starts = [];
  let from = 0;
  for (const rd of part.rounds) {
    starts.push(from);
    const n = rd.stitches.length;
    const open = rd.row && !rd.row.around;
    for (let i = 0; i < n; i++) {
      const a = from + i;
      if (n > 1 && !(open && i === n - 1))
        links.push({ a, b: from + ((i + 1) % n), even: o.stitchWidth });
      for (const p of flat[a].parents) {
        const up = (HEIGHT[rd.stitches[i].type] || 1) * o.stitchHeight;
        // An inc or dec also reaches half a stitch sideways to what it is worked into.
        const sideways = flat[a].st.parents.length > 1 || INC_TYPES.has(rd.stitches[i].type);
        links.push({ a, b: p, even: sideways ? Math.hypot(up, o.stitchWidth / 2) : up });
      }
    }
    // The yarn goes on from a round's last stitch to the next round's first: they stay neighbours.
    if (from) joins.push({ a: from, b: from - 1 });
    from += n;
  }
  const changed = new Set();
  for (let pass = 0; pass < PASSES; pass++) {
    let moved = false;
    const list = pass % 2 ? links : [...links].reverse();
    for (const l of list) {
      const d = dist(l);
      if (d < 1e-9) continue;
      const high = hi * l.even * (1 - MARGIN);
      const low = lo * l.even * (1 + MARGIN);
      const by = d > high ? (d - high) / d : d < low ? (d - low) / d : 0;
      if (Math.abs(by) < 1e-5) continue;
      const m = scale(sub(pts[l.b], pts[l.a]), by / 2);
      pts[l.a] = add(pts[l.a], m);
      pts[l.b] = sub(pts[l.b], m);
      settle(l.a);
      settle(l.b);
      changed.add(l.a);
      changed.add(l.b);
      moved = true;
    }
    for (const j of joins) {
      const d = dist(j);
      if (d <= JOIN_MAX || d < 1e-9) continue;
      const m = scale(sub(pts[j.b], pts[j.a]), (d - JOIN_MAX) / d / 2);
      pts[j.a] = add(pts[j.a], m);
      pts[j.b] = sub(pts[j.b], m);
      settle(j.a);
      settle(j.b);
      changed.add(j.a);
      changed.add(j.b);
      moved = true;
    }
    if (!moved) break;
  }
  const outside = links.filter((l) => {
    const d = dist(l);
    return d < lo * l.even * (1 - NOTICE) || d > hi * l.even * (1 + NOTICE);
  }).length;
  const total = links.length;
  if (!changed.size) return { outside, total };
  // Too tight to fit: sliding would only leave bare patches. The stitches stay evenly on the shape.
  // The same when sliding would push stitches of different rounds on top of each other.
  const onTop = crowdedStitches({
    rounds: part.rounds.map((rd, k) => ({
      stitches: rd.stitches.map((_, i) => ({ pos: pts[starts[k] + i] })),
    })),
  });
  const placed = part.rounds.some((rd) => rd.placed);
  // Two stitches that aren't linked slid on top of each other (a round folding back): they would
  // be worked into one spot.
  const folded =
    stacked(pts, links, joins) >
    stacked(
      flat.map((f) => f.p),
      links,
      joins,
    );
  const piledUp = !placed && onTop > crowdedStitches(part) + ON_TOP_SHARE * flat.length;
  const at = flat.map((f) => f.p);
  const past = links.filter((l) => {
    const d = length(sub(at[l.a], at[l.b]));
    return d < lo * l.even * (1 - NOTICE) || d > hi * l.even * (1 + NOTICE);
  }).length;
  // Folded, the stitches stay where they were placed, unless that leaves too many past the limits.
  const fits = past / total <= WARN_SHARE || past < WARN_FEWEST;
  if (outside / total > WARN_SHARE || piledUp || (folded && fits)) return { outside: past, total };
  from = 0;
  for (const rd of part.rounds) {
    const n = rd.stitches.length;
    const at = (i) => pts[from + ((i + n) % n)];
    rd.stitches.forEach((st, i) => {
      st.pos = at(i);
      const along = sub(at(i + 1), at(i - 1));
      if (length(along) > 1e-9) st.tangent = normalize(along);
      const side = cross(st.tangent, st.normal);
      if (length(side) > 1e-9) st.normal = normalize(cross(side, st.tangent));
    });
    const here = rd.stitches.map((st) => st.pos);
    rd.centre = scale(here.reduce(add), 1 / n);
    if (!(rd.row && !rd.row.around) && n >= 3) rd.ring = smoothRing(here, RING_SAMPLES);
    else {
      const loop = [...here, ...here.slice(1, -1).reverse()];
      rd.ring = Array.from(
        { length: RING_SAMPLES },
        (_, i) => loop[Math.floor((i * loop.length) / RING_SAMPLES)],
      );
    }
    from += n;
  }
  return { outside, total };
}

/** The warning on a piece whose stitches can't all keep within the limits (provisional). */
const PAST_LIMITS = (name, share) =>
  `In ${name}, about ${Math.max(1, Math.round(share * 100))}% of the stitches still stretch or bunch past your limits. Make the corner rounder, or give the stitches more room with ⚙, Stitch size.`;

/** The pieces already held: it is done once. */
const held = new WeakSet();

/** Hold a piece within the limits and warn if it can't be done. */
export function holdPiece(part, o) {
  if (held.has(part) || !part.rounds.length || !part.rounds[0].stitches[0].pos) return;
  held.add(part);
  const { outside, total } = holdStitches(part, o);
  const share = total ? outside / total : 0;
  if (share > WARN_SHARE && outside >= WARN_FEWEST)
    part.warnings.push(PAST_LIMITS(part.name, share));
}
