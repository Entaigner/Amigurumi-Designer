import test from 'node:test';
import assert from 'node:assert/strict';
import { createDoc } from '../../src/core/pdf-doc.js';
import { addElement, newElement, patchElement } from '../../src/core/pdf-doc-ops.js';
import {
  LOOK_NAME_MAX,
  MY_LOOKS_MAX,
  lookData,
  makeLook,
  parseLook,
  parseLooks,
} from '../../src/core/pdf-look.js';

const PNG = 'data:image/png;base64,iVBORw0KGgo=';
const ids = (prefix = 'n') => {
  let n = 0;
  return () => `${prefix}${n++}`;
};

/** A design's pages: own pattern words, chosen pieces, a toy picture, a photo and a text. */
function designPages() {
  let d = createDoc('playful', { newId: ids('e') });
  const [cover, , patternPage] = d.pages;
  const toy = cover.elements.find((e) => e.kind === 'toy');
  const pattern = patternPage.elements[0];
  const photo = { ...newElement('photo', ids('p'), 'playful', ''), asset: 'photo1' };
  d = patchElement(d, cover.id, toy.id, { asset: 'toy1' });
  d = patchElement(d, patternPage.id, pattern.id, { own: 'Rnd 1', parts: ['x'], flow: 'b' });
  d = addElement(d, cover.id, photo);
  return { doc: d, assets: { toy1: PNG, photo1: PNG, unused: PNG } };
}

test('makeLook keeps photos and styles, starts again what belongs to one design', () => {
  const { doc, assets } = designPages();
  const look = makeLook('  Shop look  ', doc, assets, ids('l'));
  assert.equal(look.name, 'Shop look');
  assert.equal(look.pdf.look, 'playful');
  const all = look.pdf.pages.flatMap((p) => p.elements);
  const pattern = all.find((e) => e.kind === 'pattern');
  assert.deepEqual([pattern.own, pattern.parts, pattern.flow], [null, null, 'pattern']);
  assert.equal(
    all.find((e) => e.kind === 'toy').asset,
    null,
    'the toy picture belongs to a design',
  );
  assert.equal(all.find((e) => e.kind === 'photo').asset, 'photo1');
  assert.deepEqual(look.assets, { photo1: PNG }, 'only the pictures it uses');
});

test('a look written down reads back; other files and newer versions do not', () => {
  const { doc, assets } = designPages();
  const look = makeLook('Shop', doc, assets, ids('l'));
  const back = parseLook(JSON.parse(JSON.stringify(lookData(look))), ids('r'));
  assert.deepEqual(
    [back.name, back.pdf, back.assets, back.id],
    ['Shop', look.pdf, look.assets, 'r0'],
  );
  const data = lookData(look);
  assert.equal(parseLook({ ...data, format: 'amigurumi-designer' }, ids()), null);
  assert.equal(parseLook({ ...data, version: 2 }, ids()), null);
  assert.equal(parseLook({ ...data, pdf: { look: 'classic', pages: 'x' } }, ids()), null);
  assert.equal(parseLook(null, ids()), null);
  assert.equal(parseLook({ ...data, name: 7 }, ids()).name, 'My look');
  assert.equal(parseLook({ ...data, name: 'x'.repeat(99) }, ids()).name.length, LOOK_NAME_MAX);
  const badPicture = parseLook({ ...data, assets: { photo1: 'javascript:x' } }, ids());
  assert.ok(!badPicture.assets.photo1, 'pictures are checked like in a design file');
});

test('parseLooks keeps the device looks with their ids, drops bad ones, at most 12', () => {
  const { doc, assets } = designPages();
  const entry = { ...lookData(makeLook('A', doc, assets, ids())), id: 'look-1' };
  const looks = parseLooks([entry, { nope: true }, { ...entry, id: '<bad>' }], ids('n'));
  assert.deepEqual(
    looks.map((l) => l.id),
    ['look-1', 'n1'],
  );
  assert.equal(parseLooks(Array(20).fill(entry), ids()).length, MY_LOOKS_MAX);
  assert.deepEqual(parseLooks('x', ids()), []);
});
