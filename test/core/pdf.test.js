import test from 'node:test';
import assert from 'node:assert/strict';
import { starterProject } from '../../src/core/starters.js';
import { createProject, toPatternInput } from '../../src/core/project.js';
import { generate } from '../../src/core/pattern.js';
import { addYarn, fillShape } from '../../src/core/project-ops.js';
import { pdfContent, pdfSafe } from '../../src/core/pdf-content.js';
import {
  DEFAULT_PDF_SETTINGS,
  LOGO_MAX_CHARS,
  PDF_STYLE_KEYS,
  parsePdfSettings,
} from '../../src/core/pdf-settings.js';
import {
  PAGE,
  PDF_STYLES,
  createFlow,
  flowAbbreviations,
  flowAssembly,
  flowMaterials,
  flowParts,
  wrapText,
} from '../../src/core/pdf-layout.js';

const INFO = { author: 'Mia', shop: 'mia-makes.example', year: 2026 };
/** Monospace stand-in for real font widths: 0.2 mm per letter per point. */
const measure = (text, font) => text.length * font.size * 0.2;

/** The teddy without its eyes: one yarn, plain stitches (the tests' simplest design). */
const plain = (p) => ({ ...p, edits: [], colorEdits: [], yarns: p.yarns.slice(0, 1) });

function teddy(change = (p) => p) {
  let n = 0;
  const p = change(plain(starterProject('teddy', { newId: () => `id${n++}`, now: 'x' })));
  const { balls, options, edits, colors } = toPatternInput(p);
  return { project: p, result: generate(balls, options, edits, colors) };
}

test('pdfSafe keeps Western letters and pattern punctuation, replaces the rest', () => {
  assert.equal(
    pdfSafe('Rnd 4–5: (sc, inc) x6 · Zoë’s “bear” ©'),
    'Rnd 4–5: (sc, inc) x6 · Zoë’s “bear” ©',
  );
  assert.equal(pdfSafe('Bär 🧸 熊'), 'Bär ? ?');
  assert.equal(pdfSafe('❤️'), '?');
});

test('pdfContent: one yarn, parts with their rounds, putting it together, footer', () => {
  const { project, result } = teddy();
  const c = pdfContent(result, project, INFO);
  assert.equal(c.title, 'Teddy bear');
  assert.deepEqual(c.yarns, [{ letter: '', name: 'Baby pink', color: project.yarns[0].color }]);
  assert.ok(c.tools.length > 0);
  assert.ok(c.abbreviations.some((a) => a.startsWith('sc')));
  assert.deepEqual(
    c.parts.map((p) => p.name),
    result.parts.map((p) => p.name),
  );
  const body = c.parts[0];
  assert.deepEqual(body.lines.slice(0, 2), [
    { label: null, text: 'Start at the bottom of Body.' },
    { label: 'Rnd 1', text: '6 sc in magic ring (6)' },
  ]);
  assert.ok(body.lines.some((l) => l.label === null && l.text.startsWith('Fasten off')));
  assert.ok(c.assembly.length > 0 && c.assembly.every((a) => a.includes(': Sew to')));
  assert.equal(c.footer, '© 2026 Mia · for personal use');
  assert.equal(pdfContent(result, project, { ...INFO, author: '  ' }).footer, 'For personal use');
});

test('pdfContent: several yarns get letters and parts their yarn colour', () => {
  const { project, result } = teddy((p) => {
    const q = addYarn(p, { id: 'cream', name: 'Cream', color: '#f3e9d2' });
    return fillShape(q, q.shapes.find((s) => s.name === 'Left arm').id, { yarn: 'cream' });
  });
  const c = pdfContent(result, project, INFO);
  assert.deepEqual(
    c.yarns.map((y) => [y.letter, y.name, y.color]),
    [
      ['A', 'Baby pink', project.yarns[0].color],
      ['B', 'Cream', '#f3e9d2'],
    ],
  );
  assert.equal(c.parts.find((p) => p.name === 'Left arm').color, '#f3e9d2');
});

