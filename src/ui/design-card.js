/**
 * The design card's content: the design's totals, its yarns and the whole pattern
 * with Copy text. Its name is the card's title (`card-shell.js`).
 * @module ui/design-card
 */
import { escapeHtml as esc } from './dom.js';
import { renderPatternView } from './pattern-view.js';
import { STRINGS } from './strings.js';
import { createYarnList } from './yarn-list.js';

/**
 * @typedef {object} DesignCardModel
 * @property {number} pieces pattern parts (pieces and parts made separately)
 * @property {number} rounds
 * @property {number} stitches
 * @property {import('./yarn-list.js').YarnsModel} yarns
 * @property {import('../core/pattern.js').Result} pattern
 * @property {import('./pattern-view.js').Highlight|null} highlight
 * @property {Map<string, string>} yarnColors
 *
 * @typedef {import('./yarn-list.js').YarnsHandlers & {
 *   onCopy: () => void,
 *   onHighlight: (partId: string, from: number, to: number) => void,
 *   onText: (change: import('../core/pattern-texts.js').TextChange) => void}} DesignCardHandlers
 */

/**
 * @param {HTMLElement} el the card's design section
 * @param {DesignCardHandlers} h
 */
export function createDesignCard(el, h) {
  const t = STRINGS.design;
  el.innerHTML = `<p data-totals></p><h3>${esc(t.yarns)}</h3><div data-yarns></div>
    <h3>${esc(t.pattern)}</h3>
    <button type="button" data-action="copy">${esc(STRINGS.pattern.copy)}</button>
    <div class="card-pattern"></div>`;
  const yarns = createYarnList(el.querySelector('[data-yarns]'), h);
  el.querySelector('[data-action=copy]').onclick = h.onCopy;
  return {
    /** @param {DesignCardModel} m */
    render(m) {
      el.querySelector('[data-totals]').textContent = t.totals({
        pieces: m.pieces,
        rounds: m.rounds,
        stitches: m.stitches,
        yarns: m.yarns.yarns.length,
      });
      yarns.render(m.yarns);
      renderPatternView(el.querySelector('.card-pattern'), m.pattern, {
        highlight: m.highlight,
        yarnColors: m.yarnColors,
        onSelect: h.onHighlight,
        onText: h.onText,
      });
    },
  };
}
