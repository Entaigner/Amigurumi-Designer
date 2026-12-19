import test from 'node:test';
import assert from 'node:assert/strict';
import { generate } from '../../src/core/pattern.js';
import { stitchPoints } from '../../src/core/geometry.js';
import {
  FALL,
  FRAMES,
  IN_HAND,
  createSettling,
  framesReady,
  partShape,
  workSettling,
} from '../../src/core/settling.js';

const pointsOf = (result) => new Map(result.parts.map((p) => [p.id, stitchPoints(p)]));
/** A body standing on its end, with a head sewn on at x, z (on top: 0, 0); both stuffed. */
const stuff = { at: [1], firm: 0.5 };
const toy = (x, z) =>
  generate([
    { id: 'b', name: 'Body', x: 0, y: 0, z: 0, r: 4, end: { dx: 0, dy: 9, dz: 0, r: 4 }, stuff },
    { id: 'h', name: 'Head', x, y: 14, z, r: 5, stuff },
  ]);
/** Settled to the end. */
function settled(result) {
  const s = createSettling(result.parts, pointsOf(result));
  while (!workSettling(s, 50));
  return s;
}
const lowest = (pts) => Math.min(...pts.map((p) => p.y));
const highest = (pts) => Math.max(...pts.map((p) => p.y));

test('worked out step by step: the design first, stuffed in the hand, then on the table', () => {
  const result = toy(0, 5);
  const s = createSettling(result.parts, pointsOf(result));
  assert.equal(framesReady(s), 1);
  assert.equal(partShape(s, 'b', 1), null);
  assert.equal(workSettling(s, 10), false);
  assert.equal(framesReady(s), 11);
  const design = partShape(s, 'b', 0);
  assert.equal(design.length, stitchPoints(result.parts[0]).length + 2, 'stitches, centre, end');
  assert.deepEqual(design[0], {
    x: Math.fround(design[0].x),
    y: Math.fround(design[0].y),
    z: Math.fround(design[0].z),
  });
  while (!workSettling(s, 100));
  assert.equal(framesReady(s), FRAMES);
  // In the hand nothing falls.
  assert.ok(Math.abs(lowest(partShape(s, 'b', IN_HAND)) - lowest(design)) < 1);
});

test('no gravity: the toy comes down as a whole onto the ground and keeps its shape', () => {
  // A heavy head put far forward would tip the toy over with gravity.
  const result = toy(0, 5);
  const s = settled(result);
  const end = FRAMES - 1;
  const all = (k) => [...partShape(s, 'b', k), ...partShape(s, 'h', k)];
  const ground = lowest(all(IN_HAND)) - FALL;
  assert.ok(Math.abs(lowest(all(end)) - ground) < 1e-3, 'it rests on the ground');
  assert.ok(lowest(all(IN_HAND + 5)) > ground, 'it is still falling');
  for (let k = IN_HAND; k < end; k++) assert.ok(lowest(all(k + 1)) >= ground - 1e-3);
  const height = (k) => highest(all(k)) - lowest(all(k));
  assert.ok(Math.abs(height(end) - height(IN_HAND)) < 1, `${height(IN_HAND)} → ${height(end)}`);
  const headZ = (k) =>
    partShape(s, 'h', k).reduce((sum, p) => sum + p.z, 0) / partShape(s, 'h', k).length;
  assert.ok(Math.abs(headZ(end) - headZ(IN_HAND)) < 1, 'the head has not tipped');
});
