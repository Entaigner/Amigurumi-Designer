import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createProject,
  LENGTH_MAX,
  parseProject,
  RADIUS_RANGE,
  toPatternInput,
  YARN_MAX,
} from '../../src/core/project.js';
import { generate } from '../../src/core/pattern.js';
import { stitchPoints } from '../../src/core/geometry.js';
import { starterProject } from '../../src/core/starters.js';
import {
  addYarn,
  clearColorEdits,
  clearEdits,
  deleteShape,
  deleteYarn,
  copyShapes,
  duplicateShape,
  fillShape,
  mirrorName,
  moveEntry,
  moveToGroupFront,
  patchShape,
  patchYarn,
  pieceIds,
  separateShape,
  setStartFrom,
  setEnd,
  setStitchTypes,
  setTitle,
  setYarns,
  touch,
} from '../../src/core/project-ops.js';

const NOW = '2026-10-27T12:00:00.000Z';
const shape = (over) => ({
  id: 'body',
  name: 'Body',
  kind: 'ball',
  x: 0,
  y: 0,
  z: 0,
  r: 6,
  ...over,
});
const arm = shape({ id: 'arm', name: 'Left arm', x: -7, y: 2, r: 2.5 });
const base = () =>
  createProject({
    shapes: [shape(), arm],
    edits: [{ shapeId: 'arm', dir: [-1, 0.2, 0.3], type: 'bobble' }],
    now: NOW,
  });
/** Deep-frozen input: any mutation throws. */
function frozen(value) {
  if (value && typeof value === 'object') {
    Object.values(value).forEach(frozen);
    Object.freeze(value);
  }
  return value;
}
const derive = (project) => {
  const { balls, options, edits, colors } = toPatternInput(project);
  const result = generate(balls, options, edits, colors);
  return { result, points: new Map(result.parts.map((p) => [p.id, stitchPoints(p)])) };
};

test('patchShape clamps the radius and ignores non-numbers', () => {
  const p = frozen(base());
  assert.equal(patchShape(p, 'body', { r: 500 }).shapes[0].r, RADIUS_RANGE.max);
  assert.equal(patchShape(p, 'body', { r: 0 }).shapes[0].r, RADIUS_RANGE.min);
  assert.equal(patchShape(p, 'body', { x: NaN, y: 4 }).shapes[0].x, 0);
  assert.equal(patchShape(p, 'body', { x: NaN, y: 4 }).shapes[0].y, 4);
});

test('patchShape cuts names and replaces an empty name', () => {
  const p = frozen(base());
  assert.equal(patchShape(p, 'body', { name: 'x'.repeat(60) }).shapes[0].name.length, 40);
  assert.equal(patchShape(p, 'body', { name: '' }).shapes[0].name, 'Ball');
});

test('patchShape of an unknown id returns the same project', () => {
  const p = frozen(base());
  assert.equal(patchShape(p, 'nope', { r: 3 }), p);
});

test('mirrorName swaps right and left, keeping case', () => {
  assert.equal(mirrorName('Left arm'), 'Right arm');
  assert.equal(mirrorName('ear right'), 'ear left');
  assert.equal(mirrorName('Body'), 'Body (mirror)');
});

test('mirrorName and copies use the words of the chosen language too', () => {
  const words = { right: 'rechts', left: 'links', copy: 'Kopie', mirror: 'Spiegelbild' };
  assert.equal(mirrorName('Arm rechts', words), 'Arm links');
  assert.equal(mirrorName('Flügel 1 links', words), 'Flügel 1 rechts');
  assert.equal(mirrorName('Left arm', words), 'Right arm', 'English names still swap');
  assert.equal(mirrorName('Kopf', words), 'Kopf (Spiegelbild)');
  assert.equal(mirrorName('Rechtsträger', words), 'Rechtsträger (Spiegelbild)', 'whole words only');
  const p = frozen(base());
  const { project, shapeId } = duplicateShape(p, 'body', { newId: 'b2', mirror: false, words });
  assert.equal(project.shapes.find((s) => s.id === shapeId).name, 'Body Kopie');
});

