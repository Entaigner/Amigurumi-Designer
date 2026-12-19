import test from 'node:test';
import assert from 'node:assert/strict';
import { searchHelp } from '../../src/ui/help-search.js';
import { STRINGS } from '../../src/ui/strings.js';

const articles = [
  { id: 'a', title: 'Yarns', text: 'Change the colour of a yarn.' },
  { id: 'b', title: 'Fill', text: 'Crochet a part in one yarn.' },
  { id: 'c', title: 'Häkeln', text: 'Stripes and more.' },
];
const ids = (query) => searchHelp(articles, query).map((a) => a.id);

test('an empty search shows every description, in order', () => {
  assert.deepEqual(ids(''), ['a', 'b', 'c']);
  assert.deepEqual(ids('   '), ['a', 'b', 'c']);
});

test('a search finds words in title and text, whatever the capitals', () => {
  assert.deepEqual(ids('STRIPES'), ['c']);
  assert.deepEqual(ids('nothing like this'), []);
});

test('every word must occur', () => {
  assert.deepEqual(ids('colour yarn'), ['a']);
  assert.deepEqual(ids('colour fill'), []);
});

test('titles come first', () => {
  assert.deepEqual(ids('fill'), ['b']);
  assert.deepEqual(ids('yarn'), ['a', 'b']);
  const later = [articles[1], articles[0]];
  assert.deepEqual(
    searchHelp(later, 'yarn').map((a) => a.id),
    ['a', 'b'],
  );
});

test('accents do not matter', () => {
  assert.deepEqual(ids('hakeln'), ['c']);
  assert.deepEqual(ids('häkeln'), ['c']);
});

test('every description has a title and a text', () => {
  const all = Object.values(STRINGS.help.articles);
  assert.ok(all.length >= 30);
  for (const a of all) assert.ok(a.title && a.text, JSON.stringify(a));
});
