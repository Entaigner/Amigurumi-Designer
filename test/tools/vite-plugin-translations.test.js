import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { checkTranslation } from '../../src/ui/i18n/choices.js';
import {
  loadAppTexts,
  requestProblem,
  updateCatalog,
} from '../../tools/vite-plugin-translations.js';

const APP = {
  english: { 'a.b': 'Hello', 'a.c': '{n, plural, one {# part} other {# parts}}' },
  languages: ['en', 'de'],
  check: checkTranslation,
};

test('updateCatalog sets, replaces and removes, keys sorted', () => {
  const next = updateCatalog({ z: 'Z', 'a.b': 'Hallo' }, 'a.c', '{n} Teile');
  assert.deepEqual(Object.keys(next), ['a.b', 'a.c', 'z']);
  assert.equal(updateCatalog(next, 'a.b', 'Servus')['a.b'], 'Servus');
  assert.ok(!('a.b' in updateCatalog(next, 'a.b', '')));
});

test('requestProblem takes only known languages, known texts and messages that fit', () => {
  assert.equal(requestProblem({ lang: 'de', key: 'a.b', message: 'Hallo' }, APP), null);
  assert.equal(requestProblem({ lang: 'de', key: 'a.b', message: '' }, APP), null);
  assert.match(requestProblem({ lang: 'en', key: 'a.b', message: 'x' }, APP), /language/);
  assert.match(requestProblem({ lang: 'xx', key: 'a.b', message: 'x' }, APP), /language/);
  assert.match(requestProblem({ lang: 'de', key: 'toString', message: 'x' }, APP), /text/);
  assert.match(requestProblem({ lang: 'de', key: 'a.b', message: 3 }, APP), /not a text/);
  assert.match(requestProblem({ lang: 'de', key: 'a.b', message: '{x' }, APP), /unreadable/);
  assert.match(requestProblem({ lang: 'de', key: 'a.b', message: '{who}' }, APP), /unknown/);
  assert.match(requestProblem(null, APP), /object/);
});

test('loadAppTexts reads the app’s English texts and languages', async () => {
  const app = await loadAppTexts(fileURLToPath(new URL('../..', import.meta.url)));
  assert.equal(app.english['menubar.undo'], 'Undo');
  assert.deepEqual(app.languages, ['en', 'de']);
  assert.equal(app.check, checkTranslation);
});
