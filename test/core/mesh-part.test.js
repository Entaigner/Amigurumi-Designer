// Bent pieces: connected parts that touch but are not in one line.
import { crowdedStitches } from '../../src/core/mesh/crowding.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { stitchPoints } from '../../src/core/geometry.js';
import { anchorFor } from '../../src/core/edits.js';
import { surfaceMesh } from '../../src/core/mesh/surface.js';
import { lowest, startKey, startPoints } from '../../src/core/mesh-part.js';
import { generate } from '../../src/core/pattern.js';
import { createProject, toPatternInput } from '../../src/core/project.js';

const NOW = '2026-10-29T12:00:00.000Z';
const PINK = { id: 'pink', name: 'Baby pink', color: '#f4b6c2' };
const CREAM = { id: 'cream', name: 'Cream', color: '#f3ead3' };
const joined = { join: 'piece', with: 'body' };
const BODY = { id: 'body', name: 'Body', kind: 'ball', x: 0, y: 0, z: 0, r: 6 };
const NECK = {
  id: 'neck',
  name: 'Neck',
  kind: 'tube',
  x: 0,
  y: 4,
  z: 1,
  r: 2.5,
  end: { dx: 0, dy: 5, dz: 4, r: 2.5 },
  join: 'piece',
  with: 'body',
};
const HEAD = { id: 'head', name: 'Head', kind: 'ball', x: 0, y: 10, z: 7, r: 3.5, ...joined };
const bent = (extra = {}) => [BODY, NECK, { ...HEAD, ...extra }];

function run(shapes, { yarns = [], colorEdits = [], edits: stitchEdits } = {}) {
  const project = createProject({ shapes, yarns, colorEdits, now: NOW });
  const { balls, options, edits, colors } = toPatternInput(project);
  return generate(balls, options, stitchEdits || edits, colors);
}
const pieceOf = (result) => result.parts.find((p) => p.shape === 'mesh');
const texts = (part) =>
  part.lines.map((l) => (l.kind === 'round' ? `${l.label}: ${l.text}` : l.text));

test('a bent neck: body, neck and head are one piece, level rounds with short rows, none crowded', () => {
  const result = run(bent());
  assert.equal(result.parts.length, 1);
  const piece = pieceOf(result);
  assert.equal(piece.id, 'body+neck+head');
  assert.deepEqual(piece.warnings, []);
  const lines = texts(piece);
  assert.equal(lines[0], 'Start at the bottom of Body.');
  assert.ok(lines.includes('Rnd 1: 6 sc in magic ring (6)'), lines.join('\n'));
  assert.ok(piece.rounds.some((rd) => rd.row));
  assert.equal(crowdedStitches(piece), 0);
  assert.ok(stitchPoints(piece).every((p) => Number.isFinite(p.x + p.normal.y + p.tangent.z)));
});

/** A user's design: a cone, a tube down from it and a cone from the side. */
const CONE_TUBE_CONE = [
  {
    id: 'cone',
    name: 'Cone 1',
    kind: 'cone',
    x: -1.5,
    y: 0.7,
    z: -0.2,
    r: 3,
    end: { dx: -3, dy: 0, dz: 0, r: 3 },
  },
  {
    id: 'tube',
    name: 'Tube 1',
    kind: 'tube',
    x: -1.1,
    y: -3.2,
    z: -1.1,
    r: 1,
    end: { dx: 0, dy: 4, dz: 0, r: 1 },
    join: 'piece',
    with: 'cone',
  },
  {
    id: 'egg',
    name: 'Egg 1',
    kind: 'cone',
    x: -11.7,
    y: 4.8,
    z: -2.7,
    r: 2.5,
    end: { dx: 6.4, dy: -1.6, dz: 2.2, r: 1 },
    join: 'piece',
    with: 'cone',
  },
];

