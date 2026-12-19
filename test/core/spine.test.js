// Corners: a chain of parts is crocheted along each part's own line; a corner is
// worked with short rows that keep the shape where they overlap, or a bump.
import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULTS, generate } from '../../src/core/pattern.js';
import { bumpTokens, centredRows, chainOf, shortRows, spinePiece } from '../../src/core/spine.js';
import { buildLines } from '../../src/core/lines.js';
import { surfaceOf } from '../../src/core/cloth.js';
import { unionDistance } from '../../src/core/mesh/surface.js';
import { dot, length, sub } from '../../src/core/vector.js';
import { stitchPoints } from '../../src/core/geometry.js';
import { starterProject } from '../../src/core/starters.js';
import { toPatternInput } from '../../src/core/project.js';

const o = DEFAULTS;
const tube = (id, x, y, dx, dy, r = 3, extra = {}) => ({
  id,
  name: id,
  x,
  y,
  z: 0,
  r,
  end: { dx, dy, dz: 0, r },
  ...extra,
});
// Up along Leg to the corner at the origin, then right along Foot.
const LEG = tube('Leg', 0, -12, 0, 12);
const FOOT = tube('Foot', 0, 0, 12, 0, 3, { connectedTo: 'Leg' });
const L = [LEG, FOOT];
const plain = (rd) => rd.tokens.every((t) => t === 'sc');
/** The fabric of a piece is closed: every edge lies between two triangles, facing the same way. */
const assertClosed = (piece, pts = stitchPoints(piece)) => {
  const { tris } = surfaceOf(piece, pts);
  const edges = new Map();
  for (let t = 0; t < tris.length; t += 3) {
    for (let e = 0; e < 3; e++) {
      const key = `${tris[t + e]},${tris[t + ((e + 1) % 3)]}`;
      edges.set(key, (edges.get(key) || 0) + 1);
    }
  }
  const bad = [...edges].filter(
    ([key, n]) => n !== 1 || !edges.has(key.split(',').reverse().join(',')),
  );
  assert.deepEqual(bad, [], 'every edge between two triangles');
};

test('a chain can start on its other end part: from the tip of Foot', () => {
  const piece = spinePiece(L, o, LEG, 'rows', 'Foot');
  assert.ok(length(sub(piece.startAt, { x: 15, y: 0, z: 0 })) < 0.01);
  assert.equal(piece.startOn, 'Foot');
  assert.deepEqual([piece.corners[0].from, piece.corners[0].to], ['Foot', 'Leg']);
});

test('a gentle turn needs no taller stitches', () => {
  const a = (5 * Math.PI) / 180;
  const foot = tube('Foot', 0, 0, 12 * Math.sin(a), 12 * Math.cos(a), 3, { connectedTo: 'Leg' });
  const piece = spinePiece([LEG, foot], o, LEG);
  assert.ok(piece);
  assert.deepEqual(piece.corners, []);
  assert.ok(
    piece.rounds.every((rd) => rd.tokens.every((t) => ['mr', 'sc', 'inc', 'dec'].includes(t))),
  );
});

test('a U of three tubes has two corners', () => {
  const top = tube('Top', 12, 0, 0, 12, 3, { connectedTo: 'Leg' });
  const piece = spinePiece([LEG, FOOT, top], o, LEG);
  assert.ok(piece);
  assert.equal(piece.corners.length, 2);
  assert.ok(piece.corners[0].toRound < piece.corners[1].fromRound);
});

test('a part joined at the side or three parts at one joint: not a chain', () => {
  const side = tube('Side', 0, -6, 10, 0, 2, { connectedTo: 'Leg' });
  assert.equal(spinePiece([LEG, side], o, LEG), null, 'T: at the side of Leg');
  const third = tube('Third', 0, 0, -12, 0, 3, { connectedTo: 'Leg' });
  assert.equal(chainOf([LEG, FOOT, third], LEG), null, 'three at the corner');
  const apart = tube('Apart', 20, 0, 12, 0, 3, { connectedTo: 'Leg' });
  assert.equal(chainOf([LEG, apart], LEG), null, 'not touching');
});

test('a ball or a thick part at a corner is not a corner of a tube (grown instead)', () => {
  const neck = tube('Neck', 0, 0, 0, 6, 2);
  const head = { id: 'Head', name: 'Head', x: 3, y: 9, z: 0, r: 4, connectedTo: 'Neck' };
  assert.equal(spinePiece([neck, head], o, neck), null, 'a ball turns by itself');
  const body = tube('Body', 0, -12, 0, 12, 5);
  assert.equal(spinePiece([body, FOOT], o, body), null, 'radius 5 and 3');
  // In line, a ball at the end is fine: a head straight on the neck, a little to the side.
  assert.ok(spinePiece([neck, { ...head, x: 0.3, y: 9.5 }], o, neck));
});

