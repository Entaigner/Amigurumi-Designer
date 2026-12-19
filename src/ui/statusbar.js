/**
 * The status bar at the bottom: on the left what the active tool does now (or the chosen stitch),
 * on the right the quick views and zoom.
 * @module ui/statusbar
 */
import { escapeHtml as esc } from './dom.js';
import { VIEWS } from './options-bar.js';
import { STRINGS } from './strings.js';

/** One tap on − or + changes the distance by this factor. */
const ZOOM_STEP = 1.25;

/**
 * @param {HTMLElement} el
 * @param {{onView: (name: string) => void, onZoom: (factor: number) => void, onFit: () => void}} h
 */
export function createStatusbar(el, h) {
  const s = STRINGS.status;
  el.innerHTML = `<p class="status-text" data-text></p>
    <div class="status-tools">
      <div class="seg views" role="group">${VIEWS.map((v) => `<button type="button" data-view="${v}">${esc(s.views[v])}</button>`).join('')}</div>
      <div class="seg" role="group">
        <button type="button" data-zoom="out" aria-label="${esc(s.zoomOutLabel)}">${s.zoomOut}</button>
        <button type="button" data-fit title="${esc(s.fitLabel)}">${esc(s.fit)}</button>
        <button type="button" data-zoom="in" aria-label="${esc(s.zoomInLabel)}">${s.zoomIn}</button>
      </div>
    </div>`;
  const text = el.querySelector('[data-text]');
  el.onclick = (e) => {
    const view = e.target.closest('[data-view]');
    if (view) h.onView(view.dataset.view);
    const zoom = e.target.closest('[data-zoom]');
    if (zoom) h.onZoom(zoom.dataset.zoom === 'in' ? 1 / ZOOM_STEP : ZOOM_STEP);
    if (e.target.closest('[data-fit]')) h.onFit();
  };
  return {
    /** @param {string} line */
    render(line) {
      if (text.textContent !== line) text.textContent = line;
    },
  };
}
