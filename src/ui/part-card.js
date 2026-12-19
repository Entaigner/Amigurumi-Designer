/**
 * The part card's content: the chosen part's settings: shape, size, yarn,
 * turn, move a little and its warnings; how it is sewn on and where it is stuffed (a part on its
 * own) or its group (a part in a group); and folded below: stitches & paint, and the pattern of
 * this part. Nothing above Move a little may depend on where the part is, so its buttons stay
 * under the finger.
 * Its name is the card's title (`card-shell.js`). Built once and updated in place, so a slider
 * keeps working while the toy is redrawn.
 * @module ui/part-card
 */
import { ADD_KINDS } from '../core/add-shape.js';
import { WAYS } from '../core/outline.js';
import { OUTLINE_KINDS } from '../core/outline-ops.js';
import { radiusForRoundCount, roundCountForRadius } from '../core/pattern.js';
import { RADIUS_RANGE } from '../core/project.js';
import { escapeHtml as esc } from './dom.js';
import { renderPatternView } from './pattern-view.js';
import {
  choiceCards,
  orderClick,
  orderLine,
  showChoice,
  showOrder,
  showStart,
  startLine,
} from './group-card.js';
import { SHAPE_ICONS } from './shape-icons.js';
import { STRINGS } from './strings.js';
import { attachStuffing, showStuffing, stuffingSection } from './stuffing-section.js';
import { attachTurn, showTurn, turnSection } from './turn-section.js';

/** One tap on a "Move a little" button moves the part this far (stitch units). */
const NUDGE = 0.5;
/** Size slider step (stitch units). */
const SIZE_STEP = 0.5;
/** "Move a little" buttons: string key → [axis, direction]. Right = +x, the viewer's right. */
const NUDGES = {
  higher: ['y', 1],
  lower: ['y', -1],
  left: ['x', -1],
  right: ['x', 1],
  forwards: ['z', 1],
  back: ['z', -1],
};

/** A row of choices for an outline part (`data-outline` = its key). */
function outlineChoice(key, label, names) {
  const buttons = Object.entries(names)
    .map(
      ([value, name]) =>
        `<button type="button" data-outline="${key}" data-value="${value}">${esc(name)}</button>`,
    )
    .join('');
  return `<div class="field"><span>${esc(label)}</span><div class="choice-row">${buttons}</div></div>`;
}

/** Show a part's outline choices; only an outline part has them. */
function showOutline(el, shape) {
  const box = el.querySelector('[data-outline-only]');
  box.hidden = !shape.outline;
  if (!shape.outline) return;
  const section = shape.section ?? 'round';
  const now = { section, worked: shape.worked ?? WAYS[section][0], top: shape.top ?? 'closed' };
  for (const b of box.querySelectorAll('[data-outline]')) {
    const { outline: key, value } = b.dataset;
    b.setAttribute('aria-pressed', String(now[key] === value));
    b.disabled =
      (key === 'worked' && !WAYS[section].includes(value)) ||
      (key === 'top' && (now.worked === 'rows' || (value === 'flat' && section !== 'flat2')));
  }
  box.querySelector('[data-flat-only]').hidden = !section.startsWith('flat');
  const curve = /** @type {HTMLInputElement} */ (box.querySelector('[data-curve]'));
  if (document.activeElement !== curve) curve.value = String(shape.curve ?? 0);
}

/** @returns {string} the "Move a little" buttons */
export function nudgeButtons() {
  return Object.keys(NUDGES)
    .map((key) => `<button type="button" data-nudge="${key}">${esc(STRINGS.card[key])}</button>`)
    .join('');
}

/**
 * @param {string} key a `data-nudge` value
 * @returns {{x: number, y: number, z: number}} how far one tap moves
 */
export function nudgeDelta(key) {
  const [axis, dir] = NUDGES[key];
  return { x: 0, y: 0, z: 0, [axis]: dir * NUDGE };
}

