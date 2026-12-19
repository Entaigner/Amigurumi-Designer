/**
 * The options bar under the menu bar: on the left the active tool's name and its options, the
 * only area whose content depends on the tool; on the right how the toy is shown (Look, Pattern,
 * See it made). The bar never changes size or place. A choice is a row of buttons on wide
 * screens and one "Stitch: bobble ▾" pop-up button on phones (both are drawn, the stylesheet shows
 * one).
 * @module ui/options-bar
 */
import { yarnLetter } from '../core/colors.js';
import { STRIPE_RANGE, YARN_MAX } from '../core/project.js';
import { EDITABLE_TYPES } from '../core/stitches.js';
import { BRUSH_SIZES } from './brush.js';
import { escapeHtml as esc } from './dom.js';
import { openPopup, togglePopup } from './popup.js';
import { stitchStyle } from './stitch-style.js';
import { STRINGS } from './strings.js';

/** Quick views offered by the Turn tool. */
export const VIEWS = Object.freeze(['front', 'side', 'back', 'top']);
/** What the Eraser takes back. */
const ERASES = Object.freeze(['stitches', 'yarn', 'both']);
/** Stripe choices: 0 = no stripes, else a change every n rounds. */
const STRIPES = [0];
for (let n = STRIPE_RANGE.min; n <= STRIPE_RANGE.max; n++) STRIPES.push(n);

/**
 * @typedef {object} OptionsModel
 * @property {import('./toolbar.js').ToolId} tool
 * @property {string} brush stitch type of the brush
 * @property {import('./brush.js').BrushSize} size of the Stitch brush and Eraser
 * @property {import('../core/project.js').Yarn[]} yarns
 * @property {string} yarn yarn of the Yarn brush and Fill
 * @property {import('./brush.js').BrushSize} yarnSize size of the Yarn brush
 * @property {number} stripes Fill: 0 = none, else every n rounds
 * @property {string} stripeYarn Fill: the stripes' yarn
 * @property {'stitches'|'yarn'|'both'} erase what the Eraser takes back
 * @property {boolean} symmetry both sides together
 * @property {string} look how the toy is drawn
 * @property {boolean} grid lines and see-through sheets in all three directions
 * @property {boolean} making See it made is playing
 *
 * @typedef {object} OptionsHandlers
 * @property {(type: string) => void} onBrush
 * @property {(size: import('./brush.js').BrushSize) => void} onSize
 * @property {(id: string) => void} onYarn
 * @property {(size: import('./brush.js').BrushSize) => void} onYarnSize
 * @property {(every: number) => void} onStripes
 * @property {(id: string) => void} onStripeYarn
 * @property {(what: string) => void} onErase
 * @property {() => void} onSymmetry
 * @property {(look: string) => void} onLook
 * @property {(on: boolean) => void} onGrid
 * @property {() => void} onPattern show or close the Pattern
 * @property {() => void} onMaking start or close See it made
 * @property {(view: string) => void} onView
 * @property {(anchor: HTMLElement, key: 'yarn'|'stripeYarn') => void} onAddYarn add a yarn and
 *   choose it for `key`
 *
 * @typedef {{key: string, label: string, value: string,
 *   choices: Array<{id: string, label: string, dot?: string, help?: string}>,
 *   add?: boolean}} Choice `add`: a yarn choice that ends with "+" (add a yarn)
 */

/** Pop-up item of a yarn choice that adds a yarn. */
const ADD = '+yarn';
/** A small picture: the icon of the Look and grid button. */
const PICTURE_ICON = `<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><rect x="3" y="4.5" width="18" height="15" rx="2.5"/><circle cx="8.5" cy="9.5" r="1.8"/><path d="M3.5 17.5l5.5-5.5 4 4 2.5-2.5 5 5"/></svg>`;
/** The looks of the toy, as the scene calls them. */
const LOOKS = ['structure', 'plush', 'yarn'];

/**
 * @param {HTMLElement} el
 * @param {OptionsHandlers} h
 */
