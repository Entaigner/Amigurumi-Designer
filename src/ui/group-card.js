/**
 * The group card's content: a group is parts crocheted in one piece and is
 * handled like one part. Its size, Turn, how it is sewn on, where it is stuffed, how its corners
 * are worked, where it
 * starts (and Start at the other end), its place in the pattern (Earlier / Later), one yarn for all
 * its parts, its warnings and its pattern. Its name ("Body + Head") is the card's title.
 * The choice and order helpers are shared with the part card.
 * @module ui/group-card
 */
import { escapeHtml as esc } from './dom.js';
import { renderPatternView } from './pattern-view.js';
import { STRINGS } from './strings.js';
import { attachStuffing, showStuffing, stuffingSection } from './stuffing-section.js';
import { attachTurn, showTurn, turnSection } from './turn-section.js';

/**
 * @typedef {object} GroupCardModel
 * @property {import('../core/pattern.js').Part} part the group in the pattern
 * @property {string} leadId its first part (where its settings live)
 * @property {'open'|'stuffed'|null} sewn how it is sewn on; null when it isn't sewn onto anything
 * @property {import('./stuffing-section.js').StuffingModel} stuffing where it is stuffed
 * @property {import('../core/spine.js').Corner|null} corners how its corners are worked; null
 *   without corners
 * @property {{letter: string, name: string, color: string}|null} yarn the yarn all its parts
 *   have, or null when they differ
 * @property {import('../core/pattern.js').Result} pattern the pattern of just this group
 * @property {Place|null} place where it is in the pattern
 * @property {import('./pattern-view.js').Highlight|null} highlight
 * @property {Map<string, string>} yarnColors
 *
 * @typedef {{partId: string, first: boolean, last: boolean}} Place a group or a part among the
 *   others in the pattern
 *
 * @typedef {object} GroupCardHandlers
 * @property {(partId: string, button: HTMLElement) => void} onYarnMenu one yarn for all its parts
 * @property {(partId: string, key: string) => void} onStart start the group at one of its part
 *   ends (`Part.starts[].key`)
 * @property {(partId: string, step: -1|1) => void} onMove one place earlier or later in the pattern
 * @property {(partId: string, from: number, to: number) => void} onHighlight a pattern line
 * @property {(change: import('../core/pattern-texts.js').TextChange) => void} onText
 * @property {(leadId: string, join: 'open'|'stuffed') => void} onSewn
 * @property {() => void} onBeginEdit start of one undo step
 * @property {(leadId: string, stuff: import('../core/project.js').Stuffing|'auto') => void} onStuffing
 * @property {(leadId: string, corners: import('../core/spine.js').Corner) => void} onCorners
 * @property {() => void} onTurnStart a press or hold of ↺ ↻ begins (one undo step)
 * @property {(leadId: string, axis: import('../core/group-ops.js').TurnAxis, degrees: number) => void} onTurn
 * @property {() => void} onTurnEnd
 */

/** Where a group starts: one button per part end it can start at (hidden until shown). */
export const startLine = () =>
  `<div class="field" data-start hidden><span>${esc(STRINGS.group.startAt)}</span>
    <div class="start-points"></div></div>`;

/** Its place in the pattern: Earlier / Later (hidden until shown). */
export const orderLine = () =>
  `<div class="made-line" data-order hidden><span>${esc(STRINGS.group.order)}</span>
    <button type="button" data-action="earlier">${esc(STRINGS.group.earlier)}</button>
    <button type="button" data-action="later">${esc(STRINGS.group.later)}</button></div>`;

/**
 * A labelled row of choice cards, each a title and one line (hidden until shown).
 * @param {string} key the data attribute of the buttons (`data-<key>="<way>"`)
 * @param {string} label
 * @param {Record<string, {title: string, text: string}>} ways
 */
export const choiceCards = (key, label, ways) =>
  `<div class="field" data-${key}-field hidden><span>${esc(label)}</span><div class="choices">${Object.entries(
    ways,
  )
    .map(
      ([way, w]) =>
        `<button type="button" class="choice" data-${key}="${way}"><b>${esc(w.title)}</b><small>${esc(w.text)}</small></button>`,
    )
    .join('')}</div></div>`;

/**
 * Show the current way of a {@link choiceCards} row, or hide the row (`value` null).
 * @param {HTMLElement} el contains the row
 * @param {string} key
 * @param {string|null} value
 */
export function showChoice(el, key, value) {
  /** @type {HTMLElement} */ (el.querySelector(`[data-${key}-field]`)).hidden = value === null;
  for (const b of el.querySelectorAll(`[data-${key}]`))
    b.setAttribute('aria-pressed', String(b.getAttribute(`data-${key}`) === value));
}

/**
 * Show the Earlier / Later buttons of an {@link orderLine}, or hide them when there is nothing to
 * move past.
 * @param {HTMLElement} el contains the order line
 * @param {Place|null} place
 */
export function showOrder(el, place) {
  const line = /** @type {HTMLElement} */ (el.querySelector('[data-order]'));
  line.hidden = !place;
  /** @type {HTMLButtonElement} */ (line.querySelector('[data-action=earlier]')).disabled =
    !place || place.first;
  /** @type {HTMLButtonElement} */ (line.querySelector('[data-action=later]')).disabled =
    !place || place.last;
}

