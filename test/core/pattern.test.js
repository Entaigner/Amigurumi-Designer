// Ported from an earlier version of the pattern tests (same behaviour, ES modules).
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULTS,
  generate,
  patternText,
  radiusForRoundCount,
  roundCountForRadius,
} from '../../src/core/pattern.js';
import { planRound } from '../../src/core/rounds.js';
import { stuffWord } from '../../src/core/lines.js';
import { stitchPoints } from '../../src/core/geometry.js';
import { anchorFor } from '../../src/core/edits.js';

const counts = (part) => part.rounds.map((r) => r.count);

test('single ball r=6 gives the classic 36-st sphere', () => {
  const { parts } = generate([{ id: 'a', name: 'Ball', x: 0, y: 0, z: 0, r: 6 }]);
  assert.equal(parts.length, 1);
  const c = counts(parts[0]);
  assert.equal(c[0], 6);
  assert.equal(Math.max(...c), 36);
  assert.equal(c[c.length - 1], 6);
  // never more than +6 / -6 per round on a sphere this size
  for (let i = 1; i < c.length; i++) {
    assert.ok(Math.abs(c[i] - c[i - 1]) <= 6, `round ${i + 1}: ${c[i - 1]} → ${c[i]}`);
  }
});

test('instruction wording follows US conventions', () => {
  const o = { ...DEFAULTS, stagger: false };
  assert.equal(planRound(6, 12, 2, o).text, 'inc in each st around');
  assert.equal(planRound(12, 18, 3, o).text, '(sc, inc) x6');
  assert.equal(planRound(18, 24, 4, o).text, '(2 sc, inc) x6');
  assert.equal(planRound(24, 24, 5, o).text, 'sc in each st around');
  assert.equal(planRound(24, 18, 6, o).text, '(2 sc, dec) x6');
  assert.equal(planRound(12, 6, 7, o).text, 'dec x6');
});

test('staggered increases stay periodic', () => {
  const o = { ...DEFAULTS, stagger: true };
  assert.equal(planRound(18, 24, 4, o).text, '(sc, inc, sc) x6');
});

test('stitch tokens add up to the new count', () => {
  const { parts } = generate([{ id: 'a', x: 0, y: 0, z: 0, r: 7 }]);
  for (const r of parts[0].rounds) assert.equal(r.stitches.length, r.count, `round ${r.index}`);
});

test('two connected balls on the centre line become one piece with a neck', () => {
  const { parts } = generate([
    { id: 'body', name: 'Body', x: 0, y: 0, z: 0, r: 7 },
    { id: 'head', name: 'Head', x: 0, y: 10, z: 0, r: 5.5, connectedTo: 'body' },
  ]);
  assert.equal(parts.length, 1);
  assert.equal(parts[0].name, 'Body + Head');
  const c = counts(parts[0]);
  const firstDec = c.findIndex((n, i) => i > 0 && n < c[i - 1]);
  const incAfter = c.findIndex((n, i) => i > firstDec && n > c[i - 1]);
  assert.ok(
    firstDec > 0 && incAfter > firstDec,
    `expected narrowing then widening, got ${c.join(',')}`,
  );
});

test('balls with a gap stay separate pieces', () => {
  const { parts } = generate([
    { id: 'a', x: 0, y: 0, z: 0, r: 4 },
    { id: 'b', x: 0, y: 20, z: 0, r: 4 },
  ]);
  assert.equal(parts.length, 2);
});

test('off-axis ball becomes an open appendage with sewing position', () => {
  const { parts } = generate([
    { id: 'body', name: 'Body', x: 0, y: 0, z: 0, r: 7 },
    { id: 'arm', name: 'Arm', x: 7.5, y: 1, z: 0, r: 2.5 },
  ]);
  const arm = parts.find((p) => p.id === 'arm');
  assert.equal(arm.kind, 'appendage');
  assert.equal(arm.closed, false);
  assert.ok(arm.attachment, 'has attachment');
  assert.match(arm.attachment.text, /Sew to Body between Rnd \d+/);
  assert.equal(arm.attachment.side, 'right side');
  assert.match(arm.lines[arm.lines.length - 1].text, /long tail for sewing/);
});

