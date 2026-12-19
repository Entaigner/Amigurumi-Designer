import test from 'node:test';
import assert from 'node:assert/strict';
import { starterProject } from '../../src/core/starters.js';
import { toPatternInput } from '../../src/core/project.js';
import { generate } from '../../src/core/pattern.js';
import { pdfContent } from '../../src/core/pdf-content.js';
import { createDoc, PAGES_MAX } from '../../src/core/pdf-doc.js';
import { drawDoc, drawPageOps, layoutDoc, roleColor, roleFont } from '../../src/core/pdf-draw.js';
import { PAGE, PDF_STYLES, liveText } from '../../src/core/pdf-layout.js';
import { PDF_STYLE_KEYS } from '../../src/core/pdf-settings.js';

/** Monospace stand-in for real font widths: 0.2 mm per letter per point. */
const measure = (text, font) => text.length * font.size * 0.2;
const ACCENT = '#cc3366';
const PLACES = {
  photo: 'Tap to add a photo',
  toy: 'Your toy',
  logo: 'Your logo',
  text: 'Type',
  more: 'More below',
};

/** The teddy without its eyes: one yarn, plain stitches (the tests' simplest design). */
const plain = (p) => ({ ...p, edits: [], colorEdits: [], yarns: p.yarns.slice(0, 1) });

function content() {
  let n = 0;
  const p = plain(starterProject('teddy', { newId: () => `id${n++}`, now: 'x' }));
  const { balls, options, edits, colors } = toPatternInput(p);
  const result = generate(balls, options, edits, colors);
  return pdfContent(result, p, { author: 'Mia', shop: 'mia-makes.example', year: 2026 });
}
const ids = () => {
  let n = 0;
  return () => `e${n++}`;
};
const ctx = (over = {}) => ({
  content: content(),
  accent: ACCENT,
  measure,
  images: {},
  placeholders: PLACES,
  ...over,
});
/** A one-page document with these elements. */
const page = (elements, extra = {}) => ({
  look: 'classic',
  pages: [{ id: 'p', layout: 'blank', elements, ...extra }],
});
const box = { x: 20, y: 30, w: 100, h: 40, rot: 0 };
const texts = (ops) => ops.filter((o) => o.kind === 'text').map((o) => o.text);
const only = (doc, c = ctx()) => drawDoc(doc, c)[0][0];

test('roleFont and roleColor follow the look', () => {
  for (const look of PDF_STYLE_KEYS) {
    const s = PDF_STYLES[look];
    assert.deepEqual(roleFont(look, 'title'), {
      font: s.font,
      fontStyle: 'bold',
      size: s.titleSize,
    });
    assert.equal(roleFont(look, 'body').fontStyle, 'normal');
    assert.equal(roleFont(look, 'small').size, 9);
  }
  assert.equal(roleColor('classic', 'title', ACCENT), ACCENT);
  assert.equal(roleColor('playful', 'heading', ACCENT), ACCENT);
  assert.notEqual(roleColor('simple', 'title', ACCENT), ACCENT);
  assert.notEqual(roleColor('classic', 'small', ACCENT), ACCENT);
});

test('a new document draws every page: live values, groups per element, footers', () => {
  for (const look of PDF_STYLE_KEYS) {
    const doc = createDoc(look, { newId: ids() });
    const laid = layoutDoc(doc, ctx());
    const pages = laid.filter((p) => !p.extra).map((p) => p.ops);
    assert.equal(pages.length, 3);
    if (look === 'compact') assert.equal(laid.length, 3, 'two columns: the teddy fits its page');
    else assert.ok(laid.length > 3, `${look}: the teddy's rounds go on after the pattern page`);
    pages.forEach((ops, i) => {
      const groups = ops.filter((o) => o.kind === 'group');
      assert.deepEqual(
        groups.map((g) => g.id),
        doc.pages[i].elements.map((e) => e.id),
        `${look}: one group per element, in order`,
      );
      assert.equal(ops.at(-1).text, '© 2026 Mia · for personal use');
    });
    const cover = pages[0].flatMap((g) => g.ops ?? []);
    assert.ok(texts(cover).includes('Teddy bear'), look);
    assert.ok(texts(cover).includes('by Mia') && texts(cover).includes('mia-makes.example'));
    const materials = texts(pages[1].flatMap((g) => g.ops ?? []));
    assert.ok(materials.includes('Materials') && materials.includes('2'), `${look}: page number`);
    const pattern = texts(pages[2].flatMap((g) => g.ops ?? []));
    assert.ok(pattern.includes('Body + Head') && pattern.includes('Rnd 1: '), look);
  }
});

