/**
 * Corners on rounds from a smooth field: full rounds as `mesh/smooth.js` places them,
 * and what a stitch's gap holds more than one sc filled by its way:
 * - `rows`: short rows on the outside, hdc where half a stitch is left;
 * - `graded`: whole rounds, each stitch as tall as its gap (sc, hdc, dc, tr). Marked for removal;
 *   not removed yet.
 * @module core/even-piece
 */
import { makeMeshPiece } from './mesh-part.js';
import { parentsMiddle } from './mesh/smooth.js';
import { surfaceMesh, unionField, unionNormal } from './mesh/surface.js';
import { leavesOut } from './mesh/crowding.js';
import { chainOf, mean, nameParents, nearestRows, rowRing, spineCorners, zip } from './spine.js';
import { add, cross, dot, length, normalize, scale, sub } from './vector.js';

/**
 * @typedef {'rows'|'graded'} EvenWay
 * @typedef {import('./mesh/stitching.js').MeshRound} MeshRound
 * @typedef {import('./vector.js').Vec3} Vec3
 */

/** Grid of the surface looked at for places without stitches (stitch heights). */
const COVER_GRID = 0.8;
/** The corner ways of this module. */
export const EVEN_WAYS = Object.freeze(['rows', 'graded']);
/** A short row has at least this many stitches. */
const SHORTEST_ROW = 3;
/** Newton steps that bring a point onto the surface. */
const PROJECT_STEPS = 3;
/** Directions closer than this (sine of the angle) don't make a corner. */
const PARALLEL = 1e-3;

/**
 * The stitch that fills a gap in whole rounds.
 * @param {number} gap in stitch heights
 * @returns {'sc'|'hdc'|'dc'|'tr'}
 */
export function tallFor(gap) {
  if (gap < 1.25) return 'sc';
  if (gap < 1.75) return 'hdc';
  return gap < 2.5 ? 'dc' : 'tr';
}

/**
 * How a gap is filled with short rows: sc rows below, then the stitch of the round.
 * @param {number} gap in stitch heights
 * @returns {{rows: number, top: 'sc'|'hdc'}}
 */
export function rowsFor(gap) {
  const whole = Math.max(1, Math.floor(gap + 0.25));
  return { rows: whole - 1, top: gap - whole >= 0.25 ? 'hdc' : 'sc' };
}

/** The stitch of the round over short rows reaches at most this far (stitch heights). */
const TALLEST_TOP = 1.5;

/**
 * How far up a gap the row at `level` lies (0…1): a row is about one stitch high, and what is left
 * of the gap is for the stitch of the round, up to a height it can reach.
 * @param {number} level 1 …  `rows`
 * @param {number} rows rows in this column
 * @param {number} gap in stitch heights
 * @returns {number}
 */
function rowLevel(level, rows, gap) {
  if (gap <= rows + 1) return level / (rows + 1);
  const top = Math.min(gap - rows, TALLEST_TOP);
  return (level * (gap - top)) / (rows * gap);
}

/**
 * Rows per column so that every level is one run of at least {@link SHORTEST_ROW}, without holes
 * of one column.
 * @param {number[]} need rows wanted per column
 * @returns {number[]}
 */
export function wholeRows(need) {
  const n = need.length;
  const out = [...need];
  const top = Math.max(0, ...need);
  for (let level = 1; level <= top; level++) {
    const on = out.map((x) => x >= level);
    for (let c = 0; c < n; c++) {
      if (!on[c] && on[(c + n - 1) % n] && on[(c + 1) % n]) on[c] = true;
    }
    for (let c = 0; c < n; c++) {
      if (!on[c] || on[(c + n - 1) % n]) continue;
      let run = 1;
      while (run < n && on[(c + run) % n]) run++;
      for (let e = run; e < Math.min(SHORTEST_ROW, n); e++) on[(c + e) % n] = true;
    }
    on.forEach((x, c) => {
      if (x) out[c] = Math.max(out[c], level);
    });
  }
  return out;
}

/** Change a plain stitch of a round to another type. */
function setType(rd, st, type) {
  if (st.type !== 'sc') return;
  st.type = type;
  st.base = type;
  rd.tokens[st.token] = type;
}

