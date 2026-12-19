import test from 'node:test';
import assert from 'node:assert/strict';
import { REPEAT_DELAY_MS, REPEAT_MS, holdRepeat } from '../../src/ui/hold-repeat.js';

/** Timers that run only when the test moves the clock on. */
function fakeTimers() {
  let now = 0;
  let next = 1;
  const due = new Map();
  return {
    setTimeout: (fn, ms) => {
      due.set(next, { fn, at: now + ms });
      return next++;
    },
    clearTimeout: (id) => due.delete(id),
    advance(ms) {
      const end = now + ms;
      for (;;) {
        const [id, t] = [...due].sort((a, b) => a[1].at - b[1].at)[0] || [];
        if (!t || t.at > end) break;
        due.delete(id);
        now = t.at;
        t.fn();
      }
      now = end;
    },
  };
}

const event = (type, props = {}) => Object.assign(new Event(type), props);

function setup() {
  const button = new EventTarget();
  const log = [];
  const timers = fakeTimers();
  holdRepeat(
    button,
    {
      onStart: () => log.push('start'),
      onStep: () => log.push('step'),
      onEnd: () => log.push('end'),
    },
    timers,
  );
  return { button, log, timers };
}

test('a tap is one step in one undo step', () => {
  const { button, log } = setup();
  button.dispatchEvent(event('pointerdown', { button: 0, pointerId: 1 }));
  button.dispatchEvent(event('pointerup'));
  button.dispatchEvent(event('click', { detail: 1 }));
  assert.deepEqual(log, ['start', 'step', 'end']);
});

test('holding repeats after a moment until the finger lifts', () => {
  const { button, log, timers } = setup();
  button.dispatchEvent(event('pointerdown', { button: 0, pointerId: 1 }));
  timers.advance(REPEAT_DELAY_MS - 1);
  assert.deepEqual(log, ['start', 'step']);
  timers.advance(1 + 2 * REPEAT_MS);
  assert.equal(log.filter((x) => x === 'step').length, 4);
  button.dispatchEvent(event('pointercancel'));
  timers.advance(10 * REPEAT_MS);
  assert.deepEqual(log.slice(-1), ['end']);
  assert.equal(log.filter((x) => x === 'step').length, 4, 'no steps after lifting');
  assert.equal(log.filter((x) => x === 'start').length, 1, 'one undo step for the hold');
});

test('a keyboard click is one step; another button than the main one does nothing', () => {
  const { button, log } = setup();
  button.dispatchEvent(event('click', { detail: 0 }));
  button.dispatchEvent(event('pointerdown', { button: 2, pointerId: 1 }));
  button.dispatchEvent(event('pointerup'));
  assert.deepEqual(log, ['start', 'step', 'end']);
});
