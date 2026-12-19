import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ELEMENTS_MAX,
  LAYOUT_KEYS,
  LIVE_KINDS,
  PAGES_MAX,
  TEXT_MAX,
  assetIdsOf,
  createDoc,
  layoutElements,
  parseDoc,
} from '../../src/core/pdf-doc.js';
import { PAGE } from '../../src/core/pdf-layout.js';
import { PDF_STYLE_KEYS } from '../../src/core/pdf-settings.js';

const ids = () => {
  let n = 0;
  return () => `e${n++}`;
};
const inPage = (e) =>
  e.x >= 0 && e.y >= 0 && e.x + e.w <= PAGE.w + 1e-9 && e.y + e.h <= PAGE.h + 1e-9;
const kinds = (page) => page.elements.map((e) => e.kind);

test('every look builds a finished PDF: cover, materials, pattern; nothing to type', () => {
  for (const look of PDF_STYLE_KEYS) {
    const doc = createDoc(look, { newId: ids() });
    assert.equal(doc.look, look);
    assert.deepEqual(
      doc.pages.map((p) => p.layout),
      ['cover', 'materials', 'pattern'],
    );
    const [cover, materials, pattern] = doc.pages;
    const binds = cover.elements.filter((e) => e.kind === 'text').map((e) => e.bind);
    assert.deepEqual(binds, ['title', 'author', 'shop'], look);
    assert.ok(kinds(cover).includes('toy') && kinds(cover).includes('logo'), look);
    assert.ok(kinds(materials).includes('materials') && kinds(materials).includes('abbreviations'));
    assert.ok(kinds(pattern).includes('pattern') && kinds(pattern).includes('assembly'));
    assert.equal(pattern.elements.find((e) => e.kind === 'pattern').flow, 'pattern');
    const all = doc.pages.flatMap((p) => p.elements);
    for (const e of all) {
      assert.ok(inPage(e), `${look} ${e.kind} inside the page`);
      if (e.kind === 'text') assert.equal(e.text, null, 'bound: shows the live value');
      if (LIVE_KINDS.includes(e.kind)) assert.equal(e.own, null);
    }
    const every = [...doc.pages.map((p) => p.id), ...all.map((e) => e.id)];
    assert.equal(new Set(every).size, every.length, 'unique ids');
    assert.ok(!kinds(cover).includes('pageNumber') && kinds(materials).includes('pageNumber'));
  }
  const playful = createDoc('playful', { newId: ids() }).pages[0];
  assert.equal(playful.elements[0].kind, 'shape', 'the band is behind the title');
  assert.equal(playful.elements[0].fill, 'accent');
  const simple = createDoc('simple', { newId: ids() }).pages[0];
  assert.ok(!kinds(simple).includes('shape'), 'simple: no shapes');
  assert.equal(simple.elements.find((e) => e.bind === 'title').align, 'left');
});

test('page layouts give places inside the page; photo layouts empty photo places', () => {
  for (const look of PDF_STYLE_KEYS) {
    for (const layout of LAYOUT_KEYS) {
      const els = layoutElements(layout, look, ids());
      assert.ok(els.every(inPage), `${look} ${layout}`);
      if (layout !== 'cover')
        assert.ok(
          els.some((e) => e.kind === 'pageNumber'),
          layout,
        );
    }
  }
  const photos = (layout) =>
    layoutElements(layout, 'classic', ids()).filter((e) => e.kind === 'photo');
  assert.equal(photos('twoPhotos').length, 2);
  assert.deepEqual(photos('fullPhoto')[0], {
    ...photos('fullPhoto')[0],
    asset: '',
    x: 0,
    y: 0,
    w: PAGE.w,
    h: PAGE.h,
  });
  assert.equal(photos('blank').length, 0);
});

test('parseDoc: a document reads back the same; not a document is null', () => {
  const doc = createDoc('classic', { newId: ids() });
  assert.deepEqual(parseDoc(JSON.parse(JSON.stringify(doc)), new Set()), doc);
  for (const bad of [null, 3, 'x', [], {}, { pages: [] }, { pages: [{ id: 'p', elements: 1 }] }])
    assert.equal(parseDoc(bad, new Set()), null, JSON.stringify(bad));
  assert.equal(parseDoc({ ...doc, look: 'fancy' }, new Set()).look, 'classic');
});

