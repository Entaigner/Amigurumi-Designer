import test from 'node:test';
import assert from 'node:assert/strict';
import { looksLike, piecesToCheck, tinted } from '../../tools/fill-check.mjs';

const lilac = [0xc4, 0xae, 0xe0];

test('a lilac pixel, lit or shaded, looks like lilac; white, grey and mint do not', () => {
  assert.ok(looksLike(lilac, lilac));
  assert.ok(looksLike([98, 87, 112], lilac)); // in shade
  assert.ok(!looksLike([251, 250, 245], lilac)); // white
  assert.ok(!looksLike([120, 120, 122], lilac)); // grey
  assert.ok(!looksLike([0xa8, 0xdc, 0xc0], lilac)); // mint
});

test('only tinted yarns are checked', () => {
  assert.ok(tinted('#c4aee0'));
  assert.ok(!tinted('#fbfaf5'));
  assert.ok(!tinted('#2a2a2a'));
});

test('the pegasus is checked on its body and both wings, the wings in lilac from front and back', () => {
  const pieces = piecesToCheck('pegasus');
  assert.deepEqual(
    pieces.map((p) => p.name),
    ['Body + Neck + Head', 'Right wing', 'Left wing'],
  );
  const wing = pieces[1];
  assert.equal(wing.color, '#c4aee0');
  assert.deepEqual(wing.views, ['front', 'back']);
  assert.ok(wing.at.x > 4, 'a point on the right wing');
});
