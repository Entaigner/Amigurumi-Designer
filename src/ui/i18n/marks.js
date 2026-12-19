/**
 * Which message each mark stands for while translating: one id per message and
 * values, so the list doesn't grow with every redraw.
 * @module ui/i18n/marks
 */
import { mark } from './i18n.js';

/** @typedef {{key: string, values: import('./i18n.js').Values|undefined}} MarkEntry */

/**
 * @returns {{markText: (key: string, values: import('./i18n.js').Values|undefined, text: string)
 *   => string, entry: (id: number) => MarkEntry|undefined}}
 */
export function createMarks() {
  /** @type {MarkEntry[]} */
  const entries = [];
  const ids = new Map();
  return {
    markText(key, values, text) {
      const sign = `${key}\n${JSON.stringify(values ?? null)}`;
      if (!ids.has(sign)) {
        ids.set(sign, entries.length);
        entries.push({ key, values });
      }
      return mark(ids.get(sign), text);
    },
    entry: (id) => entries[id],
  };
}
