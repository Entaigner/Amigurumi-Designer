/**
 * Draws a PDF document (core/pdf-doc) as drawing steps per page (core/pdf-layout `Op`), so the
 * same steps make the PDF and the pages on screen. Each element is one group turned about its
 * middle; texts take the look's font for their role unless they set their own. Live blocks show
 * the design's pattern, materials, abbreviations and putting it together. Pattern frames with the
 * same `flow` are filled in page order; what doesn't fit the last one goes on drawn pages after
 * its page ("Pattern (continued)"), which are not part of the document. Other blocks are cut at
 * their box (on screen a hint says so). Pure: text widths come from `measure`.
 * @module core/pdf-draw
 */
import { PAGE_NUMBER, pageSetup, PAGES_MAX } from './pdf-doc.js';
import {
  BASELINE,
  createFlow,
  fitInto,
  columnFrames,
  flowAbbreviations,
  flowAssembly,
  flowMaterials,
  flowParts,
  footerOp,
  headerOp,
  GREY,
  INK,
  LEADING,
  PAGE,
  PDF_STYLES,
  SECTIONS,
  wrapText,
} from './pdf-layout.js';

/**
 * @typedef {import('./pdf-layout.js').Op} Op
 * @typedef {import('./pdf-layout.js').Font} Font
 * @typedef {import('./pdf-doc.js').PdfDoc} PdfDoc
 * @typedef {import('./pdf-doc.js').PdfElement} PdfElement
 * @typedef {import('./pdf-doc.js').TextRole} TextRole
 * @typedef {object} DrawContext
 * @property {import('./pdf-content.js').PdfContent} content
 * @property {string} accent '#rrggbb'
 * @property {import('./pdf-layout.js').Measure} measure
 * @property {Record<string, import('./pdf-layout.js').ImageSize>} images sizes by asset id and
 *   'logo'; a picture that isn't here isn't drawn
 * @property {{photo: string, toy: string, logo: string, text: string, more: string}|null}
 *   placeholders on screen: words in empty places (a text of its own with no words too) and under
 *   a block that is cut; null for the PDF (empty places print nothing)
 * @typedef {{page: number, extra: number, ops: Op[]}} PageDrawing `page`: its index in
 *   `doc.pages`; `extra`: 0 for that page, 1… for the drawn pages after it (rest of a pattern)
 */

/** Small text (shop, page numbers, footer), in points. */
const SMALL_SIZE = 9;
/** The font families behind the fonts a text can choose. */
const FONT_FAMILIES = { sans: 'helvetica', serif: 'times', typewriter: 'courier' };
const PLACEHOLDER_FILL = '#eeeae4';
/** A drawn page for the rest of a pattern: "Pattern (continued)" above, the footer below (mm). */
/** How thick each kind of page border is drawn (mm). */
const BORDER_WIDTH = { thin: 0.3, thick: 0.9 };
const CONTINUED_TOP = PAGE.margin + 10;
const CONTINUED_BOTTOM = PAGE.h - 20;

/**
 * The font of a text role in a look.
 * @param {import('./pdf-settings.js').PdfStyleKey} look
 * @param {TextRole} role
 * @returns {Font}
 */
export function roleFont(look, role) {
  const style = PDF_STYLES[look];
  const size = {
    title: style.titleSize,
    heading: style.headingSize,
    body: style.bodySize,
    small: SMALL_SIZE,
  }[role];
  const bold = role === 'title' || role === 'heading';
  return { font: style.font, fontStyle: bold ? 'bold' : 'normal', size };
}

/**
 * The colour of a text role in a look: titles or headings in the accent colour where the look
 * says so; small text grey; everything else ink.
 * @param {import('./pdf-settings.js').PdfStyleKey} look
 * @param {TextRole} role
 * @param {string} accent
 */
export function roleColor(look, role, accent) {
  if (role === 'small') return GREY;
  const style = PDF_STYLES[look];
  if ((style.accentTitle && role === 'title') || (style.accentHeading && role === 'heading'))
    return accent;
  return INK;
}

/**
 * Every page as it prints, the drawn pages for the rest of long patterns included.
 * @param {PdfDoc} doc
 * @param {DrawContext} ctx
 * @returns {PageDrawing[]}
 */
