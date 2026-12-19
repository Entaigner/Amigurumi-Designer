/**
 * The PDF pages as a document the user can change like a photo book: pages
 * of elements (text, photos, the toy, live pattern blocks, shapes, logo, page numbers), each a box
 * in millimetres on A4 (top-left origin) turned by `rot` degrees, drawn back to front. The app
 * suggests a finished document for a look (`createDoc`); text styles come from the look by `role`
 * unless an element sets its own. Anything read back from a file is checked (`parseDoc`). Pure.
 * @module core/pdf-doc
 */
import { DESIGNS } from './pdf-designs.js';
import { PAGE } from './pdf-layout.js';
import { PDF_STYLE_KEYS } from './pdf-settings.js';

/**
 * @typedef {import('./pdf-settings.js').PdfStyleKey} PdfStyleKey
 * @typedef {'cover'|'materials'|'pattern'|'photoText'|'twoPhotos'|'fullPhoto'|'blank'} LayoutKey
 * @typedef {'title'|'heading'|'body'|'small'} TextRole
 * @typedef {'left'|'center'|'right'} Align
 * @typedef {'sans'|'serif'|'typewriter'} FontKey
 * @typedef {string} Color '#rrggbb', or 'accent' for the look's accent colour
 * @typedef {{id: string, x: number, y: number, w: number, h: number, rot: number, locked?: true}} Box
 * @typedef {Box & {kind: 'text', role: TextRole, bind: 'title'|'author'|'shop'|'terms'|null,
 *   text: string|null, align: Align, size?: number, font?: FontKey, color?: Color, bold?: boolean,
 *   italic?: boolean}} TextElement `text` null with `bind`: the live value (design title, maker);
 *   unset style fields come from the look
 * @typedef {Box & {kind: 'photo', asset: string, crop: {x: number, y: number, zoom: number},
 *   round: boolean}} PhotoElement `asset` '' = an empty place ("Tap to add a photo")
 * @typedef {'screen'|'front'|'side'|'back'|'top'} ToyView `screen`: as the maker left the toy
 * @typedef {Box & {kind: 'toy', asset: string|null, view: ToyView}} ToyElement
 *   a picture of the toy, made when it is placed (null: not made yet)
 * @typedef {Box & {kind: 'pattern', parts: string[]|null, flow: string, own: string|null}} PatternElement
 *   live: the rounds of these pieces (null: all); frames with the same `flow` fill in page order
 * @typedef {Box & {kind: 'materials'|'abbreviations'|'assembly', own: string|null}} LiveElement
 *   live until the user takes it over (`own`)
 * @typedef {Box & {kind: 'shape', shape: 'box'|'circle'|'line', fill: Color|null,
 *   stroke: Color|null}} ShapeElement a line runs through the middle of its box
 * @typedef {Box & {kind: 'logo'}} LogoElement the maker's logo
 * @typedef {Box & {kind: 'pageNumber', align: Align}} PageNumberElement
 * @typedef {TextElement|PhotoElement|ToyElement|PatternElement|LiveElement|ShapeElement|LogoElement|PageNumberElement} PdfElement
 * @typedef {{id: string, layout: LayoutKey, hideFooter?: true, hideHeader?: true,
 *   hideBorder?: true, elements: PdfElement[]}} PdfPage
 * @typedef {'none'|'thin'|'thick'} BorderKind
 * @typedef {object} PageSetup what all pages share
 * @property {number} margin mm from the page edge to where things line up
 * @property {BorderKind} border
 * @property {number} borderAt mm from the page edge to the border
 * @property {Color} borderColor
 * @property {string} header empty: none
 * @property {Align} headerAlign
 * @property {string|null} footer null: the suggested line; empty: none
 * @property {Align} footerAlign
 * @typedef {{look: PdfStyleKey, pages: PdfPage[]}} PdfDoc
 * @typedef {() => string} NewId
 */

const ELEMENT_KINDS = Object.freeze([
  'text',
  'photo',
  'toy',
  'pattern',
  'materials',
  'abbreviations',
  'assembly',
  'shape',
  'logo',
  'pageNumber',
]);
/** Blocks the app fills in from the design until the user takes them over. */
/** A document without its own page settings uses these. */
export const PAGE_SETUP = Object.freeze({
  margin: PAGE.margin,
  border: /** @type {'none'} */ ('none'),
  borderAt: 8,
  borderColor: 'accent',
  header: '',
  headerAlign: /** @type {Align} */ ('left'),
  footer: null,
  footerAlign: /** @type {Align} */ ('left'),
});
export const BORDER_KINDS = Object.freeze(['none', 'thin', 'thick']);
/** The margin and the border's distance from the page edge can be this far (mm). */
export const MARGIN_RANGE = Object.freeze({ min: 0, max: 50 });
/** Longest header or footer. */
const STRIP_MAX = 200;

