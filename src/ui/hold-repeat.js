/**
 * A button that repeats while it is held (Turn ↺ ↻): a press makes one step at once,
 * then keeps stepping until the finger lifts. One press or hold is one undo step (`onStart` …
 * `onEnd`). A click from the keyboard makes one step.
 * @module ui/hold-repeat
 */

/** Holding this long starts the repeating (ms). */
export const REPEAT_DELAY_MS = 400;
/** Time between repeated steps (ms). */
export const REPEAT_MS = 120;

/**
 * @typedef {object} HoldHandlers
 * @property {() => void} onStart a press or hold begins (start of one undo step)
 * @property {() => void} onStep one step
 * @property {() => void} onEnd the press or hold ends
 *
 * @typedef {{setTimeout: typeof setTimeout, clearTimeout: typeof clearTimeout}} Timers
 */

/**
 * @param {EventTarget} button
 * @param {HoldHandlers} h
 * @param {Timers} [timers] for tests
 */
export function holdRepeat(button, h, timers = globalThis) {
  let timer = null;
  let held = false;

  const repeat = (delay) => {
    timer = timers.setTimeout(() => {
      h.onStep();
      repeat(REPEAT_MS);
    }, delay);
  };
  const stop = () => {
    if (!held) return;
    held = false;
    timers.clearTimeout(timer);
    h.onEnd();
  };

  button.addEventListener('pointerdown', (e) => {
    const p = /** @type {PointerEvent} */ (e);
    if (held || p.button !== 0) return;
    held = true;
    /** @type {any} */ (button).setPointerCapture?.(p.pointerId);
    h.onStart();
    h.onStep();
    repeat(REPEAT_DELAY_MS);
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    button.addEventListener(type, stop);
  }
  // A pointer's click came after its press; only a keyboard click (no pointer) steps.
  button.addEventListener('click', (e) => {
    if (/** @type {MouseEvent} */ (e).detail !== 0 || held) return;
    h.onStart();
    h.onStep();
    h.onEnd();
  });
}
