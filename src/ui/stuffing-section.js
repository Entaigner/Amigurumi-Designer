/**
 * The Stuffing row of the part and group cards: where the piece is stuffed ("After
 * Rnd 14", each mark moved one round with − +, typed, or removed with ✕), **+ Stuff here**,
 * and one How firmly slider for the whole piece. A new piece is stuffed automatically:
 * its mark follows the shape until the user changes anything here; **↺ Automatic stuffing** puts
 * it back. Each tap is one undo step, one drag of the slider too.
 * @module ui/stuffing-section
 */
import { stuffWord } from '../core/lines.js';
import { DEFAULT_FIRM, STUFF_MAX } from '../core/project.js';
import { escapeHtml as esc } from './dom.js';
import { STRINGS } from './strings.js';

/** Slider step of How firmly. */
const FIRM_STEP = 0.05;

/**
 * @typedef {import('../core/project.js').Stuffing} Stuffing
 * @typedef {{stuff: Stuffing|null, last: number, auto: boolean}} StuffingModel the piece's marks,
 *   its last round, and whether the marks are automatic
 *
 * @typedef {object} StuffingHandlers
 * @property {() => void} onBeginEdit start of one undo step
 * @property {(stuff: Stuffing|'auto') => void} onStuffing the new marks (no rounds: not stuffed;
 *   'auto': automatic again)
 * @property {() => StuffingModel|null} model what the row shows now
 */

/** The row's HTML (hidden until shown). */
export function stuffingSection() {
  const t = STRINGS.stuffing;
  return `<div class="field" data-stuffing hidden><span>${esc(t.title)}</span>
    <p class="muted" data-stuff-auto>${esc(t.auto)}</p>
    <div data-stuff-marks></div>
    <p class="muted" data-stuff-none>${esc(t.none)}</p>
    <button type="button" data-action="addStuff">${esc(t.add)}</button>
    <label class="stuff-firm" data-stuff-firm-row><span>${esc(t.firm)}</span>
      <input type="range" data-stuff-firm min="0" max="1" step="${FIRM_STEP}" aria-label="${esc(t.firm)}" />
      <b data-stuff-word></b></label>
    <button type="button" data-action="autoStuff">${esc(t.reset)}</button></div>`;
}

/** One mark: "After Rnd [14] − + ✕". */
const markHtml = (round, i, last) => {
  const t = STRINGS.stuffing;
  return `<div class="stuff-mark"><span>${esc(t.after)}</span>
    <input type="number" data-stuff-round="${i}" inputmode="numeric" min="1" max="${last}" value="${round}" aria-label="${esc(t.round)}" />
    <button type="button" data-stuff-step="-1" data-i="${i}" aria-label="${esc(t.earlier)}"${round <= 1 ? ' disabled' : ''}>−</button>
    <button type="button" data-stuff-step="1" data-i="${i}" aria-label="${esc(t.later)}"${round >= last ? ' disabled' : ''}>+</button>
    <button type="button" data-stuff-remove="${i}" aria-label="${esc(t.remove)}">✕</button></div>`;
};

/**
 * Show the marks, or hide the row (`m` null).
 * @param {HTMLElement} el contains the row
 * @param {StuffingModel|null} m
 */
export function showStuffing(el, m) {
  const q = (sel) => el.querySelector(sel);
  const row = q('[data-stuffing]');
  row.hidden = !m;
  if (!m) return;
  const at = m.stuff?.at.map((n) => Math.min(n, m.last)) || [];
  const list = q('[data-stuff-marks]');
  // Redrawn only when the marks change, so a field being typed in keeps its focus.
  const key = `${at.join()}/${m.last}`;
  if (list.dataset.key !== key) {
    list.dataset.key = key;
    list.innerHTML = at.map((n, i) => markHtml(n, i, m.last)).join('');
  }
  q('[data-stuff-auto]').hidden = !m.auto;
  q('[data-action=autoStuff]').hidden = m.auto;
  q('[data-stuff-none]').hidden = at.length > 0;
  q('[data-action=addStuff]').disabled = at.length >= STUFF_MAX;
  q('[data-stuff-firm-row]').hidden = !at.length;
  const firm = m.stuff?.firm ?? DEFAULT_FIRM;
  const slider = /** @type {HTMLInputElement} */ (q('[data-stuff-firm]'));
  if (document.activeElement !== slider) slider.value = String(firm);
  q('[data-stuff-word]').textContent = STRINGS.stuffing.words[stuffWord(firm)];
}

