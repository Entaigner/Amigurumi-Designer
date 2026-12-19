/**
 * Changes to a PDF document (core/pdf-doc) for the designer: elements, pages, the look, and the
 * geometry of moving, resizing and turning a box. Each change returns a new document and leaves
 * the given one alone; an unknown page or element id gives the same document back.
 * @module core/pdf-doc-ops
 */
import { DESIGNS, isDecoration } from './pdf-designs.js';
import {
  ELEMENTS_MAX,
  layoutElements,
  LIVE_KINDS,
  PAGE_SETUP,
  PAGES_MAX,
  pageSetup,
  parseSetup,
} from './pdf-doc.js';
import { PAGE } from './pdf-layout.js';

/**
 * @typedef {import('./pdf-doc.js').PdfDoc} PdfDoc
 * @typedef {import('./pdf-doc.js').PdfPage} PdfPage
 * @typedef {import('./pdf-doc.js').PdfElement} PdfElement
 * @typedef {import('./pdf-doc.js').LayoutKey} LayoutKey
 * @typedef {import('./pdf-doc.js').NewId} NewId
 * @typedef {{x: number, y: number, w: number, h: number, rot: number}} Turnable
 * @typedef {'nw'|'ne'|'sw'|'se'} Corner
 */

/** How far a duplicate sits down and to the right of the original, in mm. */
export const DUPLICATE_OFFSET = 6;
/** The smallest a box can be resized to, in mm. */
export const MIN_SIZE = 5;
/** A turn this close to a quarter turn (degrees) becomes the quarter turn. */
const TURN_SNAP = 4;

/** The document with one page's elements changed by `change`; the same document if unchanged. */
function onPage(doc, pageId, change) {
  const page = doc.pages.find((p) => p.id === pageId);
  if (!page) return doc;
  const elements = change(page.elements);
  if (elements === page.elements) return doc;
  return { ...doc, pages: doc.pages.map((p) => (p === page ? { ...p, elements } : p)) };
}

/**
 * @param {PdfDoc} doc
 * @param {string} pageId
 * @param {string} id
 * @param {Partial<PdfElement>} patch fields to change (not `id` or `kind`); `undefined` removes a
 *   field (a text style goes back to the look's)
 */
export function patchElement(doc, pageId, id, patch) {
  const change = (e) => {
    const next = { ...e, ...patch, id: e.id, kind: e.kind };
    for (const key of Object.keys(patch)) if (patch[key] === undefined) delete next[key];
    return next;
  };
  return onPage(doc, pageId, (els) =>
    els.some((e) => e.id === id) ? els.map((e) => (e.id === id ? change(e) : e)) : els,
  );
}

/**
 * Put a new element in front of the others; nothing when the page is full.
 * @param {PdfDoc} doc
 * @param {string} pageId
 * @param {PdfElement} element
 */
export function addElement(doc, pageId, element) {
  return onPage(doc, pageId, (els) => (els.length < ELEMENTS_MAX ? [...els, element] : els));
}

/**
 * @param {PdfDoc} doc
 * @param {string} pageId
 * @param {string} id
 */
export function deleteElement(doc, pageId, id) {
  return onPage(doc, pageId, (els) =>
    els.some((e) => e.id === id) ? els.filter((e) => e.id !== id) : els,
  );
}

/**
 * A copy just in front of the original, a little down and to the right, never locked.
 * @param {PdfDoc} doc
 * @param {string} pageId
 * @param {string} id
 * @param {string} newId
 */
export function duplicateElement(doc, pageId, id, newId) {
  return onPage(doc, pageId, (els) => {
    const i = els.findIndex((e) => e.id === id);
    if (i < 0 || els.length >= ELEMENTS_MAX) return els;
    const { locked: _locked, ...copy } = structuredClone(els[i]);
    const moved = {
      ...copy,
      id: newId,
      x: copy.x + DUPLICATE_OFFSET,
      y: copy.y + DUPLICATE_OFFSET,
    };
    return [...els.slice(0, i + 1), moved, ...els.slice(i + 1)];
  });
}