test('the group chooses its corners: short rows unless its first part says otherwise', () => {
  assert.equal(generate(L, o).parts[0].corners[0].kind, 'rows');
  assert.equal(generate([{ ...LEG, corners: 'rows' }, FOOT], o).parts[0].corners[0].kind, 'rows');
  const bend = generate([LEG, { ...FOOT, corners: 'bump' }], o).parts[0];
  assert.equal(bend.corners[0].kind, 'rows', 'only the first part decides');
});

test('a sewn-on group cut inside its corner keeps the corner (so it can still be chosen)', () => {
  const tube2 = (id, x, y, z, dy, dz, extra = {}) => ({
    id,
    name: id,
    x,
    y,
    z,
    r: 2,
    end: { dx: 0, dy, dz, r: 2 },
    ...extra,
  });
  const body = { id: 'Body', name: 'Body', x: 0, y: 0, z: 0, r: 6 };
  const leg = tube2('Leg', 3, -4, 0, -4, 1);
  const hoof = tube2('Hoof', 3, -8, 1, -2.5, -1.5, { connectedTo: 'Leg' });
  const piece = generate([body, leg, hoof], o).parts.find((p) => p.name === 'Leg + Hoof');
  assert.equal(piece.host, 'Body');
  assert.equal(piece.corners.length, 1);
  assert.ok(piece.corners[0].toRound <= piece.rounds.length);
});

test('bumpTokens: incs and decs only on the outside stitches, never a dec over the round start', () => {
  const outside = [
    ...new Array(4).fill(false),
    ...new Array(9).fill(true),
    ...new Array(5).fill(false),
  ];
  const up = bumpTokens(outside, 6);
  assert.equal(up.tokens.filter((t) => t === 'inc').length, 6);
  assert.deepEqual(up.tokens.slice(0, 4), ['sc', 'sc', 'sc', 'sc']);
  assert.deepEqual(up.tokens.slice(-5), ['sc', 'sc', 'sc', 'sc', 'sc']);
  assert.equal(up.outside.length, 24);
  assert.equal(up.outside.filter(Boolean).length, 15);
  const down = bumpTokens(up.outside, -6);
  assert.equal(down.outside.length, 18);
  assert.equal(down.tokens.filter((t) => t === 'dec').length, 6);
  // Outside across the start of the round.
  const wrapped = outside.map((_, i) => i < 3 || i > 14);
  const back = bumpTokens(bumpTokens(wrapped, 6).outside, -6);
  assert.equal(back.outside.length, 18);
});

test('extra stitches: a bump of increases on the outside, then decreases back to the count', () => {
  const [piece] = generate([{ ...LEG, corners: 'bump' }, FOOT], o).parts;
  assert.equal(piece.corners.length, 1);
  const { kind, fromRound, toRound } = piece.corners[0];
  assert.equal(kind, 'bump');
  const corner = piece.rounds.slice(fromRound - 1, toRound);
  const sizes = corner.map((rd) => rd.count);
  assert.ok(sizes.every((c) => c % 6 === 0 && c >= 18));
  assert.ok(Math.max(...sizes) > 18 && sizes.at(-1) === 18, `${sizes}`);
  [18, ...sizes].forEach((c, i, all) => i && assert.ok(Math.abs(c - all[i - 1]) <= 6));
  const outside = { x: -1, y: 1, z: 0 };
  for (const rd of corner) {
    assert.ok(!rd.row);
    const side = (st) => dot(sub(st.pos, rd.centre), outside);
    // The inside of the corner is plain sc.
    for (const st of rd.stitches.filter((x) => side(x) < -1.5)) assert.equal(st.type, 'sc');
    // The outside fattens by what the stitches need, so up to a stitch off the outline.
    for (const st of rd.stitches) assert.ok(Math.abs(unionDistance(L, st.pos)) < 1.2);
    // Its line (for drawing) is spaced evenly, however the stitches are spread.
    const gaps = rd.ring.map((p, i) => length(sub(rd.ring[(i + 1) % rd.ring.length], p)));
    assert.ok(Math.max(...gaps) < 1.5 * Math.min(...gaps), `ring gaps ${Math.min(...gaps)}…`);
  }
  const after = piece.rounds[toRound];
  assert.equal(after.count, 18);
  assert.ok(plain(after));
  const lines = piece.lines.map((l) => (l.kind === 'round' ? l.label : l.text));
  const at = lines.indexOf(
    'Corner towards Foot: increase on the outside of the corner, then decrease back.',
  );
  assert.ok(at > 0 && lines[at + 1].startsWith(`Rnd ${fromRound}`), lines.join('\n'));
});