test('a part that touches no piece is a piece of its own, with a note when there are others', () => {
  const { parts } = generate([
    { id: 'body', name: 'Body', x: 0, y: 0, z: 0, r: 5 },
    { id: 'ear', name: 'Ear', x: 20, y: 0, z: 0, r: 2 },
  ]);
  const [body, ear] = ['body', 'ear'].map((id) => parts.find((p) => p.id === id));
  assert.equal(ear.kind, 'piece');
  assert.equal(ear.closed, true);
  assert.deepEqual(ear.warnings, [
    "Ear is crocheted as a piece of its own: it doesn't touch a part above it in the list that it could be sewn onto.",
  ]);
  assert.deepEqual(body.warnings, [], 'the first piece gets no note');
});

test('the pattern says where a piece starts; it can start at another part end', () => {
  const body = { id: 'body', name: 'Body', x: 0, y: 0, z: 0, r: 6 };
  const head = { id: 'head', name: 'Head', x: 0, y: 9, z: 0, r: 4, connectedTo: 'body' };
  const [up] = generate([body, head]).parts;
  assert.equal(up.startId, 'body');
  assert.equal(up.lines[0].text, 'Start at the bottom of Body.');
  assert.deepEqual(
    up.starts.map((s) => [s.key, s.label]),
    [
      ['body:0', 'bottom of Body'],
      ['head:1', 'top of Head'],
    ],
  );
  assert.equal(up.startKey, 'body:0');

  const top = { id: 'head', end: 1 };
  const [down] = generate([{ ...body, startFrom: top }, head]).parts;
  assert.equal(down.id, up.id, 'same piece');
  assert.equal(down.lines[0].text, 'Start at the top of Head.');
  assert.equal(down.startKey, 'head:1');
  assert.deepEqual(counts(down), counts(up).reverse(), 'the same rounds the other way round');
  const second = generate([body, { ...head, startFrom: top }]).parts[0];
  assert.equal(second.startKey, 'body:0', 'only the first part decides');
  const gone = generate([{ ...body, startFrom: { id: 'arm', end: 0 } }, head]).parts[0];
  assert.equal(gone.startKey, 'body:0', 'a part end that is not there: as usual');

  // One part: only when its ends differ.
  const cone = { id: 'c', name: 'Cone', kind: 'cone', x: 0, y: 0, z: 0, r: 5 };
  cone.end = { dx: 0, dy: 8, dz: 0, r: 2 };
  const [wide] = generate([cone]).parts;
  assert.equal(wide.lines[0].text, 'Start at the wide end.');
  assert.deepEqual(
    wide.starts.map((s) => s.label),
    ['wide end', 'narrow end'],
  );
  const flipped = generate([{ ...cone, startFrom: { id: 'c', end: 1 } }]).parts[0];
  assert.equal(flipped.lines[0].text, 'Start at the narrow end.');
  assert.equal(flipped.startKey, 'c:1');
  assert.equal(flipped.startId, 'c');
  const [ball] = generate([body]).parts;
  assert.equal(ball.startNote, null);
  assert.equal(ball.lines[0].label, 'Rnd 1');
});

test('a lone part anywhere is a plain piece: a tube off the middle, a ball beside it', () => {
  const tube = { id: 't', name: 'Tube', kind: 'tube', x: 9, y: 0, z: 0, r: 3 };
  tube.end = { dx: 0, dy: 10, dz: 0, r: 3 };
  const alone = generate([tube]).parts;
  assert.equal(alone.length, 1);
  assert.equal(alone[0].kind, 'piece');
  assert.deepEqual(alone[0].warnings, []);
  assert.ok(
    alone[0].lines.some((l) => /sc in each st around \(18\)/.test(l.text)),
    'plain rounds',
  );

  // A ball off the middle touching only another part off the middle: the first is the piece.
  const { parts } = generate([
    { id: 'big', name: 'Big', x: 10, y: 0, z: 0, r: 5 },
    { id: 'small', name: 'Small', x: 15, y: 0, z: 0, r: 2 },
  ]);
  assert.deepEqual(
    parts.map((p) => [p.id, p.kind, p.warnings.length]),
    [
      ['big', 'piece', 0],
      ['small', 'appendage', 0],
    ],
  );
});

