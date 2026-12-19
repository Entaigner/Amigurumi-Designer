/**
 * A card in the middle of a dimmed screen (dialogs).
 * @module ui/overlay
 */

/** Close action of the open card; null when it can only be left through its own buttons. */
let dismiss = null;

/**
 * Show `html` in the overlay card.
 * @param {HTMLElement} el the overlay element
 * @param {string} html card content (already escaped)
 * @param {{onClose?: () => void, wide?: boolean, large?: boolean}} [options] without `onClose` the
 *   card can only be left through its own buttons (e.g. the first start screen); `large` for a
 *   card with a preview beside its choices
 * @returns {HTMLElement} the card, for wiring its buttons
 */
export function openOverlay(el, html, { onClose, wide = false, large = false } = {}) {
  const size = large ? ' large' : wide ? ' wide' : '';
  el.innerHTML = `<div class="card${size}" role="dialog" aria-modal="true">${html}</div>`;
  el.hidden = false;
  dismiss = onClose || null;
  el.onclick = (e) => {
    if (e.target === el && onClose) onClose();
  };
  return el.firstElementChild;
}

/** @param {HTMLElement} el the overlay element */
export function closeOverlay(el) {
  el.hidden = true;
  el.innerHTML = '';
  dismiss = null;
}

/**
 * Esc on an open card: close it if it may be closed.
 * @param {HTMLElement} el the overlay element
 * @returns {boolean} true if a card is open (closed or not), so Esc means nothing else
 */
export function escapeOverlay(el) {
  if (el.hidden) return false;
  if (dismiss) dismiss();
  return true;
}
