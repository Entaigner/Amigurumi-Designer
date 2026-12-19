import test from 'node:test';
import assert from 'node:assert/strict';
import { createHistory } from '../../src/core/history.js';

test('undo and redo walk back and forth', () => {
  const h = createHistory();
  h.record('a');
  h.record('b');
  assert.equal(h.undo('c'), 'b');
  assert.equal(h.undo('b'), 'a');
  assert.equal(h.canUndo(), false);
  assert.equal(h.redo('a'), 'b');
  assert.equal(h.redo('b'), 'c');
  assert.equal(h.canRedo(), false);
});

test('recording after an undo clears redo', () => {
  const h = createHistory();
  h.record('a');
  h.undo('b');
  assert.equal(h.canRedo(), true);
  h.record('a');
  assert.equal(h.canRedo(), false);
});

test('only the newest steps up to the limit are kept', () => {
  const h = createHistory({ limit: 2 });
  h.record('a');
  h.record('b');
  h.record('c');
  assert.equal(h.undo('d'), 'c');
  assert.equal(h.undo('c'), 'b');
  assert.equal(h.undo('b'), null);
});

test('undo and redo with nothing recorded return null', () => {
  const h = createHistory();
  assert.equal(h.undo('x'), null);
  assert.equal(h.redo('x'), null);
});
