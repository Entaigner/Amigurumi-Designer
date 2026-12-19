/**
 * The building blocks of PDF pages (core/pdf-draw): A4 drawing steps (text, boxes, lines, dots,
 * pictures, turned groups) in millimetres, top-left origin; the looks' letters; text wrapping and the
 * flow of the pattern sections down a frame. Pure: text widths come from `measure`, so the same
 * steps drive the PDF (ui/pdf-render) and the pages on screen.
 * @module core/pdf-layout
 */

/**
 * @typedef {'normal'|'bold'|'italic'|'bolditalic'} FontStyle
 * @typedef {{font: string, fontStyle: FontStyle, size: number}} Font size in points
 * @typedef {{kind: 'text', x: number, y: number, text: string, color: string,
 *   align?: 'left'|'center'|'right'} & Font} TextOp y = baseline
 * @typedef {{kind: 'rect', x: number, y: number, w: number, h: number, fill: string|null,
 *   stroke?: string, radius?: number}} RectOp
 * @typedef {{kind: 'line', x1: number, y1: number, x2: number, y2: number, color: string}} LineOp
 * @typedef {{kind: 'circle', x: number, y: number, r: number, fill: string|null, stroke: string|null}} CircleOp
 * @typedef {{kind: 'image', key: string, x: number, y: number, w: number, h: number}} ImageOp
 *   `key`: 'logo' or the id of a picture of the design (core/pdf-doc)
 * @typedef {{kind: 'group', id: string, rot: number, cx: number, cy: number,
 *   clip: {x: number, y: number, w: number, h: number, round: boolean}|null, ops: Op[]}} GroupOp
 *   its ops turned by `rot` degrees about (cx, cy), clipped to `clip` (an ellipse when round)
 * @typedef {TextOp|RectOp|LineOp|CircleOp|ImageOp|GroupOp} Op
 * @typedef {(text: string, font: Font) => number} Measure width in mm
 * @typedef {{w: number, h: number}} ImageSize pixels; only the ratio is used
 * @typedef {{left: number, width: number, top: number, bottom: number}} Frame a box text flows
 *   down, in mm
 */

export const PAGE = Object.freeze({ w: 210, h: 297, margin: 18 });

/** The looks' letters; `core/pdf-designs` has what they arrange. */
export const PDF_STYLES = Object.freeze({
  classic: {
    font: 'times',
    titleSize: 30,
    headingSize: 15,
    bodySize: 11,
    rule: true,
    accentTitle: true,
  },
  playful: {
    font: 'helvetica',
    titleSize: 34,
    headingSize: 15,
    bodySize: 11,
    band: true,
    accentHeading: true,
  },
  simple: { font: 'helvetica', titleSize: 26, headingSize: 13, bodySize: 10.5 },
  storybook: { font: 'times', titleSize: 34, headingSize: 16, bodySize: 11.5, accentTitle: true },
  poster: { font: 'helvetica', titleSize: 40, headingSize: 16, bodySize: 11, band: true },
  toyFirst: { font: 'helvetica', titleSize: 30, headingSize: 14, bodySize: 11, rule: true },
  notebook: { font: 'courier', titleSize: 26, headingSize: 13, bodySize: 9.5, rule: true },
  compact: { font: 'helvetica', titleSize: 24, headingSize: 11, bodySize: 9 },
});

/** Section titles in the pattern (common pattern wording). */
export const SECTIONS = Object.freeze({
  materials: 'Materials',
  abbreviations: 'Abbreviations (US)',
  assembly: 'Putting it together',
  note: 'Note: ',
  continued: 'Pattern (continued)',
});
export const INK = '#222222';
export const GREY = '#777777';
const WHITE = '#ffffff';
/** Line height per point of font size, in mm. */
export const LEADING = 0.5;
/** Baseline below the top of a line, as part of the line height. */
export const BASELINE = 0.72;
const FOOTER_SIZE = 8;
const FOOTER_Y = PAGE.h - 10;
const HEADER_Y = 12;
const DOT_R = 2;
const GAP = 3;

/**
 * Break text into lines that fit: greedy by words; a word longer than a line is split by letters.
 * @param {string} text
 * @param {(line: string) => boolean} fits
 * @returns {string[]} at least one line
 */
export function wrapText(text, fits) {
  const lines = [];
  let line = '';
  for (const word of String(text).split(/\s+/).filter(Boolean)) {
    const joined = line ? `${line} ${word}` : word;
    if (fits(joined)) {
      line = joined;
      continue;
    }
    if (line) lines.push(line);
    line = '';
    for (const ch of word) {
      if (line && !fits(line + ch)) {
        lines.push(line);
        line = '';
      }
      line += ch;
    }
  }
  lines.push(line);
  return lines;
}

