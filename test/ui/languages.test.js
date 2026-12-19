import test from 'node:test';
import assert from 'node:assert/strict';
import {
  LANGUAGES,
  currentLanguage,
  languageOf,
  pickLanguage,
} from '../../src/ui/i18n/languages.js';

test('pickLanguage: the one chosen before, else the browser’s, else English', () => {
  assert.equal(pickLanguage('de', ['en-US']), 'de');
  assert.equal(pickLanguage(null, ['fr-FR', 'de-AT', 'en']), 'de');
  assert.equal(pickLanguage(undefined, ['DE']), 'de');
  assert.equal(pickLanguage('xx', ['en-GB']), 'en');
  assert.equal(pickLanguage('{"a":1}', ['fr', 'ja']), 'en');
  assert.equal(pickLanguage(null), 'en');
});

test('English comes first; every language has a code, a name in itself and messages', () => {
  assert.equal(LANGUAGES[0].code, 'en');
  for (const l of LANGUAGES) {
    assert.match(l.code, /^[a-z]{2}$/);
    assert.ok(l.name && typeof l.messages === 'object');
    assert.equal(languageOf(l.code), l);
  }
  assert.equal(languageOf('xx'), undefined);
});

test('outside a browser the texts are English', () => {
  assert.equal(currentLanguage(), 'en');
});
