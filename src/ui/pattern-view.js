/**
 * The written pattern as a readable document, shown in the Pattern panel. Tapping a round
 * highlights it on the toy. The texts between the rounds are boxes to type in, and more can be
 * added between any two lines.
 * @module ui/pattern-view
 */
import { PATTERN_TEXT_MAX, SEW_KEY } from '../core/pattern-texts.js';
import { abbreviations } from '../core/stitches.js';
import { escapeHtml as esc } from './dom.js';
import { STRINGS } from './strings.js';

/**
 * @typedef {{partId: string, from: number, to: number}} Highlight
 */

/** The handler for typed texts of each pattern view. */
const typedTexts = new WeakMap();

/** A box was left: what was typed goes into the design, and the focus to where it went. */
function typedBox(e) {
  const box = e.target;
  if (!box.matches('textarea[data-text]')) return;
  const typed = box.value.trim();
  if (typed === box.dataset.was) return;
  if (box.dataset.text === 'new' && !typed) return box.closest('[data-new-text]').remove();
  const next = e.relatedTarget?.dataset?.focusKey;
  typedTexts.get(e.currentTarget)(boxChange(box, typed));
  if (next) e.currentTarget.querySelector(`[data-focus-key="${CSS.escape(next)}"]`)?.focus();
}

/**
 * Replace the content of `container` with the pattern of `result`.
 * @param {HTMLElement} container
 * @param {import('../core/pattern.js').Result} result
 * @param {{highlight: Highlight|null, yarnColors: Map<string, string>,
 *   onSelect: (partId: string, from: number, to: number) => void,
 *   onText: (change: import('../core/pattern-texts.js').TextChange) => void}} options
 */
export function renderPatternView(container, result, { highlight, yarnColors, onSelect, onText }) {
  container.onclick = (e) => {
    const b = e.target.closest('button[data-part]');
    if (b) onSelect(b.dataset.part, Number(b.dataset.from), Number(b.dataset.to));
    const restore = e.target.closest('[data-text-back]');
    if (restore) onText(boxChange(restore.parentElement.querySelector('textarea'), ''));
    const add = e.target.closest('[data-text-add]');
    if (add) openNewText(container, add.dataset.textAdd);
  };
  // Keeps the focus in the box, so a tap on ↺, ✕ or + isn't lost to the redraw of a typed text.
  container.onpointerdown = (e) => {
    if (e.target.closest('[data-text-back], [data-text-add]')) e.preventDefault();
  };
  container.oninput = (e) => {
    if (e.target.matches('textarea[data-text]')) growBox(e.target);
  };
  container.onkeydown = (e) => {
    if (e.key === 'Escape' && e.target.matches('textarea[data-text]')) e.target.blur();
  };
  // There is no `onfocusout` property: one listener per view, using the latest handler.
  if (!typedTexts.has(container)) container.addEventListener('focusout', typedBox);
  typedTexts.set(container, onText);
  let html = '';
  if (!result.parts.length) {
    container.innerHTML = `<p class="abbr">${esc(STRINGS.pattern.empty)}</p>`;
    return;
  }
  const dot = (id) =>
    `<span class="swatch" style="background:${esc(yarnColors.get(id) || '')}"></span>`;
  if (result.yarns.length) {
    const items = result.yarns
      .map((y) => `<li>${dot(y.id)}<b>${esc(y.letter)}</b> ${esc(y.name)}</li>`)
      .join('');
    html += `<section class="part materials"><header><h2>${esc(STRINGS.pattern.materials)}</h2></header><ul>${items}</ul></section>`;
  }
  const warn = (lost, text) => {
    if (!lost.length) return;
    const reasons = [...new Set(lost.map((e) => e.reason))];
    html += `<div class="part"><div class="warn">${esc(text({ count: lost.length, reasons: reasons.join('; ') }))}</div></div>`;
  };
  warn(
    result.edits.filter((e) => !e.applied),
    STRINGS.pattern.lostEdits,
  );
  warn(
    result.colorEdits.filter((e) => !e.applied),
    STRINGS.pattern.lostColors,
  );
  for (const p of result.parts) {
    html += `<section class="part" data-part="${esc(p.id)}">
      <header>${dot(p.rounds[0].stitches[0].yarn)}
        <h2>${esc(p.name)}</h2><small>${esc(STRINGS.pattern.rounds({ rounds: p.rounds.length, stitches: p.totalStitches }))}</small></header>`;
    const shape = p.balls[0].id;
    if (p.attachment) {
      const box = textBox(shape, { key: SEW_KEY, ...p.attachment });
      html += `<div class="attach"><span aria-hidden="true">📍</span>${box}</div>`;
    }
    for (const w of p.warnings) html += `<div class="warn">⚠ ${esc(w)}</div>`;
    html += `${addSlot(shape, 0)}<ol>`;
    let round = 0;
    for (const l of p.lines) {
      if (l.kind === 'note') {
        html += `<li class="note">${textBox(shape, l)}${addSlot(shape, round, l.key)}</li>`;
        continue;
      }
      round = l.to;
      const on =
        highlight &&
        highlight.partId === p.id &&
        highlight.from === l.from &&
        highlight.to === l.to;
      html += `<li><button class="${on ? 'on' : ''}" data-part="${esc(p.id)}" data-from="${l.from}" data-to="${l.to}"><b>${esc(l.label)}:</b> ${esc(l.text)}</button>${addSlot(shape, l.to)}</li>`;
    }
    html += '</ol></section>';
  }
  const abbr = [
    STRINGS.pattern.abbreviationsPrefix,
    ...abbreviations(result.usedTypes),
    STRINGS.pattern.stitchesSuffix,
  ];
  html += `<p class="abbr">${abbr.map(esc).join(' · ')}</p>`;
  container.innerHTML = html;
  for (const box of container.querySelectorAll('textarea[data-text]')) growBox(box);
}