/**
 * Bring an element in front of all others, or send it behind them.
 * @param {PdfDoc} doc
 * @param {string} pageId
 * @param {string} id
 * @param {'front'|'back'} where
 */
export function arrange(doc, pageId, id, where) {
  return onPage(doc, pageId, (els) => {
    const e = els.find((x) => x.id === id);
    if (!e) return els;
    const rest = els.filter((x) => x !== e);
    const next = where === 'front' ? [...rest, e] : [e, ...rest];
    return next.every((x, i) => x === els[i]) ? els : next;
  });
}

/**
 * A new page with the places of a layout, at position `at`; nothing when the document is full.
 * @param {PdfDoc} doc
 * @param {number} at
 * @param {LayoutKey} layout
 * @param {NewId} newId
 */
export function addPage(doc, at, layout, newId) {
  if (doc.pages.length >= PAGES_MAX) return doc;
  const page = { id: newId(), layout, elements: layoutElements(layout, doc.look, newId) };
  return { ...doc, pages: insert(doc.pages, clampIndex(at, doc.pages.length), page) };
}

/**
 * Remove a page; the last page stays.
 * @param {PdfDoc} doc
 * @param {string} pageId
 */
export function deletePage(doc, pageId) {
  if (doc.pages.length <= 1 || !doc.pages.some((p) => p.id === pageId)) return doc;
  return { ...doc, pages: doc.pages.filter((p) => p.id !== pageId) };
}

/**
 * A copy of a page right after it, with new ids.
 * @param {PdfDoc} doc
 * @param {string} pageId
 * @param {NewId} newId
 */
export function duplicatePage(doc, pageId, newId) {
  const i = doc.pages.findIndex((p) => p.id === pageId);
  if (i < 0 || doc.pages.length >= PAGES_MAX) return doc;
  const copy = structuredClone(doc.pages[i]);
  const page = {
    ...copy,
    id: newId(),
    elements: copy.elements.map((e) => ({ ...e, id: newId() })),
  };
  return { ...doc, pages: insert(doc.pages, i + 1, page) };
}

/**
 * Move a page to position `to` (counted without it).
 * @param {PdfDoc} doc
 * @param {string} pageId
 * @param {number} to
 */
export function movePage(doc, pageId, to) {
  const i = doc.pages.findIndex((p) => p.id === pageId);
  if (i < 0) return doc;
  const rest = doc.pages.filter((_, k) => k !== i);
  const at = clampIndex(to, rest.length);
  return at === i ? doc : { ...doc, pages: insert(rest, at, doc.pages[i]) };
}

/**
 * Give a page another layout: what is on it moves into the new layout's places of the same kind
 * (a photo into a photo place, a text into a text place for the same words, …) and keeps its
 * content; places nobody took stay empty; elements without a place stay where they are, in front.
 * @param {PdfDoc} doc
 * @param {string} pageId
 * @param {LayoutKey} layout
 * @param {NewId} newId
 */
export function changeLayout(doc, pageId, layout, newId) {
  const page = doc.pages.find((p) => p.id === pageId);
  if (!page) return doc;
  const key = (e) =>
    e.kind === 'text' ? `text:${e.bind}` : e.kind === 'shape' ? `shape:${e.shape}` : e.kind;
  const free = layoutElements(layout, doc.look, newId);
  const placed = new Map();
  const left = [];
  for (const e of page.elements) {
    const i = free.findIndex((place) => !placed.has(place) && key(place) === key(e));
    if (i < 0) left.push(e);
    else {
      const { x, y, w, h, rot } = free[i];
      placed.set(free[i], { ...e, x, y, w, h, rot });
    }
  }
  const elements = [...free.map((place) => placed.get(place) ?? place), ...left];
  return replacePage(doc, { ...page, layout, elements });
}