/**
 * @typedef {object} PartCardModel
 * @property {import('../core/project.js').Shape} shape
 * @property {import('../core/project.js').Shape|null} partner its left/right partner
 * @property {boolean} symmetry Both sides together is on
 * @property {'open'|'stuffed'|null} sewn how it is sewn on: a part on its own that is sewn onto
 *   another part, else null
 * @property {{name: string, first: boolean}|null} group the group it is in (`first`: it is first
 *   among the group's parts), or null
 * @property {import('./stuffing-section.js').StuffingModel|null} stuffing where its piece is
 *   stuffed: a part on its own, else null
 * @property {boolean} canTurn it has an end to turn (egg, tube, cone)
 * @property {number} widest radius of its widest round
 * @property {Partial<import('../core/pattern.js').Options>} options stitch size of the design
 * @property {number} editCount special stitches on this part
 * @property {number} paintedCount painted spots on this part
 * @property {{letter: string, name: string, color: string}} yarn the part's yarn
 * @property {string[]} warnings what's wrong with the part, in crochet words
 * @property {import('../core/pattern.js').Result} pattern the pattern of the piece it is in
 * @property {import('../core/pattern.js').Part|null} ownPiece the piece it is on its own (where it
 *   starts is chosen here: it has no piece card), else null
 * @property {import('./group-card.js').Place|null} place its place in the pattern when it is a
 *   piece of its own or made separately
 * @property {import('./pattern-view.js').Highlight|null} highlight
 * @property {Map<string, string>} yarnColors
 *
 * @typedef {object} PartCardHandlers
 * @property {() => void} onBeginEdit start of one undo step
 * @property {(id: string, patch: object) => void} onPatch
 * @property {(id: string, kind: import('../core/project.js').ShapeKind) => void} onKind
 * @property {(id: string) => void} onEditOutline open the outline editor
 * @property {(id: string, change: import('../core/outline-ops.js').OutlineChange) => void} onOutline
 *   one change of its outline choices, one undo step
 * @property {(id: string, change: import('../core/outline-ops.js').OutlineChange) => void} onOutlineLive
 *   a change while a slider moves (the undo step began with onBeginEdit)
 * @property {(id: string, join: 'open'|'stuffed') => void} onSewn how it is sewn on
 * @property {(id: string, stuff: import('../core/project.js').Stuffing|'auto') => void} onStuffing
 * @property {(id: string) => void} onChooseGroup choose its whole group
 * @property {(id: string) => void} onTakeOut take it out of its group
 * @property {(id: string) => void} onToFront move it to the front of its group
 * @property {() => void} onTurnStart a press or hold of ↺ ↻ begins (one undo step)
 * @property {(id: string, axis: import('../core/group-ops.js').TurnAxis, degrees: number) => void} onTurn
 * @property {() => void} onTurnEnd
 * @property {(partId: string, key: string) => void} onStart start its piece at one of its ends
 * @property {(partId: string, step: -1|1) => void} onMove one place earlier or later in the pattern
 * @property {(id: string) => void} onClearEdits
 * @property {(id: string, button: HTMLElement) => void} onYarnMenu choose the part's yarn
 * @property {(id: string) => void} onClearColors remove the painted spots
 * @property {(partId: string, from: number, to: number) => void} onHighlight a pattern line
 * @property {(change: import('../core/pattern-texts.js').TextChange) => void} onText
 */

/**
 * @param {HTMLElement} el the card's part section
 * @param {PartCardHandlers} h
 */