test('parseDoc: numbers clamped, texts cut, colours checked, unknown things dropped', () => {
  const box = { x: 10, y: 10, w: 50, h: 20, rot: 0 };
  const raw = {
    look: 'simple',
    pages: [
      {
        id: 'p',
        layout: 'nonsense',
        hideFooter: true,
        elements: [
          {
            id: 'a',
            kind: 'text',
            ...box,
            x: -9999,
            w: 0,
            rot: 400,
            role: 'shout',
            size: 999,
            text: 'x'.repeat(TEXT_MAX + 10),
            color: 'red',
            font: 'comic',
            bold: true,
            align: 'middle',
          },
          { id: 'a', kind: 'shape', ...box, shape: 'box', fill: 'accent', stroke: '#ABCDEF' },
          { id: 'b', kind: 'photo', ...box, asset: 'gone', crop: { x: 0, y: 0, zoom: 1 } },
          {
            id: 'c',
            kind: 'photo',
            ...box,
            asset: 'pic',
            crop: { x: 5, y: -5, zoom: 99 },
            round: 'yes',
          },
          { id: 'd', kind: 'toy', ...box, asset: 'gone', view: 'under' },
          { id: 'e', kind: 'pattern', ...box, parts: ['p1', 7], flow: '', own: 3 },
          { id: 'f', kind: 'rocket', ...box },
          { id: 'g', kind: 'materials', ...box, x: 'left' },
          'nope',
        ],
      },
      { id: 'p', elements: [] },
    ],
  };
  const doc = parseDoc(raw, new Set(['pic']));
  assert.equal(doc.look, 'simple');
  assert.equal(doc.pages[0].layout, 'blank');
  assert.equal(doc.pages[0].hideFooter, true);
  assert.notEqual(doc.pages[1].id, 'p', 'duplicate page ids renamed');
  const [text, shape, photo, toy, pattern, ...rest] = doc.pages[0].elements;
  assert.deepEqual(rest, [], 'unknown kinds, broken boxes and photos of unknown assets dropped');
  assert.deepEqual([text.x, text.w, text.rot, text.size], [-PAGE.w, 1, 180, 120]);
  assert.deepEqual(
    [text.role, text.align, text.bold, text.text.length],
    ['body', 'left', true, TEXT_MAX],
  );
  assert.ok(!('color' in text) && !('font' in text), 'bad colour or font: the look decides');
  assert.notEqual(shape.id, 'a', 'duplicate element ids renamed');
  assert.deepEqual([shape.fill, shape.stroke], ['accent', '#abcdef']);
  assert.deepEqual(
    [photo.asset, photo.crop, photo.round],
    ['pic', { x: 1, y: -1, zoom: 5 }, false],
  );
  assert.deepEqual([toy.asset, toy.view], [null, 'screen']);
  assert.deepEqual([pattern.parts, pattern.flow, pattern.own], [['p1'], 'pattern', null]);
  assert.deepEqual([...assetIdsOf(doc)], ['pic']);
});

test('parseDoc keeps at most PAGES_MAX pages and ELEMENTS_MAX elements per page', () => {
  const el = (i) => ({ id: `e${i}`, kind: 'logo', x: 0, y: 0, w: 10, h: 10, rot: 0 });
  const pages = Array.from({ length: PAGES_MAX + 5 }, (_, i) => ({
    id: `p${i}`,
    layout: 'blank',
    elements: i ? [] : Array.from({ length: ELEMENTS_MAX + 5 }, (_, k) => el(k)),
  }));
  const doc = parseDoc({ look: 'classic', pages }, new Set());
  assert.equal(doc.pages.length, PAGES_MAX);
  assert.equal(doc.pages[0].elements.length, ELEMENTS_MAX);
});

test('a live block keeps two or three columns from a file, nothing else', () => {
  const columnsAfter = (columns) => {
    const d = createDoc('simple', { newId: () => `c${Math.random()}` });
    const e = d.pages[1].elements.find((x) => x.kind === 'materials');
    e.columns = columns;
    return parseDoc(structuredClone(d), new Set()).pages[1].elements.find(
      (x) => x.kind === 'materials',
    ).columns;
  };
  assert.equal(columnsAfter(3), 3);
  assert.equal(columnsAfter(1), undefined);
  assert.equal(columnsAfter(7), undefined);
});

test('page settings in a file are checked; hidden strips per page are kept', () => {
  const d = createDoc('simple', { newId: () => `s${Math.random()}` });
  d.setup = { margin: -5, border: 'thin', header: 7, footerAlign: 'up', borderColor: 'nope' };
  d.pages[0].hideBorder = true;
  d.pages[0].hideHeader = 'yes';
  const back = parseDoc(structuredClone(d), new Set());
  assert.deepEqual(back.setup, { margin: 0, border: 'thin' });
  assert.equal(back.pages[0].hideBorder, true);
  assert.equal(back.pages[0].hideHeader, undefined);
});

test('a toy picture or logo keeps its size from a file, within limits', () => {
  const sizeAfter = (size) => {
    const d = createDoc('simple', { newId: () => `z${Math.random()}` });
    d.pages[0].elements = [{ id: 'l', kind: 'logo', x: 1, y: 1, w: 20, h: 20, rot: 0, size }];
    return parseDoc(structuredClone(d), new Set()).pages[0].elements[0].size;
  };
  assert.equal(sizeAfter(1.5), 1.5);
  assert.equal(sizeAfter(99), 3);
  assert.equal(sizeAfter(1), undefined);
  assert.equal(sizeAfter('big'), undefined);
});

test('a picture of the toy keeps a known look from a file', () => {
  const lookAfter = (look) => {
    const d = createDoc('simple', { newId: () => `t${Math.random()}` });
    d.pages[0].elements = [
      { id: 't', kind: 'toy', x: 1, y: 1, w: 20, h: 20, rot: 0, asset: null, view: 'front', look },
    ];
    return parseDoc(structuredClone(d), new Set()).pages[0].elements[0].look;
  };
  assert.equal(lookAfter('yarn'), 'yarn');
  assert.equal(lookAfter('gold'), undefined);
});
