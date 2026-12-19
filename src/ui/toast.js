/**
 * Short messages at the bottom that say what happened, optionally with Undo.
 * @module ui/toast
 */
import { escapeHtml as esc } from './dom.js';
import { STRINGS } from './strings.js';

/** How long a message stays (ms); longer when it offers Undo. */
const SHOW_MS = 4000;
const SHOW_WITH_UNDO_MS = 6000;
/** A message about something that went wrong stays longer. */
const SHOW_LONG_MS = 10000;

/**
 * @param {HTMLElement} el
 * @returns {{show: (text: string, options?: {undo?: () => void, long?: boolean}) => void, hide: () => void}}
 */
export function createToast(el) {
  let timer = 0;

  function hide() {
    clearTimeout(timer);
    el.hidden = true;
  }

  function show(text, { undo, long } = {}) {
    el.innerHTML =
      `<span>${esc(text)}</span>` +
      (undo ? `<button type="button">${esc(STRINGS.toast.undo)}</button>` : '');
    if (undo) {
      el.querySelector('button').onclick = () => {
        hide();
        undo();
      };
    }
    el.hidden = false;
    clearTimeout(timer);
    timer = setTimeout(hide, long ? SHOW_LONG_MS : undo ? SHOW_WITH_UNDO_MS : SHOW_MS);
  }

  return { show, hide };
}