test('pattern text renders', () => {
  const res = generate([{ id: 'a', name: 'Ball', x: 0, y: 0, z: 0, r: 5 }]);
  const txt = patternText(res);
  assert.match(txt, /Rnd 1: 6 sc in magic ring \(6\)/);
  assert.match(txt, /Rnd 2: inc in each st around \(12\)/);
});

test('every stitch of the previous round is worked into exactly once', () => {
  const { parts } = generate([{ id: 'a', x: 0, y: 0, z: 0, r: 6 }]);
  const rounds = parts[0].rounds;
  for (let k = 1; k < rounds.length; k++) {
    const used = new Map();
    for (const st of rounds[k].stitches) {
      // the two halves of one inc share their parent → count per token, not per stitch
      for (const p of st.parents) used.set(p, (used.get(p) || new Set()).add(st.token));
    }
    assert.equal(used.size, rounds[k - 1].count, `round ${k + 1} covers all parents`);
    for (const [p, toks] of used)
      assert.equal(toks.size, 1, `round ${k + 1}: parent ${p} used once`);
  }
});

const body = () => [{ id: 'body', name: 'Body', x: 0, y: 0, z: 0, r: 6 }];
function editAt(part, roundIdx, type) {
  const s = stitchPoints(part).find((p) => p.round === roundIdx && p.base === 'sc');
  return { ...anchorFor(part, s), type };
}

test('a bobble edit replaces one sc and changes the written round', () => {
  const first = generate(body());
  const edit = editAt(first.parts[0], 9, 'bobble');
  const res = generate(body(), null, [edit]);
  assert.deepEqual(
    res.edits.map((e) => e.applied),
    [true],
  );
  const rd = res.parts[0].rounds[8];
  assert.equal(rd.stitches.filter((s) => s.type === 'bobble').length, 1);
  assert.equal(rd.count, first.parts[0].rounds[8].count, 'stitch count unchanged');
  const line = res.parts[0].lines.find((l) => l.kind === 'round' && l.from === 9);
  assert.match(line.text, /bobble/);
  assert.ok(res.usedTypes.includes('bobble'));
  assert.match(patternText(res), /bobble = 5-dc bobble/);
  assert.ok(
    res.parts[0].lines.some((l) => /push each one through/.test(l.text)),
    'bobble note',
  );
});

test('edits follow their ball when it is resized', () => {
  const first = generate(body());
  const edit = editAt(first.parts[0], 9, 'bobble');
  const bigger = [{ id: 'body', name: 'Body', x: 0, y: 0, z: 0, r: 8 }];
  const res = generate(bigger, null, [edit]);
  assert.equal(res.edits[0].applied, true);
});

test('an edit landing on an increase moves to the nearest sc', () => {
  const first = generate(body());
  const s = stitchPoints(first.parts[0]).find((p) => p.base === 'inc' && p.round > 3);
  const edit = { ...anchorFor(first.parts[0], s), type: 'bobble' };
  const res = generate(body(), null, [edit]);
  assert.equal(res.edits[0].applied, true);
  assert.ok(Math.abs(res.edits[0].round - s.round) <= 1);
});

test('an edit with no sc in reach is refused with a reason', () => {
  const first = generate(body());
  const s = stitchPoints(first.parts[0]).find((p) => p.base === 'inc');
  const edit = { ...anchorFor(first.parts[0], s), type: 'bobble' };
  const res = generate(body(), { editReach: 0.05 }, [edit]);
  assert.equal(res.edits[0].applied, false);
  assert.match(res.edits[0].reason, /inc/);
});

