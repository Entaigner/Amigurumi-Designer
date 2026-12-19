/**
 * The end dots and thickness rings of the chosen part with two ends (egg, tube, cone):
 * drag a dot to move that end (longer, or pointing another way), drag a ring's knob outwards for a
 * thicker end, inwards for a thinner one. HTML over the 3D view, moved to the part's place on screen
 * after every frame.
 * @module ui/end-handles
 */
import { ends } from '../core/shape-geometry.js';
import { escapeHtml as esc } from './dom.js';
import { STRINGS } from './strings.js';

/** A knob stays at least this far from its dot, so both can be grabbed on a small part (px). */
const KNOB_MIN_PX = 34;
const WHICH = /** @type {const} */ (['a', 'b']);

/**
 * Where a ring's knob sits on screen: beside end `a`, on its ring (at least `minPx` away), across
 * the part's line a→b, on the upper side (on the right when the line is upright or seen end-on).
 * @param {{x: number, y: number}} a this end on screen
 * @param {{x: number, y: number}} b the other end on screen
 * @param {number} rPx the end's radius on screen
 * @param {number} minPx
 * @returns {{x: number, y: number}}
 */
export function knobPlace(a, b, rPx, minPx) {
  const [vx, vy] = [b.x - a.x, b.y - a.y];
  const length = Math.hypot(vx, vy);
  let [px, py] = length < 1 ? [1, 0] : [-vy / length, vx / length];
  if (py > 1e-9 || (Math.abs(py) <= 1e-9 && px < 0)) [px, py] = [-px, -py];
  const d = Math.max(rPx, minPx);
  return { x: a.x + px * d, y: a.y + py * d };
}

/**
 * @typedef {object} EndHandlers
 * @property {() => void} onStart a drag begins (one undo step)
 * @property {(which: 'a'|'b', at: import('../core/vector.js').Vec3) => void} onMove an end's new place
 * @property {(which: 'a'|'b', r: number) => void} onThick an end's new radius
 * @property {() => void} onEnd
 */

/**
 * @param {HTMLElement} el overlay container over the canvas (no pointer events itself)
 * @param {import('./scene/scene.js').Scene} scene
 * @param {EndHandlers} h
 */
export function createEndHandles(el, scene, h) {
  const t = STRINGS.ends;
  el.innerHTML = WHICH.map(
    (w) => `<div class="end-ring" data-ring="${w}"></div>
      <button type="button" class="end-dot" data-dot="${w}" aria-label="${esc(t.dot)}" title="${esc(t.dot)}"></button>
      <button type="button" class="ring-knob" data-knob="${w}" aria-label="${esc(t.ring)}" title="${esc(t.ring)}"></button>`,
  ).join('');
  /** @type {import('../core/project.js').Shape|null} */
  let shape = null;
  let drag = null;

  const onScreen = () => {
    const e = ends(shape);
    const point = { a: e.a, b: e.b };
    const at = { a: scene.project(e.a), b: scene.project(e.b) };
    const r = { a: e.ra, b: e.rb };
    const ppu = { a: scene.pixelsPerUnit(e.a), b: scene.pixelsPerUnit(e.b) };
    return { point, at, r, ppu };
  };
  const place = (node, x, y) => (node.style.transform = `translate(${x}px, ${y}px)`);

  scene.onFrame(() => {
    el.hidden = !shape;
    if (!shape) return;
    const s = onScreen();
    for (const w of WHICH) {
      const other = w === 'a' ? 'b' : 'a';
      const rPx = s.r[w] * s.ppu[w];
      const ring = el.querySelector(`[data-ring=${w}]`);
      // A part shaped by its outline gets its widths in the outline editor: no rings.
      ring.hidden = !!shape.outline;
      el.querySelector(`[data-knob=${w}]`).hidden = !!shape.outline;
      ring.style.width = ring.style.height = `${2 * rPx}px`;
      place(ring, s.at[w].x - rPx, s.at[w].y - rPx);
      place(el.querySelector(`[data-dot=${w}]`), s.at[w].x, s.at[w].y);
      const knob = knobPlace(s.at[w], s.at[other], rPx, KNOB_MIN_PX);
      place(el.querySelector(`[data-knob=${w}]`), knob.x, knob.y);
    }
  });

  for (const handle of el.querySelectorAll('[data-dot], [data-knob]')) {
    const which = /** @type {'a'|'b'} */ (handle.dataset.dot || handle.dataset.knob);
    handle.addEventListener('pointerdown', (e) => {
      if (!shape) return;
      handle.setPointerCapture(e.pointerId);
      const s = onScreen();
      if (handle.dataset.dot) {
        drag = { which, offset: scene.beginDrag(e, s.point[which]) };
      } else {
        const box = el.getBoundingClientRect();
        const centre = { x: box.left + s.at[which].x, y: box.top + s.at[which].y };
        const distance = Math.hypot(e.clientX - centre.x, e.clientY - centre.y);
        drag = { which, centre, distance, r: s.r[which], ppu: s.ppu[which] };
      }
      h.onStart();
    });
    handle.addEventListener('pointermove', (e) => {
      if (!drag) return;
      if (drag.offset) {
        const p = scene.dragPoint(e, drag.offset);
        if (p) h.onMove(drag.which, { x: p.x, y: p.y, z: p.z });
        return;
      }
      const distance = Math.hypot(e.clientX - drag.centre.x, e.clientY - drag.centre.y);
      h.onThick(drag.which, drag.r + (distance - drag.distance) / drag.ppu);
    });
    const end = () => {
      if (!drag) return;
      drag = null;
      h.onEnd();
    };
    handle.addEventListener('pointerup', end);
    handle.addEventListener('pointercancel', end);
  }

  return {
    /** @param {import('../core/project.js').Shape|null} s the chosen two-ended part, or null */
    render(s) {
      shape = s?.end ? s : null;
    },
  };
}
