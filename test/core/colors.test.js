import test from 'node:test';
import assert from 'node:assert/strict';
import { stitchPoints } from '../../src/core/geometry.js';
import { generate, patternText } from '../../src/core/pattern.js';
import { createProject, toPatternInput } from '../../src/core/project.js';

const NOW = '2026-10-28T12:00:00.000Z';
const PINK = { id: 'pink', name: 'Baby pink', color: '#f4b6c2' };
const CREAM = { id: 'cream', name: 'Cream', color: '#f3ead3' };
const ball = (id, x, y, r, extra = {}) => ({ id, name: id, kind: 'ball', x, y, z: 0, r, ...extra });

function run(shapes, { yarns = [PINK, CREAM], colorEdits = [] } = {}) {
  const project = createProject({ shapes, yarns, colorEdits, now: NOW });
  const { balls, options, edits, colors } = toPatternInput(project);
  return generate(balls, options, edits, colors);
}
const partOf = (result, id) => result.parts.find((p) => p.id === id);
const yarnsOf = (part) => part.rounds.map((rd) => [...new Set(rd.stitches.map((s) => s.yarn))]);
const texts = (part) =>
  part.lines.map((l) => (l.kind === 'round' ? `${l.label}: ${l.text}` : l.text));

test('without colours stitches have no yarn and the pattern is unchanged', () => {
  const shapes = [ball('body', 0, 0, 6)];
  const project = createProject({ shapes, now: NOW });
  const { balls, options, edits } = toPatternInput(project);
  const plain = generate(balls, options, edits);
  assert.deepEqual(plain.yarns, []);
  assert.ok(stitchPoints(plain.parts[0]).every((p) => p.yarn === null));
  const colored = run(shapes, { yarns: [PINK] });
  assert.deepEqual(texts(colored.parts[0]), texts(plain.parts[0]));
});

test('one yarn: every stitch in the main yarn, no colour notes', () => {
  const result = run([ball('body', 0, 0, 6), ball('arm', 7, 0, 2)]);
  for (const p of result.parts)
    assert.ok(yarnsOf(p).every((y) => y.length === 1 && y[0] === 'pink'));
  assert.deepEqual(result.yarns, [{ id: 'pink', letter: 'A', name: 'Baby pink' }]);
  assert.ok(!patternText(result).includes('Change to'));
  assert.ok(!patternText(result).includes('Start with'));
  assert.ok(patternText(result).startsWith('Materials: A Baby pink'));
});

test('a cream head on a pink body changes colour at the neck', () => {
  const result = run([
    ball('body', 0, 0, 6),
    ball('head', 0, 9, 5, { yarn: 'cream', join: 'piece', with: 'body' }),
  ]);
  const piece = partOf(result, 'body+head');
  const per = yarnsOf(piece).map((y) => y.join());
  const first = per.indexOf('cream');
  assert.ok(first > 0 && per.slice(0, first).every((y) => y === 'pink'));
  assert.ok(per.slice(first).every((y) => y === 'cream'));
  const lines = texts(piece);
  assert.deepEqual(lines.slice(0, 2), [
    'Start at the bottom of body.',
    'Start with A (Baby pink).',
  ]);
  assert.equal(lines.filter((l) => l.includes('Change to B.')).length, 1);
  assert.match(
    lines.find((l) => l.includes('Change to B.')),
    new RegExp(`^Rnd ${first + 1}: `),
  );
  assert.ok(patternText(result).startsWith('Materials: A Baby pink · B Cream'));
});

test('stripes every 2 rounds alternate the two yarns', () => {
  const result = run([ball('arm', 7, 0, 3, { stripes: { yarn: 'cream', every: 2 } })]);
  const per = yarnsOf(result.parts[0]).map((y) => y.join());
  per.forEach((y, k) =>
    assert.equal(y, Math.floor(k / 2) % 2 ? 'cream' : 'pink', `round ${k + 1}`),
  );
  const changes = texts(result.parts[0]).filter((l) => /Change to [AB]\./.test(l));
  assert.equal(changes.length, per.length > 2 ? Math.ceil(per.length / 2) - 1 : 0);
});

test('a painted stitch is written as colour changes within its round', () => {
  const result = run([ball('body', 0, 0, 6)], {
    colorEdits: [{ shapeId: 'body', dir: [0, 0, 1], yarn: 'cream', whole: false }],
  });
  const report = result.colorEdits[0];
  assert.equal(report.applied, true);
  const part = result.parts[0];
  const rd = part.rounds[report.round - 1];
  assert.equal(rd.stitches.filter((s) => s.yarn === 'cream').length, 1);
  const line = part.lines.find((l) => l.kind === 'round' && l.from === report.round);
  assert.match(line.text, /change to B, sc/);
  assert.match(line.text, /change to A/);
  assert.equal(line.from, line.to, 'a coloured round is never merged with others');
});

test('a painted round changes the whole round and back', () => {
  const result = run([ball('body', 0, 0, 6)], {
    colorEdits: [{ shapeId: 'body', dir: [0, 0, 1], yarn: 'cream', whole: true }],
  });
  const { round } = result.colorEdits[0];
  const part = result.parts[0];
  assert.ok(part.rounds[round - 1].stitches.every((s) => s.yarn === 'cream'));
  const lines = part.lines.filter((l) => l.kind === 'round');
  assert.match(lines.find((l) => l.from === round).text, /^Change to B\. /);
  assert.match(lines.find((l) => l.from === round + 1).text, /^Change to A\. /);
});

test('colour edits of deleted parts or yarns are reported, not applied', () => {
  const result = run([ball('body', 0, 0, 6)], {
    colorEdits: [{ shapeId: 'gone', dir: [0, 0, 1], yarn: 'cream', whole: false }],
  });
  assert.deepEqual(result.colorEdits, [
    { edit: 0, applied: false, reason: 'its part was deleted' },
  ]);
  assert.equal(result.yarns.length, 1);
});

test('the part yarn of an unknown yarn id falls back to the main yarn', () => {
  const shapes = [ball('body', 0, 0, 6)];
  const project = createProject({ shapes, yarns: [PINK], now: NOW });
  const { balls, options, edits, colors } = toPatternInput(project);
  balls[0].yarn = 'nope';
  const result = generate(balls, options, edits, colors);
  assert.ok(yarnsOf(result.parts[0]).every((y) => y[0] === 'pink'));
});