test('edits on a deleted shape are reported', () => {
  const res = generate(body(), null, [
    { ballId: 'gone', dir: { x: 1, y: 0, z: 0 }, type: 'bobble' },
  ]);
  assert.equal(res.edits[0].applied, false);
});

test('roundCountForRadius gives the widest round of a single ball', () => {
  const [part] = generate([{ id: 'b', name: 'B', x: 0, y: 0, z: 0, r: 6 }], {}, []).parts;
  assert.equal(roundCountForRadius(6), Math.max(...counts(part)));
  assert.ok(roundCountForRadius(3) < roundCountForRadius(6));
});

test('one rule: a head that is not connected is sewn on, even on the centre line', () => {
  const { parts } = generate([
    { id: 'body', name: 'Body', x: 0, y: 0, z: 0, r: 7 },
    { id: 'head', name: 'Head', x: 0, y: 10, z: 0, r: 5.5 },
  ]);
  assert.deepEqual(
    parts.map((p) => [p.id, p.kind]),
    [
      ['body', 'piece'],
      ['head', 'appendage'],
    ],
  );
  assert.match(parts[1].attachment.text, /^Sew to Body (at|between) Rnd \d+/);
});

test('connected parts are always one piece: apart, the only warning says so; a fork', () => {
  // Before connected parts were always one piece, they fell apart into pieces sewn on, with
  // "Move Head so it touches Body.".
  const apart = generate([
    { id: 'body', name: 'Body', x: 0, y: 0, z: 0, r: 6 },
    { id: 'head', name: 'Head', x: 0, y: 20, z: 0, r: 5, connectedTo: 'body' },
  ]).parts;
  assert.deepEqual(
    apart.map((p) => [p.balls.map((b) => b.id), p.warnings]),
    [
      [
        ['body', 'head'],
        ["Head doesn't touch Body. Move them together; the pattern treats them as joined."],
      ],
    ],
  );
  const fork = generate([
    { id: 'body', name: 'Body', x: 0, y: 0, z: 0, r: 6 },
    { id: 'leg', name: 'Leg', x: 4, y: -6, z: 0, r: 2, connectedTo: 'body' },
    { id: 'arm', name: 'Arm', x: -4, y: -6, z: 0, r: 2, connectedTo: 'body' },
  ]).parts;
  assert.deepEqual(
    fork.map((p) => [p.balls.map((b) => b.id), p.warnings]),
    [[['body', 'leg', 'arm'], []]],
  );
});

test('connected parts stay where they are: nothing is drawn onto the centre line', () => {
  // Earlier, a head 0.5 off the centre line was crocheted on it.
  const [piece] = generate([
    { id: 'body', name: 'Body', x: 0, y: 0, z: 0, r: 6 },
    { id: 'head', name: 'Head', x: 0.5, y: 9, z: 0, r: 4, connectedTo: 'body' },
  ]).parts;
  assert.deepEqual(
    piece.balls.map((b) => b.x),
    [0, 0.5],
  );
  const top = stitchPoints(piece).filter((p) => p.y > 9);
  const middle = top.reduce((s, p) => s + p.x, 0) / top.length;
  assert.ok(Math.abs(middle - 0.5) < 0.2, `head stitches around x ${middle}`);
});

// ---------- what a part goes onto: the order ----------

const head = { id: 'head', name: 'Head', x: 0, y: 0, z: 0, r: 6 };
const hosts = (parts) => Object.fromEntries(parts.map((p) => [p.id, p.host ?? null]));

test('each part goes onto the touching part above it, a chain spot → muzzle → head', () => {
  const parts = generate([
    head,
    { id: 'muzzle', name: 'Muzzle', x: 0, y: 0, z: 6, r: 2.5 },
    { id: 'spot', name: 'Spot', x: 0, y: 0, z: 8.5, r: 1.5 },
  ]).parts;
  assert.deepEqual(hosts(parts), { head: null, muzzle: 'head', spot: 'muzzle' });
  for (const p of parts) assert.deepEqual(p.warnings, [], p.name);
});