export function layoutDoc(doc, ctx) {
  const { framed, extra } = flowChains(doc, ctx);
  const order = doc.pages.flatMap((_, i) => [
    { page: i, extra: 0 },
    ...(extra.get(i) ?? []).map((_, k) => ({ page: i, extra: k + 1 })),
  ]);
  return order.map((p, n) => ({
    ...p,
    ops: p.extra
      ? continuedOps(doc, extra.get(p.page)[p.extra - 1], ctx, n + 1)
      : pageOps(doc, doc.pages[p.page], ctx, n + 1, framed),
  }));
}

/**
 * @param {PdfDoc} doc
 * @param {DrawContext} ctx
 * @returns {Op[][]} one list of drawing steps per printed page
 */
export function drawDoc(doc, ctx) {
  return layoutDoc(doc, ctx).map((p) => p.ops);
}

/**
 * One page of the document (the page being worked on).
 * @param {PdfDoc} doc
 * @param {number} index
 * @param {DrawContext} ctx
 * @returns {Op[]}
 */
export function drawPageOps(doc, index, ctx) {
  return layoutDoc(doc, ctx).find((p) => p.page === index && !p.extra).ops;
}

function pageOps(doc, page, ctx, number, framed) {
  const ops = page.elements.map((e) =>
    group(e, framed.get(e.id) ?? drawElement(e, doc, ctx, number)),
  );
  return [...borderOps(doc, page, ctx), ...ops, ...strips(doc, page, ctx)];
}

/** The page's border, behind everything; a drawn page has no `page` of its own to hide it. */
function borderOps(doc, page, ctx) {
  const { border, borderAt, borderColor } = pageSetup(doc);
  if (border === 'none' || page?.hideBorder) return [];
  const stroke = borderColor === 'accent' ? ctx.accent : borderColor;
  const [w, h] = [PAGE.w - 2 * borderAt, PAGE.h - 2 * borderAt];
  if (w <= 0 || h <= 0) return [];
  const lineWidth = BORDER_WIDTH[border];
  return [{ kind: 'rect', x: borderAt, y: borderAt, w, h, stroke, lineWidth }];
}

/** The page's header and footer lines. */
function strips(doc, page, ctx) {
  const { header, headerAlign, footer, footerAlign } = pageSetup(doc);
  const { font } = PDF_STYLES[doc.look];
  const bottom = footer ?? ctx.content.footer;
  return [
    ...(header && !page?.hideHeader ? [headerOp(header, font, ctx.measure, headerAlign)] : []),
    ...(bottom && !page?.hideFooter ? [footerOp(bottom, font, ctx.measure, footerAlign)] : []),
  ];
}

/** A drawn page for the rest of a pattern: its heading, the rounds, page number and footer. */
function continuedOps(doc, frame, ctx, number) {
  const font = { font: PDF_STYLES[doc.look].font, fontStyle: 'italic', size: SMALL_SIZE };
  const heading = /** @type {Op} */ ({
    kind: 'text',
    x: frame.left,
    y: PAGE.margin + SMALL_SIZE * LEADING * BASELINE,
    text: SECTIONS.continued,
    color: GREY,
    ...font,
  });
  const pageNumber = { id: '', kind: 'pageNumber', ...PAGE_NUMBER, rot: 0, align: 'right' };
  return [
    ...borderOps(doc, null, ctx),
    heading,
    ...frame.ops,
    ...drawElement(/** @type {PdfElement} */ (pageNumber), doc, ctx, number),
    ...strips(doc, null, ctx),
  ];
}

/**
 * The pattern frames filled in: frames with the same `flow` (and no own text) in page order
 * take the rounds of the first frame's pieces; the rest goes on drawn pages after the last frame's
 * page, as long as the PDF can have more pages.
 * @returns {{framed: Map<string, Op[]>, extra: Map<number, {ops: Op[], left: number}[]>}} steps
 *   by frame id; drawn pages' steps (and left edge) by the page they follow
 */
