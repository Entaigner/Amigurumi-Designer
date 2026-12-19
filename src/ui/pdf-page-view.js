/**
 * The page in the PDF designer: the page drawn on a canvas, a frame with handles on
 * the chosen element, snap lines, and typing into a text. Press an element to choose it and drag
 * to move it; drag a corner to resize, the round handle to turn; tap the empty page to choose
 * nothing; tap a text twice to type in it, anything else twice to open it (`onOpen`). While
 * cropping, dragging the chosen photo moves its picture inside the frame. One gesture ends in one
 * `onBox(…, true)` or `onCrop(…, true)`. Two fingers (or Ctrl + wheel) zoom the page and move it
 * around; while cropping they make the photo bigger or smaller in its frame. The other pages stand
 * beside it in order, to tap or to drop a box on (`onMoveToPage`); a zoomed page is shown alone.
 * @module ui/pdf-page-view
 */
import { LIVE_KINDS } from '../core/pdf-doc.js';
import { elementAt, panCrop, resizeBox, snapBox, snapResize, turnTo } from '../core/pdf-doc-ops.js';
import { PAGE } from '../core/pdf-layout.js';
import { escapeHtml as esc } from './dom.js';
import { drawPage } from './pdf-render.js';
import { STRINGS } from './strings.js';

/**
 * @typedef {import('../core/pdf-doc.js').PdfPage} PdfPage
 * @typedef {import('../core/pdf-doc.js').PdfElement} PdfElement
 * @typedef {{x: number, y: number, w: number, h: number}} Rect
 * @typedef {{id: string, extra: number, label: string, ops: import('../core/pdf-layout.js').Op[]}} OtherPage
 */

/** Room around the page, in pixels. */
const GUTTER = 16;
/** Snap lines reach this far, in pixels. */
const SNAP_PX = 8;
/** A press that moves less than this is a tap (px). */
const TAP_PX = 4;
/** Two taps on a text this close together start typing (ms). */
const DOUBLE_TAP_MS = 400;
const CORNERS = ['nw', 'ne', 'sw', 'se'];
/** Handles in the middle of each side: they change only the width or only the height. */
const SIDES = ['n', 's', 'e', 'w'];
/**
 * A side shorter than this has its handle moved clear of the corners: outside the box left and
 * right; above and below it has none, as the turn handle is there (px).
 */
const SIDE_HANDLE_MIN_PX = 110;
/** Room the gear button needs outside the box (px): the corner handle, then the button. */
const GEAR_ROOM_PX = 66;
/** Closest page zoom (1 = the whole page). */
const ZOOM_MAX = 4;
/** Most canvas pixels across the page (memory on phones and tablets); more zoom is drawn larger. */
const CANVAS_MAX_PX = 4096;
/** Ctrl + wheel: zoom per unit of wheel movement. */
const WHEEL_ZOOM = 0.01;
/** How much bigger a photo can be made in its frame (as `parseDoc` allows). */
const CROP_ZOOM_MAX = 5;
/** Most canvas pixels per mm for a page beside the chosen one. */
const OTHER_MAX_PX = 2.5;
/** A box dragged this close to the left or right of the view scrolls the pages (px). */
const EDGE_PX = 48;
const EDGE_SCROLL_PX = 14;

/**
 * The page zoom after zooming by `factor` about a point, which stays where it is. Zoom 1 is the
 * whole page, in the middle.
 * @param {{zoom: number, pan: {x: number, y: number}}} view `pan`: where the middle of the page
 *   is, in px from the middle of the page view
 * @param {number} factor
 * @param {number} cx the point, px from the middle of the page view
 * @param {number} cy
 * @returns {{zoom: number, pan: {x: number, y: number}}}
 */
export function zoomAbout({ zoom, pan }, factor, cx, cy) {
  const next = Math.min(ZOOM_MAX, Math.max(1, zoom * factor));
  if (next === 1) return { zoom: 1, pan: { x: 0, y: 0 } };
  const k = next / zoom;
  return { zoom: next, pan: { x: cx - (cx - pan.x) * k, y: cy - (cy - pan.y) * k } };
}