test('the order decides, not the size: listed first, the arm is the base', () => {
  const arm = { id: 'arm', name: 'Arm', x: 7, y: 0, z: 0, r: 3 };
  const parts = generate([arm, head]).parts;
  assert.deepEqual(
    parts.map((p) => p.id),
    ['arm', 'head'],
  );
  assert.deepEqual(hosts(parts), { arm: null, head: 'arm' });
  assert.equal(parts[0].kind, 'piece');
});

test('of the parts above, the one it overlaps most: a hand on the arm, not the body', () => {
  const parts = generate([
    head,
    { id: 'arm', name: 'Arm', x: 7, y: 0, z: 0, r: 3 },
    { id: 'hand', name: 'Hand', x: 9.5, y: 0, z: 0, r: 2 },
  ]).parts;
  assert.equal(hosts(parts).hand, 'arm');
  assert.match(parts[2].attachment.text, /Arm/);
});

test('a piece of several parts is sewn onto the touching part above it', () => {
  const parts = generate([
    head,
    { id: 'leg', name: 'Leg', x: 0, y: -7, z: 0, r: 2 },
    { id: 'foot', name: 'Foot', x: 0, y: -9.5, z: 0, r: 2.5, connectedTo: 'leg' },
  ]).parts;
  const leg = parts.find((p) => p.balls.length === 2);
  assert.equal(leg.host, 'head');
  assert.deepEqual(leg.warnings, []);
});

// ---------- shapes with two ends ----------

const tubeShape = (id, x, y, r, end, over = {}) => ({ id, name: id, x, y, z: 0, r, end, ...over });

test('a tube is a round start, plain rounds to its length, and a closed end', () => {
  const [tube] = generate([tubeShape('tube', 0, 0, 3, { dx: 0, dy: 10, dz: 0, r: 3 })]).parts;
  const c = counts(tube);
  assert.deepEqual(c.slice(0, 3), [6, 12, 18]);
  assert.ok(c.filter((n) => n === 18).length >= 10, c.join(' '));
  assert.deepEqual(c.slice(-2), [12, 6]);
});

test('a cone on the middle starts at its lower end and narrows to the tip', () => {
  const [cone] = generate([tubeShape('cone', 0, 0, 4, { dx: 0, dy: 10, dz: 0, r: 1 })]).parts;
  const c = counts(cone);
  const widest = c.indexOf(Math.max(...c));
  assert.equal(Math.max(...c), 24);
  assert.ok(widest < c.length / 3, c.join(' '));
  for (let i = widest + 1; i < c.length; i++) assert.ok(c[i] <= c[i - 1], c.join(' '));
});

test('a sewn-on cone starts at the end away from the toy', () => {
  const parts = generate([
    { id: 'head', name: 'Head', x: 0, y: 0, z: 0, r: 6 },
    tubeShape('horn', 0, 5, 2, { dx: 0, dy: 5, dz: 0, r: 1 }),
  ]).parts;
  const horn = parts.find((p) => p.id === 'horn');
  assert.equal(horn.finish, 'open');
  assert.deepEqual(counts(horn), [6, 6, 6, 9, 12, 12]); // 12 would be too close, 6 too far apart
  assert.match(horn.attachment.text, /^Sew to Head /);
  assert.ok(horn.attachment.fromRound >= 15, horn.attachment.text); // near the top of the head
});

