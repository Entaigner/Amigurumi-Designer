/**
 * The start dots of the chosen group: a dot on the toy for every place the
 * group can start, the one in use filled; a tap on another starts the group there. HTML over the
 * 3D view, moved to the places on screen after every frame.
 * @module ui/start-dots
 */
import { escapeHtml as esc } from './dom.js';
import { startChoices } from './group-card.js';
import { STRINGS } from './strings.js';

/**
 * @param {HTMLElement} el overlay container over the canvas (no pointer events itself)
 * @param {import('./scene/scene.js').Scene} scene
 * @param {{onPick: (partId: string, key: string) => void}} h `onPick`: start the group there
 */
export function createStartDots(el, scene, h) {
  /** @type {import('../core/pattern.js').Part|null} */
  let piece = null;
  /** @type {ReturnType<typeof startChoices>} */
  let choices = [];

  scene.onFrame(() => {
    el.hidden = choices.length === 0;
    for (const [i, c] of choices.entries()) {
      const p = scene.project(c.at);
      /** @type {HTMLElement} */ (el.children[i]).style.transform = `translate(${p.x}px, ${p.y}px)`;
    }
  });

  el.addEventListener('click', (e) => {
    const dot = /** @type {HTMLElement} */ (e.target).closest('[data-start-dot]');
    if (piece && dot && dot.getAttribute('aria-pressed') !== 'true') {
      h.onPick(piece.id, /** @type {HTMLElement} */ (dot).dataset.startDot);
    }
  });

  return {
    /** @param {import('../core/pattern.js').Part|null} p the chosen group, or null */
    render(p) {
      piece = p;
      choices = startChoices(p);
      const html = choices
        .map((c) => {
          const label = esc(STRINGS.group.startDot({ where: c.label }));
          return `<button type="button" class="start-dot" data-start-dot="${esc(c.key)}" aria-pressed="${c.pressed}" aria-label="${label}" title="${label}"></button>`;
        })
        .join('');
      if (el.innerHTML !== html) el.innerHTML = html;
    },
  };
}
