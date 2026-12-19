/**
 * The box around the chosen part, with a handle at each corner: drag a corner to make the part
 * bigger or smaller (like resizing a picture). Shown with every tool. HTML over the 3D view, moved
 * to the part's place on screen after every frame.
 * @module ui/selection-box
 */
import { boundingRadius, centreOf } from '../core/shape-geometry.js';
import { escapeHtml as esc } from './dom.js';
import { STRINGS } from './strings.js';

const CORNERS = ['nw', 'ne', 'sw', 'se'];

/**
 * @param {HTMLElement} el overlay container over the canvas (no pointer events itself)
 * @param {import('./scene/scene.js').Scene} scene
 * @param {{onSizeStart: () => void, onSize: (half: number) => void, onSizeEnd: () => void}} h
 *   `onSize` gets the new half width of the box (stitch units); for a ball that is its radius
 */
export function createSelectionBox(el, scene, h) {
  const label = esc(STRINGS.sizeHandle);
  el.innerHTML = `<div class="box"></div>${CORNERS.map(
    (c) =>
      `<button type="button" class="corner ${c}" aria-label="${label}" title="${label}"></button>`,
  ).join('')}`;
  /** @type {import('../core/project.js').Shape|null} */
  let shape = null;
  let drag = null;

  scene.onFrame(() => {
    el.hidden = !shape;
    if (!shape) return;
    const centre = centreOf(shape);
    const c = scene.project(centre);
    const half = boundingRadius(shape) * scene.pixelsPerUnit(centre);
    el.style.setProperty('--x', `${c.x - half}px`);
    el.style.setProperty('--y', `${c.y - half}px`);
    el.style.setProperty('--size', `${2 * half}px`);
  });

  for (const corner of el.querySelectorAll('.corner')) {
    corner.addEventListener('pointerdown', (e) => {
      if (!shape) return;
      corner.setPointerCapture(e.pointerId);
      const bounds = el.getBoundingClientRect();
      const centre = centreOf(shape);
      drag = { bounds, centre: scene.project(centre), ppu: scene.pixelsPerUnit(centre) };
      h.onSizeStart();
    });
    corner.addEventListener('pointermove', (e) => {
      if (!drag) return;
      const x = e.clientX - drag.bounds.left - drag.centre.x;
      const y = e.clientY - drag.bounds.top - drag.centre.y;
      // The corner sits at (±half, ±half) from the centre: half = the larger of the two distances.
      h.onSize(Math.max(Math.abs(x), Math.abs(y)) / drag.ppu);
    });
    const end = () => {
      if (!drag) return;
      drag = null;
      h.onSizeEnd();
    };
    corner.addEventListener('pointerup', end);
    corner.addEventListener('pointercancel', end);
  }

  return {
    /** @param {import('../core/project.js').Shape|null} s the chosen, visible part, or null */
    render(s) {
      shape = s;
    },
  };
}
