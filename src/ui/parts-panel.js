/**
 * The Parts panel, like layers in a photo editor: the design row on top,
 * then every item in the order it is made: a part on its own, or a group (parts crocheted in one
 * piece) with its parts indented. Each item says what it is sewn onto ("The base", "Sewn onto
 * Body", "A piece of its own"): the item above it that it touches. Tap a row to choose it and open
 * its card, tap it again to choose nothing; 👁 hides a part or a group on the toy. Hold a row and
 * drop it on another part to crochet them in one piece, on a "Move here" slot to change its place
 * (and so what it is sewn onto), or a part of a group on the zone under the list to take it out.
 * + Add sits at the foot.
 * @module ui/parts-panel
 */
import { escapeHtml as esc } from './dom.js';
import { attachRowDrag } from './row-drag.js';
import { STRINGS } from './strings.js';

/**
 * @typedef {object} PartsModel
 * @property {import('../core/pattern.js').Result} result
 * @property {import('../core/project.js').ProjectEdit[]} edits
 * @property {string} title the design's name
 * @property {Set<string>} [madeNames] parts whose name the app made up
 * @property {number} partCount
 * @property {string|null} selectedId the chosen part
 * @property {string[]} several the parts chosen with Ctrl
 * @property {boolean} design the design is chosen
 * @property {string|null} chosenGroup the chosen group, by pattern part id
 * @property {Set<string>} hidden hidden shape ids
 * @property {(shapeId: string) => string} colorOf colour of a shape's yarn
 * @property {(shapeId: string) => number} orderOf a shape's place in the list: a group's parts
 *   are shown in this order
 *
 * @typedef {object} PartsHandlers
 * @property {(id: string, add: boolean) => void} onChoose shape id (the chosen one again: choose
 *   nothing); `add`: with Ctrl, add it to the parts chosen or take it out
 * @property {() => void} onDesign the design row (again: choose nothing)
 * @property {(id: string) => void} onPiece a group row, by pattern part id (again: choose nothing)
 * @property {(ids: string[]) => void} onEye show or hide these shapes together
 * @property {(button: HTMLElement) => void} onAdd
 * @property {(held: import('./row-drag.js').Held) => DragOptions|null} onDragRow a row was picked
 *   up (null: it can't be moved now)
 * @property {(held: import('./row-drag.js').Held, target: import('./row-drag.js').DropTarget|null) => void} onDropRow
 *
 * @typedef {object} DragOptions
 * @property {Set<string>} lit the parts it can be dropped on to crochet them in one piece
 * @property {boolean} out it can be taken out of its group
 * @property {boolean} slots it can be dropped on a "Move here" slot
 */

/**
 * @param {HTMLElement} el
 * @param {PartsHandlers} h
 */