function flowChains(doc, ctx) {
  const framed = new Map();
  const extra = new Map();
  /** @type {Map<string, {e: any, page: number}[]>} */
  const chains = new Map();
  doc.pages.forEach((p, page) =>
    p.elements.forEach((e) => {
      if (e.kind !== 'pattern' || e.own !== null) return;
      chains.set(e.flow, [...(chains.get(e.flow) ?? []), { e, page }]);
    }),
  );
  let room = PAGES_MAX - doc.pages.length;
  for (const frames of chains.values()) {
    const last = frames.at(-1);
    let k = 0;
    /** Columns of the box being filled that are still free. */
    let free = [];
    const next = () => {
      if (!free.length) {
        const ops = [];
        let whole;
        let columns;
        if (k < frames.length) {
          const { e } = frames[k++];
          framed.set(e.id, ops);
          whole = { left: e.x, width: e.w, top: e.y, bottom: e.y + e.h };
          columns = e.columns;
        } else {
          if (room <= 0) return null;
          room--;
          extra.set(last.page, [...(extra.get(last.page) ?? []), { ops, left: last.e.x }]);
          whole = {
            left: last.e.x,
            width: last.e.w,
            top: CONTINUED_TOP,
            bottom: CONTINUED_BOTTOM,
          };
          columns = last.e.columns;
        }
        free = columnFrames(whole, columns).map((frame) => ({ ops, frame }));
      }
      return free.shift();
    };
    const flow = createFlow(PDF_STYLES[doc.look], ctx.accent, ctx.measure, next);
    const { parts } = frames[0].e;
    flowParts(
      flow,
      parts ? ctx.content.parts.filter((p) => parts.includes(p.id)) : ctx.content.parts,
    );
    // Frames the rounds didn't reach stay empty.
    for (const { e } of frames.slice(k)) framed.set(e.id, []);
  }
  return { framed, extra };
}

/** An element's steps, turned about its middle; photos clipped to their box. */
function group(e, ops) {
  const clip =
    e.kind === 'photo' || (e.kind !== 'text' && e.size > 1)
      ? { x: e.x, y: e.y, w: e.w, h: e.h, round: e.round }
      : null;
  return { kind: 'group', id: e.id, rot: e.rot, cx: e.x + e.w / 2, cy: e.y + e.h / 2, clip, ops };
}

/**
 * @param {PdfElement} e
 * @param {PdfDoc} doc
 * @param {DrawContext} ctx
 * @param {number} pageNumber
 * @returns {Op[]}
 */
function drawElement(e, doc, ctx, pageNumber) {
  const color = (c) => (c === 'accent' ? ctx.accent : c);
  switch (e.kind) {
    case 'text': {
      const base = roleFont(doc.look, e.role);
      const bold = e.bold ?? base.fontStyle === 'bold';
      const fontStyle = `${bold ? 'bold' : ''}${e.italic ? 'italic' : ''}` || 'normal';
      const family = e.font ? FONT_FAMILIES[e.font] : base.font;
      const font = { font: family, fontStyle, size: e.size ?? base.size };
      const fill = color(e.color) ?? roleColor(doc.look, e.role, ctx.accent);
      if (e.text !== null && !e.text.trim()) return placeholder(e, ctx, 'text');
      return textLines(e, e.text ?? boundText(e.bind, ctx.content), font, fill, e.align, ctx);
    }
    case 'photo':
      return e.asset && ctx.images[e.asset]
        ? [coverImage(e, ctx.images[e.asset])]
        : placeholder(e, ctx, 'photo');
    case 'toy':
    case 'logo': {
      const key = e.kind === 'logo' ? 'logo' : e.asset;
      const size = key && ctx.images[key];
      if (!size) return placeholder(e, ctx, e.kind);
      const fit = fitInto(size, e);
      const [w, h] = [fit.w * (e.size ?? 1), fit.h * (e.size ?? 1)];
      return [{ kind: 'image', key, x: e.x + (e.w - w) / 2, y: e.y + (e.h - h) / 2, w, h }];
    }
    case 'shape': {
      const fill = color(e.fill);
      const stroke = color(e.stroke);
      if (e.shape === 'line')
        return [
          {
            kind: 'line',
            x1: e.x,
            y1: e.y + e.h / 2,
            x2: e.x + e.w,
            y2: e.y + e.h / 2,
            color: stroke ?? ctx.accent,
          },
        ];
      if (e.shape === 'circle')
        return [
          {
            kind: 'circle',
            x: e.x + e.w / 2,
            y: e.y + e.h / 2,
            r: Math.min(e.w, e.h) / 2,
            fill,
            stroke,
          },
        ];
      return [
        { kind: 'rect', x: e.x, y: e.y, w: e.w, h: e.h, fill, ...(stroke ? { stroke } : {}) },
      ];
    }
    case 'pageNumber': {
      const font = roleFont(doc.look, 'small');
      return textLines(e, String(pageNumber), font, GREY, e.align, ctx);
    }
    default:
      return liveBlock(e, doc, ctx);
  }
}

