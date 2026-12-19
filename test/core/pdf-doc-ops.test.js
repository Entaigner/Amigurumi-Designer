import test from 'node:test';
import assert from 'node:assert/strict';
import { createDoc, ELEMENTS_MAX, PAGES_MAX } from '../../src/core/pdf-doc.js';
import {
  DUPLICATE_OFFSET,
  MIN_SIZE,
  addElement,
  addPage,
  arrange,
  changeLayout,
  deleteElement,
  deletePage,
  duplicateElement,
  duplicatePage,
  elementAt,
  fillToys,
  moveElementToPage,
  newElement,
  movePage,
  panCrop,
  patchElement,
  resizeBox,
  setLook,
  changeSetup,
  pageLines,
  setPageShown,
  snapResize,
  snapBox,
  turnTo,
} from '../../src/core/pdf-doc-ops.js';
import { PAGE } from '../../src/core/pdf-layout.js';

const ids = (prefix = 'n') => {
  let n = 0;
  return () => `${prefix}${n++}`;
};
const doc = () => createDoc('classic', { newId: ids('e') });
const near = (a, b, msg) => assert.ok(Math.abs(a - b) < 1e-9, `${msg}: ${a} ≠ ${b}`);
const nearBox = (a, b) => {
  for (const k of Object.keys(b)) near(a[k], b[k], k);
};

test('element changes: patch, add, delete, duplicate, arrange; the old document stays', () => {
  const d = doc();
  const before = structuredClone(d);
  const page = d.pages[1];
  const [first, second] = page.elements;
  const moved = patchElement(d, page.id, first.id, { x: 40, id: 'x', kind: 'logo' });
  assert.deepEqual(moved.pages[1].elements[0], { ...first, x: 40 }, 'id and kind stay');
  assert.equal(moved.pages[0], d.pages[0], 'other pages shared');
  assert.deepEqual(d, before, 'nothing changed in place');

  const logo = { id: 'L', kind: 'logo', x: 0, y: 0, w: 10, h: 10, rot: 0 };
  assert.equal(addElement(d, page.id, logo).pages[1].elements.at(-1), logo, 'in front');
  assert.deepEqual(
    deleteElement(d, page.id, first.id).pages[1].elements.map((e) => e.id),
    page.elements.slice(1).map((e) => e.id),
  );

  const locked = patchElement(d, page.id, first.id, { locked: true });
  const unlocked = patchElement(locked, page.id, first.id, { locked: undefined });
  assert.ok(!('locked' in unlocked.pages[1].elements[0]), 'undefined removes the field');
  const dup = duplicateElement(locked, page.id, first.id, 'copy').pages[1].elements;
  assert.deepEqual(dup[1], {
    ...first,
    id: 'copy',
    x: first.x + DUPLICATE_OFFSET,
    y: first.y + DUPLICATE_OFFSET,
  });
  assert.ok(!('locked' in dup[1]), 'a copy is never locked');

  const front = arrange(d, page.id, first.id, 'front').pages[1].elements;
  assert.equal(front.at(-1).id, first.id);
  const back = arrange(d, page.id, second.id, 'back').pages[1].elements;
  assert.equal(back[0].id, second.id);
  assert.equal(arrange(d, page.id, first.id, 'back'), d, 'already behind: same document');

  for (const same of [
    patchElement(d, 'nope', first.id, { x: 1 }),
    patchElement(d, page.id, 'nope', { x: 1 }),
    deleteElement(d, page.id, 'nope'),
    duplicateElement(d, page.id, 'nope', 'c'),
    arrange(d, 'nope', first.id, 'front'),
  ])
    assert.equal(same, d, 'unknown ids: same document');
});

test('a full page takes no more elements', () => {
  const d = doc();
  const page = d.pages[1];
  const full = patchElementsTo(d, page.id, ELEMENTS_MAX);
  const logo = { id: 'L', kind: 'logo', x: 0, y: 0, w: 10, h: 10, rot: 0 };
  assert.equal(addElement(full, page.id, logo), full);
  assert.equal(duplicateElement(full, page.id, 'k0', 'c'), full);
});

