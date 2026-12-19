/**
 * The card of several parts chosen with Ctrl: only ways of moving them,
 * as they may belong to different pieces.
 * @module ui/several-card
 */
import { escapeHtml as esc } from './dom.js';
import { nudgeButtons, nudgeDelta } from './part-card.js';
import { STRINGS } from './strings.js';
import { attachTurn, showTurn, turnSection } from './turn-section.js';

/**
 * @param {HTMLElement} el the card's section
 * @param {object} h
 * @param {(delta: {x: number, y: number, z: number}) => void} h.onNudge
 * @param {() => void} h.onTurnStart
 * @param {(axis: import('../core/group-ops.js').TurnAxis, degrees: number) => void} h.onTurn
 * @param {() => void} h.onTurnEnd
 */
export function createSeveralCard(el, h) {
  const t = STRINGS.card;
  el.innerHTML = `<p class="muted">${esc(t.severalHint)}</p>
    <details open><summary>${esc(t.moveLittle)}</summary><div class="nudges">${nudgeButtons()}</div></details>
    ${turnSection()}`;
  attachTurn(el, { onStart: h.onTurnStart, onTurn: h.onTurn, onEnd: h.onTurnEnd });
  showTurn(el, true);
  el.onclick = (e) => {
    const nudge = e.target.closest('[data-nudge]');
    if (nudge) h.onNudge(nudgeDelta(nudge.dataset.nudge));
  };
}
