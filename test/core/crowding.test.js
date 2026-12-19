import test from 'node:test';
import assert from 'node:assert/strict';
import { generate } from '../../src/core/pattern.js';
import { toPatternInput } from '../../src/core/project.js';
import { crowdedStitches } from '../../src/core/mesh/crowding.js';
import { nearestRows } from '../../src/core/spine.js';
import { starterProject } from '../../src/core/starters.js';

const round = (points) => ({ stitches: points.map(([x, y, z]) => ({ pos: { x, y, z } })) });

test('crowdedStitches: stitches of other rounds on top of each other, not neighbours', () => {
  const ring = (y) =>
    Array.from({ length: 12 }, (_, i) => [
      2 * Math.cos((i * Math.PI) / 6),
      y,
      2 * Math.sin((i * Math.PI) / 6),
    ]);
  assert.equal(crowdedStitches({ rounds: [round(ring(0)), round(ring(1))] }), 0);
  assert.equal(crowdedStitches({ rounds: [round(ring(0)), round(ring(0.2))] }), 24);
});

test('nearestRows: a wedge at the end of the round is worked by turning there', () => {
  const need = [0, 0, 0, 0, 0, 0, 0, 1, 1, 1];
  const { rows } = nearestRows(need);
  assert.deepEqual(
    rows.map((r) => [r.dir, r.travel, r.cols]),
    [[-1, 0, [9, 8, 7]]],
  );
  const early = nearestRows([0, 1, 1, 1, 0, 0, 0, 0, 0, 0]).rows;
  assert.deepEqual(
    early.map((r) => [r.dir, r.travel]),
    [[1, 1]],
  );
});

test('a body with a neck and head bent from it is worked in level rounds, nothing piled up', () => {
  // The rounds used to run into each other all the way up the front of the Mermaid.
  let n = 0;
  const project = starterProject('mermaid', {
    newId: () => `i${n++}`,
    now: '2026-11-02T00:00:00Z',
  });
  const { balls, options, edits, colors } = toPatternInput(project);
  const piece = generate(balls, options, edits, colors).parts.find((p) => p.balls.length > 2);
  const stitches = piece.rounds.reduce((sum, rd) => sum + rd.stitches.length, 0);
  assert.ok(crowdedStitches(piece) < 0.02 * stitches);
  assert.ok(piece.rounds.some((rd) => rd.row));
  const both = (rd) => rd.tokens.includes('inc') && rd.tokens.includes('dec');
  assert.ok(piece.rounds.filter(both).length <= 2);
  assert.deepEqual(piece.warnings, []);
});

test('a beginning that makes the stitches pile up says so', () => {
  let n = 0;
  const project = starterProject('dragon', { newId: () => `i${n++}`, now: '2026-11-02T00:00:00Z' });
  const input = toPatternInput(project);
  const piece = generate(input.balls, input.options, input.edits, input.colors).parts.find(
    (p) => p.balls.length > 2,
  );
  const front = piece.starts.find((s) => s.label === 'front of Body');
  const body = project.shapes.find((s) => s.name === 'Body');
  body.startFrom = { id: body.id, end: front.end };
  const again = toPatternInput(project);
  const moved = generate(again.balls, again.options, again.edits, again.colors).parts.find(
    (p) => p.balls.length > 2,
  );
  assert.ok(
    moved.warnings.some((w) => w.includes('pile up')),
    moved.startKey,
  );
});