test('mirror copy goes to the other side with mirrored stitch edits', () => {
  const p = frozen(base());
  const { project, shapeId } = duplicateShape(p, 'arm', { newId: 'arm2', mirror: true });
  const copy = project.shapes.find((s) => s.id === shapeId);
  assert.equal(copy.x, 7);
  assert.equal(copy.name, 'Right arm');
  assert.deepEqual(project.edits.at(-1), { shapeId: 'arm2', dir: [1, 0.2, 0.3], type: 'bobble' });
});

test('mirror copy of a shape on the centre line is a plain copy', () => {
  const p = frozen(base());
  const { project } = duplicateShape(p, 'body', { newId: 'b2', mirror: true });
  const copy = project.shapes.at(-1);
  assert.equal(copy.x, 7);
  assert.equal(copy.name, 'Body copy');
});

test('copying a shape twice gives two names: "Body copy", then "Body copy 2"', () => {
  const once = duplicateShape(frozen(base()), 'body', { newId: 'b2', mirror: false }).project;
  const twice = duplicateShape(once, 'body', { newId: 'b3', mirror: false }).project;
  assert.deepEqual(
    twice.shapes.slice(-2).map((s) => s.name),
    ['Body copy', 'Body copy 2'],
  );
});

test('a copied group starts where the original starts', () => {
  const tube = shape({ id: 't', name: 'Tube', kind: 'tube', end: { dx: 0, dy: 8, dz: 0, r: 3 } });
  const shapes = [
    shape({ startFrom: { id: 't', end: 1 } }),
    { ...tube, join: 'piece', with: 'body' },
  ];
  const p = frozen(createProject({ shapes, now: NOW }));
  const ids = ['b2', 't2'];
  const { project } = copyShapes(p, ['body', 't'], { newId: () => ids.shift(), mirror: false });
  assert.deepEqual(project.shapes[2].startFrom, { id: 't2', end: 1 });
  const alone = copyShapes(p, ['body'], { newId: () => 'b3', mirror: false }).project;
  assert.deepEqual(alone.shapes[2].startFrom, { id: 't', end: 1 }, 'not copied: unchanged');
});

test('duplicate of an unknown id is null', () => {
  assert.equal(duplicateShape(base(), 'nope', { newId: 'x', mirror: false }), null);
});

test('deleteShape removes the shape and its edits', () => {
  const p = frozen(base());
  const next = deleteShape(p, 'arm');
  assert.deepEqual(
    next.shapes.map((s) => s.id),
    ['body'],
  );
  assert.deepEqual(next.edits, []);
});

test('clearEdits removes only that shape’s edits', () => {
  const p = frozen(base());
  assert.deepEqual(clearEdits(p, 'body').edits, p.edits);
  assert.deepEqual(clearEdits(p, 'arm').edits, []);
});

test('setStitchTypes turns a plain sc into a bobble', () => {
  const p = frozen(createProject({ shapes: [shape()], now: NOW }));
  const { result, points } = derive(p);
  const sc = points.get('body').find((s) => s.round === 9 && s.base === 'sc');
  const next = setStitchTypes(
    p,
    result,
    points,
    [{ partId: 'body', round: 9, index: sc.index }],
    'bobble',
  );
  assert.equal(next.edits.length, 1);
  const after = derive(next).result.parts[0].rounds[8].stitches[sc.index];
  assert.equal(after.type, 'bobble');
});

test('setStitchTypes back to sc removes the edit', () => {
  const p = createProject({ shapes: [shape()], now: NOW });
  const first = derive(p);
  const sc = first.points.get('body').find((s) => s.round === 9 && s.base === 'sc');
  const target = [{ partId: 'body', round: 9, index: sc.index }];
  const withBobble = setStitchTypes(p, first.result, first.points, target, 'bobble');
  const second = derive(withBobble);
  const back = setStitchTypes(withBobble, second.result, second.points, target, 'sc');
  assert.deepEqual(back.edits, []);
});

