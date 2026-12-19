/**
 * The card over the app while a whole design is made: what is being made, a spinner
 * that keeps turning while the page works, and Cancel. The menu bar above stays usable, so
 * another example can be chosen meanwhile.
 * @module ui/loading
 */
import { escapeHtml as esc } from './dom.js';
import { STRINGS } from './strings.js';

/**
 * @param {HTMLElement} el `#busy`
 * @param {{menubar: HTMLElement, onCancel: () => void}} h
 * @returns {{show: (title: string) => void, hide: () => void}}
 */
export function createLoading(el, { menubar, onCancel }) {
  const t = STRINGS.loading;
  el.innerHTML = `<div class="busy-card"><span class="spinner" aria-hidden="true"></span>
    <p data-busy-text></p>
    <button type="button" class="quiet" data-action="cancel">${esc(t.cancel)}</button></div>`;
  const text = /** @type {HTMLElement} */ (el.querySelector('[data-busy-text]'));

  function hide() {
    el.hidden = true;
  }
  /** @type {HTMLButtonElement} */ (el.querySelector('[data-action=cancel]')).onclick = () => {
    hide();
    onCancel();
  };
  return {
    show(title) {
      // Below the menu bar, whose height depends on the screen.
      el.style.top = `${menubar.getBoundingClientRect().bottom}px`;
      text.textContent = t.text({ title });
      el.hidden = false;
    },
    hide,
  };
}
