/**
 * The outline editor: the chosen part's outline on a stitch grid, in a
 * panel over the side panels on tablets and a bottom sheet on phones; the toy changes while a
 * point is dragged. Drag a point to move it; tap the outline to add a point; tap a point for
 * Corner and Remove. Its rows or rounds are drawn across with their stitch counts, in red where
 * crochet can't follow the outline. One drag, tap or button is one undo step.
 * @module ui/outline-editor
 */
import { sidePath } from '../core/outline.js';
import { outlineFromStitches, outlineInStitches } from '../core/outline-ops.js';
import { outlineLayers } from '../core/outline-part.js';
import { escapeHtml as esc } from './dom.js';
import { STRINGS } from './strings.js';

/** Handles are drawn this big and can be hit this far away (px). */
const HANDLE_R = 11;
const HIT_R = 24;
/** A press that moves less than this is a tap (px). */
const TAP_PX = 6;
/** Room around the outline (stitches). */
const MARGIN = 3;
/** Points snap to this (stitches). */
const SNAP = 0.5;
/** Points of one side stay this far apart in height (stitches). */
const GAP = 0.5;

const snap = (v) => Math.round(v / SNAP) * SNAP;

/**
 * @param {HTMLElement} el the editor's element
 * @param {object} h
 * @param {() => import('../core/project.js').Shape|null} h.shape the part being shaped
 * @param {() => {stitchWidth: number, stitchHeight: number}} h.options
 * @param {() => void} h.onBegin start of one undo step
 * @param {(change: import('../core/outline-ops.js').OutlineChange) => void} h.onChange
 * @param {() => void} h.onClose
 */
