import test from 'node:test';
import assert from 'node:assert/strict';
import { generate } from '../../src/core/pattern.js';
import { summarizeChange } from '../../src/ui/change-summary.js';

const ball = (id, name, y, r) => ({ id, name, x: 0, y, z: 0, r });
const body = ball('b', 'Body', 0, 6);

test('no change gives no message', () => {
  const before = generate([body], {}, []);
  assert.equal(summarizeChange(before, generate([body], {}, [])), null);
  assert.equal(summarizeChange(null, before), null);
});

test('a part with a different number of rounds is named with its new count', () => {
  const before = generate([body], {}, []);
  const after = generate([{ ...body, r: 9 }], {}, []);
  const rounds = after.parts[0].rounds.length;
  assert.notEqual(rounds, before.parts[0].rounds.length);
  assert.equal(summarizeChange(before, after), `Body: now ${rounds} rounds`);
});

test('a new part is named', () => {
  const before = generate([body], {}, []);
  const after = generate([body, { ...ball('h', 'Head', 10, 5), connectedTo: 'b' }], {}, []);
  assert.match(summarizeChange(before, after), /^Body \+ Head: now \d+ rounds$/);
});