function patchElementsTo(d, pageId, count) {
  const els = Array.from({ length: count }, (_, k) => ({
    id: `k${k}`,
    kind: 'logo',
    x: 0,
    y: 0,
    w: 10,
    h: 10,
    rot: 0,
  }));
  return { ...d, pages: d.pages.map((p) => (p.id === pageId ? { ...p, elements: els } : p)) };
}

test('page changes: add with a layout, delete (not the last), duplicate, move', () => {
  const d = doc();
  const [cover, materials, pattern] = d.pages.map((p) => p.id);
  const added = addPage(d, 1, 'twoPhotos', ids('p'));
  assert.deepEqual(
    added.pages.map((p) => p.layout),
    ['cover', 'twoPhotos', 'materials', 'pattern'],
  );
  assert.equal(added.pages[1].elements.filter((e) => e.kind === 'photo').length, 2);
  assert.equal(addPage(d, 99, 'blank', ids('p')).pages.at(-1).layout, 'blank', 'clamped');

  assert.deepEqual(
    deletePage(d, materials).pages.map((p) => p.id),
    [cover, pattern],
  );
  const one = { ...d, pages: [d.pages[0]] };
  assert.equal(deletePage(one, cover), one, 'the last page stays');

  const dup = duplicatePage(d, materials, ids('c'));
  assert.equal(dup.pages.length, 4);
  const [orig, copy] = [dup.pages[1], dup.pages[2]];
  assert.notEqual(copy.id, orig.id);
  assert.deepEqual(
    copy.elements.map(({ id: _id, ...rest }) => rest),
    orig.elements.map(({ id: _id, ...rest }) => rest),
  );
  const all = dup.pages.flatMap((p) => [p.id, ...p.elements.map((e) => e.id)]);
  assert.equal(new Set(all).size, all.length, 'new ids everywhere');

  assert.deepEqual(
    movePage(d, cover, 2).pages.map((p) => p.id),
    [materials, pattern, cover],
  );
  assert.deepEqual(
    movePage(d, pattern, 0).pages.map((p) => p.id),
    [pattern, cover, materials],
  );
  assert.equal(movePage(d, cover, 0), d);
  assert.equal(movePage(d, 'nope', 1), d);

  const full = {
    ...d,
    pages: Array.from({ length: PAGES_MAX }, (_, i) => ({ ...d.pages[0], id: `f${i}` })),
  };
  assert.equal(addPage(full, 0, 'blank', ids('p')), full);
  assert.equal(duplicatePage(full, 'f0', ids('p')), full);
});

test('changeLayout moves what is on the page into the new places and loses nothing', () => {
  const d0 = addPage(doc(), 3, 'photoText', ids('p'));
  const page = d0.pages[3];
  const [photo, words] = page.elements;
  const filled = patchElement(
    patchElement(d0, page.id, photo.id, { asset: 'a1', crop: { x: 0.5, y: 0, zoom: 2 } }),
    page.id,
    words.id,
    { text: 'Hello', italic: true },
  );
  const extra = { ...newElement('box', ids('b'), 'classic', ''), id: 'box' };
  const d = changeLayout(addElement(filled, page.id, extra), page.id, 'twoPhotos', ids('t'));
  const after = d.pages[3];
  assert.equal(after.layout, 'twoPhotos');
  const [first, second] = after.elements.filter((e) => e.kind === 'photo');
  assert.deepEqual(
    [first.id, first.asset, first.crop.zoom, first.y, first.h],
    [photo.id, 'a1', 2, 18, 120],
    'the photo goes into the first photo place, with its crop',
  );
  assert.equal(second.asset, '', 'the second place stays empty');
  const kept = after.elements.slice(-2).map((e) => e.id);
  assert.deepEqual(kept, [words.id, 'box'], 'the text and the box have no place: kept, in front');
  assert.equal(after.elements.find((e) => e.id === words.id).text, 'Hello');
  assert.equal(after.elements.filter((e) => e.kind === 'pageNumber').length, 1);
  const pattern = d0.pages[2].elements[0];
  const owned = patchElement(d0, d0.pages[2].id, pattern.id, { own: 'Mine' });
  const moved = changeLayout(owned, d0.pages[2].id, 'materials', ids('m'));
  assert.equal(moved.pages[2].elements.find((e) => e.id === pattern.id).own, 'Mine');
  assert.equal(changeLayout(d0, 'nope', 'cover', ids()), d0);
});

