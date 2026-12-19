/**
 * The top bar: ⌂ back to the start, the design's name (tap to
 * rename), Undo / Redo, "Saved ✓", then the things to check, the Pattern, See it made and
 * ⋯ More (everything else: files, PDF, stitch size, panels, help, language).
 * @module ui/menubar
 */
import { escapeHtml as esc } from './dom.js';
import { STRINGS } from './strings.js';

/** How long "Saved ✓" stays visible after a change (ms). */
const SAVED_MS = 1500;

/**
 * @param {HTMLElement} el
 * @param {{onHome: () => void, onRename: (title: string) => void, onUndo: () => void,
 *   onRedo: () => void, onChecks: () => void, onPattern: () => void, onMaking: () => void,
 *   onMore: (button: HTMLElement) => void}} h
 */
export function createMenubar(el, h) {
  const t = STRINGS.menubar;
  const button = (action, icon, word, extra = '') =>
    `<button type="button" data-action="${action}" aria-label="${esc(word)}" title="${esc(word)}"${extra}><span aria-hidden="true">${icon}</span><span class="word">${esc(word)}</span></button>`;
  el.innerHTML = `${button('home', '⌂', t.home)}
    <label class="title"><span class="sr">${esc(t.titleLabel)}</span>
      <input type="text" data-title enterkeyhint="done" /></label>
    ${button('undo', '↶', t.undo)}${button('redo', '↷', t.redo)}
    <span class="saved" data-saved hidden>${esc(t.saved)}</span>
    <span class="grow"></span>
    <button type="button" class="checks" data-action="checks" hidden><span aria-hidden="true">⚠</span><span data-checks></span></button>
    ${button('pattern', '📖', t.pattern, ' aria-pressed="false"')}
    ${button('making', '▶', t.making, ' aria-pressed="false"')}
    ${button('more', '⋯', t.more, ' aria-haspopup="menu" aria-expanded="false"')}`;
  const title = /** @type {HTMLInputElement} */ (el.querySelector('[data-title]'));
  const saved = /** @type {HTMLElement} */ (el.querySelector('[data-saved]'));
  const at = (action) =>
    /** @type {HTMLButtonElement} */ (el.querySelector(`[data-action=${action}]`));
  let timer = 0;

  at('home').onclick = h.onHome;
  at('undo').onclick = h.onUndo;
  at('redo').onclick = h.onRedo;
  at('checks').onclick = h.onChecks;
  at('pattern').onclick = h.onPattern;
  at('making').onclick = h.onMaking;
  at('more').onclick = () => h.onMore(at('more'));
  title.onchange = () => h.onRename(title.value);
  title.onkeydown = (e) => {
    if (e.key === 'Enter') title.blur();
  };

  return {
    /**
     * @param {{title: string, canUndo: boolean, canRedo: boolean, warnings?: number,
     *   pattern?: boolean, making?: boolean}} s
     */
    render({ title: text, canUndo, canRedo, warnings = 0, pattern = false, making = false }) {
      if (document.activeElement !== title) title.value = text;
      at('undo').disabled = !canUndo;
      at('redo').disabled = !canRedo;
      const checks = at('checks');
      checks.hidden = !warnings;
      const label = t.checks({ n: warnings });
      checks.querySelector('[data-checks]').textContent = label;
      checks.setAttribute('aria-label', label);
      at('pattern').setAttribute('aria-pressed', String(pattern));
      at('making').setAttribute('aria-pressed', String(making));
    },
    /** Show "Saved ✓" for a moment. */
    flashSaved() {
      saved.hidden = false;
      clearTimeout(timer);
      timer = setTimeout(() => (saved.hidden = true), SAVED_MS);
    },
  };
}