export function createPartsPanel(el, h) {
  const t = STRINGS.parts;
  el.innerHTML = `<div class="layers" data-list></div>
    <div class="panel-foot">
      <button type="button" class="primary" data-action="add" aria-haspopup="menu" aria-expanded="false">${esc(t.add)}</button>
    </div>`;
  const list = el.querySelector('[data-list]');
  /** @type {Map<string, string[]>} eye button key → shape ids that hide together */
  let eyeGroups = new Map();
  let shown = '';
  /** @type {import('./row-drag.js').Held|null} */
  let dragged = null;

  const marked = () => list.querySelectorAll('.drop-ok, .dragging');
  const showSlots = (on) => {
    for (const slot of list.querySelectorAll('[data-slot]')) slot.hidden = !on;
  };
  attachRowDrag(el, {
    onStart(held) {
      const drop = h.onDragRow(held);
      if (!drop) return false;
      dragged = held;
      const isHeld = (row) =>
        'id' in held ? row.dataset.id === held.id : row.dataset.piece === held.piece;
      for (const row of list.querySelectorAll('.row[data-id], .row[data-piece]')) {
        row.classList.toggle('dragging', isHeld(row));
        row.classList.toggle('drop-ok', drop.lit.has(row.dataset.id));
      }
      const zone = list.querySelector('[data-out]');
      if (zone) zone.hidden = !drop.out;
      showSlots(drop.slots);
      return true;
    },
    onEnd(target) {
      for (const row of marked()) row.classList.remove('drop-ok', 'dragging');
      const zone = list.querySelector('[data-out]');
      if (zone) zone.hidden = true;
      showSlots(false);
      h.onDropRow(dragged, target);
    },
  });

  el.onclick = (e) => {
    const eye = e.target.closest('[data-eye]');
    if (eye) return h.onEye(eyeGroups.get(eye.dataset.eye));
    if (e.target.closest('[data-design]')) return h.onDesign();
    const piece = e.target.closest('[data-piece]');
    if (piece) return h.onPiece(piece.dataset.piece);
    const row = e.target.closest('[data-id]');
    if (row) return h.onChoose(row.dataset.id, e.ctrlKey || e.metaKey);
    const add = e.target.closest('[data-action=add]');
    if (add) h.onAdd(add);
  };

  return {
    /** @param {PartsModel} m */
    render(m) {
      eyeGroups = new Map();
      const names = new Map(m.result.parts.map((p) => [p.id, p.name]));
      /** What an item is sewn onto: the first item is the base. */
      const placeOf = (part, i) =>
        i === 0 ? t.base : part.host ? t.sewnOnto({ name: names.get(part.host) }) : t.ownPiece;
      // A name the app made up: warning colour and ✎, to invite an own name.
      const name = (text, place, made = false) => {
        const label = made
          ? `<span class="name made" title="${esc(STRINGS.card.madeName)}"><span aria-hidden="true">✎ </span>${esc(text)}</span>`
          : `<span class="name">${esc(text)}</span>`;
        return place
          ? `<span class="names">${label}<small class="place">${esc(place)}</small></span>`
          : label;
      };
      const eye = (key, hidden) =>
        `<button type="button" class="eye" data-eye="${esc(key)}" title="${esc(hidden ? t.show : t.hide)}" aria-label="${esc(hidden ? t.show : t.hide)}">${hidden ? '◡' : '👁'}</button>`;
      const warn = (warnings) => warnings.map((w) => `<p class="warn">⚠ ${esc(w)}</p>`).join('');
      const row = (ball, warnings, ids, place) => {
        const n = m.edits.filter((e) => e.shapeId === ball.id).length;
        const hidden = ids.some((id) => m.hidden.has(id));
        eyeGroups.set(ball.id, ids);
        return `<li class="${place ? '' : 'indent'}${hidden ? ' is-hidden' : ''}">
          <button type="button" class="row" data-id="${esc(ball.id)}" aria-pressed="${ball.id === m.selectedId || m.several.includes(ball.id)}">
            <span class="dot big" style="background:${esc(m.colorOf(ball.id))}"></span>${name(ball.name, place, !!m.madeNames?.has(ball.id))}
            ${n ? `<span class="badge" title="${esc(t.stitchChangesLabel)}">${esc(t.stitchChanges({ n }))}</span>` : ''}
            ${warnings.length ? '<span class="badge warn">⚠</span>' : ''}</button>
          ${eye(ball.id, hidden)}${warn(warnings)}</li>`;
      };
      const groupRow = (part, ids, place) => {
        const hidden = ids.some((id) => m.hidden.has(id));
        eyeGroups.set(part.id, ids);
        return `<li class="piece${hidden ? ' is-hidden' : ''}">
          <button type="button" class="row" data-piece="${esc(part.id)}" aria-pressed="${m.chosenGroup === part.id}">
            <span class="piece-mark" aria-hidden="true">◆</span>${name(part.name, place)}
            ${part.warnings.length ? '<span class="badge warn">⚠</span>' : ''}</button>
          ${eye(part.id, hidden)}${warn(part.warnings)}</li>`;
      };
      // A "Move here" slot before every item, and one at the end.
      const slot = (before = '') =>
        `<li class="slot" data-slot="items"${before ? ` data-before="${esc(before)}"` : ''} hidden>${esc(t.moveHere)}</li>`;
      const items = m.result.parts.map((part, i) => {
        const ids = part.balls.map((b) => b.id);
        const place = placeOf(part, i);
        if (part.balls.length === 1)
          return slot(part.id) + row(part.balls[0], part.warnings, ids, place);
        const parts = [...part.balls]
          .sort((a, b) => m.orderOf(a.id) - m.orderOf(b.id))
          .map((b) => row(b, [], ids, ''))
          .join('');
        return slot(part.id) + groupRow(part, ids, place) + parts;
      });
      const design = `<ul class="rows"><li class="design"><button type="button" class="row" data-design aria-pressed="${m.design}">
        <span class="piece-mark" aria-hidden="true">▣</span><span class="name">${esc(m.title)}</span>
        <small class="muted">${esc(t.partCount({ n: m.partCount }))}</small></button></li></ul>`;
      const anyHidden = m.hidden.size > 0;
      const html =
        design +
        (items.length
          ? `<ul class="rows">${items.join('')}${slot()}</ul>` +
            `<div class="drop-zone" data-out hidden>${esc(t.dropOut)}</div>` +
            (anyHidden ? `<p class="muted">${esc(t.hiddenNote)}</p>` : '')
          : `<p class="muted">${esc(t.empty)}</p>`);
      // Rebuilt only when something changed: a row held by a finger must stay in place.
      if (html !== shown) list.innerHTML = shown = html;
    },
  };
}
