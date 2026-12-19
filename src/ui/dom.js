/**
 * Small DOM helpers.
 * @module ui/dom
 */

/**
 * @param {string} id
 * @returns {HTMLElement}
 * @throws if the element is missing (a bug in index.html)
 */
export function byId(id) {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing element #${id}`);
  return el;
}

const ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

/**
 * @param {unknown} s
 * @returns {string} text safe to put into HTML
 */
export function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ENTITIES[c]);
}
