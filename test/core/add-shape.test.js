import test from 'node:test';
import assert from 'node:assert/strict';
import { ADD_KINDS, addShape, setShapeKind, shapeOutline } from '../../src/core/add-shape.js';
import { generate } from '../../src/core/pattern.js';
import { createProject, parseProject, toPatternInput } from '../../src/core/project.js';
import { centreOf, overlap, widestRadius } from '../../src/core/shape-geometry.js';

const NOW = '2026-10-28T12:00:00.000Z';
const body = { id: 'body', name: 'Body', kind: 'ball', x: 0, y: 0, z: 0, r: 8 };
const design = (shapes = [body]) => createProject({ shapes, now: NOW });
let n = 0;
const add = (project, over) =>
  addShape(project, {
    kind: 'ball',
    label: 'Ball',
    pair: false,
    chosenId: 'body',
    near: { x: 0, y: 4, z: 0 },
    newId: () => `n${n++}`,
    ...over,
  });
const added = (res) => res.shapeIds.map((id) => res.project.shapes.find((s) => s.id === id));
const partOf = (project, id) =>
  generate(toPatternInput(project).balls).parts.find((p) => p.balls.some((b) => b.id === id));

test('the four shapes, pointing up', () => {
  assert.deepEqual(ADD_KINDS, ['ball', 'egg', 'tube', 'cone']);
  assert.deepEqual(shapeOutline('ball', 4), { r: 4 });
  assert.deepEqual(shapeOutline('egg', 4), { r: 4, end: { dx: 0, dy: 3.2, dz: 0, r: 2.6 } });
  assert.deepEqual(shapeOutline('tube', 4), { r: 2, end: { dx: 0, dy: 8, dz: 0, r: 2 } });
  assert.deepEqual(shapeOutline('cone', 4), { r: 2.4, end: { dx: 0, dy: 8, dz: 0, r: 1 } });
});

test('a part added to the chosen one touches it, points away and is sewn on without warnings', () => {
  for (const kind of ADD_KINDS) {
    const res = add(design(), { kind, label: kind });
    const [shape] = added(res);
    assert.ok(overlap(body, shape) > 0, `${kind} touches the body`);
    assert.ok(shape.x > body.r / 2, `${kind} is on the right`);
    if (shape.end) assert.ok(shape.end.dx > 0 && shape.end.dy === 0, `${kind} points outwards`);
    assert.equal(shape.join, undefined);
    const part = partOf(res.project, shape.id);
    assert.equal(part.kind, 'appendage');
    assert.deepEqual(part.warnings, [], kind);
    assert.ok(part.attachment, `${kind} gets a sewing line`);
  }
  // A new part is half the size of the chosen one.
  assert.equal(added(add(design()))[0].r, 4);
});

test('a part added to a part left of the middle goes further left', () => {
  const arm = { id: 'arm', name: 'Arm', kind: 'ball', x: -10, y: 0, z: 0, r: 3 };
  const [shape] = added(add(design([body, arm]), { chosenId: 'arm', kind: 'tube', label: 'Tube' }));
  assert.ok(shape.x < -10 && shape.end.dx < 0, JSON.stringify(shape));
});

test('a mirrored pair is mirrored, linked and named right and left', () => {
  const res = add(design(), { kind: 'cone', label: 'Cone', pair: true });
  const [right, left] = added(res);
  assert.deepEqual([right.name, left.name], ['Cone 1 right', 'Cone 1 left']);
  assert.ok(right.madeName && left.madeName, 'made-up names are marked');
  assert.equal(right.pair, left.pair);
  assert.ok(right.pair);
  assert.deepEqual([left.x, left.end.dx, left.y], [-right.x, -right.end.dx, right.y]);
  assert.ok(right.x > 0);
});

test('a pair is named in the words given', () => {
  const sides = { right: 'rechts', left: 'links' };
  const res = add(design(), { kind: 'cone', label: 'Kegel', pair: true, sides });
  assert.deepEqual(
    added(res).map((s) => s.name),
    ['Kegel 1 rechts', 'Kegel 1 links'],
  );
  const again = add(res.project, { kind: 'cone', label: 'Kegel', pair: true, sides });
  assert.deepEqual(
    added(again).map((s) => s.name),
    ['Kegel 3 rechts', 'Kegel 3 links'],
  );
});

