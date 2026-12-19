import test from 'node:test';
import assert from 'node:assert/strict';
import {
  copyItem,
  deleteItem,
  groupShapes,
  itemIds,
  setCorners,
  setStuffing,
  setSewing,
  shiftItem,
  turnItem,
  shiftShapes,
  turnShapes,
} from '../../src/core/group-ops.js';
import { deleteShape, separateShape } from '../../src/core/project-ops.js';
import { createProject, parseProject, toPatternInput } from '../../src/core/project.js';
import { generate } from '../../src/core/pattern.js';

const NOW = '2026-10-31T12:00:00.000Z';
const ball = (id, over = {}) => ({ id, name: id, kind: 'ball', x: 0, y: 0, z: 0, r: 6, ...over });
const tube = (id, x, y, z, end, over = {}) => ({
  id,
  name: id,
  kind: 'tube',
  x,
  y,
  z,
  r: 2,
  end: { r: 2, ...end },
  ...over,
});
/** Body, and a left leg of two parts (leg + foot) sewn on stuffed, with a stitch edit. */
const toy = () =>
  frozen(
    createProject({
      shapes: [
        ball('body'),
        tube('leg', -3, -4, 0, { dx: 0, dy: -5, dz: 0 }, { name: 'Left leg', join: 'stuffed' }),
        tube(
          'foot',
          -3,
          -9,
          0,
          { dx: 0, dy: 0, dz: 4 },
          { name: 'Left foot', join: 'piece', with: 'leg' },
        ),
        ball('ear', { x: 4, y: 6, r: 2 }),
      ],
      edits: [{ shapeId: 'foot', dir: [1, 0, 0], type: 'bobble' }],
      colorEdits: [],
      now: NOW,
    }),
  );
function frozen(value) {
  if (value && typeof value === 'object') {
    Object.values(value).forEach(frozen);
    Object.freeze(value);
  }
  return value;
}
const byId = (p, id) => p.shapes.find((s) => s.id === id);
const counts = (p) =>
  generate(...Object.values(toPatternInput(p)).slice(0, 3)).parts.map((part) =>
    part.rounds.map((rd) => rd.count).join(','),
  );
const close = (a, b, msg) => assert.ok(Math.abs(a - b) < 1e-6, `${msg}: ${a} vs ${b}`);
let n = 0;
const newId = () => `new${n++}`;

test('itemIds: a group in list order, a part on its own, nothing for an unknown id', () => {
  assert.deepEqual(itemIds(toy(), 'foot'), ['leg', 'foot']);
  assert.deepEqual(itemIds(toy(), 'ear'), ['ear']);
  assert.deepEqual(itemIds(toy(), 'nobody'), []);
});

test('shiftItem moves the whole group; with symmetry the partner group the other way', () => {
  const moved = shiftItem(toy(), 'foot', { x: -1, y: 0.5, z: 0 });
  assert.deepEqual(
    ['leg', 'foot', 'body'].map((id) => [byId(moved, id).x, byId(moved, id).y]),
    [
      [-4, -3.5],
      [-4, -8.5],
      [0, 0],
    ],
  );
  const right = copyItem(toy(), 'leg', { newId, mirror: true }).project;
  const both = shiftItem(right, 'leg', { x: -1, y: 0, z: 0 }, { symmetry: true });
  const copyOfLeg = both.shapes.find((s) => s.name === 'Right leg');
  assert.equal(copyOfLeg.x, 4, 'the mirrored group moves to the right');
  const same = toy();
  assert.equal(shiftItem(same, 'nobody', { x: 1, y: 0, z: 0 }), same);
});

test('turnItem turns the group about its middle; edits turn with it; the pattern stays', () => {
  const p = toy();
  const turned = turnItem(p, 'leg', 'spin', 90);
  const foot = byId(turned, 'foot');
  // The foot pointed forward (+z); spun a quarter turn about the up line it points to +x.
  close(foot.end.dx, 4, 'dx');
  close(foot.end.dz, 0, 'dz');
  const [edit] = turned.edits;
  close(edit.dir[0], 0, 'edit x');
  close(edit.dir[2], -1, 'edit z');
  assert.deepEqual(counts(turned), counts(p), 'same stitches');
  const back = turnItem(turned, 'leg', 'spin', -90);
  for (const id of ['leg', 'foot']) {
    for (const k of ['x', 'y', 'z']) close(byId(back, id)[k], byId(p, id)[k], `${id}.${k}`);
  }
  const tipped = turnItem(p, 'ear', 'tipForward', 45);
  assert.deepEqual(byId(tipped, 'ear'), byId(p, 'ear'), 'a ball turns about its own middle');
  assert.equal(turnItem(p, 'leg', 'spin', 0), p);
  assert.equal(turnItem(p, 'nobody', 'spin', 15), p);
  const one = turnItem(p, 'foot', 'spin', 90, { whole: false });
  assert.deepEqual(byId(one, 'leg'), byId(p, 'leg'), 'whole: false turns only that part');
  close(byId(one, 'foot').end.dx, 4, 'the foot turns');
});

