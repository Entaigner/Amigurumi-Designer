/**
 * The card over the toy that shows what is chosen: a part, a group or the design.
 * This is its frame: title, fold, close and its place. On wide screens it floats over the toy, can
 * be dragged by its title and folded, and remembers its place on the device; on phones and
 * portrait tablets it is a bottom sheet (swipe up: all of it; swipe down: smaller, then choose
 * nothing). The contents are in `part-card.js`, `group-card.js`, `design-card.js`
 * and `several-card.js`.
 * @module ui/card-shell
 */
import { escapeHtml as esc } from './dom.js';
import { WIDE } from './dock.js';

/** A finger move of more than this (px) on the title is a swipe, not a tap. */
const SWIPE_PX = 30;
import { STRINGS } from './strings.js';

/** @typedef {'part'|'group'|'design'|'several'} CardKind */
const KINDS = /** @type {CardKind[]} */ (['part', 'group', 'design', 'several']);
/** localStorage key of the card's place on wide screens: `{x, y, folded}` (px in the toy area). */
const PLACE_KEY = 'amigurumi-designer/part-card';
/** Where the card starts: the toy area's top-left corner. */
export const DEFAULT_PLACE = Object.freeze({ x: 12, y: 12, folded: false });

/**
 * @typedef {{x: number, y: number, folded: boolean}} CardPlace
 * @typedef {'half'|'full'} SheetState
 */

/**
 * The card's place from storage; anything damaged gives the default.
 * @param {unknown} stored parsed storage value
 * @returns {CardPlace}
 */
export function readCardPlace(stored) {
  const s = /** @type {any} */ (stored);
  if (!s || !Number.isFinite(s.x) || !Number.isFinite(s.y)) return { ...DEFAULT_PLACE };
  return { x: s.x, y: s.y, folded: s.folded === true };
}

/**
 * Keep the card inside the toy area (its title bar at least, when the card is taller).
 * @param {{x: number, y: number}} pos wanted top-left corner
 * @param {{w: number, h: number}} card width and title bar height
 * @param {{w: number, h: number}} area the toy area
 * @returns {{x: number, y: number}}
 */
export function clampCard(pos, card, area) {
  const clamp = (v, max) => Math.round(Math.min(Math.max(v, 0), Math.max(max, 0)));
  return { x: clamp(pos.x, area.w - card.w), y: clamp(pos.y, area.h - card.h) };
}

/**
 * The bottom sheet after a finger move of `dy` px on its title (phones). A short move is a tap,
 * which switches between half and full.
 * @param {SheetState} state
 * @param {number} dy down is positive
 * @returns {SheetState|'close'} 'close' = choose nothing
 */
export function sheetAfterSwipe(state, dy) {
  if (Math.abs(dy) <= SWIPE_PX) return state === 'half' ? 'full' : 'half';
  if (dy < 0) return 'full';
  return state === 'full' ? 'half' : 'close';
}

function loadPlace() {
  try {
    const raw = localStorage.getItem(PLACE_KEY);
    return readCardPlace(raw ? JSON.parse(raw) : null);
  } catch {
    return { ...DEFAULT_PLACE }; // storage blocked or damaged
  }
}

function savePlace(place) {
  try {
    localStorage.setItem(PLACE_KEY, JSON.stringify(place));
  } catch {
    // storage blocked: the card still moves, its place just isn't remembered
  }
}

/**
 * @param {HTMLElement} el the card, inside the toy area
 * @param {{onTitle: (text: string) => void, onClose: () => void}} h `onTitle`: the title was
 *   edited (a part's or the design's name)
 */
