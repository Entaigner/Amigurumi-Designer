import test from 'node:test';
import assert from 'node:assert/strict';
import { generate } from '../../src/core/pattern.js';
import { argumentsOf, createTranslator, flatten } from '../../src/ui/i18n/i18n.js';
import { MESSAGES, STRINGS, listOr } from '../../src/ui/strings.js';

/** Computer words that must never reach the user ("Not fine"). */
export const FORBIDDEN_WORDS = [
  'x',
  'y',
  'z',
  'centre line',
  'center line',
  'appendage',
  'mode',
  'render',
  'quality',
  'file format',
  'json',
  'browser',
  'cache',
  'offline',
  'install',
  'pwa',
  'settings',
  'error',
];
const SAMPLE = 'Sample';

/**
 * Sample values for a message: one set per option of its choices, so every branch is shown
 * (texts get SAMPLE, numbers 1 and 2 by turns, choices each of their options).
 * @param {string} message
 * @returns {Record<string, string|number>[]}
 */
export function sampleValues(message) {
  const args = argumentsOf(message);
  const sets = Math.max(2, ...args.map((a) => a.options?.length ?? 0));
  return Array.from({ length: sets }, (_, i) =>
    Object.fromEntries(
      args.map((a) => [
        a.name,
        a.kind === 'text'
          ? SAMPLE
          : a.kind === 'select'
            ? a.options[i % a.options.length]
            : 1 + (i % 2),
      ]),
    ),
  );
}

/** Every English text, each message filled with its sample values. */
function texts() {
  const base = flatten(MESSAGES);
  const { t } = createTranslator({ lang: 'en', base });
  return Object.entries(base).flatMap(([key, message]) =>
    sampleValues(message).map((v) => t(key, v)),
  );
}

function assertPlainWords(text) {
  // Names of keys, as in "Ctrl+Y" and "Y Yarn brush", are not the words meant here.
  const words = text.replace(/Ctrl\+[A-Z]/g, '').replace(/\b[A-Z] (?=[A-Z])/g, '');
  for (const word of FORBIDDEN_WORDS) {
    const re = new RegExp(`(^|[^\\p{L}])${word}([^\\p{L}]|$)`, 'iu');
    assert.ok(!re.test(words), `"${word}" in: ${text}`);
  }
}

test('UI texts use crochet words, no computer words', () => {
  const all = texts();
  assert.ok(all.length > 100);
  for (const text of all) assertPlainWords(text);
});

test('warnings from the pattern use crochet words', () => {
  const ball = (id, x, y, r, connectedTo) => ({ id, name: id, x, y, z: 0, r, connectedTo });
  const designs = [
    [ball('body', 0, 0, 6), ball('tail', 15, 0, 2)], // not touching
    [ball('body', 0, 0, 6), ball('tail', 7.9, 0, 2)], // barely touching
    [ball('body', 0, 0, 6), ball('head', 0, 11.6, 6, 'body')], // thin neck
    [ball('body', 0, 0, 6), ball('head', 0, 20, 6, 'body')], // connected, apart
    [ball('body', 0, 0, 6), ball('leg', 4, -6, 2, 'body'), ball('arm', -4, -6, 2, 'body')], // a fork: no warning
  ];
  const warnings = designs.flatMap((balls) =>
    generate(balls, {}, []).parts.flatMap((p) => p.warnings),
  );
  assert.ok(warnings.length >= 4, warnings.join(' | '));
  for (const text of warnings) assertPlainWords(text);
});

test('texts with values read as before', () => {
  assert.equal(STRINGS.menubar.undo, 'Undo');
  assert.equal(STRINGS.help.areas[0][0], 'Tools');
  assert.equal(STRINGS.parts.partCount({ n: 1 }), '1 part');
  assert.equal(STRINGS.parts.partCount({ n: 3 }), '3 parts');
  assert.equal(STRINGS.card.stitchChanges({ n: 2 }), '🧶 2 special stitches');
  assert.equal(
    STRINGS.design.totals({ pieces: 1, rounds: 20, stitches: 300, yarns: 2 }),
    '1 piece · 20 rounds · 300 stitches · 2 yarns',
  );
  assert.equal(
    STRINGS.pattern.lostEdits({ count: 1, reasons: 'its part was deleted' }),
    '⚠ 1 special stitch is not shown: its part was deleted. Move the parts back to bring it back.',
  );
  assert.equal(
    STRINGS.pattern.lostColors({ count: 2, reasons: 'a; b' }),
    '⚠ 2 painted spots are not shown: a; b.',
  );
  assert.equal(
    STRINGS.status.stitch({ part: 'Body', round: 3, stitch: 5, count: 18, label: 'bobble' }),
    'Body · Rnd 3 · stitch 5 of 18 · bobble',
  );
  assert.equal(
    STRINGS.drag.hint({ name: 'Arm', ways: listOr([STRINGS.drag.group, STRINGS.drag.out]) }),
    'Drop Arm on a part to crochet them in one piece or below the list to take it out of the group.',
  );
});
