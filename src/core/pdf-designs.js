/**
 * What each PDF look arranges: the cover's places, its decoration, the page border and how many
 * columns the pattern has. Fonts and sizes are in `PDF_STYLES`. Colours come from the maker's
 * accent colour, so they stay the same across looks. Pure data.
 * @module core/pdf-designs
 */
import { PAGE } from './pdf-layout.js';

/**
 * @typedef {{x: number, y: number, w: number, h: number}} Place
 * @typedef {{shape: 'box'|'line', fill: string|null, stroke: string|null} & Place} Decoration
 * @typedef {object} Design
 * @property {'left'|'center'} align how texts line up
 * @property {number} columns columns of the pattern
 * @property {Partial<import('./pdf-doc.js').PageSetup>} setup the page border and footer's place
 * @property {Decoration[]} shapes behind everything on the cover
 * @property {Place & {color?: string}} title
 * @property {Place & {color?: string}} author
 * @property {Place & {color?: string}} shop
 * @property {Place} toy
 * @property {Place} logo
 */

const M = PAGE.margin;
const INNER = PAGE.w - 2 * M;
const WHITE = '#ffffff';
const full = (y, h) => ({ x: M, y, w: INNER, h });
const line = (x, y, w) => ({
  shape: /** @type {'line'} */ ('line'),
  fill: null,
  stroke: 'accent',
  x,
  y,
  w,
  h: 1,
});
const block = (x, y, w, h) => ({
  shape: /** @type {'box'} */ ('box'),
  fill: 'accent',
  stroke: null,
  x,
  y,
  w,
  h,
});
const CENTER_LOGO = { x: 85, y: 266, w: 40, h: 20 };

/** @type {Readonly<Record<import('./pdf-settings.js').PdfStyleKey, Design>>} */
export const DESIGNS = Object.freeze({
  classic: {
    align: 'center',
    columns: 1,
    setup: {},
    shapes: [line(60, 36, 90), line(60, 76, 90)],
    title: full(42, 30),
    author: full(82, 10),
    shop: full(94, 8),
    toy: { x: 30, y: 110, w: 150, h: 150 },
    logo: CENTER_LOGO,
  },
  playful: {
    align: 'center',
    columns: 1,
    setup: {},
    shapes: [block(0, 0, PAGE.w, 92)],
    title: { ...full(34, 30), color: WHITE },
    author: { ...full(66, 10), color: WHITE },
    shop: { ...full(78, 8), color: WHITE },
    toy: { x: 30, y: 108, w: 150, h: 150 },
    logo: CENTER_LOGO,
  },
  simple: {
    align: 'left',
    columns: 1,
    setup: {},
    shapes: [],
    title: full(48, 30),
    author: full(80, 10),
    shop: full(92, 8),
    toy: { x: M, y: 110, w: INNER, h: 160 },
    logo: { x: M, y: M, w: 40, h: 20 },
  },
  storybook: {
    align: 'center',
    columns: 1,
    setup: { border: 'thin', footerAlign: 'center' },
    shapes: [line(60, 188, 90)],
    title: full(194, 30),
    author: full(228, 10),
    shop: full(240, 8),
    toy: { x: 30, y: 28, w: 150, h: 150 },
    logo: { x: 85, y: 252, w: 40, h: 20 },
  },
  poster: {
    align: 'center',
    columns: 1,
    setup: {},
    shapes: [block(0, 190, PAGE.w, 107)],
    title: { ...full(202, 34), color: WHITE },
    author: { ...full(238, 10), color: WHITE },
    shop: { ...full(250, 8), color: WHITE },
    toy: { x: M, y: M, w: INNER, h: 165 },
    logo: { x: 85, y: 262, w: 40, h: 20 },
  },
  toyFirst: {
    align: 'left',
    columns: 1,
    setup: {},
    shapes: [],
    title: full(238, 22),
    author: { x: M, y: 260, w: 125, h: 10 },
    shop: { x: M, y: 271, w: 125, h: 8 },
    toy: { x: 0, y: 0, w: PAGE.w, h: 232 },
    logo: { x: 152, y: 260, w: 40, h: 20 },
  },
  notebook: {
    align: 'left',
    columns: 1,
    setup: { border: 'thin', borderColor: '#777777' },
    shapes: [block(0, 0, 12, PAGE.h), line(24, 70, 168)],
    title: { x: 24, y: 34, w: 168, h: 32 },
    author: { x: 24, y: 76, w: 168, h: 10 },
    shop: { x: 24, y: 88, w: 168, h: 8 },
    toy: { x: 24, y: 104, w: 168, h: 150 },
    logo: { x: 152, y: 258, w: 40, h: 20 },
  },
  compact: {
    align: 'left',
    columns: 2,
    setup: {},
    shapes: [line(M, 78, INNER)],
    title: { x: M, y: 24, w: 130, h: 30 },
    author: full(56, 10),
    shop: full(67, 8),
    toy: { x: M, y: 86, w: INNER, h: 184 },
    logo: { x: 152, y: 24, w: 40, h: 16 },
  },
});

/**
 * Whether a shape is a look's own decoration: exactly where a look puts it. A decoration the maker
 * moved or resized counts as theirs.
 * @param {{kind: string, shape?: string} & Place} e
 */
export function isDecoration(e) {
  if (e.kind !== 'shape') return false;
  return Object.values(DESIGNS).some((d) =>
    d.shapes.some(
      (s) => s.shape === e.shape && s.x === e.x && s.y === e.y && s.w === e.w && s.h === e.h,
    ),
  );
}