test('stitchPoints: a stitch may go into a round before the previous one (short rows)', () => {
  const st = (parents, extra = {}) => ({
    type: 'sc',
    base: 'sc',
    token: 0,
    parents,
    pos: { x: 0, y: 0, z: 0 },
    ...extra,
  });
  const part = {
    id: 'p',
    rounds: [
      { index: 1, count: 2, stitches: [st([]), st([])] },
      { index: 2, count: 1, stitches: [st([1])] },
      { index: 3, count: 2, stitches: [st([0], { parentRounds: [0] }), st([0])] },
    ],
  };
  assert.deepEqual(
    stitchPoints(part).map((p) => p.parents),
    [[-1], [-1], [1], [0], [2]],
  );
});

test('shortRows: plain rounds for what every column needs, then a wedge from its edge', () => {
  const need = [2, 2, 3, 4, 3, 2];
  const { rows, end } = shortRows(need);
  assert.deepEqual(
    rows.slice(0, 2).map((r) => r.around),
    [true, true],
  );
  const short = rows.slice(2);
  assert.deepEqual(
    short.map((r) => [r.dir, r.travel, r.cols]),
    [
      [1, 2, [2, 3, 4]],
      [-1, 1, [3]],
    ],
  );
  assert.equal(end, 3);
  const made = need.map((_, c) => rows.flatMap((r) => r.cols).filter((x) => x === c).length);
  assert.deepEqual(made, need, 'each column gets exactly its stitches');
  assert.deepEqual(shortRows([0, 0, 0]), { rows: [], end: 2 });
});

// The short-row corner of the L: Leg up to y = -3, Foot from x = 3, the pivot at (3, -3).
const rowsL = () => spinePiece(L, o, LEG, 'rows');

test('short-row corner: each tube keeps its rounds, the rows follow the overlap shape', () => {
  const piece = rowsL();
  assert.ok(piece);
  assert.deepEqual(
    piece.corners.map((c) => [c.kind, c.from, c.to]),
    [['rows', 'Leg', 'Foot']],
  );
  const { fromRound, toRound } = piece.corners[0];
  const rows = piece.rounds.filter((rd) => rd.row);
  assert.deepEqual(
    rows.map((rd) => rd.index),
    Array.from({ length: toRound - fromRound + 1 }, (_, i) => fromRound + i),
  );
  for (const rd of piece.rounds.filter((r) => !r.row && r.count === 18 && r.index > 3)) {
    assert.ok(plain(rd));
    for (const s of rd.stitches) assert.ok(Math.abs(unionDistance(L, s.pos)) < 0.05);
  }
  // Rows get shorter and go back and forth; a wedge on the outside, nothing at the pivot.
  assert.ok(rows.length >= 8, `${rows.length} rows`);
  rows.forEach((rd, i) => {
    assert.ok(plain(rd));
    if (i) assert.equal(rd.row.dir, -rows[i - 1].row.dir);
    if (i) assert.ok(rd.count <= rows[i - 1].count);
    assert.equal(rd.row.turn, i < rows.length - 1 || rd.row.dir < 0);
    for (const s of rd.stitches) {
      assert.ok(Math.abs(unionDistance(L, s.pos)) < 0.5, 'on the joined shapes');
      assert.ok(Math.hypot(s.pos.x - 3, s.pos.y + 3) > 0.3, 'not at the inside of the corner');
    }
  });
  const all = rows.flatMap((rd) => rd.stitches);
  const outside = all.filter((s) => s.pos.x < s.pos.y).length;
  assert.ok(outside > all.length / 2, 'most rows on the outside of the corner');
  // The overlap's outer corner is round about the corner point, radius 3: the rows reach it.
  assert.ok(all.some((s) => Math.abs(Math.hypot(s.pos.x, s.pos.y) - 3) < 0.3 && s.pos.x < -1));
});

test('short-row corner: every stitch is worked into one nearby, and the fabric is closed', () => {
  const piece = rowsL();
  const pts = stitchPoints(piece);
  pts.forEach((p, i) => {
    for (const q of p.parents) {
      if (q < 0) continue;
      assert.ok(q < i, 'into a stitch made before');
      assert.ok(Math.hypot(p.x - pts[q].x, p.y - pts[q].y, p.z - pts[q].z) < 2.5, `stitch ${i}`);
    }
  });
  assertClosed(piece, pts);
});