/** A pattern frame for the whole pattern. */
const frame = (id, over = {}) => ({
  id,
  kind: 'pattern',
  ...box,
  parts: null,
  flow: 'pattern',
  own: null,
  ...over,
});
const allTexts = (ops) => texts(ops.flatMap((o) => o.ops ?? [o]));

test('pattern frames of one flow share the rounds in page order; the rest goes on drawn pages', () => {
  const c = ctx();
  const doc = {
    look: 'simple',
    pages: [
      { id: 'p0', layout: 'blank', elements: [frame('a', { h: 30 })] },
      { id: 'p1', layout: 'blank', elements: [frame('b', { h: 40 })] },
      {
        id: 'p2',
        layout: 'blank',
        elements: [frame('other', { flow: 'x', h: 250, parts: [c.content.parts.at(-1).id] })],
      },
    ],
  };
  const laid = layoutDoc(doc, c);
  assert.deepEqual(
    laid.slice(0, 2).map((p) => [p.page, p.extra]),
    [
      [0, 0],
      [1, 0],
    ],
  );
  const extra = laid.filter((p) => p.extra);
  assert.ok(extra.length >= 1 && extra.every((p) => p.page === 1), 'after the last frame');
  assert.equal(laid.at(-1).page, 2, 'the document goes on after the drawn pages');
  const a = allTexts(laid[0].ops);
  const b = allTexts(laid[1].ops);
  assert.ok(a.includes('Body + Head') && !b.includes('Body + Head'), 'no repeats');
  assert.ok(
    b.some((t) => t.startsWith('Rnd')),
    'the second frame goes on',
  );
  const first = extra[0].ops;
  assert.equal(first[0].text, 'Pattern (continued)');
  assert.ok(texts(first).includes(String(3)), 'drawn pages are counted');
  assert.equal(first.at(-1).text, '© 2026 Mia · for personal use');
  // Above the page number and footer: the rounds, in the last frame's column.
  for (const op of extra.flatMap((p) => p.ops))
    if (op.kind === 'text' && op.y < PAGE.h - 20)
      assert.ok(
        op.x >= box.x - 1e-6 && op.x + measure(op.text, op) <= box.x + box.w + 1e-6,
        op.text,
      );
  const head = c.content.parts.at(-1).name;
  assert.ok(allTexts(laid.at(-1).ops).includes(head), 'another flow starts again');
  assert.deepEqual(drawDoc(doc, c).length, laid.length);
});

test('frames the rounds do not reach stay empty; no drawn pages past the most pages', () => {
  const c = ctx();
  const big = frame('a', { y: 10, h: 280, w: 190, x: 10, parts: [c.content.parts.at(-1).id] });
  const tall = layoutDoc(page([big, frame('b')]), c);
  assert.equal(tall.length, 1);
  assert.ok(tall[0].ops[0].ops.length > 0);
  assert.deepEqual(tall[0].ops[1].ops, [], 'nothing left for b');
  const full = {
    look: 'classic',
    pages: Array.from({ length: PAGES_MAX }, (_, i) => ({
      id: `p${i}`,
      layout: 'blank',
      elements: [frame(`f${i}`, { h: 10 })],
    })),
  };
  assert.equal(layoutDoc(full, ctx()).length, PAGES_MAX);
});

test('a cut block says so on screen, not in the PDF', () => {
  const materials = { id: 'm', kind: 'materials', ...box, h: 15, own: null };
  const hint = (c) => texts(only(page([materials]), c).ops).includes('More below');
  assert.ok(hint(ctx()));
  assert.ok(!hint(ctx({ placeholders: null })));
  assert.ok(
    !hint(ctx()) || !texts(only(page([{ ...materials, h: 200 }])).ops).includes('More below'),
  );
});

test('liveText gives the words a live block shows', () => {
  const c = content();
  const [body, head] = c.parts;
  const pattern = liveText('pattern', c, [head.id]);
  assert.ok(pattern.startsWith(head.name) && !pattern.includes(body.name));
  assert.ok(pattern.includes('Rnd 1: '));
  assert.ok(liveText('pattern', c, null).includes(body.name));
  assert.ok(liveText('materials', c, null).startsWith('Materials\n'));
  assert.ok(liveText('abbreviations', c, null).includes('sc'));
  assert.equal(liveText('assembly', { ...c, assembly: [] }, null), '');
});

test('drawPageOps draws one page as drawDoc does, with its page number', () => {
  const doc = createDoc('simple', { newId: ids() });
  const c = ctx();
  assert.deepEqual(drawPageOps(doc, 2, c), drawDoc(doc, c)[2]);
});

test('hideFooter leaves the footer out', () => {
  const ops = drawDoc(page([], { hideFooter: true }), ctx())[0];
  assert.deepEqual(ops, []);
});