test('setStitchTypes on an increase changes nothing', () => {
  const p = createProject({ shapes: [shape()], now: NOW });
  const { result, points } = derive(p);
  const inc = points.get('body').find((s) => s.base === 'inc');
  assert.equal(
    setStitchTypes(
      p,
      result,
      points,
      [{ partId: 'body', round: inc.round, index: inc.index }],
      'dc',
    ),
    null,
  );
});

test('setStitchTypes on a whole round changes every plain sc of it', () => {
  const p = createProject({ shapes: [shape()], now: NOW });
  const { result, points } = derive(p);
  const round = points.get('body').filter((s) => s.round === 8);
  const targets = round.map((s) => ({ partId: 'body', round: 8, index: s.index }));
  const next = setStitchTypes(p, result, points, targets, 'blo');
  const after = derive(next).result.parts[0].rounds[7];
  const plain = round.filter((s) => s.base === 'sc').length;
  assert.equal(after.stitches.filter((s) => s.type === 'blo').length, plain);
});

test('touch sets the modified date only', () => {
  const p = frozen(base());
  const next = touch(p, '2027-01-01T00:00:00.000Z');
  assert.equal(next.meta.modified, '2027-01-01T00:00:00.000Z');
  assert.equal(next.meta.created, NOW);
});

test('setTitle trims and cuts the title; an empty title becomes the default', () => {
  const p = createProject({ now: '2026-10-28T12:00:00.000Z' });
  assert.equal(setTitle(p, '  Bunny  ').meta.title, 'Bunny');
  assert.equal(setTitle(p, 'x'.repeat(200)).meta.title.length, 80);
  assert.equal(setTitle(p, '   ').meta.title, 'Untitled design');
});

const CREAM = { id: 'cream', name: 'Cream', color: '#F3EAD3' };
const withCream = () => {
  const p = base();
  return addYarn(p, CREAM);
};
const yarnAt = (project, partId, round, index) => {
  const part = derive(project).result.parts.find((p) => p.id === partId);
  return part.rounds[round - 1].stitches[index].yarn;
};

test('addYarn adds a yarn at the end, up to YARN_MAX', () => {
  const p = frozen(withCream());
  assert.deepEqual(p.yarns[1], { id: 'cream', name: 'Cream', color: '#f3ead3' });
  assert.equal(addYarn(p, { id: 'x', name: '  ', color: '#000000' }).yarns[2].name, 'Yarn');
  let full = p;
  while (full.yarns.length < YARN_MAX)
    full = addYarn(full, { id: `y${full.yarns.length}`, name: 'Y', color: '#111111' });
  assert.equal(addYarn(full, { id: 'z', name: 'Z', color: '#222222' }), null);
});

test('patchYarn renames and recolours one yarn', () => {
  const p = frozen(withCream());
  const next = patchYarn(p, 'cream', { name: 'Ivory', color: '#FFFFF0' });
  assert.deepEqual(next.yarns[1], { id: 'cream', name: 'Ivory', color: '#fffff0' });
  assert.deepEqual(next.yarns[0], p.yarns[0]);
});

test('deleteYarn sends parts back to the main yarn and drops its stripes and spots', () => {
  let p = fillShape(withCream(), 'arm', { yarn: 'cream' });
  p = fillShape(p, 'body', { yarn: p.yarns[0].id, stripes: { yarn: 'cream', every: 2 } });
  p = { ...p, colorEdits: [{ shapeId: 'body', dir: [0, 0, 1], yarn: 'cream', whole: false }] };
  const next = deleteYarn(frozen(p), 'cream');
  assert.deepEqual(
    next.yarns.map((y) => y.id),
    ['yarn-a'],
  );
  assert.ok(next.shapes.every((s) => s.yarn !== 'cream' && !s.stripes));
  assert.deepEqual(next.colorEdits, []);
  assert.equal(deleteYarn(next, 'yarn-a'), null, 'the last yarn stays');
  assert.equal(deleteYarn(p, 'nope'), null);
});