/** The gap over each stitch of round `k`, in stitch heights. */
function gapsOf(rounds, k, h) {
  const before = rounds[k - 1];
  if (rounds[k].closing) return rounds[k].stitches.map(() => 1);
  return rounds[k].stitches.map((st) => length(sub(st.pos, parentsMiddle(before, st))) / h);
}

/** Whole rounds, each stitch as tall as its gap. */
function grade(rounds, h) {
  for (let k = 1; k < rounds.length; k++) {
    gapsOf(rounds, k, h).forEach((gap, i) => {
      const st = rounds[k].stitches[i];
      if (st.parents.length === 1 && rounds[k].tokens[st.token] === 'sc') {
        setType(rounds[k], st, tallFor(gap));
      }
    });
  }
  return rounds;
}

/** A row stitch keeps at least this far (stitch heights) from the stitches of the round above it
 * that aren't worked over it. */
const ROW_CLEAR = 0.5;
/** Shares of a row stitch's lean tried, most first, when it comes too near the round above. */
const LEANS = [1, 0.75, 0.5, 0.25, 0];

/**
 * Where a row stitch lies: `level` of the way from what it is worked into (`from`) to the stitches
 * of the round above it (`to`). The round above can lean sideways over the rows; at a row's end
 * a stitch halfway up its lean can then lie where the round's next stitch, worked into the column
 * beside it, leans over. Such a stitch leans less (only sideways, along the round before).
 * @param {Vec3} from
 * @param {Vec3} to
 * @param {number} level 0 … 1
 * @param {{tangent?: Vec3}} base the stitch worked into
 * @param {(q: Vec3) => number} near distance to the nearest stitch of the round above not over it
 * @param {(q: Vec3) => Vec3} onSurface
 * @param {number} h stitch height
 * @returns {Vec3}
 */
function rowPlace(from, to, level, base, near, onSurface, h) {
  const step = sub(to, from);
  const first = onSurface(add(from, scale(step, level)));
  if (near(first) >= ROW_CLEAR * h || !base.tangent) return first;
  const along = scale(base.tangent, dot(step, base.tangent));
  const up = sub(step, along);
  let best = { q: first, d: near(first) };
  for (const lean of LEANS.slice(1)) {
    const q = onSurface(add(from, scale(add(up, scale(along, lean)), level)));
    const d = near(q);
    if (d >= ROW_CLEAR * h) return q;
    if (d > best.d) best = { q, d };
  }
  return best.q;
}

/**
 * Short rows between rounds. Stitches refer to what they are worked into by `from` until
 * {@link nameParents} numbers them.
 * @returns {{rounds: object[], tris: object[][]}}
 */