test('every stitch of a bent piece is one size and sits over the stitches it goes into', () => {
  // Before rounds were grown like crochet, a stitch hung up to 4.7 stitches from them, across
  // the fabric.
  const REACH = 2;
  const GAP = 2;
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
  const middle = (ps) => ({
    x: ps.reduce((s, p) => s + p.x, 0) / ps.length,
    y: ps.reduce((s, p) => s + p.y, 0) / ps.length,
    z: ps.reduce((s, p) => s + p.z, 0) / ps.length,
  });
  for (const shapes of [CONE_TUBE_CONE, bent()]) {
    const piece = pieceOf(run(shapes));
    const pts = stitchPoints(piece);
    const bad = pts.filter(
      (p, i) =>
        // A short row reaches its first stitch with slip stitches.
        (i > 0 && !piece.rounds[p.round - 1]?.row && dist(p, pts[i - 1]) > GAP) ||
        (p.parents.length > 0 &&
          p.parents[0] >= 0 &&
          dist(p, middle(p.parents.map((j) => pts[j]))) > REACH),
    );
    assert.deepEqual(
      bad.map((p) => `Rnd ${p.round}`),
      [],
      shapes.map((s) => s.name).join(' + '),
    );
  }
});

test('a bent piece is crocheted all over: its rounds reach every end', () => {
  // Grown rounds once stopped where the edge met itself and closed short of the egg's end.
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
  for (const shapes of [CONE_TUBE_CONE, bent()]) {
    const piece = pieceOf(run(shapes));
    const pts = stitchPoints(piece);
    const bare = surfaceMesh(piece.balls, 0.8).verts.filter((v) =>
      pts.every((p) => dist(v, p) > 2),
    );
    assert.equal(bare.length, 0, shapes.map((s) => s.name).join(' + '));
  }
});

test('a part sewn onto a bent piece is placed between its rounds', () => {
  const arm = { id: 'arm', name: 'Arm', kind: 'ball', x: 6, y: 0, z: 0, r: 2 };
  const result = run([...bent(), arm]);
  const sewn = result.parts.find((p) => p.id === 'arm');
  assert.match(sewn.attachment.text, /^Sew to Body \+ Neck \+ Head between Rnd \d+ and Rnd \d+/);
});

test('a stitch edit lands on a bent piece', () => {
  const first = pieceOf(run(bent()));
  const s = stitchPoints(first).find((p) => p.round === 20 && p.base === 'sc');
  const edit = { ...anchorFor(first, s), type: 'bobble' };
  const result = run(bent(), { edits: [edit] });
  assert.equal(result.edits[0].applied, true);
  assert.ok(pieceOf(result).rounds.some((rd) => rd.stitches.some((x) => x.type === 'bobble')));
});

test('a cream head on a bent piece changes colour once', () => {
  const result = run(bent({ yarn: 'cream' }), { yarns: [PINK, CREAM] });
  const lines = texts(pieceOf(result));
  assert.equal(lines.filter((l) => l.includes('Change to B.')).length, 1);
  const last = pieceOf(result).rounds.at(-1);
  assert.ok(last.stitches.every((st) => st.yarn === 'cream'));
});

test('a bent piece can start at another part end: at the head', () => {
  const usual = pieceOf(run(bent()));
  // The head's bottom is free; its side away from the neck faces forwards.
  assert.deepEqual(
    usual.starts.map((s) => s.label),
    ['bottom of Body', 'bottom of Head', 'front of Head'],
  );
  assert.equal(usual.startKey, 'body:0');
  const result = run([{ ...BODY, startFrom: { id: 'head', end: 1 } }, NECK, HEAD]);
  const piece = pieceOf(result);
  assert.equal(texts(piece)[0], 'Start at the front of Head.');
  assert.equal(piece.startKey, 'head:1');
  assert.ok(piece.startAt.z > HEAD.z + 2);
});

test('a piece that forks is crocheted in one piece, all over', () => {
  const leg = (id, x) => ({ id, name: id, kind: 'ball', x, y: -6, z: 0, r: 2, ...joined });
  const result = run([BODY, leg('Leg', 4), leg('Leg 2', -4)]);
  assert.equal(result.parts.length, 1);
  assert.deepEqual(pieceOf(result).warnings, []);
});

