/**
 * Snapshot-based undo/redo. One user gesture records one snapshot (taken before the change).
 * @module core/history
 */

/** Undo steps kept by default. */
const DEFAULT_LIMIT = 200;

/**
 * @typedef {object} History
 * @property {(snapshot: string) => void} record state before a change; clears redo
 * @property {(current: string) => string | null} undo returns the state to go back to
 * @property {(current: string) => string | null} redo returns the state to go forward to
 * @property {() => boolean} canUndo
 * @property {() => boolean} canRedo
 */

/**
 * @param {{limit?: number}} [options]
 * @returns {History}
 */
export function createHistory({ limit = DEFAULT_LIMIT } = {}) {
  const undoStack = [];
  const redoStack = [];

  function move(from, to, current) {
    if (!from.length) return null;
    to.push(current);
    return from.pop();
  }

  return {
    record(snapshot) {
      undoStack.push(snapshot);
      if (undoStack.length > limit) undoStack.shift();
      redoStack.length = 0;
    },
    undo: (current) => move(undoStack, redoStack, current),
    redo: (current) => move(redoStack, undoStack, current),
    canUndo: () => undoStack.length > 0,
    canRedo: () => redoStack.length > 0,
  };
}
