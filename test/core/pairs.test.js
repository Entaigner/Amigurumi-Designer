import test from 'node:test';
import assert from 'node:assert/strict';
import { createProject, parseProject } from '../../src/core/project.js';
import { linkPair, mirrorPatch, partnerOf, unlinkPair } from '../../src/core/pairs.js';
import { deleteShape, duplicateShape, patchShape } from '../../src/core/project-ops.js';

const NOW = '2026-10-28T12:00:00.000Z';
const ball = (id, name, x, y, r, extra = {}) => ({
  id,
  name,
  kind: 'ball',
  x,
  y,
  z: 0,
  r,
  ...extra,
});
const paired = () =>
  createProject({
    shapes: [
      ball('body', 'Body', 0, 0, 6),
      ball('ra', 'Right arm', 7, 2, 2.5, { pair: 'arms' }),
      ball('la', 'Left arm', -7, 2, 2.5, { pair: 'arms' }),
    ],
    now: NOW,
  });
const byId = (p, id) => p.shapes.find((s) => s.id === id);
const ids = (p) => p.shapes.map((s) => s.id);

test('partnerOf finds the other shape of a pair, and nothing for single shapes', () => {
  const p = paired();
  assert.equal(partnerOf(p, 'ra').id, 'la');
  assert.equal(partnerOf(p, 'la').id, 'ra');
  assert.equal(partnerOf(p, 'body'), null);
  assert.equal(partnerOf(p, 'nope'), null);
});

test('linkPair and unlinkPair set and remove the pair on both shapes', () => {
  const p = unlinkPair(paired(), 'arms');
  assert.equal(partnerOf(p, 'ra'), null);
  assert.ok(!('pair' in byId(p, 'la')));
  assert.equal(partnerOf(linkPair(p, 'ra', 'la', 'x'), 'ra').id, 'la');
});

test('mirrorPatch flips x and copies height, depth and size, not names', () => {
  assert.deepEqual(mirrorPatch({ x: 3, y: 1, z: 2, r: 4, name: 'Right arm' }), {
    x: -3,
    y: 1,
    z: 2,
    r: 4,
  });
  assert.deepEqual(mirrorPatch({ x: 0 }), { x: 0 });
});

test('with symmetry, changing one arm changes the other in mirror image', () => {
  const p = patchShape(paired(), 'la', { x: -8, y: 3, r: 3 }, { symmetry: true });
  assert.deepEqual([byId(p, 'la').x, byId(p, 'la').y, byId(p, 'la').r], [-8, 3, 3]);
  assert.deepEqual([byId(p, 'ra').x, byId(p, 'ra').y, byId(p, 'ra').r], [8, 3, 3]);
  assert.equal(byId(p, 'ra').name, 'Right arm');
});

test('without symmetry only the patched shape changes', () => {
  const p = patchShape(paired(), 'la', { y: 5 });
  assert.equal(byId(p, 'la').y, 5);
  assert.equal(byId(p, 'ra').y, 2);
});

test('moving a paired shape onto the centre line puts its partner there too', () => {
  const p = patchShape(paired(), 'la', { x: 0, z: 0 }, { symmetry: true });
  assert.equal(byId(p, 'ra').x, 0);
  assert.equal(partnerOf(p, 'la').id, 'ra');
});

test('deleting with symmetry removes both shapes of the pair', () => {
  assert.deepEqual(ids(deleteShape(paired(), 'la', { symmetry: true })), ['body']);
});

test('deleting without symmetry keeps the partner as a single shape', () => {
  const p = deleteShape(paired(), 'la');
  assert.deepEqual(ids(p), ['body', 'ra']);
  assert.ok(!('pair' in byId(p, 'ra')));
});

test('a mirror copy of a single shape becomes its pair; plain copies are never paired', () => {
  const single = unlinkPair(paired(), 'arms');
  const mirrored = duplicateShape(single, 'la', { newId: 'copy', mirror: true });
  assert.equal(partnerOf(mirrored.project, 'la').id, 'copy');
  const plain = duplicateShape(paired(), 'la', { newId: 'copy', mirror: false });
  assert.ok(!('pair' in byId(plain.project, 'copy')));
  assert.equal(partnerOf(plain.project, 'la').id, 'ra');
});

test('loading keeps a valid pair and drops pair values without exactly two shapes', () => {
  const data = paired();
  data.shapes.push(ball('tail', 'Tail', 0, -2, 2, { pair: 'lonely' }));
  for (const [id, x] of [
    ['e1', 3],
    ['e2', -3],
    ['e3', 0],
  ]) {
    data.shapes.push(ball(id, 'Ear', x, 9, 1.5, { pair: 'three' }));
  }
  const res = parseProject(JSON.parse(JSON.stringify(data)), NOW);
  assert.ok(res.ok);
  assert.equal(partnerOf(res.project, 'ra').id, 'la');
  for (const id of ['tail', 'e1', 'e2', 'e3']) assert.ok(!('pair' in byId(res.project, id)), id);
});
