import test from 'node:test';
import assert from 'node:assert/strict';
import { stitchPoints } from '../../src/core/geometry.js';
import { generate } from '../../src/core/pattern.js';
import { createProject, toPatternInput } from '../../src/core/project.js';
import { BRUSH_SIZES, PATCH_REACH, brushTargets, refKey } from '../../src/ui/brush.js';

const NOW = '2026-10-28T12:00:00.000Z';
const ball = (id, x, y, r) => ({ id, name: id, kind: 'ball', x, y, z: 0, r });

function setup(shapes) {
  const project = createProject({ shapes, now: NOW });
  const { balls, options, edits } = toPatternInput(project);
  const result = generate(balls, options, edits);
  return new Map(result.parts.map((p) => [p.id, stitchPoints(p)]));
}

const points = setup([ball('body', 0, 0, 6), ball('arm', 7, 0, 2)]);
const body = points.get('body');
const middleRound = Math.ceil(Math.max(...body.map((p) => p.round)) / 2);
const hitPoint = body.find((p) => p.round === middleRound && p.index === 3);
const hit = { partId: 'body', round: hitPoint.round, index: hitPoint.index };

test('brush sizes are one stitch, a small patch and a whole round', () => {
  assert.deepEqual(BRUSH_SIZES, ['stitch', 'patch', 'round']);
});

test('one stitch: only the touched stitch', () => {
  assert.deepEqual(brushTargets(points, hit, 'stitch'), [hit]);
});

test('whole round: every stitch of that round of that part', () => {
  const targets = brushTargets(points, hit, 'round');
  const count = body.filter((p) => p.round === hit.round).length;
  assert.equal(targets.length, count);
  assert.ok(targets.every((t) => t.partId === 'body' && t.round === hit.round));
});

test('small patch: neighbours in its own and the next rounds, all within reach', () => {
  const targets = brushTargets(points, hit, 'patch');
  const rounds = new Set(targets.map((t) => t.round));
  assert.ok(targets.length > 3, `${targets.length} stitches`);
  assert.ok(rounds.has(hit.round - 1) && rounds.has(hit.round + 1));
  for (const t of targets) {
    const p = body.find((s) => s.round === t.round && s.index === t.index);
    const d = Math.hypot(p.x - hitPoint.x, p.y - hitPoint.y, p.z - hitPoint.z);
    assert.ok(d <= PATCH_REACH);
  }
});

test('small patch stays on the touched part', () => {
  const arm = points.get('arm');
  const edge = arm.reduce((a, p) => (p.x < a.x ? p : a));
  const targets = brushTargets(
    points,
    { partId: 'arm', round: edge.round, index: edge.index },
    'patch',
  );
  assert.ok(targets.length > 0);
  assert.ok(targets.every((t) => t.partId === 'arm'));
});

test('an unknown part or stitch touches nothing', () => {
  assert.deepEqual(brushTargets(points, { partId: 'nope', round: 1, index: 0 }, 'round'), []);
  assert.deepEqual(brushTargets(points, { partId: 'body', round: 999, index: 0 }, 'stitch'), []);
});

test('stitch keys tell stitches apart', () => {
  const keys = brushTargets(points, hit, 'round').map(refKey);
  assert.equal(new Set(keys).size, keys.length);
  assert.equal(refKey(hit), `body/${hit.round}/${hit.index}`);
});