/** A text box is as tall as its words. */
function growBox(box) {
  box.style.height = 'auto';
  if (box.scrollHeight) box.style.height = `${box.scrollHeight + 2}px`;
}

/**
 * A text between the lines as a box to type in, with ↺ (the app's words again) or ✕ (an added text).
 * @param {string} shapeId
 * @param {{key: string, text: string, app?: string, own?: boolean, id?: string}} line
 */
function textBox(shapeId, line) {
  const t = STRINGS.pattern;
  const way = line.own ? 'own' : 'app';
  const back =
    line.own || line.app !== undefined
      ? `<button type="button" data-text-back aria-label="${esc(line.own ? t.removeText : t.appWords)}" title="${esc(line.own ? t.removeText : t.appWords)}">${line.own ? '✕' : '↺'}</button>`
      : '';
  return `<div class="pattern-text"><textarea rows="1" maxlength="${PATTERN_TEXT_MAX}" aria-label="${esc(t.textLabel)}"
    data-text="${way}" data-shape="${esc(shapeId)}" data-key="${esc(line.key)}" data-id="${esc(line.id ?? '')}"
    data-was="${esc(line.text)}" data-focus-key="${esc(`${shapeId}/${line.key}`)}">${esc(line.text)}</textarea>${back}</div>`;
}

/** The small + Add text after a line: `after` the round, `afterKey` the note it follows. */
function addSlot(shapeId, after, afterKey = '') {
  const slot = `${shapeId}/${after}/${afterKey}`;
  return `<button type="button" class="add-text" data-text-add="${esc(slot)}" data-shape="${esc(shapeId)}"
    data-after="${after}" data-after-key="${esc(afterKey)}">${esc(STRINGS.pattern.addText)}</button>`;
}

/**
 * What a typed box means for the design.
 * @param {HTMLTextAreaElement} box
 * @param {string} text
 * @returns {import('../core/pattern-texts.js').TextChange}
 */
function boxChange(box, text) {
  const { text: way, shape: shapeId, key, id, after, afterKey } = box.dataset;
  if (way === 'new')
    return { type: 'add', shapeId, after: Number(after), ...(afterKey ? { afterKey } : {}), text };
  if (way === 'app') return { type: 'change', shapeId, key, text };
  return text ? { type: 'edit', id, text } : { type: 'remove', id };
}

/** Open an empty box under the + that was tapped; it becomes a text once something is typed. */
function openNewText(container, slot) {
  const typing = container.querySelector('textarea[data-text]:focus');
  typing?.blur(); // may redraw: the + is looked up afterwards
  const add = container.querySelector(`[data-text-add="${CSS.escape(slot)}"]`);
  if (!add) return;
  const { shape, after, afterKey } = add.dataset;
  const row = document.createElement('div');
  row.className = 'pattern-text';
  row.dataset.newText = '';
  const box = document.createElement('textarea');
  box.rows = 1;
  box.maxLength = PATTERN_TEXT_MAX;
  box.setAttribute('aria-label', STRINGS.pattern.textLabel);
  Object.assign(box.dataset, { text: 'new', shape, after, afterKey, was: '' });
  row.append(box);
  add.before(row);
  box.focus();
}

/**
 * Mark the line being made in See it made (no redraw), or none.
 * @param {HTMLElement} container
 * @param {string|null} partId
 * @param {number} line index into the part's lines, -1 for none
 */
export function markLine(container, partId, line) {
  for (const li of container.querySelectorAll('li.now')) li.classList.remove('now');
  if (partId === null || line < 0) return;
  const section = container.querySelector(`section[data-part="${CSS.escape(partId)}"]`);
  const li = section?.querySelectorAll(':scope > ol > li')[line];
  if (!li) return;
  li.classList.add('now');
  li.scrollIntoView({ block: 'nearest' });
}

/**
 * Scroll the highlighted round into view.
 * @param {HTMLElement} container
 */
export function scrollToHighlight(container) {
  const on = container.querySelector('button.on');
  if (on) on.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}
