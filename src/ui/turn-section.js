/**
 * The folded "Turn" section of the part and group cards: Spin, Tip forward / back and
 * Tip left / right, each with ↺ ↻ turning the chosen part or group a little about its middle.
 * Holding a button keeps turning; one press or hold is one undo step.
 * @module ui/turn-section
 */
import { escapeHtml as esc } from './dom.js';
import { holdRepeat } from './hold-repeat.js';
import { STRINGS } from './strings.js';

/** One step of ↺ or ↻ (degrees). */
const TURN_STEP = 15;
/** The rows, in order (core/group-ops `TurnAxis`). */
const AXES = /** @type {const} */ (['spin', 'tipForward', 'tipSide']);

/**
 * @typedef {object} TurnHandlers
 * @property {() => void} onStart a press or hold begins
 * @property {(axis: import('../core/group-ops.js').TurnAxis, degrees: number) => void} onTurn
 * @property {() => void} onEnd
 */

/** The section's HTML (closed). */
export function turnSection() {
  const t = STRINGS.turn;
  const button = (axis, sign, icon, label) =>
    `<button type="button" data-turn-axis="${axis}" data-turn-sign="${sign}" aria-label="${esc(`${t[axis]}: ${label}`)}">${icon}</button>`;
  const rows = AXES.map(
    (axis) =>
      `<div class="turn-row"><span>${esc(t[axis])}</span>${button(axis, 1, '↺', t.oneWay)}${button(axis, -1, '↻', t.otherWay)}</div>`,
  ).join('');
  return `<details data-turn><summary>${esc(t.title)}</summary>${rows}</details>`;
}

/**
 * Wire the buttons of a {@link turnSection} inside `el`.
 * @param {HTMLElement} el
 * @param {TurnHandlers} h
 */
export function attachTurn(el, h) {
  for (const b of el.querySelectorAll('[data-turn-axis]')) {
    const button = /** @type {HTMLElement} */ (b);
    const axis = /** @type {import('../core/group-ops.js').TurnAxis} */ (button.dataset.turnAxis);
    const degrees = Number(button.dataset.turnSign) * TURN_STEP;
    holdRepeat(button, {
      onStart: h.onStart,
      onStep: () => h.onTurn(axis, degrees),
      onEnd: h.onEnd,
    });
  }
}

/**
 * Show or hide the section, and open it on request.
 * @param {HTMLElement} el contains the section
 * @param {boolean} shown
 * @param {boolean} [open] open it (the quick bar's Turn)
 */
export function showTurn(el, shown, open = false) {
  const section = /** @type {HTMLDetailsElement} */ (el.querySelector('[data-turn]'));
  section.hidden = !shown;
  if (shown && open) {
    section.open = true;
    section.scrollIntoView({ block: 'nearest' });
  }
}
