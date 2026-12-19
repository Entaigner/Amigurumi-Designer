/**
 * Small pictures of the shapes "+ Add" offers (inline SVG, drawn in the text colour).
 * @module ui/shape-icons
 */

const svg = (body) =>
  `<svg viewBox="0 0 36 36" aria-hidden="true" fill="currentColor" fill-opacity="0.25" stroke="currentColor" stroke-width="2">${body}</svg>`;

/** @type {Readonly<Record<import('../core/project.js').ShapeKind, string>>} */
export const SHAPE_ICONS = Object.freeze({
  ball: svg('<circle cx="18" cy="18" r="13" />'),
  egg: svg('<path d="M18 4c7 0 12 11 12 18a12 12 0 0 1-24 0C6 15 11 4 18 4z" />'),
  tube: svg('<rect x="11" y="3" width="14" height="30" rx="7" />'),
  cone: svg('<path d="M16 5a2.5 2.5 0 0 1 4 0l9 20a8 8 0 0 1-7 8h-8a8 8 0 0 1-7-8z" />'),
  teardrop: svg('<path d="M18 3c4 6 11 14 11 20a11 11 0 0 1-22 0c0-6 7-14 11-20z" />'),
  halfCircle: svg('<path d="M4 27a14 14 0 0 1 28 0z" />'),
  leaf: svg('<path d="M18 3c8 6 10 18 0 30C8 21 10 9 18 3z" />'),
  rectangle: svg('<rect x="7" y="5" width="22" height="26" />'),
  triangle: svg('<path d="M18 5l13 26H5z" />'),
  wing: svg('<path d="M8 31V9l10-5 4 6-3 3 7 1-2 5 6 2-4 4 4 6z" />'),
});
