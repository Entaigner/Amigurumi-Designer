import test from 'node:test';
import assert from 'node:assert/strict';
import {
  alongLine,
  boundingRadius,
  bounds,
  centreOf,
  distanceField,
  distanceGradient,
  overlap,
  radiusAlong,
  signedDistance,
  surfacePoint,
} from '../../src/core/shape-geometry.js';
import { normalize } from '../../src/core/vector.js';

// The hull of two spheres is the union of the spheres along the segment, radii in between.
const STEPS = 2000;
const sphereAt = (s, f) => ({
  c: { x: s.x + s.end.dx * f, y: s.y + s.end.dy * f, z: s.z + s.end.dz * f },
  r: s.r + (s.end.r - s.r) * f,
});
const bruteDistance = (p, s) => {
  let best = Infinity;
  for (let i = 0; i <= STEPS; i++) {
    const { c, r } = sphereAt(s, i / STEPS);
    best = Math.min(best, Math.hypot(p.x - c.x, p.y - c.y, p.z - c.z) - r);
  }
  return best;
};
const bruteRadius = (ra, rb, d, t) => {
  let best = 0;
  for (let i = 0; i <= STEPS; i++) {
    const f = i / STEPS;
    const r = ra + (rb - ra) * f;
    best = Math.max(best, Math.sqrt(Math.max(0, r * r - (t - d * f) ** 2)));
  }
  return best;
};

const cone = { x: 1, y: 2, z: -1, r: 4, end: { dx: 3, dy: 8, dz: 2, r: 1.5 } };
const tube = { x: 0, y: 0, z: 0, r: 2, end: { dx: 10, dy: 0, dz: 0, r: 2 } };
const ball = { x: 3, y: 1, z: 2, r: 5 };
const close = (a, b, eps = 1e-3) => assert.ok(Math.abs(a - b) < eps, `${a} ≉ ${b}`);

test('radiusAlong matches the union of spheres; one end equals a ball', () => {
  for (const [ra, rb, d] of [
    [4, 1.5, 9],
    [2, 2, 10],
    [1, 3, 5],
    [5, 1, 2], // the small sphere lies inside the big one
  ]) {
    for (let t = -ra - 1; t <= d + rb + 1; t += 0.37)
      close(radiusAlong(ra, rb, d, t), bruteRadius(ra, rb, d, t));
  }
  for (const t of [-5, -2.5, 0, 1, 4.9])
    assert.equal(radiusAlong(5, 5, 0, t), Math.sqrt(Math.max(0, 25 - t * t)));
});

test('signedDistance is the distance outside and negative inside', () => {
  for (const s of [cone, tube]) {
    for (let i = 0; i < 200; i++) {
      const p = { x: Math.sin(i) * 12, y: Math.cos(i * 1.3) * 12 + 4, z: Math.sin(i * 0.7) * 12 };
      const brute = bruteDistance(p, s);
      if (brute > 0) close(signedDistance(p, s), brute);
      else assert.ok(signedDistance(p, s) <= 1e-9);
    }
  }
  close(signedDistance({ x: 3, y: 1, z: 9 }, ball), 2, 1e-12);
});

test('surfacePoint lies on the surface; for a ball exactly at distance r', () => {
  for (const s of [cone, tube]) {
    for (let i = 0; i < 50; i++) {
      const dir = normalize({ x: Math.sin(i), y: Math.cos(i * 2.1), z: Math.sin(i * 3.3) });
      close(signedDistance(surfacePoint(s, dir), s), 0, 1e-6);
    }
  }
  assert.deepEqual(surfacePoint(ball, { x: 0, y: 1, z: 0 }), { x: 3, y: 6, z: 2 });
});

test('centre, bounds and bounding radius', () => {
  assert.deepEqual(centreOf(tube), { x: 5, y: 0, z: 0 });
  assert.deepEqual(bounds(tube), { min: { x: -2, y: -2, z: -2 }, max: { x: 12, y: 2, z: 2 } });
  assert.equal(boundingRadius(tube), 7);
  assert.equal(boundingRadius(ball), 5);
  assert.deepEqual(bounds(ball), { min: { x: -2, y: -4, z: -3 }, max: { x: 8, y: 6, z: 7 } });
});

test('overlap: exact for balls, sampled for two-ended shapes', () => {
  const other = { x: 3, y: 9, z: 2, r: 4 };
  assert.equal(overlap(ball, other), 1);
  assert.equal(overlap(other, ball), 1);
  const across = { x: 5, y: -5, z: 0, r: 1, end: { dx: 0, dy: 10, dz: 0, r: 1 } };
  close(overlap(tube, across), 3);
  close(overlap({ x: 5, y: 4, z: 0, r: 1 }, tube), -1);
});

test('alongLine gives the span and cross-section along a line through the shape', () => {
  const line = { origin: { x: -10, y: 0, z: 0 }, axis: { x: 1, y: 0, z: 0 } };
  const s = alongLine(tube, line);
  assert.deepEqual([s.min, s.max], [8, 22]);
  close(s.radiusAt(15), 2);
  const backwards = alongLine({ ...tube, x: 10, end: { dx: -10, dy: 0, dz: 0, r: 1 } }, line);
  assert.deepEqual([backwards.min, backwards.max], [9, 22]);
  close(backwards.radiusAt(10.5), bruteRadius(1, 2, 10, 0.5));
});

test('distanceGradient is the numerical gradient of distanceField, null on an outline shape', () => {
  const e = 1e-5;
  for (const s of [cone, tube, ball, { ...cone, end: { ...cone.end, r: 9 } }]) {
    const f = distanceField(s);
    const g = distanceGradient(s);
    for (let i = 0; i < 300; i++) {
      const p = { x: Math.sin(i) * 12, y: Math.cos(i * 1.3) * 12 + 4, z: Math.sin(i * 0.7) * 12 };
      const n = g(p.x, p.y, p.z);
      assert.ok(n, 'defined away from the axis');
      close(n.x, (f(p.x + e, p.y, p.z) - f(p.x - e, p.y, p.z)) / (2 * e), 1e-4);
      close(n.y, (f(p.x, p.y + e, p.z) - f(p.x, p.y - e, p.z)) / (2 * e), 1e-4);
      close(n.z, (f(p.x, p.y, p.z + e) - f(p.x, p.y, p.z - e)) / (2 * e), 1e-4);
    }
  }
  assert.equal(distanceGradient(ball)(ball.x, ball.y, ball.z), null);
  assert.equal(distanceGradient({ ...ball, outline: [] })(0, 0, 0), null);
});
