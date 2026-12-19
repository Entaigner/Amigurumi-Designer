import test from 'node:test';
import assert from 'node:assert/strict';
import { setShapeKind } from '../../src/core/add-shape.js';
import {
  outlineFromStitches,
  outlineInStitches,
  setOutline,
  withOutline,
} from '../../src/core/outline-ops.js';
import {
  outlineFrame,
  pathsOf,
  sectionAt,
  STARTING_OUTLINES,
  surfaceAt,
} from '../../src/core/outline.js';
import { createProject } from '../../src/core/project.js';
import { duplicateShape } from '../../src/core/project-ops.js';
import { alongLine, centreOf } from '../../src/core/shape-geometry.js';

const NOW = '2026-11-02T00:00:00.000Z';
const egg = {
  id: 'e',
  name: 'Egg',
  kind: 'egg',
  x: 0,
  y: 0,
  z: 0,
  r: 5,
  end: { dx: 0, dy: 4, dz: 0, r: 3 },
};
const near = (a, b, d = 0.15) => Math.abs(a - b) <= d;

test('a plain shape gets an outline that looks the same', () => {
  const shaped = withOutline(egg);
  const line = { origin: centreOf(egg), axis: { x: 0, y: 1, z: 0 } };
  const [before, after] = [alongLine(egg, line), alongLine(shaped, line)];
  for (let t = before.min + 0.5; t < before.max; t += 1)
    assert.ok(near(before.radiusAt(t), after.radiusAt(t), 0.4), `at ${t}`);
});

test('a part turned into a wing is flat, worked in rows, in the same place', () => {
  const project = createProject({ shapes: [egg], now: NOW });
  const [wing] = setShapeKind(project, 'e', 'wing').shapes;
  assert.equal(wing.kind, 'wing');
  assert.equal(wing.section, 'flat1');
  assert.equal(wing.worked, 'rows');
  const [a, b] = [centreOf(egg), centreOf(wing)];
  assert.ok(near(a.y, b.y) && near(a.x, b.x));
  const [ball] = setShapeKind({ ...project, shapes: [wing] }, 'e', 'ball').shapes;
  assert.ok(!('outline' in ball) && !('section' in ball), 'back to a plain ball');
});

test('the outline editor works in stitches; a taller outline makes a longer part', () => {
  const project = createProject({ shapes: [withOutline(egg)], now: NOW });
  const sides = outlineInStitches(project.shapes[0]);
  const taller = {
    right: sides.right.map((q) => ({ ...q, y: q.y * 2 })),
    left: null,
  };
  const change = outlineFromStitches(taller);
  const [part] = setOutline(project, 'e', change).shapes;
  const before = Math.hypot(project.shapes[0].end.dx, project.shapes[0].end.dy);
  assert.ok(near(Math.hypot(part.end.dx, part.end.dy), 2 * before, 0.05));
  assert.equal(part.x, project.shapes[0].x, 'the start stays');
});

test('a mirrored partner gets the outline mirrored', () => {
  const right = { ...withOutline(egg), id: 'r', x: 4, pair: 'p' };
  const left = { ...withOutline(egg), id: 'l', x: -4, pair: 'p' };
  const project = createProject({ shapes: [right, left], now: NOW });
  const next = setOutline(project, 'r', { section: 'flat1', spin: 20 }, { symmetry: true });
  const l = next.shapes.find((s) => s.id === 'l');
  assert.equal(l.section, 'flat1');
  assert.equal(l.x, -4);
  assertMirrored(
    next.shapes.find((s) => s.id === 'r'),
    l,
  );
});

/** Surface points of an outline part, on a grid along it and round it. */
function surface(s) {
  const frame = outlineFrame(s);
  const paths = pathsOf(s);
  const out = [];
  for (let i = 0; i <= 12; i++) {
    const y = (frame.length * i) / 12;
    const section = sectionAt(s, paths, y, frame);
    for (let k = 0; k < 72; k++) out.push(surfaceAt(s, frame, section, y, (k * Math.PI) / 36).p);
  }
  return out;
}

/** Every surface point of `b` is the mirror (x → -x) of one of `a`'s, and the other way round. */
function assertMirrored(a, b) {
  const [pa, pb] = [surface(a), surface(b)];
  const gap = (p, set) => Math.min(...set.map((q) => Math.hypot(p.x + q.x, p.y - q.y, p.z - q.z)));
  for (const p of pa) assert.ok(gap(p, pb) < 0.05, `${JSON.stringify(p)} has no mirror`);
  for (const p of pb) assert.ok(gap(p, pa) < 0.05, `${JSON.stringify(p)} has no mirror`);
}

const wing = (id, x, end, extra = {}) => ({
  id,
  name: id,
  kind: 'wing',
  x,
  y: 2,
  z: 1,
  r: 2,
  end,
  ...structuredClone(STARTING_OUTLINES.wing),
  worked: 'rows',
  curve: 0.6,
  spin: 20,
  ...extra,
});

for (const [label, end] of [
  ['pointing out and up', { dx: 3, dy: 2, dz: -1, r: 0.5 }],
  ['pointing backwards', { dx: 0.5, dy: 0.2, dz: -4, r: 0.5 }],
]) {
  test(`a mirror copy of a wing ${label} is its mirror image`, () => {
    const project = createProject({ shapes: [wing('w', 3, end)], now: NOW });
    const copied = duplicateShape(project, 'w', { newId: 'w2', mirror: true }).project;
    const [a, b] = ['w', 'w2'].map((id) => copied.shapes.find((s) => s.id === id));
    assert.equal(b.x, -3);
    assertMirrored(a, b);
  });

  test(`a wing's partner ${label} changes as its mirror image`, () => {
    const right = wing('r', 3, end, { pair: 'p' });
    const left = { ...wing('l', -3, { ...end, dx: -end.dx }), pair: 'p' };
    const project = createProject({ shapes: [right, left], now: NOW });
    const next = setOutline(project, 'r', { spin: -50 }, { symmetry: true });
    assertMirrored(...['r', 'l'].map((id) => next.shapes.find((s) => s.id === id)));
  });
}