const setPageShownFooter = (d, id, shown) => setPageShown(d, id, 'hideFooter', shown);
test('setPageShown hides and shows the footer of one page', () => {
  const d = doc();
  const id = d.pages[1].id;
  const hidden = setPageShownFooter(d, id, false);
  assert.equal(hidden.pages[1].hideFooter, true);
  assert.equal(setPageShownFooter(hidden, id, false), hidden, 'unchanged');
  assert.ok(!('hideFooter' in setPageShownFooter(hidden, id, true).pages[1]));
  assert.equal(setPageShownFooter(d, id, true), d);
});

test('moveElementToPage moves a box to another page; a full page or unknown id changes nothing', () => {
  const d = doc();
  const [a, b] = d.pages;
  const e = a.elements.at(-1);
  const next = moveElementToPage(d, a.id, b.id, e.id, { x: 5, y: 6 });
  assert.ok(!next.pages[0].elements.some((x) => x.id === e.id));
  assert.deepEqual(next.pages[1].elements.at(-1), { ...e, x: 5, y: 6 });
  assert.equal(next.pages[2], d.pages[2]);
  assert.equal(moveElementToPage(d, a.id, a.id, e.id, { x: 0, y: 0 }), d);
  assert.equal(moveElementToPage(d, a.id, b.id, 'nothing', { x: 0, y: 0 }), d);
  const full = {
    ...d,
    pages: [a, { ...b, elements: Array.from({ length: ELEMENTS_MAX }, () => e) }],
  };
  assert.equal(moveElementToPage(full, a.id, b.id, e.id, { x: 0, y: 0 }), full);
});

test('setLook gives the same cover as starting in that look, keeping the maker’s things', () => {
  const d = createDoc('classic', { newId: ids() });
  const [cover] = d.pages;
  const photo = { ...newElement('photo', ids('p'), 'classic', ''), asset: 'a' };
  const title = cover.elements.find((e) => e.bind === 'title');
  const withOwn = {
    ...d,
    setup: { header: 'My shop' },
    pages: [
      {
        ...cover,
        elements: cover.elements
          .map((e) => (e === title ? { ...e, text: 'My words', color: '#112233', size: 50 } : e))
          .concat(photo),
      },
      ...d.pages.slice(1),
    ],
  };
  const next = setLook(withOwn, 'poster', ids('n'));
  const fresh = createDoc('poster', { newId: ids('f') }).pages[0];
  const place = (els, test) => {
    const { x, y, w, h } = els.find(test);
    return [x, y, w, h];
  };
  for (const test of [(e) => e.bind === 'title', (e) => e.kind === 'toy', (e) => e.kind === 'logo'])
    assert.deepEqual(place(next.pages[0].elements, test), place(fresh.elements, test));
  const moved = next.pages[0].elements.find((e) => e.bind === 'title');
  assert.equal(moved.text, 'My words');
  assert.equal(moved.color, '#ffffff', 'the look’s colour');
  assert.ok(!('size' in moved), 'the look’s size');
  assert.ok(next.pages[0].elements.includes(photo), 'added things stay');
  assert.equal(next.setup.header, 'My shop');
  const shapes = next.pages[0].elements.filter((e) => e.kind === 'shape');
  assert.deepEqual(
    shapes.map((e) => [e.shape, e.y]),
    [['box', 190]],
    'the old look’s lines are gone, its block is at the back',
  );
  assert.equal(next.pages[0].elements[0], shapes[0]);
  assert.equal(setLook(next, 'poster', ids('z')), next);
});

