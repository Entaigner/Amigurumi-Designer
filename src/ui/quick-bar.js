/**
 * The quick bar next to the chosen part or group on the toy: Yarn ▾, Turn,
 * Group, Mirror copy, Copy, Delete. While grouping it says what to tap and offers Done. It sits
 * above the box around the part or group (below it when there is no room), inside the toy area and
 * clear of the card, and hides while a part is dragged.
 * Moved to the part's place on screen after every frame, like the selection box.
 * @module ui/quick-bar
 */
import { bounds } from '../core/shape-geometry.js';
import { escapeHtml as esc } from './dom.js';
import { STRINGS } from './strings.js';

/** Gap between the bar and the part's box, and the edge of the toy area (px). */
const GAP_PX = 8;

/**
 * @typedef {object} QuickBarModel
 * @property {import('../core/project.js').Shape[]} shapes the chosen part or group, if shown
 * @property {string} yarnColor colour of its yarn
 * @property {boolean} canMirror
 * @property {boolean} canTurn
 * @property {string|null} grouping the hint while grouping, else null
 * @property {boolean} dragging a part is being dragged
 *
 * @typedef {object} QuickBarHandlers
 * @property {(button: HTMLElement) => void} onYarnMenu
 * @property {() => void} onTurn open the card's Turn section
 * @property {() => void} onGroup start grouping
 * @property {() => void} onMirror
 * @property {() => void} onCopy
 * @property {() => void} onDelete
 * @property {() => void} onDone stop grouping
 * @property {() => void} onSave save the part or group for later
 * @property {() => void} onDetails open This part
 */

/**
 * @param {HTMLElement} el
 * @param {import('./scene/scene.js').Scene} scene
 * @param {QuickBarHandlers} h
 * @param {HTMLElement} card the card over the toy, which the bar keeps clear of
 */
export function createQuickBar(el, scene, h, card) {
  const t = STRINGS.quick;
  const button = (action, icon, word, extra = '') =>
    `<button type="button" data-action="${action}"${extra}><span class="icon" aria-hidden="true">${icon}</span><span class="word">${esc(word)}</span></button>`;
  el.innerHTML = `<div class="quick-tools">
      ${button('yarn', '<span class="dot"></span>', `${t.yarn} ▾`, ' aria-haspopup="menu" aria-expanded="false"')}
      ${button('turn', '⟳', t.turn)}
      ${button('group', '⛓', t.group)}
      ${button('mirror', '⇆', t.mirror)}
      ${button('copy', '⧉', t.copy)}
      ${button('delete', '🗑', t.delete)}
      ${button('save', '☆', t.save)}
      ${button('details', 'ⓘ', t.details)}
    </div>
    <div class="quick-grouping"><span class="hint"></span>${button('done', '✓', t.done)}</div>`;
  const q = (sel) => el.querySelector(sel);
  /** @type {QuickBarModel|null} */
  let model = null;

  el.onclick = (e) => {
    const b = e.target.closest('[data-action]');
    if (!b) return;
    const act = {
      yarn: () => h.onYarnMenu(b),
      turn: h.onTurn,
      group: h.onGroup,
      mirror: h.onMirror,
      copy: h.onCopy,
      delete: h.onDelete,
      done: h.onDone,
      save: h.onSave,
      details: h.onDetails,
    }[b.dataset.action];
    act();
  };

  scene.onFrame(() => {
    const shapes = model && !model.dragging ? model.shapes : [];
    el.hidden = !shapes.length;
    if (!shapes.length) return;
    const { centre, radius } = sphereAround(shapes);
    const c = scene.project(centre);
    const half = radius * scene.pixelsPerUnit(centre);
    const area = el.parentElement.getBoundingClientRect();
    const { width, height } = el.getBoundingClientRect();
    const box = card.hidden ? null : card.getBoundingClientRect();
    const clear = (x, y) =>
      !box ||
      area.left + x >= box.right ||
      area.left + x + width <= box.left ||
      area.top + y >= box.bottom ||
      area.top + y + height <= box.top;
    const clampX = (x) => Math.min(Math.max(x, GAP_PX), area.width - width - GAP_PX);
    const clampY = (y) => Math.min(Math.max(y, GAP_PX), area.height - height - GAP_PX);
    // Above the part, else below it; centred on it, else just right of the card.
    const ys = [c.y - half - GAP_PX - height, c.y + half + GAP_PX].map(clampY);
    const xs = [c.x - width / 2, box ? box.right - area.left + GAP_PX : 0].map(clampX);
    const spots = ys.flatMap((y) => xs.map((x) => [x, y]));
    const [x, y] = spots.find(([sx, sy]) => clear(sx, sy)) || spots[0];
    el.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
  });

  return {
    /** @param {QuickBarModel} m */
    render(m) {
      model = m;
      if (!m.shapes.length) return;
      el.classList.toggle('grouping', m.grouping !== null);
      q('.hint').textContent = m.grouping || '';
      q('[data-action=yarn] .dot').style.background = m.yarnColor;
      q('[data-action=mirror]').disabled = !m.canMirror;
      q('[data-action=turn]').disabled = !m.canTurn;
    },
  };
}

/** The middle of the box around some shapes, and half its longest side. */
function sphereAround(shapes) {
  const boxes = shapes.map(bounds);
  const lo = (k) => Math.min(...boxes.map((b) => b.min[k]));
  const hi = (k) => Math.max(...boxes.map((b) => b.max[k]));
  const centre = {
    x: (lo('x') + hi('x')) / 2,
    y: (lo('y') + hi('y')) / 2,
    z: (lo('z') + hi('z')) / 2,
  };
  const radius = Math.max(...['x', 'y', 'z'].map((k) => hi(k) - lo(k))) / 2;
  return { centre, radius };
}