/**
 * A document's page settings, with what it doesn't set filled in.
 * @param {PdfDoc} doc
 * @returns {PageSetup}
 */
export const pageSetup = (doc) => ({ ...PAGE_SETUP, ...doc.setup });

/**
 * Page settings read from a file: only what differs from the defaults is kept.
 * @param {unknown} raw
 * @returns {Partial<PageSetup>}
 */
export function parseSetup(raw) {
  if (!isObject(raw)) return {};
  const mm = (v, fallback) =>
    Number.isFinite(v) ? Math.min(MARGIN_RANGE.max, Math.max(MARGIN_RANGE.min, v)) : fallback;
  const strip = (v, fallback) => (typeof v === 'string' ? v.slice(0, STRIP_MAX) : fallback);
  const setup = {
    margin: mm(raw.margin, PAGE_SETUP.margin),
    border: oneOf(raw.border, BORDER_KINDS, PAGE_SETUP.border),
    borderAt: mm(raw.borderAt, PAGE_SETUP.borderAt),
    borderColor: colorOf(raw.borderColor) ?? PAGE_SETUP.borderColor,
    header: strip(raw.header, PAGE_SETUP.header),
    headerAlign: oneOf(raw.headerAlign, ALIGNS, PAGE_SETUP.headerAlign),
    footer: strip(raw.footer, PAGE_SETUP.footer),
    footerAlign: oneOf(raw.footerAlign, ALIGNS, PAGE_SETUP.footerAlign),
  };
  return Object.fromEntries(Object.entries(setup).filter(([k, v]) => v !== PAGE_SETUP[k]));
}

/** How big a toy picture or logo can be made in its box: 1 fits the box exactly. */
export const PICTURE_SIZE = Object.freeze({ min: 0.3, max: 3 });
/** @param {any} e @returns {{size?: number}} a kept picture size; 1 isn't stored */
const pictureSizeOf = (e) =>
  Number.isFinite(e.size) && e.size !== 1
    ? { size: Math.min(PICTURE_SIZE.max, Math.max(PICTURE_SIZE.min, e.size)) }
    : {};

/** How many columns side by side a live block can have. */
export const COLUMN_CHOICES = Object.freeze([1, 2, 3]);
/** @param {any} e @returns {{columns?: number}} a kept `columns`; one column isn't stored */
const columnsOf = (e) =>
  e.columns > 1 && COLUMN_CHOICES.includes(e.columns) ? { columns: e.columns } : {};
export const LIVE_KINDS = Object.freeze(['pattern', 'materials', 'abbreviations', 'assembly']);
export const LAYOUT_KEYS = Object.freeze([
  'cover',
  'materials',
  'pattern',
  'photoText',
  'twoPhotos',
  'fullPhoto',
  'blank',
]);
export const ROLES = Object.freeze(['title', 'heading', 'body', 'small']);
export const FONT_KEYS = Object.freeze(['sans', 'serif', 'typewriter']);
const BINDS = ['title', 'author', 'shop', 'terms'];
const ALIGNS = ['left', 'center', 'right'];
/** The looks a picture of the toy can be made in; left out: as on screen. */
export const TOY_LOOKS = Object.freeze(['structure', 'plush', 'yarn']);
export const TOY_VIEWS = Object.freeze(['screen', 'front', 'side', 'back', 'top']);
const SHAPES = ['box', 'circle', 'line'];
export const PAGES_MAX = 60;
export const ELEMENTS_MAX = 80;
export const TEXT_MAX = 5000;
const ID_MAX = 40;
const PARTS_MAX = 100;
const SIZE_RANGE = { min: 4, max: 120 };
const ZOOM_RANGE = { min: 1, max: 5 };
const COLOR = /^#[0-9a-f]{6}$/i;

const M = PAGE.margin;
/** Width inside the margins. */
const INNER = PAGE.w - 2 * M;
/** Page numbers sit at the right of the footer line. */
export const PAGE_NUMBER = { x: PAGE.w - M - 20, y: PAGE.h - 14, w: 20, h: 6 };

/**
 * A finished document for a look: cover, materials and abbreviations, the pattern and putting it
 * together. Every text is bound or live, so nothing has to be typed.
 * @param {PdfStyleKey} look
 * @param {{newId: NewId}} ids
 * @returns {PdfDoc}
 */
