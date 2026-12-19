/**
 * Pop-up menus under a button: the menu bar menus, "+ Add ▾" and the options bar choices on
 * phones. Only one is open at a time; it closes on a choice, Esc or a tap anywhere else.
 * @module ui/popup
 */
import { byId, escapeHtml as esc } from './dom.js';

/**
 * @typedef {{id: string, label: string, shortcut?: string, disabled?: boolean, checked?: boolean,
 *   icon?: string, dot?: string, pressed?: boolean, wide?: boolean}} PopupItem
 *   `dot`: a yarn colour shown before the label (or as the picture in a grid); `pressed`: a switch
 *   (on or off), which keeps the pop-up open when tapped; `wide`: a grid item across the whole row
 */

/** Distance kept from the window edge (px). */
const EDGE = 8;

let onOutside = null;

/** Close the open pop-up, if any. */
export function closePopup() {
  const el = byId('popup');
  el.hidden = true;
  el.innerHTML = '';
  for (const b of document.querySelectorAll('[aria-expanded=true]')) {
    b.setAttribute('aria-expanded', 'false');
  }
  if (onOutside) document.removeEventListener('pointerdown', onOutside, true);
  onOutside = null;
}

/** @returns {boolean} whether a pop-up is open */
export const isPopupOpen = () => !byId('popup').hidden;

/**
 * Open a menu under `anchor`.
 * @param {HTMLElement} anchor the button that opened it
 * @param {Array<PopupItem|'-'>} items `'-'` draws a separator line
 * @param {(id: string) => void} onPick
 * @param {{grid?: boolean}} [options] `grid`: big picture buttons instead of a list
 *   (`icon` is trusted markup)
 */
export function openPopup(anchor, items, onPick, { grid = false } = {}) {
  closePopup();
  const el = byId('popup');
  el.className = grid ? 'grid' : '';
  el.innerHTML = items
    .map((item) => {
      if (item === '-') return '<hr />';
      const check = item.checked === undefined ? '' : item.checked ? '✓' : '';
      const dot = item.dot ? `<span class="dot" style="background:${esc(item.dot)}"></span>` : '';
      const picture = item.dot ? dot : item.icon || '';
      const pressed = item.pressed === undefined ? '' : ` aria-pressed="${item.pressed}"`;
      const wide = item.wide ? ' class="wide"' : '';
      return `<button type="button" role="menuitem" data-id="${esc(item.id)}"${pressed}${wide}${item.disabled ? ' disabled' : ''}>
        ${grid ? `<span class="pick-icon">${picture}</span>` : `<span class="check">${check}</span>${dot}`}
        <span class="label">${esc(item.label)}</span>
        ${item.shortcut ? `<kbd>${esc(item.shortcut)}</kbd>` : ''}</button>`;
    })
    .join('');
  el.hidden = false;
  const a = anchor.getBoundingClientRect();
  const w = el.offsetWidth;
  const h = el.offsetHeight;
  const left = Math.max(EDGE, Math.min(a.left, window.innerWidth - w - EDGE));
  const below = a.bottom + h + EDGE <= window.innerHeight;
  const top = below ? a.bottom : Math.max(EDGE, a.top - h);
  el.style.left = `${left}px`;
  el.style.top = `${top}px`;
  el.onclick = (e) => {
    const b = e.target.closest('button[data-id]');
    if (!b || b.disabled) return;
    if (b.hasAttribute('aria-pressed')) {
      // A switch: flip it and stay open.
      b.setAttribute('aria-pressed', String(b.getAttribute('aria-pressed') !== 'true'));
      onPick(b.dataset.id);
      return;
    }
    closePopup();
    onPick(b.dataset.id);
  };
  onOutside = (e) => {
    if (!el.contains(e.target) && !anchor.contains(e.target)) closePopup();
  };
  document.addEventListener('pointerdown', onOutside, true);
  const first = el.querySelector('button:not([disabled])');
  if (first) first.focus({ preventScroll: true });
}

/**
 * Open or close the menu of `anchor` (a second tap on the same button closes it).
 * @param {HTMLElement} anchor
 * @param {() => void} open opens the menu
 */
export function togglePopup(anchor, open) {
  if (isPopupOpen() && anchor.getAttribute('aria-expanded') === 'true') {
    closePopup();
    return;
  }
  open();
  anchor.setAttribute('aria-expanded', 'true');
}
