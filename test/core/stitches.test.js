import test from 'node:test';
import assert from 'node:assert/strict';
import { EDITABLE_TYPES, abbreviations, isEditable } from '../../src/core/stitches.js';

test('abbreviations list only used types, in fixed order', () => {
  assert.deepEqual(abbreviations(['bobble', 'sc', 'dec']), [
    'sc = single crochet',
    'dec = invisible decrease (sc2tog through front loops)',
    'bobble = 5-dc bobble (5 dc together in one stitch)',
  ]);
});

test('tr (corners worked with tall stitches) comes after dc, before the loop stitches', () => {
  assert.deepEqual(abbreviations(['blo', 'tr', 'dc', 'hdc']), [
    'hdc = half double crochet',
    'dc = double crochet',
    'tr = treble crochet',
    'BLO sc = sc in back loop only',
  ]);
});

test('abbreviations of nothing is empty', () => {
  assert.deepEqual(abbreviations([]), []);
});

test('the eight palette types are editable', () => {
  assert.equal(EDITABLE_TYPES.length, 8);
  for (const t of EDITABLE_TYPES) assert.equal(isEditable(t), true, t);
});

test('ring, increase, decrease and unknown types are not editable', () => {
  for (const t of ['mr', 'inc', 'dec', 'tr', 'toString', 42, null]) {
    assert.equal(isEditable(t), false, String(t));
  }
});