export function createDoc(look, { newId }) {
  const setup = parseSetup({ ...PAGE_SETUP, ...DESIGNS[look].setup });
  return {
    look,
    pages: ['cover', 'materials', 'pattern'].map((layout) => ({
      id: newId(),
      layout: /** @type {LayoutKey} */ (layout),
      elements: layoutElements(/** @type {LayoutKey} */ (layout), look, newId),
    })),
    ...(Object.keys(setup).length ? { setup } : {}),
  };
}

/**
 * The places of a page layout for a look.
 * @param {LayoutKey} layout
 * @param {PdfStyleKey} look
 * @param {NewId} newId
 * @returns {PdfElement[]}
 */
export function layoutElements(layout, look, newId) {
  const { align, columns } = DESIGNS[look];
  const el = (kind, box, fields) => ({ id: newId(), kind, ...box, rot: 0, ...fields });
  const text = (box, role, bind, extra = {}) =>
    el('text', box, { role, bind, text: bind ? null : '', align, ...extra });
  const photo = (box) =>
    el('photo', box, { asset: '', crop: { x: 0, y: 0, zoom: 1 }, round: false });
  const live = (kind, box) => el(kind, box, { own: null });
  const pageNumber = () => el('pageNumber', PAGE_NUMBER, { align: 'right' });
  const full = (y, h) => ({ x: M, y, w: INNER, h });
  switch (layout) {
    case 'cover':
      return coverElements(look, { el, text });
    case 'materials':
      return [
        live('materials', full(M, 120)),
        live('abbreviations', full(M + 128, 120)),
        pageNumber(),
      ];
    case 'pattern':
      return [
        el('pattern', full(M, 200), {
          parts: null,
          flow: 'pattern',
          own: null,
          ...(columns > 1 ? { columns } : {}),
        }),
        live('assembly', full(M + 206, 50)),
        pageNumber(),
      ];
    case 'photoText':
      return [photo(full(M, 140)), text(full(M + 148, 100), 'body', null), pageNumber()];
    case 'twoPhotos':
      return [photo(full(M, 120)), photo(full(M + 128, 120)), pageNumber()];
    case 'fullPhoto':
      return [photo({ x: 0, y: 0, w: PAGE.w, h: PAGE.h }), pageNumber()];
    default:
      return [pageNumber()];
  }
}

/** The cover: the look's decoration, title, by-line, shop, the toy and the logo. */
function coverElements(look, { el, text }) {
  const d = DESIGNS[look];
  const bound = (bind, role) => {
    const { color, ...box } = d[bind];
    return text(box, role, bind, color ? { color } : {});
  };
  return [
    ...d.shapes.map(({ shape, fill, stroke, ...box }) => el('shape', box, { shape, fill, stroke })),
    bound('title', 'title'),
    bound('author', 'heading'),
    bound('shop', 'small'),
    el('toy', d.toy, { asset: null, view: 'screen' }),
    el('logo', d.logo, {}),
  ];
}

/**
 * The assets (photos, toy pictures) a document uses.
 * @param {PdfDoc} doc
 * @returns {Set<string>}
 */
export function assetIdsOf(doc) {
  const used = new Set();
  for (const page of doc.pages)
    for (const e of page.elements)
      if ((e.kind === 'photo' || e.kind === 'toy') && e.asset) used.add(e.asset);
  return used;
}

const isObject = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);
const isNumber = (v) => typeof v === 'number' && Number.isFinite(v);
const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
const oneOf = (v, list, fallback) => (list.includes(v) ? v : fallback);
const textOf = (v) => (typeof v === 'string' ? v.slice(0, TEXT_MAX) : null);
const colorOf = (v) =>
  v === 'accent' ? v : typeof v === 'string' && COLOR.test(v) ? v.toLowerCase() : null;

/**
 * A document as it may be used, or null when it isn't one.
 * @param {unknown} raw e.g. from a design file
 * @param {Set<string>} assetIds the assets that exist; photos of others are dropped
 * @returns {PdfDoc|null}
 */