test('setLook: locked boxes, moved decoration and removed places stay as they are', () => {
  const d = createDoc('classic', { newId: ids() });
  const [cover] = d.pages;
  const toy = cover.elements.find((e) => e.kind === 'toy');
  const line = cover.elements.find((e) => e.kind === 'shape');
  const elements = cover.elements
    .filter((e) => e.kind !== 'logo')
    .map((e) => (e === toy ? { ...e, locked: true } : e === line ? { ...e, x: 61 } : e));
  const [next] = setLook({ ...d, pages: [{ ...cover, elements }] }, 'simple', ids('n')).pages;
  assert.equal(next.elements.find((e) => e.kind === 'toy').y, toy.y);
  assert.equal(next.elements.filter((e) => e.kind === 'shape').length, 1, 'the moved line stays');
  assert.ok(!next.elements.some((e) => e.kind === 'logo'));
});

test('setLook: the border and the pattern’s columns follow the look only when they differ', () => {
  const d = createDoc('classic', { newId: ids() });
  const framed = setLook(d, 'storybook', ids('n'));
  assert.equal(framed.setup.border, 'thin');
  assert.ok(!('setup' in setLook(framed, 'poster', ids('m'))), 'no border again');
  const pattern = (doc) => doc.pages[2].elements.find((e) => e.kind === 'pattern');
  const compact = setLook(d, 'compact', ids('n'));
  assert.equal(pattern(compact).columns, 2);
  assert.ok(!('columns' in pattern(setLook(compact, 'classic', ids('m')))));
  const three = {
    ...d,
    pages: d.pages.map((p) => ({
      ...p,
      elements: p.elements.map((e) => (e.kind === 'pattern' ? { ...e, columns: 3 } : e)),
    })),
  };
  assert.equal(pattern(setLook(three, 'poster', ids('m'))).columns, 3, 'the maker’s columns stay');
});

/** The lines of a page with the usual margin. */
const LINES = { xs: [0, 18, 105, 192, 210], ys: [0, 18, 148.5, 279, 297] };

test('snapBox snaps to margins, the page centre and other boxes, within reach', () => {
  const box = { x: 20, y: 101, w: 40, h: 20 };
  const none = snapBox(box, [], 1, LINES);
  assert.deepEqual(none, { x: 20, y: 101, guides: { x: [], y: [] } });

  const toMargin = snapBox(box, [], 3, LINES);
  assert.deepEqual([toMargin.x, toMargin.guides.x], [PAGE.margin, [PAGE.margin]]);

  const centred = snapBox({ ...box, x: PAGE.w / 2 - 21 }, [], 2, LINES);
  assert.deepEqual([centred.x, centred.guides.x], [PAGE.w / 2 - 20, [PAGE.w / 2]]);

  const other = { x: 100, y: 120, w: 50, h: 30 };
  const below = snapBox({ x: 70, y: 99, w: 40, h: 22 }, [other], 2, LINES);
  assert.equal(below.y, 98, 'bottom edge onto the other top edge');
  assert.deepEqual(below.guides.y, [120]);
});

test('resizeBox by a side changes only that direction, also turned', () => {
  const box = { x: 10, y: 20, w: 40, h: 30, rot: 0 };
  nearBox(resizeBox(box, 'e', 10, 99), { x: 10, y: 20, w: 50, h: 30 });
  nearBox(resizeBox(box, 'w', 10, 99), { x: 20, y: 20, w: 30, h: 30 });
  nearBox(resizeBox(box, 's', 99, 5), { x: 10, y: 20, w: 40, h: 35 });
  nearBox(resizeBox(box, 'n', 99, 5), { x: 10, y: 25, w: 40, h: 25 });
  const turned = resizeBox({ ...box, rot: 90 }, 'e', 0, 10);
  assert.ok(Math.abs(turned.w - 50) < 1e-9 && Math.abs(turned.h - 30) < 1e-9);
});