/**
/**
 * Where the gear button goes on a box: above its top right corner, else below it, else inside. A
 * narrow box has it beside, clear of the turn handle.
 * @param {Rect} box
 * @param {number} scale px per mm
 * @returns {'above'|'below'|'inside'|'side'}
 */
export function gearPlace(box, scale) {
  if (box.w * scale < 2 * GEAR_ROOM_PX) return 'side';
  if (box.y * scale >= GEAR_ROOM_PX) return 'above';
  return (PAGE.h - box.y - box.h) * scale >= GEAR_ROOM_PX ? 'below' : 'inside';
}

/**
 * @param {HTMLElement} el
 * @param {object} handlers
 * @param {(id: string|null) => void} handlers.onChoose
 * @param {(id: string, box: Rect & {rot?: number}, final: boolean) => void} handlers.onBox
 * @param {(id: string, text: string) => void} handlers.onEditText
 * @param {(id: string, crop: {x: number, y: number, zoom: number}, final: boolean) => void} handlers.onCrop
 * @param {(id: string) => void} handlers.onOpen an element other than a text tapped twice
 * @param {(button: HTMLElement) => void} handlers.onOptions the chosen element's gear tapped
 * @param {(id: string, pageId: string, box: {x: number, y: number}) => void} handlers.onMoveToPage
 *   a box dropped on another page, at `box` there
 */