test('fillShape sets yarn and stripes, clears painted spots, follows symmetry', () => {
  const mirrored = duplicateShape(withCream(), 'arm', { newId: 'arm2', mirror: true }).project;
  const p = frozen({
    ...mirrored,
    colorEdits: [{ shapeId: 'arm', dir: [-1, 0, 0], yarn: 'yarn-a', whole: false }],
  });
  const next = fillShape(
    p,
    'arm',
    { yarn: 'cream', stripes: { yarn: 'yarn-a', every: 1 } },
    { symmetry: true },
  );
  for (const id of ['arm', 'arm2']) {
    const s = next.shapes.find((x) => x.id === id);
    assert.equal(s.yarn, 'cream');
    assert.deepEqual(s.stripes, { yarn: 'yarn-a', every: 1 });
  }
  assert.deepEqual(next.colorEdits, []);
  const plain = fillShape(next, 'arm', { yarn: 'cream' });
  assert.ok(!('stripes' in plain.shapes.find((x) => x.id === 'arm')));
  assert.ok('stripes' in plain.shapes.find((x) => x.id === 'arm2'), 'no symmetry: partner kept');
});

test('setYarns paints stitches, repaints them, and removes the paint', () => {
  const p = frozen(withCream());
  const { result, points } = derive(p);
  const target = { partId: 'body', round: 9, index: 3 };
  const painted = setYarns(p, result, points, [target], 'cream');
  assert.equal(painted.colorEdits.length, 1);
  assert.equal(yarnAt(painted, 'body', 9, 3), 'cream');
  assert.equal(yarnAt(painted, 'body', 9, 4), 'yarn-a');

  const again = derive(painted);
  const repainted = setYarns(painted, again.result, again.points, [target], 'yarn-a');
  assert.equal(repainted.colorEdits.length, 1, 'replaced, not stacked');
  const erased = setYarns(painted, again.result, again.points, [target], null);
  assert.deepEqual(erased.colorEdits, []);
  assert.equal(setYarns(p, result, points, [target], null), null, 'nothing to erase');
  assert.equal(setYarns(p, result, points, [{ partId: 'x', round: 1, index: 0 }], 'cream'), null);
});

test('setYarns with whole paints one edit per round', () => {
  const p = frozen(withCream());
  const { result, points } = derive(p);
  const targets = [3, 4, 5].map((index) => ({ partId: 'body', round: 9, index }));
  const next = setYarns(p, result, points, targets, 'cream', { whole: true });
  assert.equal(next.colorEdits.length, 1);
  assert.equal(next.colorEdits[0].whole, true);
  const rd = derive(next).result.parts.find((x) => x.id === 'body').rounds[8];
  assert.ok(rd.stitches.every((s) => s.yarn === 'cream'));
});

test('clearColorEdits and deleteShape remove the spots of a shape', () => {
  const p = frozen({
    ...withCream(),
    colorEdits: [
      { shapeId: 'arm', dir: [-1, 0, 0], yarn: 'cream', whole: false },
      { shapeId: 'body', dir: [0, 0, 1], yarn: 'cream', whole: true },
    ],
  });
  assert.deepEqual(
    clearColorEdits(p, 'arm').colorEdits.map((e) => e.shapeId),
    ['body'],
  );
  assert.deepEqual(
    deleteShape(p, 'body').colorEdits.map((e) => e.shapeId),
    ['arm'],
  );
});

