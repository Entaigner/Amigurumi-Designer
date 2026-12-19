import test from 'node:test';
import assert from 'node:assert/strict';
import { starterProject } from '../../src/core/starters.js';
import { toPatternInput } from '../../src/core/project.js';
import { generate } from '../../src/core/pattern.js';
import { stitchPoints } from '../../src/core/geometry.js';
import { dot, length, sub } from '../../src/core/vector.js';
import {
  SPEEDS,
  frameAt,
  isSewnOn,
  planMaking,
  positionOf,
  timeOf,
  timeOfRound,
  timesFor,
} from '../../src/core/making.js';

/** The teddy (some parts joined another way), its points and its making at `speed`. */
function teddy({ join = 'open', names = [], speed = 'normal', stuff = {} } = {}) {
  let n = 0;
  const p = starterProject('teddy', { newId: () => `id${n++}`, now: 'x' });
  p.shapes = p.shapes.map((s) => (names.includes(s.name) ? { ...s, join } : s));
  p.shapes = p.shapes.map((s) => (stuff[s.name] ? { ...s, stuff: stuff[s.name] } : s));
  const { balls, options, edits, colors } = toPatternInput(p);
  const result = generate(balls, options, edits, colors);
  const points = new Map(result.parts.map((x) => [x.id, stitchPoints(x)]));
  const stitches = [...points.values()].reduce((a, x) => a + x.length, 0);
  const making = planMaking(result.parts, points, timesFor(speed, stitches));
  return { result, points, making };
}
const centre = (pts) => {
  const s = pts.reduce((a, p) => ({ x: a.x + p.x, y: a.y + p.y, z: a.z + p.z }), {
    x: 0,
    y: 0,
    z: 0,
  });
  return { x: s.x / pts.length, y: s.y / pts.length, z: s.z / pts.length };
};

test('every stitch of every part is made once, in crochet order, part after part', () => {
  const { result, points, making } = teddy();
  for (const part of result.parts) {
    const rounds = making.steps.filter((s) => s.kind === 'round' && s.partId === part.id);
    assert.equal(rounds[0].from, 0, part.name);
    rounds.forEach((s, i) => i && assert.equal(s.from, rounds[i - 1].to, part.name));
    assert.equal(rounds.at(-1).to, points.get(part.id).length, part.name);
    for (const s of rounds)
      assert.ok(
        points
          .get(part.id)
          .slice(s.from, s.to)
          .every((p) => p.round === s.round),
      );
  }
  assert.deepEqual(
    making.parts.map((p) => p.partId),
    result.parts.map((p) => p.id),
  );
  making.steps.forEach((s, i) => i && assert.ok(s.start >= making.steps[i - 1].start));
});

test('notes come in pattern order, between the rounds they are written between', () => {
  const { result, making } = teddy();
  const body = result.parts[0];
  const own = making.steps.filter((s) => s.partId === body.id && s.kind !== 'sew');
  const lines = own.map((s) => s.line).filter((l, i, a) => l !== a[i - 1]);
  assert.deepEqual(
    lines,
    body.lines.map((_, i) => i),
  );
  const notes = own.filter((s) => s.kind === 'note').map((s) => s.text);
  assert.deepEqual(
    notes,
    body.lines.filter((l) => l.kind === 'note').map((l) => l.text),
  );
});

test('sewn-on parts are sewn on after all parts are made, and made beside their host', () => {
  const { result, points, making } = teddy();
  const sewn = result.parts.filter(isSewnOn);
  assert.equal(sewn.length, 6);
  const sews = making.steps.filter((s) => s.kind === 'sew');
  assert.deepEqual(
    sews.map((s) => s.partId),
    sewn.map((p) => p.id),
  );
  const lastMade = Math.max(...making.parts.map((p) => p.end));
  assert.ok(sews.every((s) => s.start >= lastMade));
  assert.equal(sews[0].text, sewn[0].attachment.text);
  for (const part of sewn) {
    const away = making.away.get(part.id);
    const out = sub(centre(points.get(part.id)), centre(points.get(part.attachment.hostId)));
    assert.ok(dot(away, out) > 0, part.name);
    assert.ok(length(away) > 2, part.name);
  }
});

test('frameAt: nothing at the start, stitch by stitch in a round, all in place at the end', () => {
  const { result, points, making } = teddy();
  const body = result.parts[0].id;
  const first = frameAt(making, 0);
  assert.ok([...first.counts.values()].every((n) => n === 0) || first.counts.get(body) === 1);

  const rd = making.steps.find((s) => s.kind === 'round' && s.round === 3 && s.partId === body);
  const mid = frameAt(making, rd.start + 2.5 * making.times.stitch);
  assert.equal(mid.counts.get(body), rd.from + 3);
  assert.deepEqual(mid.at, { partId: body, index: rd.from + 2 });
  assert.ok(result.parts.slice(1).every((p) => mid.counts.get(p.id) === 0));
  for (const [id, off] of mid.offsets) assert.deepEqual(off, making.away.get(id));

  const end = frameAt(making, making.length + 5);
  for (const p of result.parts) assert.equal(end.counts.get(p.id), points.get(p.id).length);
  for (const off of end.offsets.values()) assert.ok(length(off) < 1e-9);
  assert.equal(end.at, null);
});