test('resizeBox keeps the opposite corner, works turned, has a minimum', () => {
  const box = { x: 10, y: 20, w: 40, h: 30, rot: 0 };
  nearBox(resizeBox(box, 'se', 10, 5), { x: 10, y: 20, w: 50, h: 35 });
  nearBox(resizeBox(box, 'nw', 10, 5), { x: 20, y: 25, w: 30, h: 25 });
  nearBox(resizeBox(box, 'ne', 10, 5), { x: 10, y: 25, w: 50, h: 25 });
  nearBox(resizeBox(box, 'se', -100, -100), { x: 10, y: 20, w: MIN_SIZE, h: MIN_SIZE });

  // A quarter turn: the box's width runs down the page; dragging down makes it wider.
  const turned = { ...box, rot: 90 };
  const r = resizeBox(turned, 'se', 0, 10);
  near(r.w, 50, 'w');
  near(r.h, 30, 'h');
  // Its north-west corner (on the page: top right of the turned box) stays put.
  const corner = (b) => {
    const cx = b.x + b.w / 2;
    const cy = b.y + b.h / 2;
    return [cx + b.h / 2, cy - b.w / 2];
  };
  const [ax, ay] = corner(turned);
  const [bx, by] = corner(r);
  near(ax, bx, 'corner x');
  near(ay, by, 'corner y');
});

test('turnTo: angle from the middle, clockwise, quarter turns snap', () => {
  const box = { x: 0, y: 0, w: 20, h: 20 };
  assert.equal(turnTo(box, 10, -50), 0, 'straight up');
  assert.equal(turnTo(box, 60, 10), 90, 'to the right');
  assert.equal(turnTo(box, -40, 10), -90, 'to the left');
  assert.equal(turnTo(box, 10, 80), 180, 'down');
  assert.equal(turnTo(box, 13, -50), 0, 'within 4 degrees: snaps');
  near(turnTo(box, 60, -40), 45, '45 degrees');
});

test('elementAt finds the element in front, also when turned', () => {
  const el = (id, x, rot = 0) => ({ id, kind: 'logo', x, y: 0, w: 40, h: 10, rot });
  const page = { id: 'p', layout: 'blank', elements: [el('a', 0), el('b', 20)] };
  assert.equal(elementAt(page, 25, 5), 'b', 'in front');
  assert.equal(elementAt(page, 5, 5), 'a');
  assert.equal(elementAt(page, 5, 30), null);
  const turned = { ...page, elements: [el('t', 0, 90)] };
  assert.equal(elementAt(turned, 20, 20), 't', 'a quarter turn stands upright');
  assert.equal(elementAt(turned, 2, 5), null);
});

test('newElement: in the middle of the page; shapes in the accent colour', () => {
  const text = newElement('text', ids(), 'simple', 'Your text');
  assert.deepEqual(
    [text.kind, text.text, text.bind, text.align, text.x + text.w / 2, text.y + text.h / 2],
    ['text', 'Your text', null, 'left', PAGE.w / 2, PAGE.h / 2],
  );
  assert.deepEqual(
    [newElement('box', ids(), 'classic', '').fill, newElement('line', ids(), 'classic', '').stroke],
    ['accent', 'accent'],
  );
  assert.equal(newElement('circle', ids(), 'classic', '').shape, 'circle');
  assert.equal(newElement('pageNumber', ids(), 'classic', '').kind, 'pageNumber');
  const photo = newElement('photo', ids(), 'classic', '');
  assert.deepEqual(
    [photo.asset, photo.crop, photo.round, photo.x + photo.w / 2],
    ['', { x: 0, y: 0, zoom: 1 }, false, PAGE.w / 2],
  );
  assert.equal(newElement('logo', ids(), 'classic', '').kind, 'logo');
  const toy = newElement('toy', ids(), 'classic', '');
  assert.deepEqual([toy.kind, toy.asset, toy.view], ['toy', null, 'screen']);
  const pattern = newElement('pattern', ids(), 'classic', '');
  assert.deepEqual(
    [pattern.parts, pattern.flow, pattern.own, pattern.w, pattern.h],
    [null, 'pattern', null, 170, 200],
    'a new pattern box follows the others',
  );
  for (const kind of ['materials', 'abbreviations', 'assembly']) {
    const live = newElement(kind, ids(), 'classic', '');
    assert.deepEqual([live.kind, live.own, live.x + live.w / 2], [kind, null, PAGE.w / 2]);
  }
});