test('text: own text wraps to its box, lines below it are left out; style overrides', () => {
  const e = { id: 't', kind: 'text', ...box, h: 12, role: 'body', bind: null, align: 'right' };
  const long = 'one two three four five six seven eight nine ten '.repeat(4);
  const g = only(page([{ ...e, text: long, size: 10, color: 'accent', italic: true }]));
  assert.deepEqual([g.kind, g.id, g.cx, g.cy, g.clip], ['group', 't', 70, 36, null]);
  const lines = g.ops;
  assert.equal(lines.length, 2, '12 mm holds two lines of 10 pt');
  assert.ok(lines.every((o) => measure(o.text, o) <= box.w));
  assert.deepEqual(
    [lines[0].x, lines[0].align, lines[0].color, lines[0].fontStyle, lines[0].size],
    [120, 'right', ACCENT, 'italic', 10],
  );
  assert.ok(lines[1].y > lines[0].y);
  const bound = only(page([{ ...e, h: 40, text: null, bind: 'title' }]));
  assert.deepEqual(texts(bound.ops), ['Teddy bear']);
  const styled = only(page([{ ...e, text: 'Hi', font: 'typewriter', bold: true, italic: true }]));
  assert.deepEqual([styled.ops[0].font, styled.ops[0].fontStyle], ['courier', 'bolditalic']);
  const plain = only(page([{ ...e, role: 'title', text: 'Hi', bold: false }]));
  assert.deepEqual([plain.ops[0].font, plain.ops[0].fontStyle], ['times', 'normal']);
  const empty = { ...e, h: 40, text: ' ' };
  assert.deepEqual(texts(only(page([empty])).ops), ['Type'], 'on screen an empty text says so');
  assert.deepEqual(only(page([empty]), ctx({ placeholders: null })).ops, [], 'not in the PDF');
  const noAuthor = ctx({ content: { ...content(), author: '' } });
  assert.deepEqual(only(page([{ ...e, text: null, bind: 'author' }]), noAuthor).ops, []);
});

test('photo: covers its box, moved by the crop, clipped (round or not); empty place', () => {
  const e = {
    id: 'f',
    kind: 'photo',
    ...box,
    asset: 'a1',
    crop: { x: 0, y: 0, zoom: 1 },
    round: true,
  };
  const images = { a1: { w: 200, h: 200 } };
  const g = only(page([e]), ctx({ images }));
  assert.deepEqual(g.clip, { x: 20, y: 30, w: 100, h: 40, round: true });
  assert.deepEqual(g.ops, [{ kind: 'image', key: 'a1', x: 20, y: 0, w: 100, h: 100 }]);
  const top = only(page([{ ...e, crop: { x: 0, y: -1, zoom: 2 } }]), ctx({ images }));
  assert.deepEqual(top.ops[0], { kind: 'image', key: 'a1', x: -30, y: 30, w: 200, h: 200 });
  const empty = only(page([{ ...e, asset: '' }]));
  assert.deepEqual(empty.ops[0].kind, 'rect');
  assert.deepEqual(texts(empty.ops), [PLACES.photo]);
  assert.deepEqual(only(page([{ ...e, asset: '' }]), ctx({ placeholders: null })).ops, []);
});

test('toy and logo fit inside their box, centred', () => {
  const images = { t1: { w: 100, h: 200 }, logo: { w: 400, h: 100 } };
  const toy = only(
    page([{ id: 'y', kind: 'toy', ...box, asset: 't1', view: 'front' }]),
    ctx({ images }),
  );
  assert.deepEqual(toy.ops, [{ kind: 'image', key: 't1', x: 60, y: 30, w: 20, h: 40 }]);
  const logo = only(page([{ id: 'l', kind: 'logo', ...box }]), ctx({ images }));
  assert.deepEqual(logo.ops, [{ kind: 'image', key: 'logo', x: 20, y: 37.5, w: 100, h: 25 }]);
  const none = only(page([{ id: 'l', kind: 'logo', ...box }]));
  assert.deepEqual(texts(none.ops), [PLACES.logo]);
});

test('shapes: box, circle, line; the accent token takes the accent colour', () => {
  const shape = (s, fill, stroke = null) => ({
    id: 's',
    kind: 'shape',
    ...box,
    shape: s,
    fill,
    stroke,
  });
  assert.deepEqual(only(page([shape('box', 'accent')])).ops, [
    { kind: 'rect', x: 20, y: 30, w: 100, h: 40, fill: ACCENT },
  ]);
  assert.deepEqual(only(page([shape('circle', null, '#000000')])).ops, [
    { kind: 'circle', x: 70, y: 50, r: 20, fill: null, stroke: '#000000' },
  ]);
  assert.deepEqual(only(page([shape('line', null)])).ops, [
    { kind: 'line', x1: 20, y1: 50, x2: 120, y2: 50, color: ACCENT },
  ]);
});

