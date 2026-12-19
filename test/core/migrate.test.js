import test from 'node:test';
import assert from 'node:assert/strict';
import { dropOldJoins, hierarchyOrder } from '../../src/core/migrate.js';
import { STARTERS, starterProject } from '../../src/core/starters.js';

const ball = (id, over = {}) => ({ id, name: id, kind: 'ball', x: 0, y: 0, z: 0, r: 6, ...over });
const ids = (shapes) => shapes.map((s) => s.id);

test('hierarchyOrder keeps an order where every part comes after what it is sewn onto', () => {
  const shapes = [ball('body'), ball('arm', { x: 7, r: 3 }), ball('far', { x: 40 })];
  assert.deepEqual(ids(hierarchyOrder(shapes)), ['body', 'arm', 'far']);
});

test('hierarchyOrder moves a host up, keeping the rest in their order', () => {
  const shapes = [
    ball('arm', { x: 7, r: 3 }),
    ball('far', { x: 40 }),
    ball('body'),
    ball('ear', { x: 4, y: 14, r: 2 }),
    ball('head', { y: 10, r: 5, join: 'piece', with: 'body' }),
  ];
  assert.deepEqual(ids(hierarchyOrder(shapes)), ['far', 'body', 'head', 'arm', 'ear']);
});

test('hierarchyOrder keeps the parts of a group together', () => {
  const shapes = [
    ball('body'),
    ball('arm', { x: 7, r: 3 }),
    ball('head', { y: 10, r: 5, join: 'piece', with: 'body' }),
  ];
  assert.deepEqual(ids(hierarchyOrder(shapes)), ['body', 'head', 'arm']);
});

test('the starters are already in order', () => {
  let n = 0;
  for (const key of STARTERS) {
    const { shapes } = starterProject(key, { newId: () => `id${n++}`, now: '2026-10-30' });
    assert.deepEqual(ids(hierarchyOrder(shapes)), ids(shapes), key);
  }
});

test('dropOldJoins turns crocheted together and worked from into an open edge', () => {
  const shapes = [
    ball('a', { join: 'together' }),
    ball('b', { join: 'fromBody' }),
    ball('c', { join: 'stuffed' }),
    ball('d', { join: 'piece', with: 'c' }),
  ];
  assert.deepEqual(
    dropOldJoins(shapes).map((s) => s.join),
    [undefined, undefined, 'stuffed', 'piece'],
  );
  assert.ok(!('join' in dropOldJoins(shapes)[0]));
});