function fill(rounds, solids, h) {
  const field = unionField(solids);
  const onSurface = (p) => {
    let q = p;
    for (let k = 0; k < PROJECT_STEPS; k++) {
      q = sub(q, scale(unionNormal(solids, q), field(q.x, q.y, q.z)));
    }
    return q;
  };
  const out = [rounds[0]];
  const tris = [];
  let turned = 0;
  for (let k = 1; k < rounds.length; k++) {
    const before = rounds[k - 1];
    const round = rounds[k];
    const m = before.stitches.length;
    // The round before was turned: its stitches have new numbers.
    for (const st of round.stitches) st.parents = st.parents.map((p) => (p - turned + m) % m);
    const follows = turned !== 0;
    turned = 0;
    const gaps = gapsOf(rounds, k, h);
    /** @type {number[][]} */
    const over = Array.from({ length: m }, () => []);
    round.stitches.forEach((st, i) => st.parents.forEach((p) => over[p].push(i)));
    const gapOver = over.map((list) =>
      list.length ? list.reduce((s, i) => s + gaps[i], 0) / list.length : 0,
    );
    const need = wholeRows(gapOver.map((g) => rowsFor(g).rows));
    round.stitches.forEach((st, i) => {
      if (st.parents.length !== 1 || round.tokens[st.token] !== 'sc') return;
      // What the rows leave of the gap: rows added so that a row is long enough use it up.
      if (
        rowsFor(gaps[i] - need[st.parents[0]]).top === 'hdc' &&
        gaps[i] - need[st.parents[0]] >= 1.25
      )
        setType(round, st, 'hdc');
    });
    const columns = before.stitches.map((st) => [st]);
    const { rows, end } = nearestRows(need);
    if (rows[0]?.dir < 0) before.turnAfter = true;
    const rowRounds = rows.map((row, i) => {
      const stitches = row.cols.map((c, j) => {
        const level = columns[c].length;
        const to = over[c].length
          ? mean(over[c].map((x) => round.stitches[x].pos))
          : before.stitches[c].pos;
        const from = before.stitches[c].pos;
        const pos = rowPlace(
          from,
          to,
          rowLevel(level, need[c], gapOver[c]),
          before.stitches[c],
          (q) =>
            round.stitches.reduce(
              (d, st, i) => (over[c].includes(i) ? d : Math.min(d, length(sub(st.pos, q)))),
              Infinity,
            ),
          onSurface,
          h,
        );
        const normal = unionNormal(solids, pos);
        const st = {
          type: 'sc',
          base: 'sc',
          token: j,
          parents: [],
          from: [columns[c].at(-1)],
          pos,
          normal,
          tangent: normalize(cross(sub(to, from), normal)),
        };
        columns[c].push(st);
        return st;
      });
      return {
        index: 0,
        row: {
          dir: row.dir,
          travel: row.travel,
          turn: !row.around && (i < rows.length - 1 || row.dir < 0),
          around: row.around,
        },
        count: stitches.length,
        tokens: stitches.map(() => 'sc'),
        stitches,
        ring: rowRing(stitches, row.around),
        centre: mean(stitches.map((s) => s.pos)),
      };
    });
    round.stitches.forEach((st) => {
      st.from = st.parents.map((p) => columns[p].at(-1));
      st.parents = [];
    });
    if (rows.length) {
      over.forEach((list, c) => list.forEach((i) => columns[c].push(round.stitches[i])));
      for (let c = 0; c < m; c++) zip(columns[c], columns[(c + 1) % m], tris);
      turned = startAt(round, rows.at(-1).dir < 0 ? end : (end + 1) % m, columns);
    } else if (follows) turned = startAt(round, 0, columns); // Goes on where the round before ended.
    out.push(...rowRounds, round);
  }
  return { rounds: out, tris };
}

/**
 * Turn a round so that it starts where the last row ended: at the first of its tokens worked into
 * column `c` or the next one that has one.
 * @returns {number} how many stitches it was turned by
 */
function startAt(round, c, columns) {
  const m = columns.length;
  const columnOf = new Map();
  columns.forEach((list, i) => list.forEach((st) => columnOf.set(st, i)));
  const firsts = [];
  round.stitches.forEach((st, i) => {
    if (i === 0 || st.token !== round.stitches[i - 1].token) firsts.push(i);
  });
  const ahead = (i) => (columnOf.get(round.stitches[i].from[0]) - c + m) % m;
  const first = firsts.reduce((best, i) => (ahead(i) < ahead(best) ? i : best), firsts[0]);
  if (first === 0) return 0;
  const n = round.stitches.length;
  const firstToken = round.stitches[first].token;
  const t = round.tokens.length;
  round.stitches = Array.from({ length: n }, (_, i) => round.stitches[(first + i) % n]);
  round.stitches.forEach((st) => (st.token = (st.token - firstToken + t) % t));
  round.tokens = round.tokens.map((_, i) => round.tokens[(firstToken + i) % t]);
  round.ring = rowRing(round.stitches, true);
  return first;
}

/** The notes of the corners: each corner from the first to the last worked round nearest to it. */
function cornersOf(rounds, turns, kind) {
  const worked = (rd) => rd.row || rd.tokens.some((t) => t === 'hdc' || t === 'dc' || t === 'tr');
  const away = (rd, c) => length(sub(rd.centre, c.at));
  const nearest = (rd) => turns.reduce((best, c) => (away(rd, c) < away(rd, best) ? c : best));
  return turns
    .map((turn) => {
      const mine = rounds.filter((rd) => worked(rd) && nearest(rd) === turn);
      // A corner needing nothing extra is still a corner: its way can be chosen.
      const span = mine.length
        ? mine
        : [rounds.reduce((p, q) => (away(q, turn) < away(p, turn) ? q : p))];
      return {
        kind,
        fromRound: span[0].index,
        toRound: span.at(-1).index,
        from: turn.from,
        to: turn.to,
      };
    })
    .sort((p, q) => p.fromRound - q.fromRound);
}

