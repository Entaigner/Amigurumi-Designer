import test from 'node:test';
import assert from 'node:assert/strict';
import { starterProject } from '../../src/core/starters.js';
import { toPatternInput } from '../../src/core/project.js';
import { generate } from '../../src/core/pattern.js';

/** The teddy with some parts joined another way. */
function teddy(join, names, change = (s) => s) {
  let n = 0;
  const p = starterProject('teddy', { newId: () => `id${n++}`, now: 'x' });
  p.shapes = p.shapes.map((s) => (names.includes(s.name) ? change({ ...s, join }) : s));
  const { balls, options, edits, colors } = toPatternInput(p);
  return generate(balls, options, edits, colors);
}
const part = (result, name) => result.parts.find((p) => p.name === name);
const texts = (p) => p.lines.map((l) => (l.kind === 'round' ? `${l.label}: ${l.text}` : l.text));
const ARMS = ['Left arm', 'Right arm'];

test('sewn on with an open edge is the default and stays as before', () => {
  const plain = teddy('open', []);
  const open = teddy('open', ARMS);
  assert.deepEqual(
    open.parts.map((p) => texts(p)),
    plain.parts.map((p) => texts(p)),
  );
  const arm = part(open, 'Right arm');
  assert.equal(arm.closed, false);
  assert.match(arm.attachment.text, /Open edge: \d+ sts\./);
});

test('sewn on stuffed: the whole ball, closed, sewn all around where it touches', () => {
  const arm = part(teddy('stuffed', ARMS), 'Right arm');
  assert.equal(arm.closed, true);
  assert.equal(arm.rounds[arm.rounds.length - 1].count, 6);
  assert.match(
    arm.attachment.text,
    /^Sew to Body \+ Head between Rnd \d+ and Rnd \d+, right side, all around where it touches\.$/,
  );
  assert.match(texts(arm).at(-1), /^Fasten off\. Weave the tail/);
});