test('stuffing: a part fills out at its first stuffing mark; parts without one stay unstuffed', () => {
  const notStuffed = { at: [], firm: 0.5 };
  const { result, making } = teddy({
    stuff: { Body: { at: [5, 9], firm: 0.5 }, 'Right arm': notStuffed },
  });
  const body = result.parts[0];
  const { stuff, end } = making.parts[0];
  const note = making.steps.find((s) => s.partId === body.id && s.start === stuff.start);
  assert.equal(note.kind, 'note');
  assert.equal(body.lines[note.line].stuff, true);
  assert.equal(body.lines[note.line - 1].to, 5);
  const fill = (t) => frameAt(making, t).fills.get(body.id);
  assert.equal(fill(stuff.start - 0.01), 0);
  assert.ok(fill(stuff.start + stuff.length / 2) > 0 && fill(stuff.start + stuff.length / 2) < 1);
  assert.equal(fill(stuff.start + stuff.length), 1);
  assert.equal(fill(end), 1);
  assert.equal(fill(making.length + 1), 1);
  const arm = making.parts.find((p) => p.name === 'Right arm');
  assert.equal(arm.stuff, null);
  for (const t of [arm.end, making.length + 1])
    assert.equal(frameAt(making, t).fills.get(arm.partId), 0, 'it keeps its crocheted shape');
});

test('settling on the table comes last, takes real time at every speed', () => {
  const { making } = teddy();
  const last = making.steps.at(-1);
  assert.equal(last.kind, 'settle');
  assert.equal(last.partId, null);
  assert.equal(last.start + last.length, making.length);
  assert.equal(teddy({ speed: 'fast' }).making.steps.at(-1).length, last.length);
  assert.equal(frameAt(making, last.start - 0.01).settle, null);
  assert.ok(Math.abs(frameAt(making, last.start + last.length / 4).settle - 0.25) < 1e-9);
  assert.equal(frameAt(making, making.length).settle, 1);
});

test('frameAt: a part moves to its place while it is sewn on', () => {
  const { making } = teddy();
  const sew = making.steps.find((s) => s.kind === 'sew');
  const away = length(making.away.get(sew.partId));
  const at = (f) => length(frameAt(making, sew.start + f * sew.length).offsets.get(sew.partId));
  assert.ok(Math.abs(at(0) - away) < 1e-9);
  assert.ok(at(0.5) < away && at(0.5) > 0);
  assert.ok(at(0.99) < at(0.5));
});

test('a change of speed keeps the place; Slow is one stitch at a time, Fast is quicker', () => {
  const normal = teddy().making;
  const slow = teddy({ speed: 'slow' }).making;
  const fast = teddy({ speed: 'fast' }).making;
  assert.deepEqual(SPEEDS, ['slow', 'normal', 'fast']);
  assert.ok(slow.length > normal.length && normal.length > fast.length);
  assert.ok(Math.abs(slow.times.stitch - 1 / 3) < 1e-9);
  const pos = positionOf(normal, normal.length * 0.4);
  const back = positionOf(slow, timeOf(slow, pos));
  assert.equal(back.step, pos.step);
  assert.ok(Math.abs(back.f - pos.f) < 1e-9);
  assert.deepEqual(positionOf(normal, normal.length + 1), { step: normal.steps.length - 1, f: 1 });
});

test('timeOfRound: the start of that round, null for a round that does not exist', () => {
  const { result, making } = teddy();
  const body = result.parts[0].id;
  const t = timeOfRound(making, body, 5);
  assert.equal(frameAt(making, t).at.index, making.steps[positionOf(making, t).step].from);
  assert.equal(making.steps[positionOf(making, t).step].round, 5);
  assert.equal(timeOfRound(making, body, 999), null);
});

test('an empty design makes nothing', () => {
  const making = planMaking([], new Map(), timesFor('normal', 0));
  assert.equal(making.length, 0);
  assert.deepEqual(frameAt(making, 3), {
    step: -1,
    counts: new Map(),
    offsets: new Map(),
    at: null,
    fills: new Map(),
    settle: null,
  });
  assert.deepEqual(positionOf(making, 1), { step: 0, f: 0 });
  assert.equal(timeOf(making, { step: 0, f: 0 }), 0);
});