export function createOutlineEditor(el, h) {
  const s = STRINGS.outline;
  el.innerHTML = `<div class="outline-head">
      <b data-title></b>
      <button type="button" data-act="mirror" aria-pressed="true">${esc(s.bothSides)}</button>
      <button type="button" class="primary" data-act="done">${esc(s.done)}</button>
    </div>
    <p class="muted outline-hint">${esc(s.hint)}</p>
    <div class="outline-draw"><canvas></canvas>
      <div class="outline-point" hidden>
        <button type="button" data-act="corner">${esc(s.corner)}</button>
        <button type="button" data-act="remove">${esc(s.remove)}</button>
      </div>
      <span class="outline-grid muted">${esc(s.grid)}</span></div>`;
  const canvas = /** @type {HTMLCanvasElement} */ (el.querySelector('canvas'));
  const ctx = canvas.getContext('2d');
  const pointBar = /** @type {HTMLElement} */ (el.querySelector('.outline-point'));
  /** @type {{side: 'left'|'right', i: number}|null} */
  let chosen = null;
  let drag = null;
  let view = { scale: 20, ox: 0, oy: 0 };
  let readout = '';
  /** The outline being dragged (stitch units), before the part catches up. */
  let live = null;

  const sidesNow = () => live ?? outlineInStitches(h.shape());
  const both = (sides) => ({ right: sides.right, left: sides.left ?? sides.right });
  const toScreen = (side, q) => ({
    x: view.ox + (side === 'left' ? -q.x : q.x) * view.scale,
    y: view.oy - q.y * view.scale,
  });
  const toOutline = (side, sx, sy) => ({
    x: ((sx - view.ox) / view.scale) * (side === 'left' ? -1 : 1),
    y: (view.oy - sy) / view.scale,
  });

  function fit(sides) {
    const { width, height } = canvas.getBoundingClientRect();
    const all = [...sides.right, ...(sides.left ?? [])];
    const w = Math.max(4, ...all.map((q) => q.x));
    const top = Math.max(4, ...all.map((q) => q.y));
    const scale = Math.min(width / (2 * (w + MARGIN)), height / (top + 2 * MARGIN));
    // Keep the scale while dragging, so the grid doesn't move under the finger.
    if (!drag) view = { scale, ox: width / 2, oy: height - MARGIN * scale };
  }

  /** The part as it would be with the outline being dragged, for its rows or rounds. */
  function shapeWith(sides) {
    const shape = h.shape();
    const change = outlineFromStitches(sides);
    return {
      ...shape,
      x: 0,
      y: 0,
      z: 0,
      r: change.r,
      end: { dx: 0, dy: change.length, dz: 0, r: change.r },
      outline: change.outline,
      spin: 0,
      curve: 0,
    };
  }

  function draw() {
    const shape = h.shape();
    if (el.hidden || !shape?.outline) return;
    el.querySelector('[data-title]').textContent = s.title({ name: shape.name });
    el.querySelector('[data-act=mirror]').setAttribute('aria-pressed', String(!shape.outline.left));
    const sides = sidesNow();
    const dpr = window.devicePixelRatio || 1;
    const { width, height } = canvas.getBoundingClientRect();
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    fit(sides);
    ctx.clearRect(0, 0, width, height);
    drawGrid(width, height);
    const { right, left } = both(sides);
    ctx.beginPath();
    sidePath(right).forEach((q, i) => {
      const p = toScreen('right', q);
      if (i) ctx.lineTo(p.x, p.y);
      else ctx.moveTo(p.x, p.y);
    });
    [...sidePath(left)].reverse().forEach((q) => {
      const p = toScreen('left', q);
      ctx.lineTo(p.x, p.y);
    });
    ctx.closePath();
    const accent = getComputedStyle(el).getPropertyValue('--accent').trim() || '#c75b7a';
    ctx.globalAlpha = 0.2;
    ctx.fillStyle = accent;
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2.5;
    ctx.stroke();
    drawLayers(sides, h.options());
    for (const side of sides.left ? ['left', 'right'] : ['right']) {
      both(sides)[side].forEach((q, i) =>
        drawHandle(side, q, chosen?.side === side && chosen.i === i, accent),
      );
    }
    if (!sides.left) left.forEach((q) => drawHandle('left', q, false, accent, true));
    if (readout) {
      ctx.font = '600 14px system-ui, sans-serif';
      ctx.fillStyle = '#222';
      ctx.fillText(readout, 10, 20);
    }
    placePointBar();
  }

  function drawGrid(width, height) {
    const sc = view.scale;
    ctx.lineWidth = 1;
    for (let k = -80; k <= 80; k++) {
      const x = view.ox + k * sc;
      if (x < 0 || x > width) continue;
      ctx.strokeStyle = k === 0 ? '#999' : k % 5 ? '#eee' : '#ddd';
      ctx.setLineDash(k === 0 ? [6, 6] : []);
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
      ctx.stroke();
    }
    ctx.setLineDash([]);
    for (let k = 0; k <= 120; k++) {
      const y = view.oy - k * sc;
      if (y < 0) break;
      ctx.strokeStyle = k === 0 ? '#999' : k % 5 ? '#eee' : '#ddd';
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }
  }

  /** Rows or rounds across the part, with their stitch counts. */
  function drawLayers(sides, o) {
    ctx.font = '11px system-ui, sans-serif';
    outlineLayers(/** @type {any} */ (shapeWith(sides)), o).forEach((l, k, all) => {
      const fast = k > 0 && Math.abs(l.count - l.wanted) > 1 && k < all.length - 3;
      const a = toScreen('left', { x: l.half - l.mid, y: l.y });
      const b = toScreen('right', { x: l.half + l.mid, y: l.y });
      ctx.strokeStyle = fast ? '#d33' : 'rgba(120, 50, 70, 0.35)';
      ctx.lineWidth = fast ? 2 : 1;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
      if (k % 2 === 0 || fast) {
        ctx.fillStyle = fast ? '#d33' : '#7a4a58';
        ctx.fillText(String(l.count), b.x + 8, b.y + 4);
      }
    });
  }

  function drawHandle(side, q, isChosen, accent, ghost = false) {
    const p = toScreen(side, q);
    ctx.beginPath();
    if (q.corner)
      ctx.rect(p.x - HANDLE_R * 0.8, p.y - HANDLE_R * 0.8, HANDLE_R * 1.6, HANDLE_R * 1.6);
    else ctx.arc(p.x, p.y, HANDLE_R * (ghost ? 0.6 : 1), 0, 2 * Math.PI);
    ctx.fillStyle = ghost ? 'rgba(255,255,255,0.7)' : isChosen ? accent : '#fff';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = accent;
    ctx.stroke();
  }

  function placePointBar() {
    const sides = sidesNow();
    const q = chosen && both(sides)[chosen.side][chosen.i];
    pointBar.hidden = !q || !!drag;
    if (!q) return;
    const p = toScreen(chosen.side, q);
    Object.assign(pointBar.style, { left: `${p.x}px`, top: `${p.y}px` });
    pointBar.classList.toggle('left-of', p.x > canvas.clientWidth / 2);
  }

  const pos = (e) => {
    const r = canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  function pointAt(m, sides) {
    let best = null;
    for (const side of ['right', 'left']) {
      both(sides)[side].forEach((q, i) => {
        const p = toScreen(side, q);
        const d = Math.hypot(p.x - m.x, p.y - m.y);
        if (d < HIT_R && (!best || d < best.d))
          best = { side: sides.left ? side : 'right', drawn: side, i, d };
      });
    }
    return best;
  }

  function segmentAt(m, sides) {
    let best = null;
    for (const side of ['right', 'left']) {
      const pts = both(sides)[side];
      for (let i = 0; i + 1 < pts.length; i++) {
        for (const q of sidePath([pts[i], pts[i + 1]])) {
          const p = toScreen(side, q);
          const d = Math.hypot(p.x - m.x, p.y - m.y);
          if (d < HIT_R && (!best || d < best.d))
            best = { side: sides.left ? side : 'right', i, d, q };
        }
      }
    }
    return best;
  }

  /** Apply an outline (stitch units) to the part. */
  const apply = (sides) => h.onChange(outlineFromStitches(sides));

  canvas.addEventListener('pointerdown', (e) => {
    const m = pos(e);
    canvas.setPointerCapture(e.pointerId);
    drag = { start: m, hit: pointAt(m, sidesNow()), moved: false };
  });

  canvas.addEventListener('pointermove', (e) => {
    if (!drag?.hit) return;
    const m = pos(e);
    if (!drag.moved && Math.hypot(m.x - drag.start.x, m.y - drag.start.y) < TAP_PX) return;
    if (!drag.moved) h.onBegin();
    drag.moved = true;
    const next = structuredClone(sidesNow());
    const pts = next[drag.hit.side] ?? next.right;
    const i = drag.hit.i;
    const q = toOutline(drag.hit.drawn, m.x, m.y);
    const lo = i === 0 ? 0 : pts[i - 1].y + GAP;
    const hi = i === pts.length - 1 ? Infinity : pts[i + 1].y - GAP;
    pts[i] = {
      ...pts[i],
      x: Math.max(0, snap(q.x)),
      y: i === 0 ? 0 : Math.min(hi, Math.max(lo, snap(q.y))),
    };
    // Two sides share their top and bottom: they move together.
    if (next.left && (i === 0 || i === pts.length - 1)) {
      const other = next[drag.hit.side === 'left' ? 'right' : 'left'];
      const j = i === 0 ? 0 : other.length - 1;
      other[j] = { ...other[j], y: pts[i].y };
    }
    const across = next.left
      ? xAt(next[drag.hit.side === 'left' ? 'right' : 'left'], pts[i].y)
      : pts[i].x;
    readout = s.readout({ wide: across + pts[i].x, up: Math.round(pts[i].y) });
    live = next;
    apply(next);
  });

  /** Where a side is at height y, to the half stitch. */
  function xAt(points, y) {
    let x = 0;
    for (const q of sidePath(points)) if (q.y <= y) x = q.x;
    return Math.round(x * 2) / 2;
  }

  canvas.addEventListener('pointerup', (e) => {
    const d = drag;
    drag = null;
    readout = '';
    live = null;
    if (!d) return;
    if (d.moved) return draw();
    const sides = sidesNow();
    if (d.hit) {
      chosen = { side: d.hit.side, i: d.hit.i };
      return draw();
    }
    const seg = segmentAt(pos(e), sides);
    if (seg) {
      const next = structuredClone(sides);
      (next[seg.side] ?? next.right).splice(seg.i + 1, 0, { y: snap(seg.q.y), x: snap(seg.q.x) });
      chosen = { side: seg.side, i: seg.i + 1 };
      h.onBegin();
      return apply(next);
    }
    chosen = null;
    draw();
  });

  el.addEventListener('click', (e) => {
    const act = /** @type {HTMLElement} */ (e.target).closest('[data-act]')?.dataset.act;
    if (act === 'done') return h.onClose();
    const sides = structuredClone(sidesNow());
    if (act === 'mirror') {
      // Both sides the same keeps the right side; two sides start as a copy of it.
      sides.left = sides.left ? null : structuredClone(sides.right);
      chosen = null;
    } else if ((act === 'corner' || act === 'remove') && chosen) {
      const pts = sides[chosen.side] ?? sides.right;
      if (act === 'corner') pts[chosen.i].corner = !pts[chosen.i].corner || undefined;
      else if (chosen.i > 0 && chosen.i < pts.length - 1) {
        pts.splice(chosen.i, 1);
        chosen = null;
      } else return;
    } else return;
    h.onBegin();
    apply(sides);
  });

  new ResizeObserver(() => draw()).observe(canvas);

  return {
    /** Show the editor for the chosen part. */
    open() {
      chosen = null;
      el.hidden = false;
      draw();
    },
    close() {
      el.hidden = true;
      chosen = null;
    },
    /** The part changed: draw it again. */
    draw,
  };
}
