/**
 * The yarns of the design as a list (in the design card): letter, colour, name; the first is the
 * main yarn "A". Tap a yarn to crochet with it (Yarn brush and Fill); ✎ renames it, changes its
 * colour or deletes it; + Add yarn adds one.
 * @module ui/yarn-list
 */
import { yarnLetter } from '../core/colors.js';
import { YARN_MAX } from '../core/project.js';
import { escapeHtml as esc } from './dom.js';
import { openPopup, togglePopup } from './popup.js';
import { STRINGS } from './strings.js';
import { chooseYarnColor } from './yarn-colors.js';

/**
 * @typedef {import('../core/project.js').Yarn} Yarn
 *
 * @typedef {object} YarnsModel
 * @property {Yarn[]} yarns
 * @property {string} chosen id of the yarn the brushes use
 *
 * @typedef {object} YarnsHandlers
 * @property {(id: string) => void} onChoose
 * @property {(color: string, name: string) => void} onAdd
 * @property {(id: string, name: string) => void} onRename
 * @property {(id: string, color: string) => void} onRecolor
 * @property {(id: string) => void} onDelete
 */

/**
 * @param {HTMLElement} el
 * @param {YarnsHandlers} h
 */
export function createYarnList(el, h) {
  const t = STRINGS.yarns;
  el.innerHTML = `<p class="muted small">${esc(t.hint)}</p><ul class="rows" data-list></ul>
    <button type="button" class="primary" data-action="addYarn" aria-haspopup="menu" aria-expanded="false">${esc(t.add)}</button>`;
  const list = el.querySelector('[data-list]');
  const add = el.querySelector('[data-action=addYarn]');
  /** @type {YarnsModel} */
  let model = { yarns: [], chosen: '' };
  /** Yarn whose name is being typed (its row is a text field). */
  let renaming = null;

  function startRename(id) {
    renaming = id;
    draw();
    const field = list.querySelector('[data-rename]');
    field.focus();
    field.select();
  }

  function finishRename(field) {
    if (renaming === null) return;
    const id = renaming;
    renaming = null;
    h.onRename(id, field.value);
  }

  function openChange(button) {
    const id = button.dataset.edit;
    const items = [
      { id: 'rename', label: t.rename },
      { id: 'recolor', label: t.recolor },
      '-',
      { id: 'delete', label: t.delete, disabled: model.yarns.length <= 1 },
    ];
    openPopup(button, items, (action) => {
      if (action === 'rename') startRename(id);
      else if (action === 'delete') h.onDelete(id);
      else chooseYarnColor(button, (color) => h.onRecolor(id, color));
    });
  }

  el.onclick = (e) => {
    const edit = e.target.closest('[data-edit]');
    if (edit) return togglePopup(edit, () => openChange(edit));
    const row = e.target.closest('[data-yarn]');
    if (row) return h.onChoose(row.dataset.yarn);
    if (e.target.closest('[data-action=addYarn]')) {
      togglePopup(add, () => chooseYarnColor(add, h.onAdd));
    }
  };
  list.onkeydown = (e) => {
    if (e.target.matches('[data-rename]') && e.key === 'Enter') e.target.blur();
  };
  list.addEventListener('focusout', (e) => {
    if (e.target.matches('[data-rename]')) finishRename(e.target);
  });

  function draw() {
    list.innerHTML = model.yarns
      .map((y, i) => {
        const dot = `<span class="dot big" style="background:${esc(y.color)}"></span>`;
        const letter = `<b class="letter">${yarnLetter(i)}</b>`;
        const main = i === 0 ? `<small class="muted">${esc(t.main)}</small>` : '';
        const body =
          y.id === renaming
            ? `<label class="row rename">${letter}${dot}<input type="text" data-rename value="${esc(y.name)}" aria-label="${esc(t.nameLabel)}" enterkeyhint="done" /></label>`
            : `<button type="button" class="row" data-yarn="${esc(y.id)}" aria-pressed="${y.id === model.chosen}">${letter}${dot}<span class="name">${esc(y.name)}</span>${main}</button>`;
        return `<li>${body}<button type="button" class="eye" data-edit="${esc(y.id)}" title="${esc(t.change)}" aria-label="${esc(t.change)}" aria-haspopup="menu" aria-expanded="false">✎</button></li>`;
      })
      .join('');
    add.disabled = model.yarns.length >= YARN_MAX;
    add.title = add.disabled ? t.full : '';
  }

  return {
    /** @param {YarnsModel} m */
    render(m) {
      model = m;
      if (renaming === null) draw();
    },
  };
}