test('parsePdfSettings accepts good values and replaces bad ones', () => {
  assert.deepEqual(parsePdfSettings(null), DEFAULT_PDF_SETTINGS);
  assert.deepEqual(parsePdfSettings('nonsense'), DEFAULT_PDF_SETTINGS);
  const logo = 'data:image/png;base64,iVBORw0KGgo=';
  assert.deepEqual(
    parsePdfSettings({ style: 'playful', author: ' Mia ', shop: 'shop', accent: '#AABBCC', logo }),
    { style: 'playful', author: 'Mia', shop: 'shop', accent: '#aabbcc', logo },
  );
  const bad = parsePdfSettings({
    style: 'fancy',
    author: 42,
    shop: 'x'.repeat(500),
    accent: 'red',
    logo: 'data:text/html;base64,PGI+',
  });
  assert.equal(bad.style, DEFAULT_PDF_SETTINGS.style);
  assert.equal(bad.author, '');
  assert.equal(bad.shop.length, 100);
  assert.equal(bad.accent, DEFAULT_PDF_SETTINGS.accent);
  assert.equal(bad.logo, null);
  const huge = 'data:image/png;base64,' + 'A'.repeat(LOGO_MAX_CHARS);
  assert.equal(parsePdfSettings({ logo: huge }).logo, null);
});

test('wrapText breaks by words, splits words longer than a line, never returns nothing', () => {
  const fits = (t) => t.length <= 10;
  assert.deepEqual(wrapText('sc in each st around', fits), ['sc in each', 'st around']);
  assert.deepEqual(wrapText('abcdefghijklmnop', fits), ['abcdefghij', 'klmnop']);
  assert.deepEqual(wrapText('', fits), ['']);
});

const texts = (page) => page.filter((op) => op.kind === 'text').map((op) => op.text);

/** The whole pattern flowed over as many pages as it needs. */
function flowAll(content, style) {
  const pages = [];
  const frame = {
    left: PAGE.margin,
    width: PAGE.w - 2 * PAGE.margin,
    top: PAGE.margin,
    bottom: 250,
  };
  const flow = createFlow(PDF_STYLES[style], '#cc3366', measure, () => {
    const ops = [];
    pages.push(ops);
    return { ops, frame };
  });
  flowMaterials(flow, content);
  flowAbbreviations(flow, content);
  flowParts(flow, content.parts);
  flowAssembly(flow, content);
  return { pages, flow };
}

test('flow: every section, part and round, inside the frame, no heading alone at the bottom', () => {
  const { project, result } = teddy();
  const content = pdfContent(result, project, INFO);
  for (const style of PDF_STYLE_KEYS) {
    const { pages, flow } = flowAll(content, style);
    assert.ok(pages.length >= 2 && !flow.full, style);
    const all = pages.flatMap(texts);
    for (const name of [
      'Materials',
      'Abbreviations (US)',
      'Putting it together',
      ...content.parts.map((p) => p.name),
    ])
      assert.ok(all.includes(name), `${style}: ${name}`);
    assert.ok(all.includes('Rnd 1: '));
    for (const op of pages.flat()) {
      if (op.kind !== 'text') continue;
      const w = measure(op.text, op);
      assert.ok(op.x >= PAGE.margin - 1e-6 && op.x + w <= PAGE.w - PAGE.margin + 1e-6, op.text);
      assert.ok(op.y > PAGE.margin && op.y < 250, `${style}: ${op.text}`);
    }
    for (const page of pages) {
      const last = texts(page).length && page.filter((op) => op.kind === 'text').at(-1);
      assert.notEqual(last.size, PDF_STYLES[style].headingSize, `${style}: heading at the bottom`);
    }
  }
});

test('flow: when there is no next frame the rest is left out and full is true', () => {
  const { project, result } = teddy();
  const content = pdfContent(result, project, INFO);
  let given = false;
  const ops = [];
  const frame = { left: 18, width: 174, top: 18, bottom: 60 };
  const flow = createFlow(PDF_STYLES.simple, '#000000', measure, () =>
    given ? null : ((given = true), { ops, frame }),
  );
  flowParts(flow, content.parts);
  assert.ok(flow.full);
  assert.ok(ops.every((op) => op.y === undefined || op.y <= 60));
});

test('the flow works for an empty design', () => {
  const project = createProject({ shapes: [], now: 'x' });
  const { balls, options, edits, colors } = toPatternInput(project);
  const content = pdfContent(generate(balls, options, edits, colors), project, INFO);
  assert.ok(flowAll(content, 'classic').pages.length >= 1);
});
