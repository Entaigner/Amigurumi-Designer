import test from 'node:test';
import assert from 'node:assert/strict';
import { startChoices } from '../../src/ui/group-card.js';

const at = { x: 0, y: 0, z: 0 };
const starts = [
  { key: 'a:0', label: 'bottom of Body', at },
  { key: 'b:1', label: 'top of Head', at },
];

test('start choices: every place the group can start, the one in use pressed', () => {
  const piece = /** @type {any} */ ({ startNote: 'Start at …', starts, startKey: 'b:1' });
  assert.deepEqual(
    startChoices(piece).map((c) => [c.key, c.label, c.pressed]),
    [
      ['a:0', 'bottom of Body', false],
      ['b:1', 'top of Head', true],
    ],
  );
});

test('start choices: none without a choice to make', () => {
  assert.deepEqual(startChoices(null), []);
  assert.deepEqual(
    startChoices(/** @type {any} */ ({ starts, startKey: 'a:0' })),
    [],
    'ends look the same',
  );
  assert.deepEqual(
    startChoices(
      /** @type {any} */ ({ startNote: 'x', starts: starts.slice(0, 1), startKey: 'a:0' }),
    ),
    [],
    'one place only',
  );
});