/**
 * Pass Earlier / Later of an {@link orderLine} on.
 * @param {Event} e a click in the card
 * @param {Place|null} place
 * @param {(partId: string, step: -1|1) => void} onMove
 */
export function orderClick(e, place, onMove) {
  const target = /** @type {HTMLElement} */ (e.target);
  if (!place) return;
  if (target.closest('[data-action=earlier]')) onMove(place.partId, -1);
  if (target.closest('[data-action=later]')) onMove(place.partId, 1);
}

/**
 * The places `piece` can start, the one it starts at pressed; none when there is one place only or
 * both ends look the same (no `startNote`).
 * @param {import('../core/pattern.js').Part|null} piece
 * @returns {{key: string, label: string, at: import('../core/vector.js').Vec3, pressed: boolean}[]}
 */
export function startChoices(piece) {
  const starts = (piece?.startNote && piece.starts) || [];
  if (starts.length < 2) return [];
  return starts.map((s) => ({
    key: s.key,
    label: s.label,
    at: s.at,
    pressed: s.key === piece.startKey,
  }));
}

/**
 * Show where `piece` can start in a {@link startLine} ({@link startChoices}); hidden when there
 * is no choice.
 * @param {HTMLElement} el contains the start line
 * @param {import('../core/pattern.js').Part|null} piece
 */
export function showStart(el, piece) {
  const line = /** @type {HTMLElement} */ (el.querySelector('[data-start]'));
  const choices = startChoices(piece);
  line.hidden = choices.length === 0;
  const html = choices
    .map(
      (c) =>
        `<button type="button" data-start-key="${esc(c.key)}" aria-pressed="${c.pressed}">${esc(c.label)}</button>`,
    )
    .join('');
  const box = line.querySelector('.start-points');
  if (box.innerHTML !== html) box.innerHTML = html;
}

/**
 * @param {HTMLElement} el the card's group section
 * @param {GroupCardHandlers} h
 */
export function createGroupCard(el, h) {
  const t = STRINGS.group;
  el.innerHTML = `<p data-size></p>
    ${turnSection()}
    ${choiceCards('sewn', STRINGS.card.sewn, STRINGS.card.sewnWays)}
    ${stuffingSection()}
    ${choiceCards('corners', t.corners, t.cornerWays)}
    ${startLine()}
    ${orderLine()}
    <div class="field"><span>${esc(t.yarn)}</span>
      <button type="button" class="yarn-pick" data-action="yarn" aria-haspopup="menu" aria-expanded="false"></button></div>
    <div data-warnings></div>
    <h3>${esc(t.pattern)}</h3><div class="card-pattern"></div>`;
  const q = (sel) => el.querySelector(sel);
  /** @type {GroupCardModel|null} */
  let model = null;
  attachTurn(el, {
    onStart: h.onTurnStart,
    onTurn: (axis, degrees) => model && h.onTurn(model.leadId, axis, degrees),
    onEnd: h.onTurnEnd,
  });
  attachStuffing(el, {
    onBeginEdit: h.onBeginEdit,
    onStuffing: (stuff) => model && h.onStuffing(model.leadId, stuff),
    model: () => model?.stuffing ?? null,
  });

  el.onclick = (e) => {
    if (!model) return;
    const at = (sel) => e.target.closest(sel);
    const yarn = at('[data-action=yarn]');
    if (yarn) h.onYarnMenu(model.part.id, yarn);
    const start = at('[data-start-key]');
    if (start) h.onStart(model.part.id, start.dataset.startKey);
    orderClick(e, model.place, h.onMove);
    const sewn = at('[data-sewn]');
    if (sewn && sewn.dataset.sewn !== model.sewn) h.onSewn(model.leadId, sewn.dataset.sewn);
    const corners = at('[data-corners]');
    if (corners && corners.dataset.corners !== model.corners)
      h.onCorners(model.leadId, corners.dataset.corners);
  };

  return {
    /** @param {GroupCardModel} m */
    render(m) {
      model = m;
      const { part } = m;
      q('[data-size]').textContent = t.size({
        parts: part.balls.length,
        rounds: part.rounds.length,
        stitches: part.totalStitches,
      });
      showTurn(el, true);
      showChoice(el, 'sewn', m.sewn);
      showStuffing(el, m.stuffing);
      showChoice(el, 'corners', m.corners);
      showStart(el, part);
      showOrder(el, m.place);
      q('[data-action=yarn]').innerHTML = m.yarn
        ? `<span class="dot big" style="background:${esc(m.yarn.color)}"></span>` +
          `<span class="name">${esc(`${m.yarn.letter} ${m.yarn.name}`)}</span> ▾`
        : `<span class="name">${esc(t.mixed)}</span> ▾`;
      q('[data-warnings]').innerHTML = part.warnings
        .map((w) => `<p class="warn">⚠ ${esc(w)}</p>`)
        .join('');
      renderPatternView(q('.card-pattern'), m.pattern, {
        highlight: m.highlight,
        yarnColors: m.yarnColors,
        onSelect: h.onHighlight,
        onText: h.onText,
      });
    },
    /** Open the Turn section (the quick bar's Turn). */
    showTurn: () => showTurn(el, true, true),
  };
}