/**
 * The first round at or below `round` (then above it) that has no mark yet.
 * @param {number[]} at
 * @param {number} round
 * @param {number} last
 */
function freeRound(at, round, last) {
  for (let n = round; n >= 1; n--) if (!at.includes(n)) return n;
  for (let n = round + 1; n <= last; n++) if (!at.includes(n)) return n;
  return round;
}

/**
 * Wire a {@link stuffingSection} inside `el`.
 * @param {HTMLElement} el
 * @param {StuffingHandlers} h
 */
export function attachStuffing(el, h) {
  const row = /** @type {HTMLElement} */ (el.querySelector('[data-stuffing]'));
  const slider = /** @type {HTMLInputElement} */ (row.querySelector('[data-stuff-firm]'));
  /** The marks now, clamped to the piece. */
  const current = () => {
    const m = h.model();
    return m && { m, at: m.stuff?.at.map((n) => Math.min(n, m.last)) || [] };
  };
  /** One undo step: these rounds, as firmly as before. */
  const change = (m, at) => {
    h.onBeginEdit();
    h.onStuffing({ at, firm: m.stuff?.firm ?? DEFAULT_FIRM });
  };
  /** Move mark `i` to `round` (clamped to the piece). */
  const moveTo = (i, round) => {
    const c = current();
    if (!c) return;
    const n = Math.min(c.m.last, Math.max(1, Math.round(round)));
    if (n === c.at[i]) return showStuffing(el, c.m);
    change(
      c.m,
      c.at.map((r, k) => (k === i ? n : r)),
    );
  };

  row.addEventListener('click', (e) => {
    const target = /** @type {HTMLElement} */ (e.target);
    const c = current();
    if (!c) return;
    if (target.closest('[data-action=autoStuff]')) {
      h.onBeginEdit();
      h.onStuffing('auto');
    }
    if (target.closest('[data-action=addStuff]'))
      change(c.m, [...c.at, freeRound(c.at, c.m.last, c.m.last)]);
    const step = /** @type {HTMLElement|null} */ (target.closest('[data-stuff-step]'));
    if (step) {
      const i = Number(step.dataset.i);
      moveTo(i, c.at[i] + Number(step.dataset.stuffStep));
    }
    const remove = /** @type {HTMLElement|null} */ (target.closest('[data-stuff-remove]'));
    if (remove) {
      const i = Number(remove.dataset.stuffRemove);
      change(
        c.m,
        c.at.filter((_, k) => k !== i),
      );
    }
  });
  row.addEventListener('change', (e) => {
    const input = /** @type {HTMLInputElement} */ (e.target);
    if (input.dataset.stuffRound === undefined) return;
    const n = Number(input.value);
    if (Number.isFinite(n)) moveTo(Number(input.dataset.stuffRound), n);
    else showStuffing(el, h.model());
  });
  row.addEventListener('keydown', (e) => {
    const input = /** @type {HTMLInputElement} */ (e.target);
    if (e.key === 'Enter' && input.dataset.stuffRound !== undefined) input.blur();
  });

  let dragging = false;
  slider.oninput = () => {
    const c = current();
    if (!c?.at.length) return;
    if (!dragging) h.onBeginEdit();
    dragging = true;
    h.onStuffing({ at: c.at, firm: Number(slider.value) });
  };
  slider.onchange = () => {
    dragging = false;
    showStuffing(el, h.model());
  };
}
