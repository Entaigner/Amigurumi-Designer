/**
 * Picking up a row of a list (a part, `[data-id]`, or a piece, `[data-piece]`) and dropping it on
 * another part's row, a "Move here" slot or the drop zone (Parts).
 * On touch a row is picked up by holding it, so a quick swipe still scrolls the list; mouse and pen
 * pick it up when they move. A copy of the row follows the pointer, the row or zone under it is
 * marked `.drop-over`, and the list scrolls by itself near its edges. Esc or a second finger puts
 * the row back. The list must not be rebuilt while a row is held (touch events would be lost).
 * @module ui/row-drag
 */

/** Holding a row this long picks it up on touch (ms). */
export const HOLD_MS = 400;
/** A finger that moves further than this before the hold scrolls instead (px). */
const SCROLL_PX = 10;
/** A mouse or pen moving this far with the button down picks the row up (px). */
const MOUSE_PX = 6;
/** Near the top or bottom of the list by this much, it scrolls by itself (px). */
const EDGE_PX = 40;
/** Scrolling speed near an edge (px per frame). */
const EDGE_STEP_PX = 8;
/** The rows that can be picked up. */
const ROWS = '.row[data-id], .row[data-piece]';

/**
 * What a pressed row does next.
 * @param {{pointerType: string, heldMs: number, movedPx: number}} p
 * @returns {'drag'|'wait'|'scroll'} pick it up, keep waiting, or leave it to scrolling (and taps)
 */
export function pickUp({ pointerType, heldMs, movedPx }) {
  if (pointerType !== 'touch') return movedPx >= MOUSE_PX ? 'drag' : 'wait';
  if (movedPx > SCROLL_PX) return 'scroll';
  return heldMs >= HOLD_MS ? 'drag' : 'wait';
}

/**
 * @typedef {{id: string}|{piece: string}} Held the row picked up: a part or a piece
 * @typedef {{id: string}|{out: true}|{before: string}|{end: string}} DropTarget a part's row
 *   (`[data-id]`), the zone (`[data-out]`), or a slot (`[data-slot]`) before the entry
 *   `data-before` or at the end of the group named by `data-slot`
 *
 * @typedef {object} RowDragHandlers
 * @property {(held: Held) => boolean} onStart a row was picked up; false puts it back at once
 * @property {(target: DropTarget|null) => void} onEnd dropped (null: not on a target, or cancelled)
 */

/**
 * @param {HTMLElement} list holds the rows (`.row[data-id]`) and drop zones; it scrolls
 * @param {RowDragHandlers} h
 */
export function attachRowDrag(list, h) {
  /** A pressed row not picked up yet. */
  let press = null;
  /** The row being dragged. */
  let drag = null;
  let swallowClick = false;

  const targetEl = (x, y) => {
    const el = document.elementFromPoint(x, y);
    const hit = el && list.contains(el) && el.closest('[data-out], [data-slot], .row[data-id]');
    return hit || null;
  };
  const toTarget = (el) => {
    if (!el) return null;
    if ('out' in el.dataset) return { out: true };
    if ('slot' in el.dataset)
      return el.dataset.before ? { before: el.dataset.before } : { end: el.dataset.slot };
    return { id: el.dataset.id };
  };

  const over = (x, y) => {
    const el = targetEl(x, y);
    if (el === drag.over) return;
    drag.over?.classList.remove('drop-over');
    el?.classList.add('drop-over');
    drag.over = el;
  };

  const begin = () => {
    const { held, row, x, y, pointerId } = press;
    clearTimeout(press.timer);
    press = null;
    if (!h.onStart(held)) return stop();
    try {
      navigator.vibrate?.(10);
    } catch {
      // A device without a buzz.
    }
    const box = row.getBoundingClientRect();
    const ghost = /** @type {HTMLElement} */ (row.cloneNode(true));
    ghost.classList.add('row-ghost');
    ghost.removeAttribute('data-id');
    ghost.removeAttribute('data-piece');
    ghost.style.width = `${box.width}px`;
    document.body.append(ghost);
    drag = { ghost, pointerId, dx: x - box.left, dy: y - box.top, x, y, over: null, frame: 0 };
    place();
    drag.frame = requestAnimationFrame(edgeScroll);
  };

  const place = () => {
    drag.ghost.style.transform = `translate(${drag.x - drag.dx}px, ${drag.y - drag.dy}px)`;
    over(drag.x, drag.y);
  };

  const edgeScroll = () => {
    if (!drag) return;
    const box = list.getBoundingClientRect();
    const step =
      drag.y < box.top + EDGE_PX ? -EDGE_STEP_PX : drag.y > box.bottom - EDGE_PX ? EDGE_STEP_PX : 0;
    if (step) {
      list.scrollTop += step;
      over(drag.x, drag.y);
    }
    drag.frame = requestAnimationFrame(edgeScroll);
  };

  /** Ends a press or a drag; a drag reports `target` (null: put back). */
  const stop = (target = null) => {
    clearTimeout(press?.timer);
    press = null;
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
    window.removeEventListener('pointercancel', onCancel);
    window.removeEventListener('keydown', onKey, true);
    if (!drag) return;
    cancelAnimationFrame(drag.frame);
    drag.ghost.remove();
    drag.over?.classList.remove('drop-over');
    drag = null;
    // The click that ends a drag must not choose the row it ends on.
    swallowClick = true;
    setTimeout(() => (swallowClick = false), 0);
    h.onEnd(target);
  };

  function onMove(e) {
    if (e.pointerId !== (press || drag).pointerId) return;
    if (drag) {
      drag.x = e.clientX;
      drag.y = e.clientY;
      return place();
    }
    const next = pickUp({
      pointerType: e.pointerType,
      heldMs: performance.now() - press.t,
      movedPx: Math.hypot(e.clientX - press.x, e.clientY - press.y),
    });
    if (next === 'scroll') stop();
    else if (next === 'drag') begin();
  }
  function onUp(e) {
    if (drag && e.pointerId === drag.pointerId) stop(toTarget(targetEl(e.clientX, e.clientY)));
    else stop();
  }
  function onCancel() {
    stop();
  }
  function onKey(e) {
    if (e.key !== 'Escape' || !drag) return;
    e.stopImmediatePropagation();
    e.preventDefault();
    stop();
  }

  list.addEventListener('pointerdown', (e) => {
    if (press || drag) return stop(); // a second finger
    const row = e.target.closest(ROWS);
    if (!row || e.button !== 0) return;
    const held = row.dataset.id ? { id: row.dataset.id } : { piece: row.dataset.piece };
    press = { held, row, pointerId: e.pointerId, x: e.clientX, y: e.clientY };
    press.t = performance.now();
    if (e.pointerType === 'touch') press.timer = setTimeout(begin, HOLD_MS);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
    window.addEventListener('keydown', onKey, true);
  });
  // Once a row is held, the finger moves it instead of scrolling the list.
  list.addEventListener(
    'touchmove',
    (e) => {
      if (drag) e.preventDefault();
    },
    { passive: false },
  );
  // A long press would open the browser's own menu on some phones.
  list.addEventListener('contextmenu', (e) => {
    if (e.target.closest(ROWS)) e.preventDefault();
  });
  list.addEventListener(
    'click',
    (e) => {
      if (!swallowClick) return;
      e.stopPropagation();
      e.preventDefault();
    },
    true,
  );
}
