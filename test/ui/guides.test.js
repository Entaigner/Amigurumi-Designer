import test from 'node:test';
import assert from 'node:assert/strict';
import {
  GRID_MAJOR,
  GRID_MIN_HALF,
  GRID_STEP,
  gridHalf,
  gridSegments,
} from '../../src/ui/scene/guides.js';

const ball = (x, y, z, r) => ({ id: 'b', name: 'B', kind: 'ball', x, y, z, r });

test('the sheets are never smaller than the smallest size', () => {
  assert.equal(gridHalf([]), GRID_MIN_HALF);
  assert.equal(gridHalf([ball(0, 0, 0, 5)]), GRID_MIN_HALF);
});

test('the sheets hold a part far out, rounded up to a stronger line', () => {
  // 25 + 3 + margin 4 = 32 → 40
  assert.equal(gridHalf([ball(0, 0, 0, 5), ball(0, -25, 0, 3)]), 40);
  const half = gridHalf([ball(31, 0, 0, 5)]);
  assert.equal(half % GRID_MAJOR, 0);
  assert.ok(half >= 31 + 5);
});

test('a sheet has a line every step both ways, stronger ones every major step, none on 0', () => {
  const half = 20;
  const { minor, major } = gridSegments(half, 'xz');
  const lines = (flat) => flat.length / 6;
  const perWay = (2 * half) / GRID_STEP; // -20…20 without 0
  assert.equal(lines(minor) + lines(major), 2 * perWay);
  assert.equal(lines(major), 2 * ((2 * half) / GRID_MAJOR));
  for (let i = 1; i < minor.length; i += 3) assert.equal(minor[i], 0, 'xz lies at height 0');
  const onZero = [];
  for (let i = 0; i < major.length; i += 6)
    if (major[i] === 0 && major[i + 3] === 0) onZero.push(i);
  assert.deepEqual(onZero, [], 'no line along the middle');
});

test('each sheet lies in its own plane', () => {
  const zeroAt = { xy: 2, yz: 0, xz: 1 };
  for (const [plane, axis] of Object.entries(zeroAt)) {
    const { minor } = gridSegments(10, plane);
    for (let i = axis; i < minor.length; i += 3) assert.equal(minor[i], 0, plane);
  }
});