test('live blocks: the chosen parts only, own text instead, nothing past the box', () => {
  const c = ctx();
  const [body, head] = c.content.parts;
  const e = {
    id: 'b',
    kind: 'pattern',
    ...box,
    h: 250,
    parts: [head.id],
    flow: 'pattern',
    own: null,
  };
  const shown = texts(only(page([e]), c).ops);
  assert.ok(shown.includes(head.name) && !shown.includes(body.name));
  const own = texts(only(page([{ ...e, own: 'My own words\nSecond line' }]), c).ops);
  assert.deepEqual(own, ['My own words', 'Second line']);
  const empty = only(page([{ ...e, own: ' ' }]), c).ops;
  assert.ok(texts(empty).includes(PLACES.text), 'empty own words: a place to type on screen');
  assert.deepEqual(only(page([{ ...e, own: '' }]), ctx({ placeholders: null })).ops, []);
  const small = only(page([{ ...e, parts: null, h: 30 }]), c).ops;
  assert.ok(small.every((o) => o.y === undefined || o.y <= box.y + 30));
  const noSewing = ctx({ content: { ...content(), assembly: [] } });
  const assembly = { id: 'a', kind: 'assembly', ...box, own: null };
  assert.deepEqual(only(page([assembly]), noSewing).ops, []);
});

test('a live block in columns fills them from the left', () => {
  const texts = (ops) => ops.flatMap((o) => (o.kind === 'group' ? texts(o.ops) : [o]));
  const lefts = (columns) => {
    const d = createDoc('simple', { newId: ids() });
    const e = d.pages[1].elements.find((x) => x.kind === 'abbreviations');
    Object.assign(e, { h: 25, columns });
    const ops = drawPageOps(d, 1, ctx()).find((o) => o.id === e.id).ops;
    const left = texts(ops).filter((o) => o.align !== 'right');
    return new Set(left.map((o) => Math.round(o.x))).size;
  };
  assert.ok(lefts(3) > lefts(undefined));
});

test('a pattern in columns holds more in its box before running on', () => {
  const pages = (columns) => {
    const d = createDoc('simple', { newId: ids() });
    const e = d.pages[2].elements.find((x) => x.kind === 'pattern');
    Object.assign(e, { h: 40, columns });
    return layoutDoc(d, ctx()).length;
  };
  assert.ok(pages(3) < pages(undefined));
});

test('page settings draw a border, header and footer on every page, unless hidden', () => {
  const d = createDoc('simple', { newId: ids() });
  d.setup = {
    border: 'thick',
    borderAt: 7,
    header: 'My shop',
    footer: 'Mine',
    footerAlign: 'right',
  };
  const ops = (i) => drawPageOps(d, i, ctx());
  const first = ops(0);
  const border = first[0];
  assert.deepEqual(
    [border.kind, border.x, border.w, border.lineWidth],
    ['rect', 7, PAGE.w - 14, 0.9],
  );
  assert.ok(first.some((o) => o.text === 'My shop'));
  const footer = first.find((o) => o.text === 'Mine');
  assert.equal(footer.align, 'right');
  assert.equal(footer.x, PAGE.w - PAGE.margin);
  d.pages[0] = { ...d.pages[0], hideBorder: true, hideHeader: true, hideFooter: true };
  const bare = ops(0);
  assert.ok(!bare.some((o) => o.lineWidth || o.text === 'My shop' || o.text === 'Mine'));
  d.setup = { footer: '' };
  assert.ok(!ops(1).some((o) => o.text?.includes('personal use')));
});

test('a logo is fitted and centred in any box; its size scales it, clipped when bigger', () => {
  const d = createDoc('simple', { newId: ids() });
  const logo = { id: 'l', kind: 'logo', x: 20, y: 20, w: 100, h: 20, rot: 0 };
  d.pages[0].elements = [logo];
  const c = ctx({ images: { logo: { w: 400, h: 100 } } });
  const drawn = () => drawPageOps(d, 0, c).find((o) => o.id === 'l');
  const fitted = drawn();
  const image = fitted.ops[0];
  assert.deepEqual([image.w, image.h, image.x, image.y], [80, 20, 30, 20]);
  assert.equal(fitted.clip, null);
  logo.size = 2;
  const big = drawn();
  assert.deepEqual([big.ops[0].w, big.ops[0].h, big.ops[0].x, big.ops[0].y], [160, 40, -10, 10]);
  assert.ok(big.clip);
});
