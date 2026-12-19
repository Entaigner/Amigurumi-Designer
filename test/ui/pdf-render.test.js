import test from 'node:test';
import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { starterProject } from '../../src/core/starters.js';
import { toPatternInput } from '../../src/core/project.js';
import { generate } from '../../src/core/pattern.js';
import { pdfContent } from '../../src/core/pdf-content.js';
import { PDF_STYLE_KEYS } from '../../src/core/pdf-settings.js';
import { createDoc } from '../../src/core/pdf-doc.js';
import { fillToys } from '../../src/core/pdf-doc-ops.js';
import { drawDoc } from '../../src/core/pdf-draw.js';
import { loadPdfMaker, measurer, renderPdf } from '../../src/ui/pdf-render.js';

/** A 1×1 PNG. */
const DOT_PNG =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

test('renderPdf makes a PDF with one page per page of the document, in every look', async () => {
  const JsPDF = await loadPdfMaker();
  const measure = measurer(JsPDF);
  assert.ok(
    measure('sc in each st around', { font: 'helvetica', fontStyle: 'normal', size: 11 }) > 20,
  );
  let n = 0;
  const project = starterProject('teddy', { newId: () => `id${n++}`, now: 'x' });
  const { balls, options, edits, colors } = toPatternInput(project);
  const content = pdfContent(generate(balls, options, edits, colors), project, {
    author: 'Mia',
    shop: '',
    year: 2026,
  });
  for (const style of PDF_STYLE_KEYS) {
    let k = 0;
    const doc = fillToys(createDoc(style, { newId: () => `e${k++}` }), 'toy');
    const images = { toy: { w: 1, h: 1 }, logo: { w: 1, h: 1 } };
    const ctx = { content, accent: '#cc3366', measure, images, placeholders: null };
    const layout = { pages: drawDoc(doc, ctx) };
    const blob = renderPdf(JsPDF, layout, { toy: DOT_PNG, logo: DOT_PNG });
    const text = Buffer.from(await blob.arrayBuffer()).toString('latin1');
    assert.ok(text.startsWith('%PDF-'), style);
    assert.equal(text.match(/\/Type \/Page\b/g).length, layout.pages.length, style);
    if (process.env.PDF_OUT) await writeFile(`${process.env.PDF_OUT}/${style}.pdf`, text, 'latin1');
  }
});

test('renderPdf draws turned groups about their middle and clips photos to their box', async () => {
  const JsPDF = await loadPdfMaker();
  const image = { kind: 'image', key: 'a', x: 0, y: 0, w: 210, h: 297 };
  const group = { kind: 'group', id: 'g', rot: 90, cx: 105, cy: 148.5, ops: [image] };
  const layout = {
    pages: [
      [
        { ...group, clip: { x: 10, y: 10, w: 50, h: 50, round: true } },
        { ...group, rot: 0, clip: { x: 10, y: 10, w: 50, h: 50, round: false } },
        { kind: 'rect', x: 0, y: 0, w: 10, h: 10, fill: null },
      ],
    ],
  };
  const blob = renderPdf(JsPDF, layout, { a: DOT_PNG });
  const text = Buffer.from(await blob.arrayBuffer()).toString('latin1');
  const cm = text
    .match(/^(\S+) (\S+) (\S+) (\S+) (\S+) (\S+) cm$/m)
    .slice(1)
    .map(Number);
  // A quarter turn clockwise on the page is a quarter turn back in PDF space (y up): the middle
  // of the page (297.64, 420.94 pt) stays where it is.
  const [a, b, c, d, e, f] = cm;
  const [x, y] = [297.64, 420.94];
  assert.ok(Math.abs(a) < 1e-6 && b === -1 && c === 1 && Math.abs(d) < 1e-6, String(cm));
  assert.ok(Math.abs(a * x + c * y + e - x) < 0.05 && Math.abs(b * x + d * y + f - y) < 0.05);
  // One matrix per picture placement, one for the turn: no turn, no matrix.
  assert.equal(text.match(/\scm\n/g).length, 3);
  assert.equal(text.match(/^W\nn$/gm).length, 2, 'two clips');
  assert.equal(text.match(/^q$/gm).length, text.match(/^Q$/gm).length);
});
