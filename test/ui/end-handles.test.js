import test from 'node:test';
import assert from 'node:assert/strict';
import { knobPlace } from '../../src/ui/end-handles.js';

const near = (p, q) => Math.abs(p.x - q.x) < 1e-9 && Math.abs(p.y - q.y) < 1e-9;

test('a ring knob sits on the ring, across the part, on the upper side', () => {
  const a = { x: 100, y: 100 };
  assert.ok(near(knobPlace(a, { x: 200, y: 100 }, 50, 34), { x: 100, y: 50 }), 'lying: above');
  assert.ok(near(knobPlace(a, { x: 0, y: 100 }, 50, 34), { x: 100, y: 50 }), 'either way round');
  assert.ok(near(knobPlace(a, { x: 100, y: 300 }, 50, 34), { x: 150, y: 100 }), 'upright: right');
  assert.ok(near(knobPlace(a, { x: 100, y: 0 }, 50, 34), { x: 150, y: 100 }));
  assert.ok(near(knobPlace(a, a, 50, 34), { x: 150, y: 100 }), 'seen end-on: right');
});

test('a ring knob keeps its distance from the dot on a small part', () => {
  const k = knobPlace({ x: 0, y: 0 }, { x: 100, y: 0 }, 10, 34);
  assert.ok(near(k, { x: 0, y: -34 }));
});