/**
 * Show or hide the footer, header or border on one page.
 * @param {PdfDoc} doc
 * @param {string} pageId
 * @param {'hideFooter'|'hideHeader'|'hideBorder'} what
 * @param {boolean} shown
 * @returns {PdfDoc}
 */
export function setPageShown(doc, pageId, what, shown) {
  const page = doc.pages.find((p) => p.id === pageId);
  if (!page || !page[what] === shown) return doc;
  const { [what]: _hidden, ...rest } = page;
  return replacePage(doc, shown ? rest : { ...rest, [what]: true });
}

/**
 * Change the page settings all pages share.
 * @param {PdfDoc} doc
 * @param {Partial<import('./pdf-doc.js').PageSetup>} fields
 * @returns {PdfDoc}
 */
export function changeSetup(doc, fields) {
  const setup = parseSetup({ ...pageSetup(doc), ...fields });
  const { setup: _old, ...rest } = doc;
  return Object.keys(setup).length ? { ...rest, setup } : rest;
}

/**
 * The lines things line up with on a page: its edges and middle, the margins and a border.
 * @param {PdfDoc} doc
 * @param {PdfPage} page
 * @returns {{xs: number[], ys: number[]}}
 */
export function pageLines(doc, page) {
  const { margin, border, borderAt } = pageSetup(doc);
  const inset = [0, margin, ...(border !== 'none' && !page.hideBorder ? [borderAt] : [])];
  const across = (size) => [...inset, size / 2, ...inset.map((v) => size - v)];
  return { xs: across(PAGE.w), ys: across(PAGE.h) };
}

const replacePage = (doc, page) => ({
  ...doc,
  pages: doc.pages.map((p) => (p.id === page.id ? page : p)),
});

/**
 * An element moved to another page, at `box` there, in front of what is on that page.
 * @param {PdfDoc} doc
 * @param {string} fromId
 * @param {string} toId
 * @param {string} id
 * @param {{x: number, y: number}} box
 * @returns {PdfDoc} the same document when the page is full or something isn't there
 */
export function moveElementToPage(doc, fromId, toId, id, box) {
  const from = doc.pages.find((p) => p.id === fromId);
  const to = doc.pages.find((p) => p.id === toId);
  const element = from?.elements.find((e) => e.id === id);
  if (!element || !to || from === to || to.elements.length >= ELEMENTS_MAX) return doc;
  const moved = (p) => {
    if (p === from) return { ...p, elements: p.elements.filter((e) => e !== element) };
    return p === to ? { ...p, elements: [...p.elements, { ...element, ...box }] } : p;
  };
  return { ...doc, pages: doc.pages.map(moved) };
}

/**
 * Another look for the whole document (one step to undo). On covers the title, by-line, shop, toy
 * and logo go to the look's places in its style and its decoration replaces the old one; the page
 * border follows the look, and the pattern's columns when the two looks differ in them. The
 * maker's own words, photos and added things stay, locked boxes don't move, and removed places
 * don't come back.
 * @param {PdfDoc} doc
 * @param {import('./pdf-settings.js').PdfStyleKey} look
 * @param {() => string} newId
 * @returns {PdfDoc}
 */
export function setLook(doc, look, newId) {
  if (doc.look === look) return doc;
  const design = DESIGNS[look];
  const newColumns = design.columns !== DESIGNS[doc.look].columns;
  const columned = (e) => {
    if (!newColumns || e.kind !== 'pattern') return e;
    const { columns: _old, ...rest } = e;
    return design.columns > 1 ? { ...rest, columns: design.columns } : rest;
  };
  const pages = doc.pages.map((p) => {
    const elements = p.elements.map(columned);
    return {
      ...p,
      elements: p.layout === 'cover' ? restyleCover(elements, design, newId) : elements,
    };
  });
  return changeSetup(
    { ...doc, look, pages },
    {
      border: PAGE_SETUP.border,
      borderAt: PAGE_SETUP.borderAt,
      borderColor: PAGE_SETUP.borderColor,
      footerAlign: PAGE_SETUP.footerAlign,
      ...design.setup,
    },
  );
}