test('turnItem with symmetry turns the partner group the mirrored way', () => {
  const pair = copyItem(toy(), 'leg', { newId, mirror: true }).project;
  const turned = turnItem(pair, 'leg', 'spin', 30, { symmetry: true });
  const [left, right] = ['Left foot', 'Right foot'].map((name) =>
    turned.shapes.find((s) => s.name === name),
  );
  close(right.end.dx, -left.end.dx, 'mirrored dx');
  close(right.end.dz, left.end.dz, 'same dz');
  close(right.x, -left.x, 'mirrored x');
});

test('copyItem copies the whole group with its edits; mirror pairs the parts', () => {
  const { project, ids } = copyItem(toy(), 'foot', { newId, mirror: true });
  assert.equal(ids.length, 2);
  const [leg2, foot2] = ids.map((id) => byId(project, id));
  assert.deepEqual([leg2.name, foot2.name], ['Right leg', 'Right foot']);
  assert.deepEqual([leg2.x, foot2.x], [3, 3]);
  assert.deepEqual([foot2.join, foot2.with], ['piece', leg2.id], 'linked inside the copy');
  assert.equal(leg2.join, 'stuffed', 'the settings come along');
  assert.equal(byId(project, 'leg').pair, leg2.pair);
  assert.ok(leg2.pair && foot2.pair && leg2.pair !== foot2.pair);
  const copied = project.edits.find((e) => e.shapeId === foot2.id);
  assert.deepEqual(copied.dir, [-1, 0, 0]);
  assert.ok(parseProject(JSON.parse(JSON.stringify(project)), NOW).ok);

  const plain = copyItem(toy(), 'leg', { newId, mirror: false });
  const names = plain.ids.map((id) => byId(plain.project, id).name);
  assert.deepEqual(names, ['Left leg copy', 'Left foot copy']);
  assert.ok(plain.ids.every((id) => !byId(plain.project, id).pair));
  assert.equal(copyItem(toy(), 'nobody', { newId, mirror: false }), null);
});

test('deleteItem removes the whole group and its edits; with symmetry its mirror too', () => {
  const gone = deleteItem(toy(), 'foot');
  assert.deepEqual(
    gone.shapes.map((s) => s.id),
    ['body', 'ear'],
  );
  assert.equal(gone.edits.length, 0);
  const pair = copyItem(toy(), 'leg', { newId, mirror: true }).project;
  assert.deepEqual(
    deleteItem(pair, 'leg', { symmetry: true }).shapes.map((s) => s.id),
    ['body', 'ear'],
  );
  const one = deleteItem(pair, 'leg');
  assert.ok(
    one.shapes.every((s) => !s.pair),
    'the other side is alone now',
  );
});

test('groupShapes: a part joins a group without touching; its own group comes along', () => {
  const p = toy();
  const joined = groupShapes(p, 'leg', 'ear');
  assert.deepEqual(itemIds(joined, 'ear').sort(), ['ear', 'foot', 'leg']);
  assert.equal(byId(joined, 'ear').join, 'piece');
  assert.deepEqual(
    joined.shapes.map((s) => s.id),
    ['body', 'leg', 'foot', 'ear'],
    'next to its group in the list',
  );
  // The ear leads its own group (ear + spot) and joins the leg's group with it.
  const withSpot = createProject({
    shapes: [
      ...p.shapes,
      ball('spot', { x: 5, y: 7, r: 1, join: 'piece', with: 'ear', corners: 'bump' }),
    ],
    now: NOW,
  });
  const both = groupShapes(withSpot, 'body', 'spot');
  assert.deepEqual([byId(both, 'spot').join, byId(both, 'ear').with], ['piece', 'spot']);
  assert.ok(!('corners' in byId(both, 'spot')), 'no settings on a part that is not first');
  assert.equal(groupShapes(p, 'leg', 'foot'), null, 'same group');
  assert.equal(groupShapes(p, 'leg', 'nobody'), null);
});