export function createCardShell(el, h) {
  const t = STRINGS.card;
  const wide = matchMedia(WIDE);
  el.innerHTML = `
    <div class="card-head">
      <span class="grip" aria-hidden="true"></span>
      <input type="text" class="card-name" enterkeyhint="done" />
      <button type="button" data-action="fold"></button>
      <button type="button" data-action="close" aria-label="${esc(t.close)}" title="${esc(t.close)}">✕</button>
    </div>
    <p class="card-made" hidden>✎ ${esc(t.madeName)}</p>
    <div class="card-body">${KINDS.map((k) => `<div data-card="${k}" hidden></div>`).join('')}</div>`;
  const head = el.querySelector('.card-head');
  const title = /** @type {HTMLInputElement} */ (el.querySelector('.card-name'));
  const madeHint = /** @type {HTMLElement} */ (el.querySelector('.card-made'));
  let place = loadPlace();
  /** @type {SheetState} */
  let sheet = 'half';
  /** @type {string|null} what the card shows, e.g. "part:<id>" */
  let shownKey = null;

  title.onchange = () => h.onTitle(title.value);
  title.onkeydown = (e) => {
    if (e.key === 'Enter') title.blur();
  };
  head.onclick = (e) => {
    if (e.target.closest('[data-action=close]')) return h.onClose();
    if (e.target.closest('[data-action=fold]')) {
      place = { ...place, folded: !place.folded };
      savePlace(place);
      layout();
    }
  };

  // Wide screens: drag the title to move the card. Phones: swipe it up or down.
  head.addEventListener('pointerdown', (e) => {
    if (e.target.closest('input, button')) return;
    const start = { x: e.clientX, y: e.clientY, left: place.x, top: place.y };
    head.setPointerCapture(e.pointerId);
    const move = (m) => {
      if (!wide.matches) return;
      place = {
        ...place,
        ...fitted(start.left + m.clientX - start.x, start.top + m.clientY - start.y),
      };
      layout();
    };
    const end = (up) => {
      head.removeEventListener('pointermove', move);
      head.removeEventListener('pointerup', end);
      head.removeEventListener('pointercancel', end);
      if (wide.matches) return savePlace(place);
      if (up.type !== 'pointerup') return;
      const next = sheetAfterSwipe(sheet, up.clientY - start.y);
      if (next === 'close') return h.onClose();
      sheet = next;
      layout();
    };
    head.addEventListener('pointermove', move);
    head.addEventListener('pointerup', end);
    head.addEventListener('pointercancel', end);
  });
  wide.addEventListener('change', () => layout());

  /** `x, y` kept inside the toy area. */
  function fitted(x, y) {
    const area = el.parentElement.getBoundingClientRect();
    return clampCard(
      { x, y },
      { w: el.offsetWidth, h: head.getBoundingClientRect().height },
      { w: area.width, h: area.height },
    );
  }

  /** Place the card: floating (wide screens) or as a bottom sheet. */
  function layout() {
    const floating = wide.matches;
    el.classList.toggle('sheet', !floating);
    el.classList.toggle('full', !floating && sheet === 'full');
    el.classList.toggle('folded', floating && place.folded);
    const fold = el.querySelector('[data-action=fold]');
    fold.textContent = place.folded ? '▭' : '▁';
    fold.title = place.folded ? t.unfold : t.fold;
    fold.setAttribute('aria-label', fold.title);
    if (!floating) {
      el.style.left = el.style.top = '';
      return;
    }
    const { x, y } = fitted(place.x, place.y);
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
  }

  return {
    /** @param {CardKind} kind @returns {HTMLElement} where that kind of card puts its content */
    section: (kind) => el.querySelector(`[data-card=${kind}]`),
    /**
     * Show the card with one kind of content.
     * @param {CardKind} kind
     * @param {string} key what is shown; a new one starts the phone sheet at half again
     * @param {{text: string, label: string, editable: boolean, made?: boolean}} heading the title;
     *   `made`: a name the app made up, shown in the warning colour with a hint
     * @returns {boolean} true if something else was shown before
     */
    show(kind, key, heading) {
      const wasHidden = el.hidden;
      const changed = key !== shownKey;
      if (changed) sheet = 'half';
      shownKey = key;
      el.hidden = false;
      for (const k of KINDS) this.section(k).hidden = k !== kind;
      title.readOnly = !heading.editable;
      title.setAttribute('aria-label', heading.label);
      if (document.activeElement !== title) title.value = heading.text;
      title.classList.toggle('made', !!heading.made);
      madeHint.hidden = !heading.made;
      if (wasHidden || changed) layout();
      return changed;
    },
    hide() {
      el.hidden = true;
      shownKey = null;
    },
  };
}