/** A cover's elements in `design`'s places, its decoration at the back. */
function restyleCover(elements, design, newId) {
  const done = new Set();
  /** Only the first of each kind goes to the look's place. */
  const once = (slot) => !done.has(slot) && done.add(slot);
  const placed = (e) => {
    if (e.locked) return e;
    if (e.kind === 'text' && ['title', 'author', 'shop'].includes(e.bind) && once(e.bind)) {
      const { size: _s, font: _f, color: _c, bold: _b, italic: _i, ...rest } = e;
      const { color, ...box } = design[e.bind];
      return { ...rest, ...box, rot: 0, align: design.align, ...(color ? { color } : {}) };
    }
    if ((e.kind === 'toy' || e.kind === 'logo') && once(e.kind))
      return { ...e, ...design[e.kind], rot: 0 };
    return e;
  };
  const kept = elements.filter((e) => e.locked || !isDecoration(e)).map(placed);
  const shapes = design.shapes
    .slice(0, Math.max(0, ELEMENTS_MAX - kept.length))
    .map(({ shape, fill, stroke, ...box }) => ({
      id: newId(),
      kind: 'shape',
      ...box,
      rot: 0,
      shape,
      fill,
      stroke,
    }));
  return [...shapes, ...kept];
}

/**
 * Where a box being moved snaps to: its left / centre / right to the page margins and centre and
 * to the edges and centres of the other boxes, the same for top / middle / bottom; each direction
 * snaps to the closest line within `reach`.
 * @param {{x: number, y: number, w: number, h: number}} box
 * @param {{x: number, y: number, w: number, h: number}[]} others
 * @param {number} reach mm
 * @param {{xs: number[], ys: number[]}} lines the page's own lines (`pageLines`)
 * @returns {{x: number, y: number, guides: {x: number[], y: number[]}}} guides: the lines snapped to
 */
export function snapBox(box, others, reach, lines) {
  const xs = [...lines.xs, ...others.flatMap((o) => [o.x, o.x + o.w / 2, o.x + o.w])];
  const ys = [...lines.ys, ...others.flatMap((o) => [o.y, o.y + o.h / 2, o.y + o.h])];
  const sx = snapAxis(box.x, box.w, xs, reach);
  const sy = snapAxis(box.y, box.h, ys, reach);
  return { x: box.x + sx.shift, y: box.y + sy.shift, guides: { x: sx.guides, y: sy.guides } };
}

/** The shift that brings start, middle or end closest to a line within reach. */
function snapAxis(start, size, lines, reach) {
  let best = { shift: 0, dist: Infinity };
  for (const own of [start, start + size / 2, start + size]) {
    for (const line of lines) {
      const dist = Math.abs(line - own);
      if (dist <= reach && dist < best.dist - 1e-9) best = { shift: line - own, dist };
    }
  }
  if (best.dist === Infinity) return { shift: 0, guides: [] };
  const moved = [start, start + size / 2, start + size].map((v) => v + best.shift);
  const guides = [...new Set(lines.filter((l) => moved.some((v) => Math.abs(v - l) < 1e-6)))];
  return { shift: best.shift, guides };
}

/**
 * Snap the sides a resize moves to the closest line within reach (not for turned boxes, whose
 * sides don't run along the lines).
 * @param {{x: number, y: number, w: number, h: number, rot?: number}} box after `resizeBox`
 * @param {Corner} corner
 * @param {{x: number, y: number, w: number, h: number}[]} others
 * @param {number} reach mm
 * @param {{xs: number[], ys: number[]}} lines the page's own lines
 * @returns {{box: {x: number, y: number, w: number, h: number}, guides: {x: number[], y: number[]}}}
 */
