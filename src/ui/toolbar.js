/**
 * The toolbar on the left: one active tool, each with an icon, a word and a key (like a photo
 * editor). Later tools are added at the end so the existing ones never move.
 * @module ui/toolbar
 */
import { escapeHtml as esc } from './dom.js';
import { STRINGS } from './strings.js';

/**
 * @typedef {'move'|'brush'|'eraser'|'yarnBrush'|'fill'|'picker'|'turn'} ToolId
 * @type {ReadonlyArray<{id: ToolId, key: string}>}
 */
export const TOOLS = Object.freeze([
  { id: 'move', key: 'v' },
  { id: 'brush', key: 'b' },
  { id: 'eraser', key: 'e' },
  { id: 'yarnBrush', key: 'y' },
  { id: 'fill', key: 'g' },
  { id: 'picker', key: 'i' },
  { id: 'turn', key: 'h' },
]);

/** Tools that work on stitches (the toy shows stitches; parts can't be grabbed). */
export const STITCH_TOOLS = Object.freeze(['brush', 'eraser', 'yarnBrush', 'picker']);

/**
 * @param {HTMLElement} el
 * @param {(id: ToolId) => void} onPick
 */
export function createToolbar(el, onPick) {
  el.innerHTML = TOOLS.map(({ id, key }) => {
    const t = STRINGS.tools[id];
    return `<button type="button" class="tool" data-tool="${id}" title="${esc(t.name || t.label)} (${key.toUpperCase()})">
      <span class="tool-icon" aria-hidden="true">${t.icon}</span><span>${esc(t.label)}</span></button>`;
  }).join('');
  el.onclick = (e) => {
    const b = e.target.closest('[data-tool]');
    if (b) onPick(/** @type {ToolId} */ (b.dataset.tool));
  };
  return {
    /** @param {ToolId} active */
    render(active) {
      for (const b of el.querySelectorAll('[data-tool]')) {
        b.setAttribute('aria-pressed', String(b.dataset.tool === active));
      }
    },
  };
}