test('a tilted tube sewn on is crocheted along its own axis', () => {
  const parts = generate([
    { id: 'body', name: 'Body', x: 0, y: 0, z: 0, r: 7 },
    tubeShape('leg', 4, -4, 2, { dx: 3, dy: -8, dz: 0, r: 2 }),
  ]).parts;
  const leg = parts.find((p) => p.id === 'leg');
  assert.deepEqual(counts(leg).slice(0, 3), [6, 12, 12]);
  assert.equal(leg.finish, 'open');
  assert.match(leg.attachment.text, /right side\. Open edge: 12 sts\.$/);
  for (const p of stitchPoints(leg)) {
    const t = ((p.x - 4) * 3 + (p.y + 4) * -8) / 73; // position along the leg, 0 at the body end
    assert.ok(t > -0.1 && t < 1.4, `stitch off the leg: ${JSON.stringify(p)}`);
  }
});

test('connected parts in one tilted line are one piece along that line', () => {
  const balls = [
    tubeShape('trunk', 5, 0, 3, { dx: 6, dy: 6, dz: 0, r: 3 }),
    tubeShape('tip', 11, 6, 2.5, { dx: 4, dy: 4, dz: 0, r: 1.5 }, { connectedTo: 'trunk' }),
  ];
  const { parts } = generate(balls);
  assert.equal(parts.length, 1);
  assert.equal(parts[0].id, 'trunk+tip');
  assert.deepEqual(parts[0].warnings, []);
  const c = counts(parts[0]);
  assert.deepEqual(c.slice(0, 4), [6, 12, 18, 18]);
  // Every stitch lies on the surface of one of the two parts.
  for (const p of stitchPoints(parts[0])) {
    const along = (b) => {
      const l2 = b.end.dx ** 2 + b.end.dy ** 2;
      const f = Math.min(1, Math.max(0, ((p.x - b.x) * b.end.dx + (p.y - b.y) * b.end.dy) / l2));
      const d = Math.hypot(p.x - b.x - f * b.end.dx, p.y - b.y - f * b.end.dy, p.z);
      return Math.abs(d - (b.r + f * (b.end.r - b.r)));
    };
    assert.ok(Math.min(...balls.map(along)) < 0.6, JSON.stringify(p));
  }
});

test('a stitch edit on a tube stays on the tube', () => {
  const tube = tubeShape('tube', 0, 0, 3, { dx: 0, dy: 10, dz: 0, r: 3 });
  const res = generate([tube], {}, [{ ballId: 'tube', dir: { x: 1, y: 0, z: 0 }, type: 'bobble' }]);
  assert.equal(res.edits[0].applied, true);
  const st = stitchPoints(res.parts[0]).find(
    (p) => p.round === res.edits[0].round && p.index === res.edits[0].index,
  );
  assert.ok(Math.abs(st.y - 5) < 1 && st.x > 2.5, JSON.stringify(st));
  const anchor = anchorFor(res.parts[0], st);
  assert.equal(anchor.ballId, 'tube');
  assert.ok(anchor.dir.x > 0.9, JSON.stringify(anchor.dir));
});

test('radiusForRoundCount gives a ball whose widest round has that many stitches', () => {
  for (const stitchWidth of [1, 1.2]) {
    for (let n = 6; n <= 120; n += 6) {
      const r = radiusForRoundCount(n, { stitchWidth });
      assert.equal(roundCountForRadius(r, { stitchWidth }), n, `${n} sts, width ${stitchWidth}`);
    }
  }
});

test('no stuffing lines unless the user marks a round', () => {
  const { parts } = generate([
    { id: 'b', name: 'Body', x: 0, y: 0, z: 0, r: 6 },
    { id: 'h', name: 'Head', x: 0, y: 9, z: 0, r: 4, connectedTo: 'b' },
    { id: 'a', name: 'Arm', x: 7, y: 0, z: 0, r: 2 },
  ]);
  for (const part of parts) {
    assert.equal(part.stuff, null);
    for (const l of part.lines) assert.doesNotMatch(l.text, /\bstuff/i, l.text);
  }
  assert.equal(parts[1].lines.at(-1).text, 'Fasten off, leaving a long tail for sewing.');
});

