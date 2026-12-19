/**
 * The shape tray: tiles to add a shape, "As a pair", and the
 * tab My shapes with the parts and groups saved for later. Tap a tile to add it beside the chosen
 * part (with nothing chosen: in the middle).
 * @module ui/tray
 */
import { escapeHtml as esc } from './dom.js';
import { SHAPE_ICONS } from './shape-icons.js';
import { STRINGS } from './strings.js';

/** The shapes in the tray: the round ones, then the outlines. */
export const TRAY_KINDS = Object.freeze([
  'ball',
  'egg',
  'tube',
  'cone',
  'teardrop',
  'halfCircle',
  'leaf',
  'rectangle',
  'triangle',
  'wing',
]);

/**
 * @param {HTMLElement} el
 * @param {{onAdd: (kind: string) => void, onPair: () => void,
 *   onAddSaved: (id: string) => void, onRemoveSaved: (id: string) => void,
 *   onToFile: () => void, onFromFile: () => void}} h
 */
export function createTray(el, h) {
  const t = STRINGS.tray;
  let tab = 'shapes';
  el.innerHTML = `<div class="tray-tabs" role="tablist">
      <button type="button" role="tab" data-tab="shapes" aria-selected="true">${esc(t.shapes)}</button>
      <button type="button" role="tab" data-tab="mine" aria-selected="false">☆ ${esc(t.mine)}</button>
      <button type="button" class="toggle" data-pair aria-pressed="false" title="${esc(t.pairHelp)}">${esc(t.pair)}</button>
    </div>
    <div class="tray-tiles" data-list></div>
    <div class="tray-files" data-files hidden>
      <button type="button" data-to-file>⤓ ${esc(t.toFile)}</button>
      <button type="button" data-from-file>⤒ ${esc(t.fromFile)}</button>
      <p class="tray-tip" data-ios-tip hidden>${esc(t.iosTip)}</p>
    </div>`;
  const list = /** @type {HTMLElement} */ (el.querySelector('[data-list]'));
  const files = /** @type {HTMLElement} */ (el.querySelector('[data-files]'));
  /** @type {{saved: Array<{id: string, name: string, count: number, colors: string[]}>, pair: boolean, iosTip?: boolean}} */
  let model = { saved: [], pair: false };

  function draw() {
    for (const b of el.querySelectorAll('[data-tab]')) {
      b.setAttribute('aria-selected', String(b.dataset.tab === tab));
    }
    const pair = el.querySelector('[data-pair]');
    pair.hidden = tab !== 'shapes';
    pair.setAttribute('aria-pressed', String(model.pair));
    files.hidden = tab !== 'mine';
    files.querySelector('[data-to-file]').hidden = !model.saved.length;
    files.querySelector('[data-ios-tip]').hidden = !model.iosTip;
    if (tab === 'shapes') {
      list.innerHTML = TRAY_KINDS.map(
        (kind) =>
          `<button type="button" class="tile" data-kind="${kind}">${SHAPE_ICONS[kind]}<span>${esc(STRINGS.parts.shapes[kind])}</span></button>`,
      ).join('');
    } else if (!model.saved.length) {
      list.innerHTML = `<p class="tray-empty">${esc(t.empty)}</p>`;
    } else {
      list.innerHTML = model.saved
        .map(
          (s) => `<div class="tile saved-tile">
            <button type="button" class="saved-add" data-saved-id="${esc(s.id)}">
              <span class="saved-dots" aria-hidden="true">${s.colors
                .slice(0, 4)
                .map((c) => `<span style="background:${esc(c)}"></span>`)
                .join('')}</span>
              <span>${esc(s.name)}</span><small>${esc(t.parts({ n: s.count }))}</small></button>
            <button type="button" class="saved-remove" data-remove="${esc(s.id)}" aria-label="${esc(t.remove({ name: s.name }))}" title="${esc(t.remove({ name: s.name }))}">✕</button>
          </div>`,
        )
        .join('');
    }
  }

  el.onclick = (e) => {
    const target = /** @type {HTMLElement} */ (e.target);
    const tabButton = target.closest('[data-tab]');
    if (tabButton) {
      tab = tabButton.dataset.tab;
      return draw();
    }
    if (target.closest('[data-pair]')) return h.onPair();
    if (target.closest('[data-to-file]')) return h.onToFile();
    if (target.closest('[data-from-file]')) return h.onFromFile();
    const kind = target.closest('[data-kind]');
    if (kind) return h.onAdd(kind.dataset.kind);
    const remove = target.closest('[data-remove]');
    if (remove) return h.onRemoveSaved(remove.dataset.remove);
    const saved = target.closest('[data-saved-id]');
    if (saved) h.onAddSaved(saved.dataset.savedId);
  };

  draw();
  return {
    /** @param {typeof model} next */
    render(next) {
      const same = JSON.stringify(next) === JSON.stringify(model);
      model = next;
      if (!same) draw();
    },
    /** Show My shapes (after saving). */
    showMine() {
      tab = 'mine';
      draw();
    },
  };
}