export function createPartCard(el, h) {
  const t = STRINGS.card;
  const o = STRINGS.outline;
  const shapes = [...ADD_KINDS, ...OUTLINE_KINDS]
    .map(
      (kind) =>
        `<button type="button" data-kind="${kind}">${SHAPE_ICONS[kind]}<span>${esc(STRINGS.parts.shapes[kind])}</span></button>`,
    )
    .join('');
  el.innerHTML = `
      <div class="field"><span>${esc(t.shape)}</span><div class="shape-pick">${shapes}</div>
        <button type="button" class="wide" data-action="outline">✎ ${esc(o.edit)}</button></div>
      <div data-outline-only>
        ${outlineChoice('section', o.section, o.sections)}
        ${outlineChoice('worked', o.worked, o.ways)}
        ${outlineChoice('top', o.top, o.tops)}
        <label class="field" data-flat-only><span>${esc(o.curve)}</span>
          <input type="range" min="0" max="1" step="0.05" data-curve aria-label="${esc(o.curve)}" /></label>
      </div>
      <div class="field"><span>${esc(t.size)}</span>
        <input type="range" data-size min="${RADIUS_RANGE.min}" max="${RADIUS_RANGE.max}" step="${SIZE_STEP}" aria-label="${esc(t.size)}" />
        <label class="size-count"><input type="number" data-count inputmode="numeric" step="6" />
          <span>${esc(t.sizeField)}</span></label></div>
      <p class="muted" data-paired></p>
      <div class="field"><span>${esc(t.yarn)}</span>
        <button type="button" class="yarn-pick" data-action="yarn" aria-haspopup="menu" aria-expanded="false"></button></div>
      ${turnSection()}
      <details><summary>${esc(t.moveLittle)}</summary><div class="nudges">${nudgeButtons()}</div></details>
      <div data-warnings></div>
      ${choiceCards('sewn', t.sewn, t.sewnWays)}
      ${stuffingSection()}
      <div class="made-line stacked" data-group hidden><span data-group-name></span>
        <button type="button" data-action="chooseGroup">${esc(t.chooseGroup)}</button>
        <button type="button" data-action="takeOut">${esc(t.takeOut)}</button>
        <button type="button" data-action="toFront">${esc(t.toFront)}</button></div>
      ${startLine()}
      ${orderLine()}
      <details data-stitches><summary>${esc(t.stitchesPaint)}</summary>
        <div class="edits" data-edits><span></span><button type="button" data-action="clearEdits">${esc(t.removeThem)}</button></div>
        <div class="edits" data-painted><span></span><button type="button" data-action="clearColors">${esc(t.removeThem)}</button></div>
        <p class="muted" data-nothing>${esc(t.nothingYet)}</p></details>
      <details data-pattern><summary>${esc(t.partPattern)}</summary><div class="card-pattern"></div></details>`;
  const q = (sel) => el.querySelector(sel);
  const size = q('[data-size]');
  const count = q('[data-count]');
  const patternBox = q('[data-pattern]');
  /** @type {PartCardModel|null} */
  let model = null;
  let sizing = false;

  /** Resize the whole part so its widest round has radius `widest`. */
  const resize = (widest) =>
    h.onPatch(model.shape.id, { r: (model.shape.r * widest) / model.widest });

  size.oninput = () => {
    if (!sizing) h.onBeginEdit();
    sizing = true;
    resize(Number(size.value));
  };
  size.onchange = () => (sizing = false);
  count.onchange = () => {
    const n = Number(count.value);
    if (!Number.isFinite(n) || n <= 0) return fill();
    h.onBeginEdit();
    resize(radiusForRoundCount(n, model.options));
  };
  count.onkeydown = (e) => {
    if (e.key === 'Enter') count.blur();
  };
  patternBox.addEventListener('toggle', () => fill());
  const curve = /** @type {HTMLInputElement} */ (q('[data-curve]'));
  let curving = false;
  curve.oninput = () => {
    if (!curving) h.onBeginEdit();
    curving = true;
    h.onOutlineLive(model.shape.id, { curve: Number(curve.value) });
  };
  curve.onchange = () => (curving = false);
  attachStuffing(el, {
    onBeginEdit: h.onBeginEdit,
    onStuffing: (stuff) => model && h.onStuffing(model.shape.id, stuff),
    model: () => model?.stuffing ?? null,
  });
  attachTurn(el, {
    onStart: h.onTurnStart,
    onTurn: (axis, degrees) => model && h.onTurn(model.shape.id, axis, degrees),
    onEnd: h.onTurnEnd,
  });

  el.onclick = (e) => {
    if (!model) return;
    const id = model.shape.id;
    const at = (sel) => e.target.closest(sel);
    const start = at('[data-start-key]');
    if (start && model.ownPiece) h.onStart(model.ownPiece.id, start.dataset.startKey);
    orderClick(e, model.place, h.onMove);
    if (at('[data-action=clearEdits]')) h.onClearEdits(id);
    if (at('[data-action=clearColors]')) h.onClearColors(id);
    const yarn = at('[data-action=yarn]');
    if (yarn) h.onYarnMenu(id, yarn);
    if (at('[data-action=outline]')) h.onEditOutline(id);
    const pick = at('[data-outline]');
    if (pick && !pick.disabled) h.onOutline(id, { [pick.dataset.outline]: pick.dataset.value });
    const kind = at('[data-kind]');
    if (kind && kind.dataset.kind !== model.shape.kind) h.onKind(id, kind.dataset.kind);
    const sewn = at('[data-sewn]');
    if (sewn && sewn.dataset.sewn !== model.sewn) h.onSewn(id, sewn.dataset.sewn);
    if (at('[data-action=chooseGroup]')) h.onChooseGroup(id);
    if (at('[data-action=takeOut]')) h.onTakeOut(id);
    if (at('[data-action=toFront]')) h.onToFront(id);
    const nudge = at('[data-nudge]');
    if (nudge) {
      const [axis, dir] = NUDGES[nudge.dataset.nudge];
      h.onBeginEdit();
      h.onPatch(id, { [axis]: model.shape[axis] + dir * NUDGE });
    }
  };

  /** Show the model in the card. */
  function fill() {
    if (!model) return;
    const m = model;
    const { shape, partner, symmetry } = m;
    if (!sizing) size.value = String(m.widest);
    if (document.activeElement !== count)
      count.value = String(roundCountForRadius(m.widest, m.options));
    count.min = String(roundCountForRadius(RADIUS_RANGE.min, m.options));
    count.max = String(roundCountForRadius(RADIUS_RANGE.max, m.options));
    for (const b of el.querySelectorAll('[data-kind]'))
      b.setAttribute('aria-pressed', String(b.dataset.kind === shape.kind));
    showOutline(el, shape);
    const paired = q('[data-paired]');
    paired.hidden = !(partner && symmetry);
    paired.textContent = partner ? t.pairedWith({ name: partner.name }) : '';
    q('[data-action=yarn]').innerHTML =
      `<span class="dot big" style="background:${esc(m.yarn.color)}"></span>` +
      `<span class="name">${esc(`${m.yarn.letter} ${m.yarn.name}`)}</span> ▾`;

    showChoice(el, 'sewn', m.sewn);
    showStuffing(el, m.stuffing);
    q('[data-group]').hidden = !m.group;
    q('[data-action=toFront]').hidden = !m.group || m.group.first;
    q('[data-group-name]').textContent = m.group ? t.partOf({ name: m.group.name }) : '';
    showStart(el, m.ownPiece);
    showOrder(el, m.place);
    showTurn(el, m.canTurn);
    q('[data-warnings]').innerHTML = m.warnings
      .map((w) => `<p class="warn">⚠ ${esc(w)}</p>`)
      .join('');

    const edits = q('[data-edits]');
    edits.hidden = !m.editCount;
    edits.firstElementChild.textContent = t.stitchChanges({ n: m.editCount });
    const painted = q('[data-painted]');
    painted.hidden = !m.paintedCount;
    painted.firstElementChild.textContent = t.painted({ n: m.paintedCount });
    q('[data-nothing]').hidden = !!(m.editCount || m.paintedCount);
    // The pattern is drawn only while its section is open.
    if (patternBox.open) {
      renderPatternView(q('.card-pattern'), m.pattern, {
        highlight: m.highlight,
        yarnColors: m.yarnColors,
        onSelect: h.onHighlight,
        onText: h.onText,
      });
    }
  }

  return {
    /** @param {PartCardModel} m the chosen part */
    render(m) {
      model = m;
      fill();
    },
    /** Open the Turn section (the quick bar's Turn). */
    showTurn: () => showTurn(el, true, true),
  };
}