export function parseDoc(raw, assetIds) {
  if (!isObject(raw) || !Array.isArray(raw.pages)) return null;
  const seen = new Set();
  /** A unique id: the given one, or a new one when it is missing or taken. */
  const idOf = (v, fallback) => {
    let id = typeof v === 'string' && v ? v.slice(0, ID_MAX) : fallback;
    for (let n = 2; seen.has(id); n++) id = `${fallback}-${n}`;
    seen.add(id);
    return id;
  };
  const pages = [];
  for (const [i, p] of raw.pages.entries()) {
    if (pages.length >= PAGES_MAX) break;
    if (!isObject(p) || !Array.isArray(p.elements)) continue;
    const page = { id: idOf(p.id, `page-${i}`), layout: oneOf(p.layout, LAYOUT_KEYS, 'blank') };
    for (const hide of ['hideFooter', 'hideHeader', 'hideBorder'])
      if (p[hide] === true) page[hide] = true;
    const elements = [];
    for (const [k, e] of p.elements.entries()) {
      if (elements.length >= ELEMENTS_MAX) break;
      const element = parseElement(e, assetIds);
      if (element) elements.push({ ...element, id: idOf(e.id, `${page.id}-${k}`) });
    }
    pages.push({ ...page, elements });
  }
  if (!pages.length) return null;
  const setup = parseSetup(raw.setup);
  return {
    look: oneOf(raw.look, PDF_STYLE_KEYS, 'classic'),
    pages,
    ...(Object.keys(setup).length ? { setup } : {}),
  };
}

/**
 * One element checked, without its id; null when it can't be used.
 * @param {unknown} e
 * @param {Set<string>} assetIds
 * @returns {Omit<PdfElement, 'id'>|null}
 */
function parseElement(e, assetIds) {
  if (!isObject(e) || !ELEMENT_KINDS.includes(e.kind)) return null;
  if (![e.x, e.y, e.w, e.h].every(isNumber)) return null;
  const box = {
    kind: e.kind,
    x: clamp(e.x, -PAGE.w, 2 * PAGE.w),
    y: clamp(e.y, -PAGE.h, 2 * PAGE.h),
    w: clamp(e.w, 1, 2 * PAGE.w),
    h: clamp(e.h, 1, 2 * PAGE.h),
    rot: isNumber(e.rot) ? clamp(e.rot, -180, 180) : 0,
    ...(e.locked === true ? { locked: true } : {}),
  };
  switch (e.kind) {
    case 'text': {
      const color = colorOf(e.color);
      return {
        ...box,
        role: oneOf(e.role, ROLES, 'body'),
        bind: oneOf(e.bind, BINDS, null),
        text: textOf(e.text),
        align: oneOf(e.align, ALIGNS, 'left'),
        ...(isNumber(e.size) ? { size: clamp(e.size, SIZE_RANGE.min, SIZE_RANGE.max) } : {}),
        ...(FONT_KEYS.includes(e.font) ? { font: e.font } : {}),
        ...(color ? { color } : {}),
        ...(typeof e.bold === 'boolean' ? { bold: e.bold } : {}),
        ...(typeof e.italic === 'boolean' ? { italic: e.italic } : {}),
      };
    }
    case 'photo': {
      if (e.asset !== '' && !assetIds.has(e.asset)) return null;
      const crop = isObject(e.crop) ? e.crop : {};
      return {
        ...box,
        asset: e.asset,
        crop: {
          x: isNumber(crop.x) ? clamp(crop.x, -1, 1) : 0,
          y: isNumber(crop.y) ? clamp(crop.y, -1, 1) : 0,
          zoom: isNumber(crop.zoom) ? clamp(crop.zoom, ZOOM_RANGE.min, ZOOM_RANGE.max) : 1,
        },
        round: e.round === true,
      };
    }
    case 'toy':
      return {
        ...box,
        asset: assetIds.has(e.asset) ? e.asset : null,
        view: oneOf(e.view, TOY_VIEWS, 'screen'),
        ...(TOY_LOOKS.includes(e.look) ? { look: e.look } : {}),
        ...pictureSizeOf(e),
      };
    case 'logo':
      return { ...box, ...pictureSizeOf(e) };
    case 'pattern': {
      const parts = Array.isArray(e.parts)
        ? e.parts
            .filter((id) => typeof id === 'string' && id)
            .slice(0, PARTS_MAX)
            .map((id) => id.slice(0, ID_MAX * 4))
        : null;
      const flow = typeof e.flow === 'string' && e.flow ? e.flow.slice(0, ID_MAX) : 'pattern';
      return { ...box, parts, flow, own: textOf(e.own), ...columnsOf(e) };
    }
    case 'materials':
    case 'abbreviations':
    case 'assembly':
      return { ...box, own: textOf(e.own), ...columnsOf(e) };
    case 'shape':
      return {
        ...box,
        shape: oneOf(e.shape, SHAPES, 'box'),
        fill: colorOf(e.fill),
        stroke: colorOf(e.stroke),
      };
    case 'pageNumber':
      return { ...box, align: oneOf(e.align, ALIGNS, 'center') };
    default:
      return box;
  }
}