test('panCrop: dragging moves the picture inside its frame, up to its edges', () => {
  // A 200 × 100 picture in a 50 × 50 frame shows 100 × 50 mm: 50 mm stick out sideways.
  const e = { x: 0, y: 0, w: 50, h: 50, rot: 0, crop: { x: 0, y: 0, zoom: 1 } };
  const size = { w: 200, h: 100 };
  assert.deepEqual(panCrop(e, size, 10, 10), { x: -0.4, y: 0, zoom: 1 }, 'right: shows more left');
  assert.deepEqual(panCrop(e, size, -100, 0), { x: 1, y: 0, zoom: 1 }, 'stops at the edge');
  const zoomed = { ...e, crop: { x: 0, y: 0, zoom: 2 } };
  assert.deepEqual(panCrop(zoomed, size, 0, -10), { x: 0, y: 0.4, zoom: 2 });
  const turned = { ...e, rot: 90 };
  assert.deepEqual(panCrop(turned, size, 0, 10).x.toFixed(6), (-0.4).toFixed(6), 'turned');
});

test('fillToys puts the toy picture into empty toy places only', () => {
  const d = doc();
  const filled = fillToys(d, 'pic');
  const toys = filled.pages.flatMap((p) => p.elements).filter((e) => e.kind === 'toy');
  assert.ok(toys.length && toys.every((e) => e.asset === 'pic'));
  assert.equal(
    fillToys(filled, 'other').pages[0].elements.find((e) => e.kind === 'toy').asset,
    'pic',
  );
});

test('page lines: the edges, middle and margins; a border only where it shows', () => {
  const doc = { look: 'simple', pages: [{ id: 'p', layout: 'blank', elements: [] }] };
  const { xs, ys } = pageLines(doc, doc.pages[0]);
  for (const v of [0, 18, 105, 192, 210]) assert.ok(xs.includes(v));
  for (const v of [0, 18, 148.5, 279, 297]) assert.ok(ys.includes(v));
  const framed = changeSetup(doc, { border: 'thin', borderAt: 7, margin: 12 });
  assert.ok(pageLines(framed, framed.pages[0]).xs.includes(7));
  assert.ok(pageLines(framed, framed.pages[0]).xs.includes(198));
  assert.ok(!pageLines(framed, { ...framed.pages[0], hideBorder: true }).xs.includes(7));
});

test('changeSetup keeps only what differs and checks values', () => {
  const doc = { look: 'simple', pages: [] };
  assert.deepEqual(changeSetup(doc, { margin: 18 }), doc);
  assert.equal(changeSetup(doc, { margin: 999 }).setup.margin, 50);
  assert.equal(changeSetup(doc, { border: 'wavy' }).setup, undefined);
  const set = changeSetup(doc, { header: 'Hi', footer: '' });
  assert.deepEqual(set.setup, { header: 'Hi', footer: '' });
  assert.equal(changeSetup(set, { header: '', footer: null }).setup, undefined);
});

test('snapResize pulls only the moved side to a line, and only within reach', () => {
  const lines = { xs: [0, 18, 192, 210], ys: [0, 18, 279, 297] };
  const box = { x: 50, y: 50, w: 141, h: 40, rot: 0 };
  const near = snapResize(box, 'e', [], 2, lines);
  assert.deepEqual(near.box, { x: 50, y: 50, w: 142, h: 40 });
  assert.deepEqual(near.guides.x, [192]);
  assert.deepEqual(snapResize({ ...box, w: 100 }, 'e', [], 2, lines).guides.x, []);
  assert.deepEqual(snapResize({ ...box, rot: 10 }, 'e', [], 2, lines).guides.x, []);
});