test('stuffing marks: a note after the marked round, in words for how firmly', () => {
  const ball = (stuff) => generate([{ id: 'b', name: 'Body', x: 0, y: 0, z: 0, r: 6, stuff }]);
  const [plain] = ball(undefined).parts;
  const run = plain.lines.find((l) => l.kind === 'round' && l.to > l.from);
  const n = plain.rounds.length;
  const [part] = ball({ at: [run.from, n + 5], firm: 0.5 }).parts;
  assert.deepEqual(part.stuff, { at: [run.from, n + 5], firm: 0.5 });
  const notes = part.lines.flatMap((l, i) => (l.stuff ? [i] : []));
  assert.equal(notes.length, 2);
  const [first, second] = notes.map((i) => part.lines[i - 1]);
  assert.equal(first.to, run.from, 'a run of rounds is split after the mark');
  assert.equal(part.lines[notes[0] + 1].from, run.from + 1);
  assert.equal(second.to, n, 'a mark past the last round goes after it');
  assert.equal(part.lines[notes[0]].text, 'Stuff firmly.');
  assert.equal(stuffWord(0), 'lightly');
  assert.equal(stuffWord(0.33), 'lightly');
  assert.equal(stuffWord(1 / 3), 'firmly');
  assert.equal(stuffWord(0.66), 'firmly');
  assert.equal(stuffWord(2 / 3), 'very firmly');
  assert.equal(stuffWord(1), 'very firmly');
  const [light] = ball({ at: [n], firm: 0 }).parts;
  assert.equal(light.lines.find((l) => l.stuff).text, 'Stuff lightly.');
});

test('automatic stuffing: closing rounds over the stuffing, an open edge after its last round', () => {
  const ball = (r) => generate([{ id: 'b', name: 'Body', x: 0, y: 0, z: 0, r, stuff: 'auto' }]);
  const [part] = ball(6).parts;
  assert.equal(part.stuffAuto, true);
  const [round] = part.stuff.at;
  const counts = part.rounds.map((rd) => rd.count);
  assert.ok(counts[round - 1] >= 18, `stuffed after a round of ${counts[round - 1]}`);
  assert.ok(
    counts.slice(round).every((c) => c < 18),
    'only the closing rounds come after it',
  );
  assert.equal(part.stuff.firm, 0.5);
  assert.equal(part.lines[part.lines.findIndex((l) => l.stuff) - 1].to, round);
  assert.notEqual(ball(9).parts[0].stuff.at[0], round, 'a bigger ball: the mark moves with it');
  const [tiny] = ball(1.5).parts;
  const widest = Math.max(...tiny.rounds.map((rd) => rd.count));
  assert.equal(tiny.rounds[tiny.stuff.at[0] - 1].count, widest, 'a small piece: its widest round');
  const [, arm] = generate([
    { id: 'b', name: 'Body', x: 0, y: 0, z: 0, r: 6 },
    { id: 'a', name: 'Arm', x: 7, y: 0, z: 0, r: 2, stuff: 'auto' },
  ]).parts;
  assert.equal(arm.closed, false);
  assert.deepEqual(arm.stuff.at, [arm.rounds.at(-1).index], 'an open edge: after the last round');
  const [none] = generate([
    { id: 'b', name: 'Body', x: 0, y: 0, z: 0, r: 6, stuff: { at: [], firm: 0.5 } },
  ]).parts;
  assert.equal(none.stuffAuto, false);
  assert.ok(!none.lines.some((l) => l.stuff), 'not stuffed: no note');
});

test("a group's stuffing marks are on its first part", () => {
  const body = { id: 'b', name: 'Body', x: 0, y: 0, z: 0, r: 6, stuff: { at: [4], firm: 1 } };
  const head = { id: 'h', name: 'Head', x: 0, y: 9, z: 0, r: 4, connectedTo: 'b' };
  const [piece] = generate([head, body]).parts;
  assert.deepEqual(piece.stuff, { at: [4], firm: 1 });
  const i = piece.lines.findIndex((l) => l.stuff);
  assert.equal(piece.lines[i].text, 'Stuff very firmly.');
  assert.equal(piece.lines[i - 1].to, 4);
});
