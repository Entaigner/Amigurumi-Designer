import test from 'node:test';
import assert from 'node:assert/strict';
import { insertSaved, savedItem } from '../../src/core/my-shapes.js';
import { createProject, parseProject, toPatternInput } from '../../src/core/project.js';
import { generate } from '../../src/core/pattern.js';

const NOW = '2026-11-11T12:00:00.000Z';
const ball = (id, over = {}) => ({ id, name: id, kind: 'ball', x: 0, y: 0, z: 0, r: 6, ...over });
const yarns = [
  { id: 'a', name: 'Cream', color: '#f5efe0' },
  { id: 'b', name: 'Brown', color: '#8b5a2b' },
  { id: 'c', name: 'Pink', color: '#f4b6c2' },
];
/** Body; a head crocheted in one piece with a snout; a left/right pair of ears on the head. */
const toy = () =>
  createProject({
    shapes: [
      ball('body'),
      ball('head', { y: 9, r: 5, yarn: 'b', join: 'stuffed', stuff: { at: [4], firm: 0.5 } }),
      ball('snout', { y: 9, z: 4, r: 2, join: 'piece', with: 'head', yarn: 'c' }),
      ball('earR', { x: 4, y: 13, r: 1.5, pair: 'p1' }),
      ball('earL', { x: -4, y: 13, r: 1.5, pair: 'p1' }),
    ],
    edits: [{ shapeId: 'snout', dir: [0, 0, 1], type: 'bobble' }],
    colorEdits: [{ shapeId: 'head', dir: [0, 1, 0], yarn: 'a', whole: true }],
    yarns,
    now: NOW,
  });
let n = 0;
const newId = () => `n${++n}`;

test('a saved group holds its parts, edits, colours, stuffing and only the yarns it uses', () => {
  const saved = savedItem(toy(), 'snout', { name: 'Bear head', now: NOW });
  assert.equal(saved.meta.title, 'Bear head');
  assert.deepEqual(
    saved.shapes.map((s) => s.id),
    ['head', 'snout'],
  );
  assert.equal(saved.shapes[1].with, 'head');
  assert.deepEqual(saved.shapes[0].stuff, { at: [4], firm: 0.5 });
  assert.equal(saved.edits.length, 1);
  assert.equal(saved.colorEdits.length, 1);
  assert.deepEqual(saved.yarns.map((y) => y.id).sort(), ['a', 'b', 'c']);
  // It is a valid design of its own.
  const parsed = parseProject(JSON.parse(JSON.stringify(saved)), NOW);
  assert.ok(parsed.ok);
  assert.equal(parsed.project.shapes.length, 2);
});

test('a saved part drops a pair whose partner stays behind and names the main yarn', () => {
  const saved = savedItem(toy(), 'earR', { name: 'Ear', now: NOW });
  assert.equal(saved.shapes.length, 1);
  assert.equal(saved.shapes[0].pair, undefined);
  assert.equal(saved.shapes[0].yarn, 'a');
  assert.deepEqual(
    saved.yarns.map((y) => y.id),
    ['a'],
  );
});

test('an unknown id saves nothing', () => {
  assert.equal(savedItem(toy(), 'nope', { name: 'x', now: NOW }), null);
});

test('inserting gives new ids, keeps the group together and moves its middle to the place', () => {
  const saved = savedItem(toy(), 'head', { name: 'Bear head', now: NOW });
  const target = createProject({ shapes: [ball('b2')], yarns: [yarns[1]], now: NOW });
  const { project, ids } = insertSaved(target, saved, { newId, at: { x: 10, y: 0, z: 0 } });
  assert.equal(ids.length, 2);
  assert.equal(project.shapes.length, 3);
  const [head, snout] = project.shapes.slice(1);
  assert.notEqual(head.id, 'head');
  assert.equal(snout.with, head.id);
  assert.equal(snout.join, 'piece');
  // Brown matched by colour; cream and pink added.
  assert.equal(head.yarn, 'b');
  assert.equal(project.yarns.length, 3);
  assert.equal(project.edits[0].shapeId, snout.id);
  assert.equal(project.colorEdits[0].shapeId, head.id);
  assert.ok(project.yarns.some((y) => y.id === project.colorEdits[0].yarn));
  // Middle of head (x 0, r 5) and snout: x stays centred on 10.
  assert.equal(head.x, 10);
  // The design still makes a pattern with the group as one piece.
  const { balls, options, edits, colors, texts } = toPatternInput(project);
  const result = generate(balls, options, edits, colors, texts);
  assert.ok(result.parts.some((p) => p.balls.length === 2));
  assert.ok(parseProject(JSON.parse(JSON.stringify(project)), NOW).ok);
});

test('a saved pair stays a pair, with a new pair name, when inserted twice', () => {
  const both = createProject({ shapes: toy().shapes.slice(3), yarns: [yarns[0]], now: NOW });
  const saved = { ...both, shapes: both.shapes };
  const once = insertSaved(createProject({ now: NOW }), saved, { newId, at: { x: 0, y: 0, z: 0 } });
  const twice = insertSaved(once.project, saved, { newId, at: { x: 0, y: 5, z: 0 } });
  const pairs = twice.project.shapes.map((s) => s.pair);
  assert.equal(new Set(pairs).size, 2);
  assert.equal(pairs[0], pairs[1]);
});

test('when the design has no room for more yarns, the saved yarns become the main yarn', () => {
  const many = Array.from({ length: 26 }, (_, i) => ({
    id: `y${i}`,
    name: `Y${i}`,
    color: `#0000${String(i).padStart(2, '0')}`,
  }));
  const full = createProject({ yarns: many, now: NOW });
  const saved = savedItem(toy(), 'snout', { name: 'Head', now: NOW });
  const { project } = insertSaved(full, saved, { newId, at: { x: 0, y: 0, z: 0 } });
  assert.equal(project.yarns.length, 26);
  assert.ok(project.shapes.every((s) => s.yarn === 'y0'));
});
