/**
 * Pointer input on the 3D view: a tap, a drag of something the active tool grabs (a part, a brush
 * stroke), or else the camera turns and zooms. Decides in the capture phase, before the camera
 * controls see the event.
 * @module ui/stage-input
 */

/** A pointer that moved less than this is still a tap (px). */
const TAP_SLOP_PX = 6;
/** A shape drag starts after the pointer moved this far (px). */
const DRAG_START_PX = 5;

/**
 * @typedef {object} StageHandlers
 * @property {(e: PointerEvent) => string|null} canDrag what the tool grabs here (e.g. a part id),
 *   or null to let the camera turn
 * @property {(token: string, e: PointerEvent) => void} onDragStart pointer went down on it
 * @property {() => void} onDragBegin the pointer really moved (start of one undo step)
 * @property {(e: PointerEvent) => void} onDragMove
 * @property {(moved: boolean, e: PointerEvent) => void} onDragEnd
 * @property {(e: PointerEvent) => void} onTap
 */

/**
 * @param {import('./scene/scene.js').Scene} scene
 * @param {StageHandlers} h
 */
export function attachStageInput(scene, h) {
  const { canvas, controls } = scene;
  let drag = null;
  let tap = null;
  let activePointers = 0;

  canvas.addEventListener(
    'pointerdown',
    (e) => {
      activePointers++;
      if (activePointers > 1) {
        // Second finger: pinch/turn the camera, cancel any drag or tap.
        if (drag) {
          drag = null;
          controls.enabled = true;
          h.onDragEnd(true, e);
        }
        tap = null;
        return;
      }
      const id = h.canDrag(e);
      if (id) {
        controls.enabled = false;
        drag = { startX: e.clientX, startY: e.clientY, moved: false };
        canvas.setPointerCapture(e.pointerId);
        h.onDragStart(id, e);
        return;
      }
      tap = { startX: e.clientX, startY: e.clientY };
    },
    { capture: true },
  );

  canvas.addEventListener('pointermove', (e) => {
    if (tap && Math.hypot(e.clientX - tap.startX, e.clientY - tap.startY) > TAP_SLOP_PX) tap = null;
    if (!drag) return;
    if (!drag.moved) {
      if (Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) < DRAG_START_PX) return;
      drag.moved = true;
      h.onDragBegin();
    }
    h.onDragMove(e);
  });

  function end(e) {
    activePointers = Math.max(0, activePointers - 1);
    if (drag) {
      const moved = drag.moved;
      drag = null;
      controls.enabled = true;
      h.onDragEnd(moved, e);
    } else if (tap) {
      tap = null;
      h.onTap(e);
    }
  }
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);
}