/** The value of a bound text. */
function boundText(bind, content) {
  if (bind === 'title') return content.title;
  if (bind === 'author') return content.author ? `by ${content.author}` : '';
  if (bind === 'shop') return content.shop;
  if (bind === 'terms') return content.footer;
  return '';
}

/** Text wrapped to the box, from its top; lines below the box are left out. */
function textLines(box, value, font, color, align, ctx) {
  const lineH = font.size * LEADING;
  const x = align === 'center' ? box.x + box.w / 2 : align === 'right' ? box.x + box.w : box.x;
  const lines = String(value)
    .split('\n')
    .flatMap((para) => wrapText(para, (t) => ctx.measure(t, font) <= box.w));
  const shown = lines.slice(0, Math.max(1, Math.floor(box.h / lineH + 1e-9)));
  return shown
    .map((text, i) => ({
      kind: 'text',
      x,
      y: box.y + lineH * (i + BASELINE),
      text,
      color,
      align,
      ...font,
    }))
    .filter((op) => op.text);
}

/** A picture covering its box, moved and zoomed by the crop (the group clips it). */
function coverImage(e, size) {
  const scale = Math.max(e.w / size.w, e.h / size.h) * e.crop.zoom;
  const w = size.w * scale;
  const h = size.h * scale;
  const x = e.x - ((w - e.w) / 2) * (1 + e.crop.x);
  const y = e.y - ((h - e.h) / 2) * (1 + e.crop.y);
  return { kind: 'image', key: e.asset, x, y, w, h };
}

/** On screen, an empty place: a grey box with a word; in the PDF, nothing. */
function placeholder(e, ctx, which) {
  if (!ctx.placeholders) return [];
  const font = { font: 'helvetica', fontStyle: 'normal', size: SMALL_SIZE + 2 };
  const label = ctx.placeholders[which];
  const lineH = font.size * LEADING;
  return [
    { kind: 'rect', x: e.x, y: e.y, w: e.w, h: e.h, fill: PLACEHOLDER_FILL },
    ...textLines(
      { ...e, y: e.y + e.h / 2 - lineH / 2, h: lineH },
      label,
      font,
      GREY,
      'center',
      ctx,
    ),
  ];
}

/** Pattern, materials, abbreviations or putting it together, flowing down its box. */
function liveBlock(e, doc, ctx) {
  /** @type {Op[]} */
  const ops = [];
  const free = columnFrames({ left: e.x, width: e.w, top: e.y, bottom: e.y + e.h }, e.columns);
  const nextColumn = () => (free.length ? { ops, frame: free.shift() } : null);
  const flow = createFlow(PDF_STYLES[doc.look], ctx.accent, ctx.measure, nextColumn);
  const { content } = ctx;
  if (e.own !== null && !e.own.trim()) return placeholder(e, ctx, 'text');
  if (e.own !== null) for (const para of e.own.split('\n')) flow.paragraph(para);
  else if (e.kind === 'materials') flowMaterials(flow, content);
  else if (e.kind === 'abbreviations') flowAbbreviations(flow, content);
  else flowAssembly(flow, content);
  if (flow.full && ctx.placeholders) {
    const font = { font: 'helvetica', fontStyle: /** @type {const} */ ('bold'), size: SMALL_SIZE };
    const y = e.y + e.h + SMALL_SIZE * LEADING;
    ops.push({
      kind: 'text',
      x: e.x + e.w,
      y,
      text: ctx.placeholders.more,
      color: ctx.accent,
      align: 'right',
      ...font,
    });
  }
  return ops;
}
