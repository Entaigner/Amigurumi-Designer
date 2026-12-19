import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_PLACE,
  clampCard,
  readCardPlace,
  sheetAfterSwipe,
} from '../../src/ui/card-shell.js';

test('the card stays inside the toy area', () => {
  const card = { w: 300, h: 56 };
  const area = { w: 1000, h: 700 };
  assert.deepEqual(clampCard({ x: 40, y: 30 }, card, area), { x: 40, y: 30 });
  assert.deepEqual(clampCard({ x: -50, y: -9 }, card, area), { x: 0, y: 0 });
  // The whole width and at least the title bar stay inside.
  assert.deepEqual(clampCard({ x: 900, y: 690 }, card, area), { x: 700, y: 644 });
  // A toy area narrower than the card: the card sticks to the left.
  assert.deepEqual(clampCard({ x: 30, y: 10 }, card, { w: 200, h: 700 }), { x: 0, y: 10 });
});

test('the bottom sheet: up shows all of it, down less, then chooses nothing; a tap switches', () => {
  assert.equal(sheetAfterSwipe('half', -100), 'full');
  assert.equal(sheetAfterSwipe('full', -100), 'full');
  assert.equal(sheetAfterSwipe('full', 100), 'half');
  assert.equal(sheetAfterSwipe('half', 100), 'close');
  assert.equal(sheetAfterSwipe('half', 10), 'full');
  assert.equal(sheetAfterSwipe('full', -10), 'half');
});

test('the stored place is read; anything damaged gives the top-left corner', () => {
  assert.deepEqual(readCardPlace({ x: 80, y: 20, folded: true }), { x: 80, y: 20, folded: true });
  assert.deepEqual(readCardPlace({ x: 80, y: 20 }), { x: 80, y: 20, folded: false });
  for (const bad of [null, 'x', { x: 'a', y: 1 }, { x: 1 }, { x: NaN, y: 2 }]) {
    assert.deepEqual(readCardPlace(bad), DEFAULT_PLACE);
  }
});
