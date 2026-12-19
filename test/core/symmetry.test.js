import test from 'node:test';
import assert from 'node:assert/strict';
import { stitchPoints } from '../../src/core/geometry.js';
import { generate } from '../../src/core/pattern.js';
import { createProject, toPatternInput } from '../../src/core/project.js';
import { MIRROR_REACH, mirrorStitchTargets } from '../../src/core/symmetry.js';

const NOW = '2026-10-28T12:00:00.000Z';
const ball = (id, x, y, r, extra = {}) => ({
  id,
  name: id,
  kind: 'ball',
  x,
  y,
  z: 0,
  r,
  ...extra,
});

function setup(shapes) {
  const project = createProject({ shapes, now: NOW });
  const { balls, options, edits } = toPatternInput(project);
  const result = generate(balls, options, edits);
  const points = new Map(result.parts.map((p) => [p.id, stitchPoints(p)]));
  return { project, result, points };
}
const pointOf = (points, t) =>
  points.get(t.partId).find((p) => p.round === t.round && p.index === t.index);
const refOf = (p) => ({ partId: p.part, round: p.round, index: p.index });

test('a stitch on one side of a centre piece gets its mirror stitch on the same piece', () => {
  const { project, result, points } = setup([ball('head', 0, 0, 6)]);
  const side = points.get('head').find((p) => p.round === 6 && p.x > 3);
  const out = mirrorStitchTargets(project, result, points, [refOf(side)]);
  assert.equal(out.length, 2);
  const mirror = pointOf(points, out[1]);
  assert.ok(Math.hypot(mirror.x + side.x, mirror.y - side.y, mirror.z - side.z) < MIRROR_REACH);
});

test('a stitch on a paired arm gets its mirror stitch on the other arm', () => {
  const { project, result, points } = setup([
    ball('body', 0, 0, 6),
    ball('ra', 7, 2, 2.5, { pair: 'arms' }),
    ball('la', -7, 2, 2.5, { pair: 'arms' }),
  ]);
  const out = mirrorStitchTargets(project, result, points, [refOf(points.get('la')[10])]);
  assert.deepEqual(
    out.map((t) => t.partId),
    ['la', 'ra'],
  );
});

test('a stitch whose mirror is itself is not doubled', () => {
  const { project, result, points } = setup([ball('head', 0, 0, 6)]);
  const centre = points.get('head').find((p) => p.round === 1);
  const self = { ...centre, x: 0 };
  const pts = new Map([['head', points.get('head').map((p) => (p === centre ? self : p))]]);
  const out = mirrorStitchTargets(project, result, pts, [refOf(self)]);
  assert.deepEqual(out, [refOf(self)]);
});

test('an unpaired appendage keeps its targets unchanged', () => {
  const { project, result, points } = setup([ball('body', 0, 0, 6), ball('tail', 7, 0, 2)]);
  const targets = [refOf(points.get('tail')[5])];
  assert.deepEqual(mirrorStitchTargets(project, result, points, targets), targets);
});