export function createPageView(
  el,
  { onChoose, onBox, onEditText, onCrop, onOpen, onOptions, onMoveToPage },
) {
  const s = STRINGS.pdf;
  el.innerHTML = `<div class="pdf-row"><div class="pdf-others" data-before></div><div class="pdf-sheet">
      <canvas aria-label="${esc(s.pageLabel)}"></canvas>
      <div class="pdf-frame" hidden>${CORNERS.map(
        (c) =>
          `<button type="button" class="pdf-corner ${c}" data-corner="${c}" aria-label="${esc(s.resize)}" title="${esc(s.resize)}"></button>`,
      ).join('')}${SIDES.map(
        (c) =>
          `<button type="button" class="pdf-corner pdf-side ${c}" data-corner="${c}" aria-label="${esc(s.resize)}" title="${esc(s.resize)}"></button>`,
      ).join(
        '',
      )}<button type="button" class="pdf-turn" data-turn aria-label="${esc(s.turn)}" title="${esc(s.turn)}">⟳</button><button type="button" class="pdf-gear" data-gear aria-label="${esc(s.options)}" title="${esc(s.options)}">⚙</button></div>
      <div class="pdf-margins" aria-hidden="true"></div>
      <div class="pdf-guides"></div>
      <textarea class="pdf-typing" hidden aria-label="${esc(s.typing)}"></textarea>
    </div><div class="pdf-others" data-after></div></div>
    <button type="button" class="pdf-fit" hidden>${esc(s.wholePage)}</button>`;
  const sheet = /** @type {HTMLElement} */ (el.querySelector('.pdf-sheet'));
  const before = /** @type {HTMLElement} */ (el.querySelector('[data-before]'));
  const after = /** @type {HTMLElement} */ (el.querySelector('[data-after]'));
  const canvas = /** @type {HTMLCanvasElement} */ (sheet.querySelector('canvas'));
  const frame = /** @type {HTMLElement} */ (sheet.querySelector('.pdf-frame'));
  const guides = /** @type {HTMLElement} */ (sheet.querySelector('.pdf-guides'));
  const marginLines = /** @type {HTMLElement} */ (sheet.querySelector('.pdf-margins'));
  const typing = /** @type {HTMLTextAreaElement} */ (sheet.querySelector('.pdf-typing'));
  const fitButton = /** @type {HTMLButtonElement} */ (el.querySelector('.pdf-fit'));

  /** @type {{page: PdfPage, ops: import('../core/pdf-layout.js').Op[], images: Record<string, HTMLImageElement>, chosenId: string|null, cropping?: boolean, lines: {xs: number[], ys: number[]}, margin: number}|null} */
  let last = null;
  let scale = 1;
  /** @type {null|{mode: 'move'|'resize'|'turn'|'crop', corner?: string, el: PdfElement, x: number, y: number, px: number, py: number, moved: boolean, locked: boolean, box?: object, crop?: object, pointer: number}} */
  let drag = null;
  let lastTap = { id: '', at: 0 };
  /** @type {string|null} the text being typed in */
  let typingId = null;
  let zoom = 1;
  let pan = { x: 0, y: 0 };
  /** The page shown: another page starts at the whole page again. */
  let shownPageId = '';
  /** @type {{before: OtherPage[], after: OtherPage[]}|null} */
  let others = null;

  const chosen = () => last?.page.elements.find((e) => e.id === last.chosenId) || null;
  const toPage = (e) => {
    const r = sheet.getBoundingClientRect();
    return { x: (e.clientX - r.left) / scale, y: (e.clientY - r.top) / scale };
  };
  const place = (node, box, rot = 0) => {
    Object.assign(node.style, {
      left: `${box.x * scale}px`,
      top: `${box.y * scale}px`,
      width: `${box.w * scale}px`,
      height: `${box.h * scale}px`,
      transform: rot ? `rotate(${rot}deg)` : '',
    });
  };

  function fit() {
    const r = el.getBoundingClientRect();
    const whole = Math.max(
      0.5,
      Math.min((r.width - 2 * GUTTER) / PAGE.w, (r.height - 2 * GUTTER) / PAGE.h),
    );
    scale = whole * zoom;
    // Some of the page always stays in view.
    const [w, h] = [(PAGE.w * scale) / 2, (PAGE.h * scale) / 2];
    pan = { x: Math.max(-w, Math.min(w, pan.x)), y: Math.max(-h, Math.min(h, pan.y)) };
    sheet.style.width = `${PAGE.w * scale}px`;
    sheet.style.height = `${PAGE.h * scale}px`;
    sheet.style.transform = zoom > 1 ? `translate(${pan.x}px, ${pan.y}px)` : '';
    fitButton.hidden = zoom === 1;
    el.classList.toggle('zoomed', zoom > 1);
  }

  /** The other pages beside the chosen one, at its size. */
  function drawOthers() {
    if (!others) return;
    const px = Math.min(scale * (window.devicePixelRatio || 1), OTHER_MAX_PX);
    const fill = (place, list) =>
      place.replaceChildren(
        ...list.map((p) => {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'pdf-other';
          b.dataset.page = p.id;
          b.dataset.extra = String(p.extra);
          b.setAttribute('aria-label', p.label);
          b.style.width = `${PAGE.w * scale}px`;
          b.style.height = `${PAGE.h * scale}px`;
          const c = document.createElement('canvas');
          c.width = Math.round(PAGE.w * px);
          c.height = Math.round(PAGE.h * px);
          drawPage(c.getContext('2d'), p.ops, px, last.images);
          b.append(c);
          return b;
        }),
      );
    fill(before, others.before);
    fill(after, others.after);
  }

  /** The other page under the middle of a box being moved, and the box's place on it. */
  function dropTarget(box) {
    const r = sheet.getBoundingClientRect();
    const [cx, cy] = [r.left + (box.x + box.w / 2) * scale, r.top + (box.y + box.h / 2) * scale];
    if (cx >= r.left && cx <= r.right) return null;
    for (const node of el.querySelectorAll('.pdf-other[data-extra="0"]')) {
      const o = node.getBoundingClientRect();
      if (cx >= o.left && cx <= o.right && cy >= o.top && cy <= o.bottom)
        return {
          node,
          box: {
            x: box.x + (r.left - o.left) / scale,
            y: box.y + (r.top - o.top) / scale,
          },
        };
    }
    return null;
  }
  function markDrop(node) {
    for (const o of el.querySelectorAll('.pdf-other.drop')) o.classList.remove('drop');
    node?.classList.add('drop');
  }

  function draw() {
    if (!last) return;
    fit();
    const dpr = window.devicePixelRatio || 1;
    const px = Math.min(scale * dpr, CANVAS_MAX_PX / PAGE.w);
    const w = Math.round(PAGE.w * px);
    const h = Math.round(PAGE.h * px);
    if (canvas.width !== w || canvas.height !== h) Object.assign(canvas, { width: w, height: h });
    drawPage(canvas.getContext('2d'), last.ops, px, last.images);
    marginLines.style.inset = `${last.margin * scale}px`;
    const e = chosen();
    frame.hidden = !e || typingId === e.id;
    if (e) {
      place(frame, e, e.rot);
      frame.classList.toggle('locked', !!e.locked);
      frame.classList.toggle('cropping', !!last.cropping);
      frame.classList.toggle('narrow', e.w * scale < SIDE_HANDLE_MIN_PX);
      frame.classList.toggle('short', e.h * scale < SIDE_HANDLE_MIN_PX);
      /** @type {HTMLElement} */ (frame.querySelector('[data-gear]')).dataset.place = gearPlace(
        e,
        scale,
      );
    }
  }

  function showGuides(lines) {
    guides.innerHTML = [
      ...lines.x.map((x) => `<i class="v" style="left:${x * scale}px"></i>`),
      ...lines.y.map((y) => `<i class="h" style="top:${y * scale}px"></i>`),
    ].join('');
  }

  /** The words typing starts from: a text's, or a live block's own words. */
  const wordsOf = (e) => (e.kind === 'text' ? (e.text ?? currentText(e)) : e.own);
  function startTyping(e) {
    typingId = e.id;
    typing.value = wordsOf(e);
    place(typing, e, e.rot);
    typing.hidden = false;
    frame.hidden = true;
    typing.focus();
    typing.select();
  }
  /** The words a bound text shows now, as drawn. */
  function currentText(e) {
    const group = last.ops.find((o) => o.kind === 'group' && o.id === e.id);
    return group
      ? group.ops
          .map((o) => o.text ?? '')
          .join(' ')
          .trim()
      : '';
  }
  typing.onblur = () => {
    const id = typingId;
    typingId = null;
    typing.hidden = true;
    const e = last?.page.elements.find((x) => x.id === id);
    if (e && typing.value !== wordsOf(e)) onEditText(id, typing.value);
    else draw();
  };
  typing.onkeydown = (e) => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      typing.blur();
    }
  };

  sheet.addEventListener('pointerdown', (e) => {
    if (!last || drag || pinch || fingers.size > 1 || e.target === typing) return;
    const t = /** @type {HTMLElement} */ (e.target);
    if (t.closest('[data-gear]')) return;
    const p = toPage(e);
    const current = chosen();
    let mode = /** @type {'move'|'resize'|'turn'|null} */ (null);
    let target = current;
    const hit = elementAt(last.page, p.x, p.y);
    if (last.cropping && current && hit === current.id) mode = 'crop';
    else if (current && !current.locked && t.closest('[data-corner]')) mode = 'resize';
    else if (current && !current.locked && t.closest('[data-turn]')) mode = 'turn';
    else {
      const id = hit;
      target = id ? last.page.elements.find((x) => x.id === id) : null;
      if (id !== last.chosenId) onChoose(id);
      if (target && !target.locked) mode = 'move';
    }
    if (!target) return;
    e.preventDefault();
    sheet.setPointerCapture(e.pointerId);
    drag = {
      mode: mode ?? 'move',
      corner: t.closest('[data-corner]')?.dataset.corner,
      el: target,
      x: p.x,
      y: p.y,
      px: e.clientX,
      py: e.clientY,
      moved: false,
      locked: !mode,
      pointer: e.pointerId,
    };
  });

  frame
    .querySelector('[data-gear]')
    .addEventListener('click', (e) => onOptions(/** @type {HTMLElement} */ (e.currentTarget)));

  sheet.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.pointer || drag.locked) return;
    if (!drag.moved && Math.hypot(e.clientX - drag.px, e.clientY - drag.py) < TAP_PX) return;
    drag.moved = true;
    const p = toPage(e);
    const src = drag.el;
    if (drag.mode === 'crop') {
      const img = last.images[/** @type {any} */ (src).asset];
      if (!img) return;
      drag.crop = panCrop(
        /** @type {any} */ (src),
        { w: img.width, h: img.height },
        p.x - drag.x,
        p.y - drag.y,
      );
      onCrop(src.id, drag.crop, false);
      return;
    }
    if (drag.mode === 'move') {
      const moved = { x: src.x + p.x - drag.x, y: src.y + p.y - drag.y, w: src.w, h: src.h };
      const others = last.page.elements.filter((o) => o.id !== src.id);
      const snap = snapBox(moved, others, SNAP_PX / scale, last.lines);
      showGuides(snap.guides);
      drag.box = { x: snap.x, y: snap.y };
      const view = el.getBoundingClientRect();
      if (e.clientX < view.left + EDGE_PX) el.scrollLeft -= EDGE_SCROLL_PX;
      else if (e.clientX > view.right - EDGE_PX) el.scrollLeft += EDGE_SCROLL_PX;
      markDrop(dropTarget(moved)?.node);
    } else if (drag.mode === 'resize') {
      drag.box = resizeBox(src, drag.corner, p.x - drag.x, p.y - drag.y);
      const others = last.page.elements.filter((o) => o.id !== src.id);
      const snap = snapResize(
        { ...drag.box, rot: src.rot },
        drag.corner,
        others,
        SNAP_PX / scale,
        last.lines,
      );
      drag.box = snap.box;
      showGuides(snap.guides);
    } else {
      drag.box = { rot: turnTo(src, p.x, p.y) };
    }
    onBox(src.id, drag.box, false);
  });

  /** Stop the gesture under way and put the element back as it was (no undo step). */
  function cancelDrag() {
    const d = drag;
    drag = null;
    showGuides({ x: [], y: [] });
    markDrop(null);
    if (d?.moved && d.crop) onCrop(d.el.id, /** @type {any} */ (d.el).crop, false);
    else if (d?.moved && d.box) onBox(d.el.id, pick(d.el), false);
  }

  const end = (e, cancelled) => {
    if (!drag || e.pointerId !== drag.pointer) return;
    if (cancelled) return cancelDrag();
    const d = drag;
    drag = null;
    showGuides({ x: [], y: [] });
    markDrop(null);
    if (d.moved && d.mode === 'move' && d.box) {
      const drop = dropTarget({ ...d.el, ...d.box });
      if (drop) return onMoveToPage(d.el.id, drop.node.dataset.page, drop.box);
    }
    if (d.moved && d.crop) return onCrop(d.el.id, d.crop, true);
    if (d.moved && d.box) return onBox(d.el.id, d.box, true);
    if (d.mode === 'crop') return;
    const now = performance.now();
    if (lastTap.id === d.el.id && now - lastTap.at < DOUBLE_TAP_MS) {
      lastTap = { id: '', at: 0 };
      const own = LIVE_KINDS.includes(d.el.kind) && /** @type {any} */ (d.el).own !== null;
      if (d.el.kind === 'text' || own) startTyping(d.el);
      else onOpen(d.el.id);
    } else lastTap = { id: d.el.id, at: now };
  };
  sheet.addEventListener('pointerup', (e) => end(e, false));
  sheet.addEventListener('pointercancel', (e) => end(e, true));
  // A tap beside the page chooses nothing too.
  el.addEventListener('pointerdown', (e) => {
    if (e.target === el && last?.chosenId && fingers.size < 2) onChoose(null);
  });

  /** Fingers on the page view, by pointer. */
  const fingers = new Map();
  /** @type {null|{d0: number, mx: number, my: number, zoom: number, pan: {x: number, y: number}, photo: any, crop: object|null}} */
  let pinch = null;
  const spread = () => {
    const [a, b] = [...fingers.values()];
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.hypot(a.x - b.x, a.y - b.y) };
  };
  const fromMiddle = (x, y) => {
    const r = el.getBoundingClientRect();
    return { x: x - r.left - r.width / 2, y: y - r.top - r.height / 2 };
  };
  el.addEventListener(
    'pointerdown',
    (e) => {
      if (e.pointerType !== 'touch') return;
      fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (fingers.size !== 2 || !last) return;
      cancelDrag();
      const m = spread();
      const c = chosen();
      const photo = last.cropping && c?.kind === 'photo' ? c : null;
      pinch = { d0: Math.max(1, m.d), mx: m.x, my: m.y, zoom, pan, photo, crop: null };
    },
    true,
  );
  el.addEventListener(
    'pointermove',
    (e) => {
      if (!fingers.has(e.pointerId)) return;
      fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (!pinch || fingers.size !== 2) return;
      const m = spread();
      const factor = m.d / pinch.d0;
      if (pinch.photo) {
        const crop = pinch.photo.crop;
        pinch.crop = { ...crop, zoom: Math.min(CROP_ZOOM_MAX, Math.max(1, crop.zoom * factor)) };
        onCrop(pinch.photo.id, pinch.crop, false);
        return;
      }
      const c = fromMiddle(pinch.mx, pinch.my);
      const next = zoomAbout({ zoom: pinch.zoom, pan: pinch.pan }, factor, c.x, c.y);
      zoom = next.zoom;
      pan = { x: next.pan.x + m.x - pinch.mx, y: next.pan.y + m.y - pinch.my };
      draw();
    },
    true,
  );
  const lift = (e) => {
    if (!fingers.delete(e.pointerId) || !pinch || fingers.size > 1) return;
    if (pinch.crop) onCrop(pinch.photo.id, pinch.crop, true);
    pinch = null;
  };
  el.addEventListener('pointerup', lift, true);
  el.addEventListener('pointercancel', lift, true);
  // Trackpads pinch as Ctrl + wheel; the wheel alone moves a zoomed page.
  el.addEventListener(
    'wheel',
    (e) => {
      if (!last || (!e.ctrlKey && zoom === 1)) return;
      e.preventDefault();
      if (e.ctrlKey) {
        const c = fromMiddle(e.clientX, e.clientY);
        ({ zoom, pan } = zoomAbout({ zoom, pan }, Math.exp(-e.deltaY * WHEEL_ZOOM), c.x, c.y));
      } else pan = { x: pan.x - e.deltaX, y: pan.y - e.deltaY };
      draw();
    },
    { passive: false },
  );
  fitButton.addEventListener('click', () => {
    zoom = 1;
    pan = { x: 0, y: 0 };
    draw();
  });
  new ResizeObserver(() => {
    draw();
    drawOthers();
  }).observe(el);

  return {
    /**
     * @param {{page: PdfPage, ops: import('../core/pdf-layout.js').Op[], images: Record<string, HTMLImageElement>, chosenId: string|null, cropping?: boolean, lines: {xs: number[], ys: number[]}, margin: number, others?: {before: OtherPage[], after: OtherPage[]}}} state
     *   `others` left out: they stay as they are (while a finger moves a box)
     */
    render(state) {
      const newPage = state.page.id !== shownPageId;
      if (newPage) {
        shownPageId = state.page.id;
        zoom = 1;
        pan = { x: 0, y: 0 };
      }
      last = state;
      if (state.others) others = state.others;
      draw();
      if (state.others) drawOthers();
      if (newPage) sheet.scrollIntoView({ block: 'nearest', inline: 'center' });
    },
    /** Stop typing (keeping the words); true if there was typing. */
    stopTyping() {
      if (typingId === null) return false;
      typing.blur();
      return true;
    },
    /** Whether a finger or the mouse is busy with the page (no redraws from outside). */
    busy: () => drag !== null,
  };
}

/** The box fields of an element, to put it back. */
function pick(e) {
  return { x: e.x, y: e.y, w: e.w, h: e.h, rot: e.rot };
}
