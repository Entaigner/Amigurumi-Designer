/**
 * What goes into the PDF pattern: title, maker, materials, abbreviations, every part with its
 * rounds, and putting it together. Pure; the layout is done by core/pdf-layout.
 * @module core/pdf-content
 */
import { abbreviations } from './stitches.js';

/**
 * @typedef {{letter: string, name: string, color: string}} PdfYarn
 * @typedef {{label: string|null, text: string}} PdfLine round (with label) or note
 * @typedef {{id: string, name: string, color: string, lines: PdfLine[], warnings: string[]}} PdfPart
 * @typedef {object} PdfContent
 * @property {string} title
 * @property {string} author
 * @property {string} shop
 * @property {string} footer
 * @property {PdfYarn[]} yarns letter '' when there is only one yarn (as in the rounds)
 * @property {string[]} tools
 * @property {string[]} abbreviations
 * @property {PdfPart[]} parts
 * @property {string[]} assembly
 */

/** Besides yarn (wording provisional). */
const TOOLS = ['Crochet hook to suit your yarn', 'Stuffing', 'Yarn needle', 'Stitch marker'];
/** Characters the standard PDF fonts have besides Latin-1. */
const EXTRA_CHARS = '–—‘’“”•…€';
/** Invisible joiners and variation selectors that belong to emoji. */
const EMOJI_MARKS = /‍|︎|️/gu;

/**
 * Text the standard PDF fonts can show: Latin-1 letters and common punctuation; anything else
 * becomes "?".
 * @param {string} text
 * @returns {string}
 */
export function pdfSafe(text) {
  return [...String(text).replace(EMOJI_MARKS, '')]
    .map((ch) => {
      const code = ch.codePointAt(0);
      const latin1 = (code >= 0x20 && code < 0x7f) || (code >= 0xa0 && code <= 0xff);
      return latin1 || EXTRA_CHARS.includes(ch) ? ch : '?';
    })
    .join('');
}

/**
 * @param {import('./pattern.js').Result} result
 * @param {import('./project.js').Project} project the design `result` was made from
 * @param {{author: string, shop: string, year: number}} info
 * @returns {PdfContent}
 */
export function pdfContent(result, project, { author, shop, year }) {
  const colorOf = new Map(project.yarns.map((y) => [y.id, y.color]));
  const main = project.yarns[0];
  const yarns = result.yarns.length
    ? result.yarns.map((y) => ({
        letter: result.yarns.length > 1 ? y.letter : '',
        name: pdfSafe(y.name),
        color: colorOf.get(y.id),
      }))
    : [{ letter: '', name: pdfSafe(main.name), color: main.color }];
  const partColor = (part) => {
    const shape = project.shapes.find((s) => s.id === part.balls[0].id);
    return colorOf.get(shape?.yarn) || main.color;
  };
  const maker = pdfSafe(author.trim());
  return {
    title: pdfSafe(project.meta.title),
    author: maker,
    shop: pdfSafe(shop.trim()),
    footer: maker ? `© ${year} ${maker} · for personal use` : 'For personal use',
    yarns,
    tools: TOOLS,
    abbreviations: abbreviations(result.usedTypes).map(pdfSafe),
    parts: result.parts.map((part) => ({
      id: part.id,
      name: pdfSafe(part.name),
      color: partColor(part),
      lines: part.lines.map((l) => ({
        label: l.kind === 'round' ? l.label : null,
        text: pdfSafe(l.text),
      })),
      warnings: part.warnings.map(pdfSafe),
    })),
    assembly: result.parts
      .filter((p) => p.attachment)
      .map((p) => pdfSafe(`${p.name}: ${p.attachment.text}`)),
  };
}
