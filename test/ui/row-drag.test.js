import test from 'node:test';
import assert from 'node:assert/strict';
import { HOLD_MS, pickUp } from '../../src/ui/row-drag.js';

test('a finger picks a row up by holding it; moving sooner scrolls', () => {
  const touch = (heldMs, movedPx) => pickUp({ pointerType: 'touch', heldMs, movedPx });
  assert.equal(touch(100, 2), 'wait');
  assert.equal(touch(HOLD_MS, 4), 'drag', 'held still long enough');
  assert.equal(touch(100, 20), 'scroll', 'a quick swipe scrolls the list');
  assert.equal(touch(HOLD_MS + 100, 20), 'scroll', 'a swipe that started early stays a swipe');
});

test('a mouse or pen picks a row up as soon as it moves', () => {
  assert.equal(pickUp({ pointerType: 'mouse', heldMs: 0, movedPx: 3 }), 'wait', 'still a click');
  assert.equal(pickUp({ pointerType: 'mouse', heldMs: 0, movedPx: 8 }), 'drag');
  assert.equal(pickUp({ pointerType: 'pen', heldMs: 900, movedPx: 8 }), 'drag');
});