test('setSewing sets the way on the first part; with symmetry the partner item too', () => {
  const pair = copyItem(toy(), 'leg', { newId, mirror: true }).project;
  const stuffedEar = setSewing(pair, 'ear', 'stuffed');
  assert.equal(byId(stuffedEar, 'ear').join, 'stuffed');
  const both = setSewing(pair, 'foot', 'open', { symmetry: true });
  const right = both.shapes.find((s) => s.name === 'Right leg');
  assert.ok(!('join' in byId(both, 'leg')) && !('join' in right), "'open' is no key, both sides");
  assert.equal(byId(both, 'foot').join, 'piece', 'the other parts stay in the group');
  assert.equal(setSewing(pair, 'leg', 'together'), pair);
  assert.equal(setSewing(pair, 'nobody', 'open'), pair);
});

test('setCorners sets the group choice on its first part', () => {
  const bend = setCorners(toy(), 'foot', 'bump');
  assert.equal(byId(bend, 'leg').corners, 'bump');
  assert.ok(!('corners' in setCorners(bend, 'leg', 'rows').shapes[1]), "'rows' is no key");
});

test('setStuffing sets the marks on the first part; with symmetry the partner item too', () => {
  const p = setStuffing(toy(), 'foot', { at: [7, 3, 3], firm: 0.8 });
  assert.deepEqual(byId(p, 'leg').stuff, { at: [3, 7], firm: 0.8 });
  assert.ok(!('stuff' in byId(p, 'foot')));
  const none = { at: [], firm: 0.5 };
  assert.deepEqual(byId(setStuffing(p, 'leg', null), 'leg').stuff, none, 'null: not stuffed');
  assert.deepEqual(byId(setStuffing(p, 'leg', { at: [], firm: 1 }), 'leg').stuff, {
    at: [],
    firm: 1,
  });
  assert.ok(!('stuff' in byId(setStuffing(p, 'leg', 'auto'), 'leg')), "'auto' is no key");
  assert.equal(setStuffing(p, 'nobody', null), p);
  const pair = copyItem(toy(), 'leg', { newId, mirror: true }).project;
  const both = setStuffing(pair, 'leg', { at: [5], firm: 0.5 }, { symmetry: true });
  const right = both.shapes.find((s) => s.name === 'Right leg');
  assert.deepEqual(
    [byId(both, 'leg').stuff, right.stuff],
    [
      { at: [5], firm: 0.5 },
      { at: [5], firm: 0.5 },
    ],
  );
});

test('the group settings stay when its first part is deleted or taken out', () => {
  const p = setStuffing(setCorners(toy(), 'leg', 'bump'), 'leg', { at: [2], firm: 0.5 });
  for (const next of [deleteShape(p, 'leg'), separateShape(p, 'leg')]) {
    const foot = byId(next, 'foot');
    assert.deepEqual([foot.join, foot.corners, foot.with], ['stuffed', 'bump', undefined]);
    assert.deepEqual(foot.stuff, { at: [2], firm: 0.5 });
  }
});

test('several parts move together, also out of different groups; partners mirror', () => {
  const shapes = [
    { id: 'a', name: 'A', kind: 'ball', x: 0, y: 0, z: 0, r: 3 },
    { id: 'b', name: 'B', kind: 'ball', x: 4, y: 0, z: 0, r: 3, join: 'piece', with: 'a' },
    { id: 'c', name: 'C', kind: 'ball', x: 8, y: 0, z: 0, r: 3, pair: 'p' },
    { id: 'd', name: 'D', kind: 'ball', x: -8, y: 0, z: 0, r: 3, pair: 'p' },
  ];
  const project = createProject({ shapes, now: '2026-11-01T00:00:00.000Z' });
  const at = (p, id) => p.shapes.find((s) => s.id === id);
  const moved = shiftShapes(project, ['b', 'c'], { x: 1, y: 2, z: 0 }, { symmetry: true });
  assert.deepEqual([at(moved, 'b').x, at(moved, 'b').y], [5, 2]);
  assert.equal(at(moved, 'a').x, 0, 'the rest of the group stays');
  assert.equal(at(moved, 'b').with, 'a', 'it stays in its group');
  assert.deepEqual([at(moved, 'd').x, at(moved, 'd').y], [-9, 2]);
  const turned = turnShapes(project, ['a', 'c'], 'spin', 180);
  assert.ok(Math.abs(at(turned, 'a').x - 8) < 1e-9, 'they turn about their common middle');
  assert.ok(Math.abs(at(turned, 'c').x) < 1e-9);
  assert.equal(at(turned, 'b').x, 4);
  assert.equal(turnShapes(project, ['a'], 'spin', 0), project);
});