export function snapResize(box, corner, others, reach, lines) {
  const { x, y, w, h } = box;
  const guides = { x: [], y: [] };
  if (box.rot) return { box: { x, y, w, h }, guides };
  const closest = (v, list) => {
    const hit = list.reduce((a, l) => (Math.abs(l - v) < Math.abs(a - v) ? l : a), Infinity);
    return Math.abs(hit - v) <= reach ? hit : null;
  };
  const xs = [...lines.xs, ...others.flatMap((o) => [o.x, o.x + o.w])];
  const ys = [...lines.ys, ...others.flatMap((o) => [o.y, o.y + o.h])];
  let [left, right, top, bottom] = [x, x + w, y, y + h];
  const edge = (has, v, list, axis) => {
    const hit = has ? closest(v, list) : null;
    if (hit === null) return v;
    guides[axis].push(hit);
    return hit;
  };
  left = edge(corner.includes('w'), left, xs, 'x');
  right = edge(corner.includes('e'), right, xs, 'x');
  top = edge(corner.includes('n'), top, ys, 'y');
  bottom = edge(corner.includes('s'), bottom, ys, 'y');
  if (right - left < MIN_SIZE || bottom - top < MIN_SIZE)
    return { box: { x, y, w, h }, guides: { x: [], y: [] } };
  return { box: { x: left, y: top, w: right - left, h: bottom - top }, guides };
}

/**
 * Resize a box by dragging one corner by (dx, dy) on the page. Works in the box's own turned
 * directions; the opposite corner stays where it is; at least MIN_SIZE each way.
 * @param {Turnable} box
 * @param {Corner} corner
 * @param {number} dx
 * @param {number} dy
 * @returns {{x: number, y: number, w: number, h: number}}
 */
export function resizeBox(box, corner, dx, dy) {
  const a = (box.rot * Math.PI) / 180;
  const cos = Math.cos(a);
  const sin = Math.sin(a);
  const turn = (x, y) => [x * cos - y * sin, x * sin + y * cos];
  const [lx, ly] = [dx * cos + dy * sin, -dx * sin + dy * cos];
  const sx = corner.includes('e') ? 1 : corner.includes('w') ? -1 : 0;
  const sy = corner.includes('s') ? 1 : corner.includes('n') ? -1 : 0;
  const w = sx ? Math.max(MIN_SIZE, box.w + sx * lx) : box.w;
  const h = sy ? Math.max(MIN_SIZE, box.h + sy * ly) : box.h;
  const [ox, oy] = turn((-sx * box.w) / 2, (-sy * box.h) / 2);
  const [nx, ny] = turn((sx * w) / 2, (sy * h) / 2);
  const cx = box.x + box.w / 2 + ox + nx;
  const cy = box.y + box.h / 2 + oy + ny;
  return { x: cx - w / 2, y: cy - h / 2, w, h };
}

/**
 * The turn of a box whose turn handle (above its middle) is dragged to (px, py): clockwise in
 * degrees, -180…180, a quarter turn when within TURN_SNAP of one.
 * @param {{x: number, y: number, w: number, h: number}} box
 * @param {number} px
 * @param {number} py
 */
export function turnTo(box, px, py) {
  const deg = (Math.atan2(px - (box.x + box.w / 2), box.y + box.h / 2 - py) * 180) / Math.PI;
  const quarter = Math.round(deg / 90) * 90;
  const rot = Math.abs(deg - quarter) <= TURN_SNAP ? quarter : deg;
  return rot === -180 ? 180 : rot;
}

/**
 * The crop of a photo after its picture is dragged by (dx, dy) mm on the page inside its frame
 * (in the photo's own direction when it is turned). The crop runs -1…1 across the part of the
 * picture that sticks out of the frame; no part sticking out: 0.
 * @param {import('./pdf-doc.js').PhotoElement} e
 * @param {{w: number, h: number}} size the picture's size (any unit)
 * @param {number} dx
 * @param {number} dy
 * @returns {{x: number, y: number, zoom: number}}
 */