test('a bent piece starts at its lowest end that is not inside another part', () => {
  const upper = {
    ...NECK,
    id: 'u',
    name: 'Upper',
    x: 0,
    y: 7,
    z: -4,
    end: { dx: 0, dy: -3.5, dz: -1, r: 2 },
    r: 2.2,
  };
  delete upper.join;
  delete upper.with;
  const hoof = {
    ...NECK,
    id: 'f',
    name: 'Hoof',
    x: 0,
    y: 3.5,
    z: -5,
    end: { dx: 0, dy: -2.7, dz: 1.2, r: 2.2 },
    r: 2,
    with: 'u',
  };
  const piece = pieceOf(run([upper, hoof]));
  assert.equal(texts(piece)[0], 'Start at the bottom of Hoof.');
  assert.ok(piece.startAt.y < 0, `starts at y ${piece.startAt.y}`);
  assert.ok(Math.max(...piece.rounds.map((rd) => rd.count)) <= 16, 'as wide as the tubes');
});

// ---------- pieces of several parts are sewn on ----------

const tubeShape = (id, name, [x, y, z], [bx, by, bz], r, extra = {}) => ({
  id,
  name,
  kind: 'tube',
  x,
  y,
  z,
  r,
  end: { dx: bx - x, dy: by - y, dz: bz - z, r },
  ...extra,
});
const ALONE = { ...BODY, r: 6 };
const bentLeg = (join) => [
  tubeShape('u', 'Leg', [3, -4, 0], [3, -8, 1], 2, join ? { join } : {}),
  tubeShape('f', 'Hoof', [3, -8, 1], [3, -10.5, -0.5], 2, { join: 'piece', with: 'u' }),
];
const partNamed = (result, name) => result.parts.find((p) => p.name === name);

test('a bent leg of two parts is sewn on with an open edge, from its hoof', () => {
  const result = run([ALONE, ...bentLeg()]);
  const leg = partNamed(result, 'Leg + Hoof');
  assert.equal(leg.shape, 'mesh');
  assert.match(
    leg.attachment.text,
    /^Sew to Body between Rnd \d+ and Rnd \d+, .*Open edge: \d+ sts\.$/,
  );
  assert.equal(leg.finish, 'open');
  assert.equal(leg.closed, false);
  const lines = texts(leg);
  assert.equal(lines[0], 'Start at the bottom of Hoof.');
  assert.equal(lines.at(-1), 'Fasten off, leaving a long tail for sewing.');
  const last = leg.rounds.at(-1).stitches;
  const outside = last.filter((s) => Math.hypot(s.pos.x, s.pos.y, s.pos.z) > ALONE.r - 0.3);
  assert.ok(outside.length > last.length / 2, 'the open edge is outside the body');
  assert.deepEqual(texts(partNamed(result, 'Body')), texts(run([ALONE]).parts[0]));
});

test('a piece of several parts is sewn on as its first part says: stuffed', () => {
  const stuffed = partNamed(run([ALONE, ...bentLeg('stuffed')]), 'Leg + Hoof');
  assert.equal(stuffed.finish, 'closed');
  assert.match(stuffed.attachment.text, /all around where it touches\.$/);
});