/** Fit `size` into `box` keeping its ratio. */
export function fitInto(size, box) {
  const scale = Math.min(box.w / size.w, box.h / size.h);
  return { w: size.w * scale, h: size.h * scale };
}

/** The first line of `text` that fits (for one-line places like the shop). */
const clip = (text, font, width, measure) => wrapText(text, (t) => measure(t, font) <= width)[0];

/** Room between the columns of a box (mm). */
const COLUMN_GAP = 6;

/**
 * A frame split into columns side by side, filled from the left.
 * @param {Frame} frame
 * @param {number} [n] how many columns
 * @returns {Frame[]}
 */
export function columnFrames(frame, n = 1) {
  const width = (frame.width - COLUMN_GAP * (n - 1)) / n;
  return Array.from({ length: n }, (_, i) => ({
    ...frame,
    left: frame.left + i * (width + COLUMN_GAP),
    width,
  }));
}

/**
 * Text flowing down frames: headings, paragraphs, rounds, yarns. `next()` gives each frame in
 * turn (the first at once): the list its steps go into and its box. When it gives null, the rest
 * is left out and `full` is true.
 * @param {{font: string, headingSize: number, bodySize: number, band?: boolean, rule?: boolean}} style
 * @param {string} accent
 * @param {Measure} measure
 * @param {() => {ops: Op[], frame: Frame}|null} next
 */
export function createFlow(style, accent, measure, next) {
  let [left, width, top, bottom] = [0, 0, 0, 0];
  const body = (fontStyle = 'normal') => ({ font: style.font, fontStyle, size: style.bodySize });
  const bodyH = style.bodySize * LEADING;
  /** @type {Op[]} */
  let ops = [];
  let y = 0;
  let full = false;
  const newFrame = () => {
    const more = full ? null : next();
    full = !more;
    // Nowhere left to go: what follows is drawn nowhere.
    ops = more ? more.ops : [];
    if (more) ({ left, width, top, bottom } = more.frame);
    y = top;
  };
  newFrame();
  const ensure = (height) => {
    if (y + height > bottom && y > top) newFrame();
  };
  const text = (x, value, font, color = INK) =>
    ops.push({ kind: 'text', x, y: y + bodyH * BASELINE, text: value, color, ...font });

  return {
    space() {
      y += GAP;
    },
    /** A section or part title; moves to the next page if two lines can't follow it. */
    heading(value, dot = null) {
      const font = {
        font: style.font,
        fontStyle: /** @type {const} */ ('bold'),
        size: style.headingSize,
      };
      const h = style.headingSize * LEADING + 2;
      ensure(h + 2 * bodyH);
      if (y > top) y += GAP;
      const x = dot ? left + 2 * DOT_R + 2 : left;
      const color = style.band ? WHITE : accent;
      if (style.band) {
        ops.push({ kind: 'rect', x: left, y, w: width, h, fill: accent, radius: h / 2 });
      }
      const inset = style.band ? 3 : 0;
      if (dot) {
        ops.push({
          kind: 'circle',
          x: left + inset + DOT_R,
          y: y + h / 2,
          r: DOT_R,
          fill: dot,
          stroke: style.band ? WHITE : GREY,
        });
      }
      const shown = clip(value, font, width - (x - left) - 2 * inset, measure);
      ops.push({ kind: 'text', x: x + inset, y: y + h * 0.7, text: shown, color, ...font });
      y += h;
      if (style.rule)
        ops.push({ kind: 'line', x1: left, y1: y, x2: left + width, y2: y, color: accent });
      y += 1.5;
    },
    /** Wrapped text; `hang` = text whose width later lines are indented by. */
    paragraph(value, { fontStyle = 'normal', hang = '' } = {}) {
      const font = body(fontStyle);
      const indent = hang ? measure(hang, font) : 0;
      wrapText(value, (t) => measure(t, font) <= width - indent).forEach((line, i) => {
        ensure(bodyH);
        text(left + (i ? indent : 0), line, font);
        y += bodyH;
      });
    },
    /** "Rnd 3:" in bold, the text after it with a hanging indent. */
    round(label, value) {
      const bold = body('bold');
      const font = body();
      const head = `${label}: `;
      const indent = Math.min(measure(head, bold), width / 3);
      wrapText(value, (t) => measure(t, font) <= width - indent).forEach((line, i) => {
        ensure(bodyH);
        if (i === 0) text(left, head, bold);
        text(left + indent, line, font);
        y += bodyH;
      });
    },
    /** A coloured dot, then the text (yarns). */
    dotted(color, value) {
      ensure(bodyH);
      ops.push({
        kind: 'circle',
        x: left + DOT_R,
        y: y + bodyH / 2,
        r: DOT_R,
        fill: color,
        stroke: GREY,
      });
      text(left + 2 * DOT_R + 3, clip(value, body(), width - 2 * DOT_R - 3, measure), body());
      y += bodyH;
    },
    /** Whether something was left out because the frame was full. */
    get full() {
      return full;
    },
  };
}

