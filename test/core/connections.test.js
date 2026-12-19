import test from 'node:test';
import assert from 'node:assert/strict';
import {
  centreLineGroups,
  connectCentreLine,
  connectedGroups,
} from '../../src/core/connections.js';
import { DEFAULTS } from '../../src/core/pattern.js';

const ball = (id, x, y, r, over = {}) => ({ id, name: id, kind: 'ball', x, y, z: 0, r, ...over });
const ids = (groups) => groups.map((g) => g.map((b) => b.id));

test('the centre line groups overlapping balls bottom to top, and leaves out the rest', () => {
  const balls = [ball('head', 0, 10, 5), ball('arm', 7, 0, 2), ball('body', 0, 0, 7)];
  assert.deepEqual(ids(centreLineGroups(balls, DEFAULTS)), [['body', 'head']]);
  const apart = [ball('a', 0, 0, 4), ball('b', 0, 20, 4)];
  assert.deepEqual(ids(centreLineGroups(apart, DEFAULTS)), [['a'], ['b']]);
});

test('connectCentreLine connects each ball to the lower one it overlaps most', () => {
  const shapes = [
    ball('head', 0, 15, 5),
    ball('body', 0, 0, 7),
    ball('neck', 0, 8, 3, { join: 'stuffed' }),
    ball('arm', 7, 0, 2, { join: 'stuffed' }),
    ball('far', 0, 40, 3),
  ];
  const out = connectCentreLine(shapes);
  const byId = Object.fromEntries(out.map((s) => [s.id, s]));
  assert.equal(byId.body.join, undefined);
  assert.deepEqual([byId.neck.join, byId.neck.with], ['piece', 'body']);
  assert.deepEqual([byId.head.join, byId.head.with], ['piece', 'neck']);
  assert.equal(byId.arm, shapes[3]);
  assert.equal(byId.far, shapes[4]);
  assert.deepEqual(
    out.map((s) => s.id),
    shapes.map((s) => s.id),
  );
});

test('connectedGroups follows links, ignores unknown ids and self-links, survives cycles', () => {
  const balls = [
    ball('a', 0, 0, 5),
    ball('b', 0, 8, 4, { connectedTo: 'a' }),
    ball('c', 9, 0, 2, { connectedTo: 'gone' }),
    ball('d', 0, 30, 3, { connectedTo: 'd' }),
    ball('e', 0, 40, 3, { connectedTo: 'f' }),
    ball('f', 0, 44, 3, { connectedTo: 'e' }),
  ];
  assert.deepEqual(ids(connectedGroups(balls)), [['a', 'b'], ['c'], ['d'], ['e', 'f']]);
});