export function panCrop(e, size, dx, dy) {
  const a = (-e.rot * Math.PI) / 180;
  const lx = dx * Math.cos(a) - dy * Math.sin(a);
  const ly = dx * Math.sin(a) + dy * Math.cos(a);
  const scale = Math.max(e.w / size.w, e.h / size.h) * e.crop.zoom;
  const along = (crop, shown, frame, d) => {
    const over = shown - frame;
    return over < 1e-6 ? 0 : Math.min(1, Math.max(-1, crop - (2 * d) / over));
  };
  return {
    x: along(e.crop.x, size.w * scale, e.w, lx),
    y: along(e.crop.y, size.h * scale, e.h, ly),
    zoom: e.crop.zoom,
  };
}

/**
 * The element at a point of the page: the one in front whose (turned) box holds it.
 * @param {PdfPage} page
 * @param {number} px mm
 * @param {number} py mm
 * @returns {string|null} its id
 */
export function elementAt(page, px, py) {
  for (let i = page.elements.length - 1; i >= 0; i--) {
    const e = page.elements[i];
    const a = (-e.rot * Math.PI) / 180;
    const dx = px - (e.x + e.w / 2);
    const dy = py - (e.y + e.h / 2);
    const lx = dx * Math.cos(a) - dy * Math.sin(a);
    const ly = dx * Math.sin(a) + dy * Math.cos(a);
    if (Math.abs(lx) <= e.w / 2 && Math.abs(ly) <= e.h / 2) return e.id;
  }
  return null;
}

/** The text sizes offered, in points. */
export const TEXT_SIZES = Object.freeze([8, 9, 10, 11, 12, 14, 16, 18, 20, 24, 28, 32, 40, 48]);
/** Sizes of new elements, in mm. */
const NEW_SIZES = {
  text: [120, 20],
  box: [50, 50],
  circle: [50, 50],
  line: [80, 4],
  photo: [100, 75],
  logo: [40, 40],
  toy: [90, 90],
  pattern: [170, 200],
  materials: [170, 100],
  abbreviations: [170, 100],
  assembly: [170, 60],
};

/**
 * A new element from + Add, in the middle of the page (a page number in its usual place).
 * @param {'text'|'box'|'circle'|'line'|'pageNumber'|'photo'|'logo'|'toy'|'pattern'|'materials'|'abbreviations'|'assembly'} kind
 * @param {NewId} newId
 * @param {import('./pdf-settings.js').PdfStyleKey} look
 * @param {string} words the text of a new text
 * @returns {PdfElement}
 */
export function newElement(kind, newId, look, words) {
  if (kind === 'pageNumber') return layoutElements('blank', look, newId)[0];
  const [w, h] = NEW_SIZES[kind];
  const box = { id: newId(), x: (PAGE.w - w) / 2, y: (PAGE.h - h) / 2, w, h, rot: 0 };
  if (kind === 'text') {
    return { ...box, kind, role: 'body', bind: null, text: words, align: DESIGNS[look].align };
  }
  if (kind === 'photo')
    return { ...box, kind, asset: '', crop: { x: 0, y: 0, zoom: 1 }, round: false };
  if (kind === 'logo') return { ...box, kind };
  if (kind === 'toy') return { ...box, kind, asset: null, view: 'screen' };
  if (kind === 'pattern') return { ...box, kind, parts: null, flow: 'pattern', own: null };
  if (LIVE_KINDS.includes(kind)) return { ...box, kind, own: null };
  const line = kind === 'line';
  return {
    ...box,
    kind: 'shape',
    shape: kind,
    fill: line ? null : 'accent',
    stroke: line ? 'accent' : null,
  };
}

/**
 * Put a picture of the toy into every toy place that has none.
 * @param {PdfDoc} doc
 * @param {string} assetId
 */
export function fillToys(doc, assetId) {
  return {
    ...doc,
    pages: doc.pages.map((p) => ({
      ...p,
      elements: p.elements.map((e) =>
        e.kind === 'toy' && !e.asset ? { ...e, asset: assetId } : e,
      ),
    })),
  };
}

const clampIndex = (i, length) => Math.min(length, Math.max(0, Math.round(i)));
const insert = (list, at, item) => [...list.slice(0, at), item, ...list.slice(at)];