/** @typedef {ReturnType<typeof createFlow>} Flow */

/**
 * A live block as plain lines, for the maker to take over as their own text ("Make it my own
 * text"): the same words the block shows.
 * @param {'pattern'|'materials'|'abbreviations'|'assembly'} kind
 * @param {import('./pdf-content.js').PdfContent} content
 * @param {string[]|null} parts the pieces of a pattern block (null: all)
 * @returns {string}
 */
export function liveText(kind, content, parts) {
  switch (kind) {
    case 'materials':
      return [
        SECTIONS.materials,
        ...content.yarns.map((y) => (y.letter ? `${y.letter}  ${y.name}` : y.name)),
        ...content.tools.map((t) => `•  ${t}`),
      ].join('\n');
    case 'abbreviations':
      return [SECTIONS.abbreviations, ...content.abbreviations].join('\n');
    case 'assembly':
      return content.assembly.length
        ? [SECTIONS.assembly, ...content.assembly.map((a) => `•  ${a}`)].join('\n')
        : '';
    default:
      return content.parts
        .filter((p) => !parts || parts.includes(p.id))
        .map((p) =>
          [
            p.name,
            ...p.warnings.map((w) => SECTIONS.note + w),
            ...p.lines.map((l) => (l.label ? `${l.label}: ${l.text}` : l.text)),
          ].join('\n'),
        )
        .join('\n\n');
  }
}

/**
 * The materials section: yarns with their colour, then tools.
 * @param {Flow} flow
 * @param {import('./pdf-content.js').PdfContent} content
 */
export function flowMaterials(flow, content) {
  flow.heading(SECTIONS.materials);
  for (const y of content.yarns) {
    flow.dotted(y.color, y.letter ? `${y.letter}  ${y.name}` : y.name);
  }
  for (const tool of content.tools) flow.paragraph(`•  ${tool}`);
}

/**
 * @param {Flow} flow
 * @param {import('./pdf-content.js').PdfContent} content
 */
export function flowAbbreviations(flow, content) {
  flow.heading(SECTIONS.abbreviations);
  for (const a of content.abbreviations) flow.paragraph(a);
}

/**
 * Each part: its name with its yarn colour, warnings, rounds and notes.
 * @param {Flow} flow
 * @param {import('./pdf-content.js').PdfPart[]} parts
 */
export function flowParts(flow, parts) {
  parts.forEach((part, i) => {
    if (i) flow.space();
    flow.heading(part.name, part.color);
    for (const w of part.warnings) flow.paragraph(SECTIONS.note + w, { fontStyle: 'italic' });
    for (const line of part.lines) {
      if (line.label) flow.round(line.label, line.text);
      else flow.paragraph(line.text, { fontStyle: 'italic' });
    }
  });
}

/**
 * Putting it together; nothing when there is nothing to sew.
 * @param {Flow} flow
 * @param {import('./pdf-content.js').PdfContent} content
 */
export function flowAssembly(flow, content) {
  if (!content.assembly.length) return;
  flow.heading(SECTIONS.assembly);
  for (const a of content.assembly) flow.paragraph(`•  ${a}`, { hang: '•  ' });
}

/**
 * A header or footer line, cut to three quarters of the page width (the page number has the rest).
 * @param {string} line
 * @param {string} font family
 * @param {Measure} measure
 * @param {number} y
 * @param {'left'|'center'|'right'} [align]
 * @returns {TextOp}
 */
function stripOp(line, font, measure, y, align = 'left') {
  const f = { font, fontStyle: /** @type {const} */ ('normal'), size: FOOTER_SIZE };
  const text = clip(line, f, (PAGE.w - 2 * PAGE.margin) * 0.75, measure);
  const x = align === 'left' ? PAGE.margin : align === 'center' ? PAGE.w / 2 : PAGE.w - PAGE.margin;
  return { kind: 'text', x, y, text, color: GREY, ...(align === 'left' ? {} : { align }), ...f };
}

/**
 * The footer line.
 * @param {string} footer
 * @param {string} font family
 * @param {Measure} measure
 * @param {'left'|'center'|'right'} [align]
 * @returns {TextOp}
 */
export const footerOp = (footer, font, measure, align) =>
  stripOp(footer, font, measure, FOOTER_Y, align);

/**
 * The header line.
 * @param {string} header
 * @param {string} font family
 * @param {Measure} measure
 * @param {'left'|'center'|'right'} [align]
 * @returns {TextOp}
 */
export const headerOp = (header, font, measure, align) =>
  stripOp(header, font, measure, HEADER_Y, align);