test('short-row corners: a U of three tubes has two', () => {
  const top = tube('Top', 12, 0, 0, 12, 3, { connectedTo: 'Leg' });
  const piece = spinePiece([LEG, FOOT, top], o, LEG, 'rows');
  assert.ok(piece);
  assert.deepEqual(
    piece.corners.map((c) => [c.kind, c.to]),
    [
      ['rows', 'Foot'],
      ['rows', 'Top'],
    ],
  );
  assert.ok(piece.corners[0].toRound < piece.corners[1].fromRound);
});

test('the pattern of a short-row corner: a note, the rows with turns, then rounds again', () => {
  const piece = rowsL();
  buildLines(piece);
  const lines = piece.lines.map((l) => (l.kind === 'round' ? `${l.label}: ${l.text}` : l.text));
  const at = lines.indexOf(
    'Corner towards Foot: work short rows on the outside of the corner. Ch 1 when you turn.',
  );
  assert.ok(at > 0, lines.join('\n'));
  assert.match(lines[at - 1], /^Rnd 4–\d+: sc in each st around \(18\)$/);
  assert.match(lines[at + 1], /^Rnd \d+: sl st in next 2 sts, 16 sc, turn \(16\)$/);
  assert.match(lines[at + 2], /^Rnd \d+: sl st in next st, 14 sc, turn \(14\)$/);
  const after = lines.findIndex((l, i) => i > at && /\(18\)$/.test(l));
  assert.match(lines[after], /^Rnd \d+–\d+: sc in each st around \(18\)$/);
  assert.doesNotMatch(lines[after - 1], /turn/, 'the last row goes forward and on');
  assert.ok(!lines.some((l) => l.startsWith('Neck')), 'short rows are not a neck');
});

test('an off-centre short-row corner: plain rounds first, the note before the first short row', () => {
  // Two tubes overlapping off-centre, as drawn in an owner's design.
  const up = { id: 'Up', name: 'Up', x: 3.4, y: 3.5, z: -1.6, r: 3 };
  up.end = { dx: -3.2, dy: 11.9, dz: -0.1, r: 3 };
  const side = { id: 'Side', name: 'Side', x: 5, y: 3.7, z: -0.5, r: 3, connectedTo: 'Up' };
  side.end = { dx: 11, dy: 1.5, dz: -0.4, r: 3 };
  const piece = spinePiece([up, side], o, up, 'rows');
  const rows = piece.rounds.filter((rd) => rd.row);
  assert.ok(rows[0].row.around, 'every column needs a row: a plain round');
  buildLines(piece);
  const lines = piece.lines.map((l) => (l.kind === 'round' ? `${l.label}: ${l.text}` : l.text));
  const at = lines.findIndex((l) => l.startsWith('Corner towards Up'));
  assert.ok(at > 0, lines.join('\n'));
  assert.match(lines[at + 1], /^Rnd \d+: sl st in next \d+ sts, \d+ sc, turn \(\d+\)$/);
  for (const rd of rows)
    for (const s of rd.stitches) assert.ok(Math.abs(unionDistance([up, side], s.pos)) < 0.5);
});

// ---------- short rows on a sewn-on piece ----------

/** The standing horse's balls; its short legs enter the body just after the corner. */
function horseBalls() {
  let n = 0;
  const p = starterProject('standingHorse', { newId: () => `id${n++}`, now: 'x' });
  return toPatternInput(p).balls;
}
const isFull = (rd) => !rd.row || rd.row.around;
const stitchCount = (part) => part.rounds.reduce((n, rd) => n + rd.stitches.length, 0);
const legsOf = (parts) => parts.filter((p) => /leg/.test(p.name) && p.corners?.length);

test('a piece cut where it is sewn on: the edge is a full round, the corner fabric stays in step', () => {
  const legs = legsOf(generate(horseBalls(), o).parts);
  assert.equal(legs.length, 4);
  for (const leg of legs) {
    assert.ok(isFull(leg.rounds.at(-1)), `${leg.name}: the open edge is a full round`);
    assert.match(leg.attachment.text, /Open edge: \d+ sts\.$/, leg.attachment.text);
    const total = stitchCount(leg);
    assert.ok(
      leg.jointSurface.every((k) => k >= 0 && k < total),
      leg.name,
    );
    for (const c of leg.corners) assert.ok(c.toRound <= leg.rounds.length, leg.name);
  }
});