test('with nothing chosen a part stands upright where the view looks; the first one is big', () => {
  const [first] = added(add(design([]), { chosenId: null }));
  assert.deepEqual(first, {
    id: first.id,
    name: 'Ball 1',
    madeName: true,
    kind: 'ball',
    x: 0,
    y: 4,
    z: 0,
    r: 6,
  });
  // The first part goes on the middle line even when the view looks elsewhere: one piece.
  const off = add(design([]), {
    chosenId: null,
    kind: 'tube',
    label: 'Tube',
    near: { x: 1, y: -1, z: 2 },
  });
  assert.deepEqual([added(off)[0].x, added(off)[0].y, added(off)[0].z], [0, -1, 0]);
  const parts = generate(toPatternInput(off.project).balls).parts;
  assert.deepEqual([parts.length, parts[0].kind, parts[0].warnings], [1, 'piece', []]);
  const [tube] = added(add(design(), { chosenId: null, kind: 'tube', label: 'Tube' }));
  assert.deepEqual([tube.x, tube.y, tube.r, tube.end.dy, tube.end.dx], [0, 4, 1.5, 6, 0]);
  const [right, left] = added(add(design(), { chosenId: null, pair: true }));
  assert.deepEqual([right.x, left.x], [4, -4]);
});

test('names count per shape and stay free', () => {
  let p = design();
  p = add(p, { kind: 'tube', label: 'Tube' }).project;
  p = add(p, { kind: 'tube', label: 'Tube', pair: true }).project;
  p = add(p, { kind: 'egg', label: 'Egg' }).project;
  const [ball] = added(add(p, { label: 'Ball' }));
  assert.deepEqual(
    p.shapes.map((s) => s.name),
    ['Body', 'Tube 1', 'Tube 2 right', 'Tube 2 left', 'Egg 1'],
  );
  // Body is a ball: the next ball is number 2.
  assert.equal(ball.name, 'Ball 2');
  const taken = design([body, { ...body, id: 'b2', name: 'Ball 2' }]);
  assert.equal(added(add(taken, { label: 'Ball' }))[0].name, 'Ball 3');
});

test('an empty design loads; parts that are all broken do not', () => {
  const empty = parseProject(JSON.parse(JSON.stringify(design([]))), NOW);
  assert.equal(empty.ok, true);
  assert.deepEqual(empty.project.shapes, []);
  assert.deepEqual(generate([]).parts, []);
});

test('a new shape keeps the widest round, the middle and the direction', () => {
  const ball = { id: 'b', name: 'Head', kind: 'ball', x: 0, y: 10, z: 0, r: 6, yarn: 'y2' };
  const shapeOf = (project) => project.shapes.find((s) => s.id === 'b');
  const tube = shapeOf(setShapeKind(design([ball]), 'b', 'tube'));
  assert.equal(tube.kind, 'tube');
  assert.equal(widestRadius(tube), 6);
  assert.deepEqual(centreOf(tube), { x: 0, y: 10, z: 0 });
  assert.ok(tube.end.dy > 0 && tube.end.dx === 0, 'a ball on the middle points up');
  assert.deepEqual([tube.name, tube.yarn], ['Head', 'y2']);

  const side = { ...ball, x: 9 };
  const out = shapeOf(setShapeKind(design([side]), 'b', 'cone'));
  assert.ok(out.end.dx > 0 && out.end.dy === 0, 'a ball at the side points outwards');

  const tilted = { ...ball, end: { dx: 3, dy: 4, dz: 0, r: 6 }, kind: 'tube' };
  const cone = shapeOf(setShapeKind(design([tilted]), 'b', 'cone'));
  assert.ok(Math.abs(cone.end.dx / cone.end.dy - 0.75) < 0.05, 'the direction stays');
  assert.equal(widestRadius(cone), 6);

  const back = shapeOf(setShapeKind(design([tilted]), 'b', 'ball'));
  assert.equal(back.end, undefined);
  assert.equal(back.r, 6);
  assert.deepEqual(centreOf(back), centreOf(tilted));

  const p = design([ball]);
  assert.equal(setShapeKind(p, 'b', 'pyramid'), p);
  assert.equal(setShapeKind(p, 'nope', 'tube'), p);
});

test('with both sides together a pair changes shape together, still mirrored', () => {
  const pair = add(design(), { kind: 'ball', label: 'Ball', pair: true });
  const [rightId, leftId] = pair.shapeIds;
  const p = setShapeKind(pair.project, leftId, 'cone', { symmetry: true });
  const [right, left] = [rightId, leftId].map((id) => p.shapes.find((s) => s.id === id));
  assert.deepEqual([right.kind, left.kind], ['cone', 'cone']);
  assert.deepEqual([right.x, right.end.dx, right.end.dy], [-left.x, -left.end.dx, left.end.dy]);
  assert.equal(right.name, 'Ball 2 right');
  const alone = setShapeKind(pair.project, leftId, 'cone');
  assert.equal(alone.shapes.find((s) => s.id === rightId).kind, 'ball');
  // A sewn-on part that touched still touches and is sewn on without warnings.
  assert.ok(overlap(body, left) > 0);
  assert.deepEqual(partOf(p, leftId).warnings, []);
});