test('making a part separately takes it out of its piece', () => {
  const neck = shape({ id: 'neck', name: 'Neck', y: 6, r: 3, join: 'piece', with: 'body' });
  const head = shape({ id: 'head', name: 'Head', y: 10, r: 5, join: 'piece', with: 'neck' });
  const armIn = { ...arm, join: 'piece', with: 'body' };
  const p = frozen(createProject({ shapes: [shape(), neck, head, armIn], now: NOW }));
  const joins = (q) => q.shapes.map((s) => [s.id, s.join || '', s.with || '']);

  // A part in the middle: the head takes over the neck's connection.
  assert.deepEqual(joins(separateShape(p, 'neck')), [
    ['body', '', ''],
    ['neck', '', ''],
    ['head', 'piece', 'body'],
    ['arm', 'piece', 'body'],
  ]);
  // A part at the end: only it leaves.
  assert.deepEqual([...pieceIds(separateShape(p, 'head'), 'body')].sort(), ['arm', 'body', 'neck']);
  // The part everything hangs on: what was connected to it is made separately too.
  const noBody = separateShape(p, 'body');
  assert.deepEqual(joins(noBody), [
    ['body', '', ''],
    ['neck', '', ''],
    ['head', 'piece', 'neck'],
    ['arm', '', ''],
  ]);
  assert.ok(parseProject(JSON.parse(JSON.stringify(noBody)), NOW).ok);

  assert.equal(separateShape(p, 'nobody'), null);
  assert.equal(separateShape(noBody, 'arm'), null, 'already made separately');
});

test('where a piece starts is stored on its first part and removed when usual', () => {
  const p = frozen(createProject({ shapes: [shape()], now: NOW }));
  const on = setStartFrom(p, 'body', { id: 'body', end: 1, key: 'body:1' });
  assert.deepEqual(on.shapes[0].startFrom, { id: 'body', end: 1 });
  assert.deepEqual(parseProject(JSON.parse(JSON.stringify(on)), NOW).project.shapes, on.shapes);
  assert.ok(!('startFrom' in setStartFrom(on, 'body', null).shapes[0]));
  assert.equal(setStartFrom(p, 'nobody', { id: 'body', end: 1 }), p);
});

test('deleting a connected part passes its connection on', () => {
  const p = frozen(
    createProject({
      shapes: [
        shape(),
        shape({ id: 'neck', name: 'Neck', y: 7, r: 3, join: 'piece', with: 'body' }),
        shape({ id: 'head', name: 'Head', y: 11, r: 4, join: 'piece', with: 'neck' }),
      ],
      now: NOW,
    }),
  );
  const noNeck = deleteShape(p, 'neck');
  assert.deepEqual([noNeck.shapes[1].join, noNeck.shapes[1].with], ['piece', 'body']);
  const noBody = deleteShape(p, 'body');
  assert.ok(!('join' in noBody.shapes[0]) && !('with' in noBody.shapes[0]));
  assert.equal(noBody.shapes[1].with, 'neck');
});

test('shapes with two ends: size resizes the whole shape, moving and mirroring keep it whole', () => {
  const leg = shape({ id: 'leg', name: 'Leg right', x: 3, y: -4, r: 2, kind: 'tube' });
  leg.end = { dx: 2, dy: -8, dz: 0, r: 1 };
  const p = frozen(createProject({ shapes: [shape(), leg], now: NOW }));
  const bigger = patchShape(p, 'leg', { r: 4 }).shapes[1];
  assert.deepEqual(bigger.end, { dx: 4, dy: -16, dz: 0, r: 2 });
  const moved = patchShape(p, 'leg', { x: 5, y: 0 }).shapes[1];
  assert.deepEqual([moved.x, moved.y, moved.end], [5, 0, leg.end]);
  const { project, shapeId } = duplicateShape(p, 'leg', { newId: 'leg2', mirror: true });
  const mirror = project.shapes.find((s) => s.id === shapeId);
  assert.deepEqual([mirror.x, mirror.end, mirror.name], [-3, { ...leg.end, dx: -2 }, 'Leg left']);
  const both = patchShape(project, 'leg', { r: 4 }, { symmetry: true });
  assert.deepEqual(both.shapes.find((s) => s.id === 'leg2').end, { dx: -4, dy: -16, dz: 0, r: 2 });
  const copy = duplicateShape(p, 'leg', { newId: 'c', mirror: false }).project.shapes.at(-1);
  assert.ok(copy.x >= leg.x + 2.5, `copy beside the whole leg: ${copy.x}`);
});