test('a sewn-on piece can start at its sewn edge: a chain ring there, or closed when stuffed', () => {
  const turned = (join, kind) => {
    const [upper, hoof] = bentLeg(join);
    const straight = kind === 'straight' ? { end: { ...upper.end, dz: 0 } } : {};
    const shapes = [{ ...upper, ...straight }, hoof];
    const usual = partNamed(run([ALONE, ...shapes]), 'Leg + Hoof');
    const startFrom = usual.starts.find((s) => s.key !== usual.startKey);
    shapes[0] = { ...shapes[0], startFrom };
    return partNamed(run([ALONE, ...shapes]), 'Leg + Hoof');
  };
  for (const kind of ['bent', 'straight']) {
    const leg = turned(undefined, kind);
    assert.equal(leg.start, 'chain', kind);
    const n = leg.rounds[0].count;
    const lines = texts(leg);
    assert.ok(lines.includes(`Ch ${n}, join with a sl st to form a ring.`), lines.join('\n'));
    assert.ok(lines.includes(`Rnd 1: sc in each ch around (${n})`), lines.join('\n'));
    assert.match(leg.attachment.text, new RegExp(`Open edge: ${n} sts\\.$`), kind);
    assert.equal(leg.finish, 'closed', kind);
    assert.ok(leg.rounds.at(-1).count <= 6, `${kind}: closed at the hoof`);
    if (kind === 'bent') {
      const first = leg.rounds[0].stitches.map((st) => st.pos);
      const inBody = first.filter((p) => Math.hypot(p.x, p.y, p.z) < ALONE.r - 0.3);
      assert.ok(inBody.length <= first.length / 2, 'the chain ring sits on the body, not inside');
    }
  }
  const stuffed = turned('stuffed', 'bent');
  assert.equal(stuffed.start, 'ring');
  assert.equal(stuffed.finish, 'closed');
  assert.match(texts(stuffed).join('\n'), /Rnd 1: 6 sc in magic ring/);
});

test('a sewn-on piece starts at its end away from the other piece', () => {
  const arm = [
    tubeShape('u', 'Arm', [5, 0, 0], [9, 1, 0], 1.8),
    tubeShape('l', 'Hand', [9, 1, 0], [12, -1, 0], 1.8, { join: 'piece', with: 'u' }),
  ];
  const piece = partNamed(run([ALONE, ...arm]), 'Arm + Hand');
  assert.ok(piece.startAt.x > 12, `starts at x ${piece.startAt.x}`);
  assert.ok(piece.attachment);
});

test('a straight leg of two parts is sewn on too', () => {
  const leg = [
    tubeShape('u', 'Leg', [3, -4, 0], [3, -8, 0], 2),
    { id: 'f', name: 'Hoof', kind: 'ball', x: 3, y: -9, z: 0, r: 2.2, join: 'piece', with: 'u' },
  ];
  const piece = partNamed(run([ALONE, ...leg]), 'Hoof + Leg');
  assert.ok(!piece.shape);
  assert.equal(piece.finish, 'open');
  assert.match(piece.attachment.text, /^Sew to Body between Rnd \d+/);
  assert.equal(texts(piece)[0], 'Start at the bottom of Hoof.');
});

test('where a part is sewn on: the side of the round it sits on, "at Rnd n", "over the end" on an end', () => {
  const mane = { id: 'm', name: 'Mane', kind: 'ball', x: 0, y: 7.5, z: 0.6, r: 1.2 };
  const sewn = partNamed(run([...bent(), mane]), 'Mane').attachment.text;
  assert.match(sewn, /, back\./, sewn);
  const tip = { id: 't', name: 'Tip', kind: 'ball', x: 0, y: -6.6, z: 0, r: 1 };
  const one = partNamed(run([ALONE, tip]), 'Tip').attachment;
  assert.equal(one.fromRound, one.toRound);
  assert.match(one.text, /^Sew to Body at Rnd \d+, over the end\./, one.text);
});

test('start points: the free ends of a piece, the lowest first by default', () => {
  const keys = (group) => startPoints(group).map(startKey);
  const a = tubeShape('a', 'A', [0, 0, 0], [0, 8, 0], 2);
  const b = tubeShape('b', 'B', [0, 8, 0], [8, 8, 0], 2);
  const c = tubeShape('c', 'C', [0, 8, 0], [-8, 8, 0], 2);
  assert.deepEqual(keys([a, b]), ['a:0', 'b:1'], 'an L: its two outer ends');
  assert.deepEqual(keys([a, b, c]), ['a:0', 'b:1', 'c:1'], 'a fork: three');
  assert.equal(startKey(lowest(startPoints([a, b, c]))), 'a:0');
  const ball = { ...BODY, y: 14, r: 3 };
  assert.deepEqual(keys([ball]), ['body:0'], 'a ball on its own: its bottom');
  assert.deepEqual(keys([a, { ...ball, y: 10 }]), ['a:0', 'body:1'], 'on a tube: its top');
});