/**
 * The chain's own frame: from the start of its first part, along it, its first corner in a plane.
 * @param {import('./pattern.js').Ball[]} group
 * @param {string} startOn
 * @returns {{to: (p: Vec3) => Vec3, from: (p: Vec3) => Vec3, turnTo: (v: Vec3) => Vec3,
 *   turnFrom: (v: Vec3) => Vec3, solid: (b: import('./pattern.js').Ball) =>
 *   import('./pattern.js').Ball}|null} null when the parts are not a chain with a corner
 */
function frameOf(group, startOn) {
  const chain = chainOf(group, startOn);
  if (!chain) return null;
  const e1 = chain.links[0].dir;
  const bent = chain.links.find((l) => length(cross(e1, l.dir)) > PARALLEL);
  if (!bent) return null;
  const e3 = normalize(cross(e1, bent.dir));
  const e2 = cross(e3, e1);
  const o = chain.links[0].from;
  const turnTo = (v) => ({ x: dot(v, e1), y: dot(v, e2), z: dot(v, e3) });
  const turnFrom = (v) => add(add(scale(e1, v.x), scale(e2, v.y)), scale(e3, v.z));
  const to = (p) => turnTo(sub(p, o));
  const from = (p) => add(o, turnFrom(p));
  const solid = (b) => {
    const moved = { ...b, ...to(b) };
    if (!b.end) return moved;
    const { x: dx, y: dy, z: dz } = turnTo({ x: b.end.dx, y: b.end.dy, z: b.end.dz });
    return { ...moved, end: { ...b.end, dx, dy, dz } };
  };
  return { to, from, turnTo, turnFrom, solid };
}

/** The frame of parts that aren't a chain: the rounds depend on how they are turned. */
const SAME_FRAME = {
  to: (p) => p,
  from: (p) => p,
  turnTo: (v) => v,
  turnFrom: (v) => v,
  solid: (b) => b,
};

/** Bring a piece made in the chain's frame back to where its parts are. */
function backFromFrame(part, frame, group, start) {
  for (const rd of part.rounds) {
    rd.ring = rd.ring.map(frame.from);
    rd.centre = frame.from(rd.centre);
    for (const st of rd.stitches) {
      st.pos = frame.from(st.pos);
      st.normal = frame.turnFrom(st.normal);
      st.tangent = frame.turnFrom(st.tangent);
    }
  }
  part.balls = group;
  part.startAt = start.at;
  part.endAt = part.endAt && frame.from(part.endAt);
  part.startDir = start.outward;
}

/**
 * One piece of connected parts on rounds from a smooth field.
 * @param {import('./pattern.js').Ball[]} group
 * @param {import('./pattern.js').Options} o
 * @param {import('./pattern.js').Ball} first
 * @param {import('./mesh-part.js').StartPoint} start
 * @param {EvenWay} way
 * @returns {import('./parts.js').Part|null}
 */
export function evenPiece(group, o, first, start, way) {
  // Worked out in the chain's own frame: the same chain gives the same rounds however it is turned.
  const frame = frameOf(group, start.id) ?? SAME_FRAME;
  const inFrame = { ...start, at: frame.to(start.at), outward: frame.turnTo(start.outward) };
  const part = makeMeshPiece(
    group.map(frame.solid),
    { ...o, rounds: 'smooth' },
    first,
    [],
    inFrame,
  );
  if (!part) return null;
  backFromFrame(part, frame, group, start);
  const h = o.stitchHeight;
  const rounds = /** @type {any[]} */ (part.rounds);
  if (way === 'graded') grade(rounds, h);
  else {
    const filled = fill(rounds, group, h);
    part.rounds = filled.rounds;
    const { flat } = nameParents(filled.rounds);
    // Only what works over short rows hangs on the corner's fabric; the rest are plain rounds.
    filled.rounds.forEach((rd, k) => {
      if (rd.row || !rd.stitches.every((st) => st.parentRounds?.every((r) => r === k - 1))) return;
      for (const st of rd.stitches) delete st.parentRounds;
    });
    part.jointSurface = filled.tris.flatMap((t) => t.map((st) => flat.get(st)));
  }
  part.rounds.forEach((rd, k) => (rd.index = k + 1));
  if (leavesOut(surfaceMesh(group, COVER_GRID * h), part)) return null;
  const turns = spineCorners(group, start.id);
  if (turns?.length) {
    part.corners = cornersOf(part.rounds, turns, way === 'graded' ? 'tall' : 'rows');
  }
  return part;
}