test('moving one end of a shape keeps the other end in its place', () => {
  const leg = shape({ id: 'leg', name: 'Leg right', x: 3, y: -4, r: 2, kind: 'tube' });
  leg.end = { dx: 2, dy: -8, dz: 0, r: 1 };
  const p = frozen(createProject({ shapes: [shape(), leg], now: NOW }));
  const { project } = duplicateShape(p, 'leg', { newId: 'leg2', mirror: true });
  const legOf = (q, id = 'leg') => q.shapes.find((s) => s.id === id);

  const longer = legOf(setEnd(p, 'leg', 'b', { at: { x: 5, y: -16, z: 0 } }));
  assert.deepEqual([longer.x, longer.y, longer.end], [3, -4, { dx: 2, dy: -12, dz: 0, r: 1 }]);
  const moved = legOf(setEnd(p, 'leg', 'a', { at: { x: 4, y: 0, z: 1 } }));
  assert.deepEqual([moved.x, moved.y, moved.z], [4, 0, 1]);
  assert.deepEqual(moved.end, { dx: 1, dy: -12, dz: -1, r: 1 }, 'the far end stays at (5, -12, 0)');

  const far = legOf(setEnd(p, 'leg', 'b', { at: { x: 3, y: -200, z: 0 } }));
  assert.equal(Math.hypot(far.end.dx, far.end.dy, far.end.dz), LENGTH_MAX, 'pulled back');
  assert.equal(setEnd(p, 'leg', 'b', { at: { x: 3.1, y: -4, z: 0 } }), p, 'onto the other end');

  assert.equal(legOf(setEnd(p, 'leg', 'b', { r: 3.04 })).end.r, 3);
  assert.equal(legOf(setEnd(p, 'leg', 'a', { r: 99 })).r, RADIUS_RANGE.max);
  assert.equal(setEnd(p, 'body', 'b', { r: 3 }), p, 'a ball has one end');
  assert.equal(setEnd(p, 'nobody', 'a', { r: 3 }), p);

  const both = setEnd(
    project,
    'leg',
    'b',
    { at: { x: 5, y: -16, z: 0 }, r: 2 },
    { symmetry: true },
  );
  assert.deepEqual(
    legOf(both, 'leg2').end,
    { dx: -2, dy: -12, dz: 0, r: 2 },
    'the partner mirrors',
  );
});

test('a shape with one end off the centre line is not on it: a mirror copy goes across', () => {
  const tail = shape({ id: 'tail', name: 'Tail', x: 0, y: 0, r: 1, kind: 'tube' });
  tail.end = { dx: 6, dy: 2, dz: 0, r: 1 };
  const p = frozen(createProject({ shapes: [tail], now: NOW }));
  const { project } = duplicateShape(p, 'tail', { newId: 't2', mirror: true });
  assert.equal(project.shapes[1].end.dx, -6);
});

test('moveEntry moves a piece or part before or after another; the pattern follows', () => {
  const head = shape({ id: 'head', name: 'Head', y: 9, r: 4, join: 'piece', with: 'body' });
  const lone = shape({ id: 'lone', name: 'Ball', x: 40, r: 3 });
  const project = frozen(createProject({ shapes: [shape(), arm, head, lone], now: NOW }));
  const names = (p) => derive(p).result.parts.map((part) => part.name);
  assert.deepEqual(names(project), ['Body + Head', 'Left arm', 'Ball']);

  const before = moveEntry(project, ['lone'], ['body', 'head']);
  assert.deepEqual(
    before.shapes.map((s) => s.id),
    ['lone', 'body', 'arm', 'head'],
  );
  assert.deepEqual(names(before), ['Ball', 'Body + Head', 'Left arm']);
  const hostOf = (p, name) => derive(p).result.parts.find((part) => part.name === name).host;
  assert.equal(hostOf(before, 'Left arm'), 'body+head', 'still sewn onto the body');

  const after = moveEntry(project, ['body', 'head'], ['lone'], true);
  assert.deepEqual(
    after.shapes.map((s) => s.id),
    ['arm', 'lone', 'body', 'head'],
    'the piece moves as a block in its own order',
  );
  assert.deepEqual(names(after), ['Left arm', 'Ball', 'Body + Head']);
  assert.equal(hostOf(after, 'Body + Head'), 'arm', 'the order says what goes onto what');

  assert.equal(moveEntry(project, ['lone'], ['head'], true), project, 'already there');
  assert.equal(moveEntry(project, ['lone'], ['nobody']), project, 'unknown target');
});