test('a piece started at its host: the first round is a full round and every parent points back', () => {
  const usual = generate(horseBalls(), o).parts.filter((p) => p.balls.length > 1);
  const other = new Map(usual.map((p) => [p.startId, p.starts.find((s) => s.key !== p.startKey)]));
  const balls = horseBalls().map((b) =>
    /leg$/.test(b.name) ? { ...b, startFrom: other.get(b.id) } : b,
  );
  const legs = generate(balls, o).parts.filter((p) => /leg/.test(p.name) && p.balls.length > 1);
  assert.equal(legs.length, 4);
  for (const leg of legs) {
    assert.ok(isFull(leg.rounds[0]), leg.name);
    leg.rounds.forEach((rd, k) => {
      for (const st of rd.stitches) {
        for (const r of st.parentRounds || [])
          assert.ok(r >= 0 && r < k, `${leg.name} Rnd ${k + 1}`);
      }
    });
    const total = stitchCount(leg);
    assert.ok(
      (leg.jointSurface || []).every((i) => i >= 0 && i < total),
      leg.name,
    );
  }
});

test('a chain of thin tubes keeps its count at a radius between two counts', () => {
  // 2π·1.42 ≈ 8.9 sts: on its own that snaps to 6, but a tube of 12 sts goes on with 12.
  const leg = { ...tube('Leg', 0, -12, 0, 12, 1.5), end: { dx: 0, dy: 12, dz: 0, r: 1.4 } };
  const foot = {
    ...tube('Foot', 0, 0, 12, 0, 1.4, { connectedTo: 'Leg' }),
    end: { dx: 12, dy: 0, dz: 0, r: 1.5 },
  };
  for (const corners of ['rows', 'bump']) {
    const [piece] = generate([{ ...leg, corners }, foot], o).parts;
    const c = piece.rounds.filter((rd) => !rd.row).map((rd) => rd.count);
    const between = c.slice(c.indexOf(12), c.lastIndexOf(12));
    assert.ok(
      between.every((n) => n >= 12),
      `${corners}: ${c.join(' ')}`,
    );
  }
});

test('smooth rounds start at the free end of a level first part, not where it meets the next', () => {
  const along = tube('Along', 0, 0, 12, 0, 1.5, { corners: 'even' });
  const up = tube('Up', 12, 0, 0, 12, 1.5, { connectedTo: 'Along' });
  const [piece] = generate([along, up], o).parts;
  assert.ok(
    length(sub(piece.startAt, { x: -1.5, y: 0, z: 0 })) < 0.01,
    JSON.stringify(piece.startAt),
  );
});

test('centredRows: rows grow, then shrink; each column gets its rows; each row follows on', () => {
  const need = [3, 4, 5, 7, 9, 11, 11, 9, 7, 5, 4, 3];
  const n = need.length;
  const { rows, end } = centredRows(need);
  const got = need.map((_, c) => rows.filter((r) => r.cols.includes(c)).length);
  assert.deepEqual(got, need);
  const short = rows.filter((r) => !r.around);
  const lengths = short.map((r) => r.cols.length);
  const top = lengths.indexOf(Math.max(...lengths));
  assert.ok(top > 0 && top < lengths.length - 1, lengths.join(' '));
  lengths.forEach((l, i) => assert.ok(i <= top ? l >= (lengths[i - 1] ?? 0) : l <= lengths[i - 1]));
  short.forEach((row, i) => {
    row.cols.forEach((c, j) => j && assert.equal(c, (row.cols[j - 1] + row.dir + n) % n));
    if (i) assert.equal(row.cols[0], (short[i - 1].cols.at(-1) + row.dir * row.travel + n) % n);
  });
  assert.equal(end, short.at(-1).cols.at(-1));
});

test('short rows round a corner of more than a right angle keep neighbouring stitches near', () => {
  const a = (135 * Math.PI) / 180;
  const leg = tube('Leg', 0, 0, 12, 0, 2, { corners: 'rows' });
  const foot = tube('Foot', 12, 0, 12 * Math.cos(a), 12 * Math.sin(a), 2, { connectedTo: 'Leg' });
  const [piece] = generate([leg, foot], o).parts;
  const gaps = piece.rounds
    .filter((rd) => rd.row && !rd.row.around)
    .flatMap((rd) => rd.stitches.slice(1).map((st, j) => length(sub(st.pos, rd.stitches[j].pos))));
  assert.ok(Math.max(...gaps) < 4, `widest ${Math.max(...gaps).toFixed(2)}`);
});