export function createOptionsBar(el, h) {
  const o = STRINGS.options;
  const iconButton = (action, icon, label) =>
    `<button type="button" class="opt-icon" data-view-action="${action}" title="${esc(label)}" aria-label="${esc(label)}" aria-pressed="false"><span aria-hidden="true">${icon}</span></button>`;
  el.innerHTML = `<div class="opt-tools"></div>
    <div class="opt-view">
      <button type="button" class="look-button" data-look-menu aria-haspopup="true" aria-expanded="false" title="${esc(o.lookMenu)}" aria-label="${esc(o.lookMenu)}">${PICTURE_ICON}</button>
      <div class="look-menu" hidden>
        <select data-look aria-label="${esc(o.look)}">${LOOKS.map((id) => `<option value="${id}">${esc(o.looks[id])}</option>`).join('')}</select>
        <button type="button" class="toggle" data-grid aria-pressed="false" title="${esc(o.gridHelp)}"><span aria-hidden="true">▦</span> ${esc(o.grid)}</button>
      </div>
      ${iconButton('pattern', '📖', o.pattern)}${iconButton('making', '▶', o.making)}
    </div>`;
  const tools = /** @type {HTMLElement} */ (el.querySelector('.opt-tools'));
  const look = /** @type {HTMLSelectElement} */ (el.querySelector('[data-look]'));
  // The look and its buttons may be moved elsewhere (onto the toy).
  const viewEl = /** @type {HTMLElement} */ (el.querySelector('.opt-view'));
  const viewButton = (action) => viewEl.querySelector(`[data-view-action=${action}]`);
  viewEl.addEventListener('click', (e) => {
    const view = e.target.closest('[data-view-action]');
    if (view) (view.dataset.viewAction === 'pattern' ? h.onPattern : h.onMaking)();
  });
  look.onchange = () => h.onLook(look.value);
  // The Look and the Grid sit in a small menu behind a picture button.
  const menuButton = /** @type {HTMLElement} */ (viewEl.querySelector('[data-look-menu]'));
  const menu = /** @type {HTMLElement} */ (viewEl.querySelector('.look-menu'));
  const grid = /** @type {HTMLElement} */ (viewEl.querySelector('[data-grid]'));
  const showMenu = (on) => {
    menu.hidden = !on;
    menuButton.setAttribute('aria-expanded', String(on));
  };
  menuButton.onclick = () => showMenu(menu.hidden);
  grid.onclick = () => h.onGrid(grid.getAttribute('aria-pressed') !== 'true');
  document.addEventListener('pointerdown', (e) => {
    if (!menu.hidden && !viewEl.contains(/** @type {Node} */ (e.target))) showMenu(false);
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !menu.hidden) showMenu(false);
  });
  /** @type {Record<string, Choice>} */
  let choices = {};
  let drawn = '';
  /** No room for another yarn. */
  let full = false;
  const pick = {
    brush: h.onBrush,
    size: h.onSize,
    view: h.onView,
    yarn: h.onYarn,
    yarnSize: h.onYarnSize,
    stripes: (id) => h.onStripes(Number(id)),
    stripeYarn: h.onStripeYarn,
    erase: h.onErase,
  };

  const choice = (c) => {
    const current = c.choices.find((x) => x.id === c.value);
    const seg = c.choices
      .map(
        (x) =>
          `<button type="button" data-choice="${esc(c.key)}" data-id="${esc(x.id)}" aria-pressed="${x.id === c.value}"${x.help ? ` title="${esc(x.help)}"` : ''}>${x.dot ? `<span class="dot" style="background:${esc(x.dot)}"></span>` : ''}${esc(x.label)}</button>`,
      )
      .join('');
    const add = c.add
      ? `<button type="button" class="opt-add" data-add="${esc(c.key)}" title="${esc(STRINGS.yarns.addItem)}" aria-label="${esc(STRINGS.yarns.addItem)}" aria-haspopup="menu" aria-expanded="false"${full ? ' disabled' : ''}>+</button>`
      : '';
    return `<div class="opt"><span class="opt-label">${esc(c.label)}</span>
      <div class="opt-seg seg" role="group">${seg}${add}</div>
      <button type="button" class="opt-drop" data-drop="${esc(c.key)}" aria-haspopup="menu" aria-expanded="false">${esc(c.label)}: ${current ? esc(current.label) : ''} ▾</button></div>`;
  };
  const toggle = (id, label, on) =>
    `<button type="button" class="toggle" data-toggle="${id}" aria-pressed="${on}">${esc(label)}</button>`;

  el.onclick = (e) => {
    const b = e.target.closest('[data-choice]');
    if (b) pick[b.dataset.choice](b.dataset.id);
    const add = e.target.closest('[data-add]');
    if (add) h.onAddYarn(add, add.dataset.add);
    const drop = e.target.closest('[data-drop]');
    if (drop) {
      const c = choices[drop.dataset.drop];
      togglePopup(drop, () =>
        openPopup(
          drop,
          [
            ...c.choices.map((x) => ({
              id: x.id,
              label: x.help ? `${x.label}: ${x.help}` : x.label,
              checked: x.id === c.value,
              dot: x.dot,
            })),
            ...(c.add ? [{ id: ADD, label: STRINGS.yarns.addItem, disabled: full }] : []),
          ],
          (id) => (id === ADD ? h.onAddYarn(drop, c.key) : pick[c.key](id)),
        ),
      );
    }
    const t = e.target.closest('[data-toggle]');
    if (t) h.onSymmetry();
  };

  return {
    /** The part that depends on the tool, put away while See it made plays. */
    toolsEl: tools,
    /** The Look and grid button and its menu, with Pattern and See it made. */
    lookEl: viewEl,
    /** @param {boolean} on the Pattern is on screen */
    setPattern(on) {
      viewButton('pattern').setAttribute('aria-pressed', String(on));
    },
    /** @param {OptionsModel} m */
    render(m) {
      const tool = STRINGS.tools[m.tool];
      const name = tool.name || tool.label;
      const stitch = {
        key: 'brush',
        label: o.stitch,
        value: m.brush,
        choices: EDITABLE_TYPES.map((type) => ({
          id: type,
          label: STRINGS.stitchLabels[type],
          dot: stitchStyle(type).color,
          help: o.stitches[type],
        })),
      };
      const size = {
        key: 'size',
        label: o.size,
        value: m.size,
        choices: BRUSH_SIZES.map((id) => ({ id, label: o.sizes[id] })),
      };
      const view = {
        key: 'view',
        label: o.lookFrom,
        value: '',
        choices: VIEWS.map((id) => ({ id, label: STRINGS.status.views[id] })),
      };
      const yarnChoices = m.yarns.map((y, i) => ({
        id: y.id,
        label: `${yarnLetter(i)} ${y.name}`,
        dot: y.color,
      }));
      full = m.yarns.length >= YARN_MAX;
      const yarn = { key: 'yarn', label: o.yarn, value: m.yarn, choices: yarnChoices, add: true };
      const yarnSize = {
        key: 'yarnSize',
        label: o.size,
        value: m.yarnSize,
        choices: BRUSH_SIZES.map((id) => ({ id, label: o.sizes[id] })),
      };
      const stripes = {
        key: 'stripes',
        label: o.stripes,
        value: String(m.stripes),
        choices: STRIPES.map((n) => ({ id: String(n), label: o.stripeChoices[n] })),
      };
      const stripeYarn = {
        key: 'stripeYarn',
        label: o.stripeYarn,
        value: m.stripeYarn,
        choices: yarnChoices,
        add: true,
      };
      const erase = {
        key: 'erase',
        label: o.erase,
        value: m.erase,
        choices: ERASES.map((id) => ({ id, label: o.erases[id] })),
      };
      const both = toggle('symmetry', o.bothSides, m.symmetry);
      const parts = {
        move: [both],
        brush: [choice(stitch), choice(size), both],
        eraser: [choice(erase), choice(size), both],
        yarnBrush: [choice(yarn), choice(yarnSize), both],
        fill: [choice(yarn), choice(stripes), ...(m.stripes ? [choice(stripeYarn)] : []), both],
        picker: [`<span class="muted">${esc(o.pickerHint)}</span>`],
        turn: [choice(view)],
      }[m.tool];
      choices = { brush: stitch, size, view, yarn, yarnSize, stripes, stripeYarn, erase };
      const html = `<span class="opt-tool"><span aria-hidden="true">${tool.icon}</span> <span class="word">${esc(name)}</span></span>${parts.join('')}`;
      if (html !== drawn) tools.innerHTML = drawn = html; // keeps an open pop-up's button
      look.value = m.look;
      look.disabled = m.making;
      grid.setAttribute('aria-pressed', String(m.grid));
      viewButton('making').setAttribute('aria-pressed', String(m.making));
    },
  };
}