test('moveToGroupFront puts a part first in its group; the crochet stays the same', () => {
  const head = shape({ id: 'head', name: 'Head', y: 9, r: 4, join: 'piece', with: 'body' });
  const project = frozen(
    createProject({ shapes: [arm, shape({ join: 'stuffed' }), head], now: NOW }),
  );
  const next = moveToGroupFront(project, 'head', derive(project).result);
  assert.deepEqual(
    next.shapes.map((s) => s.id),
    ['arm', 'head', 'body'],
    'just before the group, the others keep their places',
  );
  assert.equal(
    next.shapes[2].join,
    'stuffed',
    'the settings stay on the part the others join onto',
  );
  const crochet = (p) =>
    derive(p).result.parts.map((part) => [part.id, part.host, part.rounds.map((r) => r.tokens)]);
  assert.deepEqual(crochet(next), crochet(project));

  assert.equal(moveToGroupFront(next, 'head', derive(next).result), null, 'already first');
  assert.equal(moveToGroupFront(project, 'arm', derive(project).result), null, 'not in a group');
  assert.equal(moveToGroupFront(project, 'nobody', derive(project).result), null);
});

test('moveToGroupFront: a bent group is renamed, and a PDF block limited to it follows', () => {
  let n = 0;
  const horse = starterProject('standingHorse', { newId: () => `h${n++}`, now: NOW });
  const headId = horse.shapes.find((s) => s.name === 'Head').id;
  const before = derive(horse).result;
  const group = before.parts.find((part) => part.balls.some((b) => b.id === headId));
  assert.equal(group.shape, 'mesh');
  const block = { id: 'b', kind: 'pattern', parts: [group.id, 'other'] };
  const project = { ...horse, pdf: { pages: [{ id: 'p', layout: 'blank', elements: [block] }] } };

  const next = moveToGroupFront(project, headId, before);
  const after = derive(next).result;
  const moved = after.parts.find((part) => part.balls.some((b) => b.id === headId));
  assert.equal(moved.name, 'Head + Body + Neck');
  assert.deepEqual(next.pdf.pages[0].elements[0].parts, [moved.id, 'other']);
  assert.deepEqual(
    moved.rounds.map((r) => r.tokens),
    group.rounds.map((r) => r.tokens),
  );
});

test('made-up names are marked until the maker renames the part', () => {
  const p = frozen(base());
  const copied = duplicateShape(p, 'body', { newId: 'b2', mirror: false }).project;
  assert.equal(copied.shapes.find((s) => s.id === 'b2').madeName, true, 'a copy');
  const mirrored = duplicateShape(p, 'arm', { newId: 'a2', mirror: true }).project;
  assert.ok(!mirrored.shapes.find((s) => s.id === 'a2').madeName, '"Right arm" is a real name');
  const marked = patchShape(copied, 'b2', { x: 3 });
  assert.equal(marked.shapes.find((s) => s.id === 'b2').madeName, true, 'moving keeps it');
  const named = patchShape(copied, 'b2', { name: 'Body copy' });
  assert.ok(!('madeName' in named.shapes.find((s) => s.id === 'b2')), 'typing a name clears it');
  const again = patchShape(named, 'b2', { name: 'Ball 3', madeName: true });
  assert.equal(again.shapes.find((s) => s.id === 'b2').madeName, true);
  const mirrorOfMade = duplicateShape(copied, 'b2', { newId: 'b3', mirror: true }).project;
  assert.equal(mirrorOfMade.shapes.find((s) => s.id === 'b3').madeName, true);
});
