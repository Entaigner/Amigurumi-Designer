/**
 * The small side view in a corner of the toy area: the toy seen from the side, so depth
 * shows while dragging. Tap it to swap it with the big view. The scene draws it (`setInset`).
 * @module ui/side-view
 */
import { escapeHtml as esc } from './dom.js';
import { STRINGS } from './strings.js';

/**
 * @param {HTMLButtonElement} el
 * @param {import('./scene/scene.js').Scene} scene
 */
export function createSideView(el, scene) {
  const t = STRINGS.sideView;
  el.title = t.swap;
  el.setAttribute('aria-label', t.swap);
  el.innerHTML = `<span class="side-label">${esc(t.label)}</span>`;
  el.addEventListener('click', () => scene.swapInset());
  scene.setInset(el);

  return {
    /** @param {boolean} shown nothing to look at in an empty design or while See it made plays */
    render(shown) {
      el.hidden = !shown;
    },
  };
}
