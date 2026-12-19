import test from 'node:test';
import assert from 'node:assert/strict';
import { drawnRounds } from '../../src/ui/scene/part-views.js';

const round = (row) => (row ? { row } : {});

test('a piece worked in rows keeps every row in its backing (its yarn colour shows)', () => {
  const rows = {
    rounds: [round(), round({ around: false }), round({ around: false })],
  };
  assert.deepEqual(drawnRounds(rows), [0, 1, 2]);
});

test('a piece worked in the round skips its short rows in the backing', () => {
  const part = {
    rounds: [
      round(),
      round({ around: false }),
      round({ around: false }),
      round(),
      round({ around: true }),
    ],
  };
  assert.deepEqual(drawnRounds(part), [0, 3, 4]);
});

test('a plain round piece draws every round', () => {
  assert.deepEqual(drawnRounds({ rounds: [round(), round(), round()] }), [0, 1, 2]);
});

test('the real wings of the examples keep their rows; their bodies skip no whole round', async () => {
  const { starterProject } = await import('../../src/core/starters.js');
  const { toPatternInput } = await import('../../src/core/project.js');
  const { generate } = await import('../../src/core/pattern.js');
  for (const key of ['pegasus', 'miniBat', 'dragon']) {
    let n = 0;
    const p = starterProject(key, { newId: () => `i${n++}`, now: '2026-01-01T00:00:00.000Z' });
    const input = toPatternInput(p);
    const { parts } = generate(input.balls, input.options, input.edits, input.colors);
    const wing = parts.find((q) => q.name === 'Right wing');
    assert.equal(drawnRounds(wing).length, wing.rounds.length, `${key} wing`);
    assert.ok(drawnRounds(parts[0]).length > 0, `${key} body`);
  }
});
