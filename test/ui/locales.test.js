import test from 'node:test';
import assert from 'node:assert/strict';
import { checkTranslation } from '../../src/ui/i18n/choices.js';
import { compile, flatten } from '../../src/ui/i18n/i18n.js';
import { LANGUAGES } from '../../src/ui/i18n/languages.js';
import { MESSAGES } from '../../src/ui/strings.js';

const english = flatten(MESSAGES);

test('every English text is a message that parses', () => {
  for (const [key, message] of Object.entries(english)) {
    assert.ok(compile(message, 'en'), `${key}: ${message}`);
  }
});

for (const { code, messages } of LANGUAGES.slice(1)) {
  test(`${code}: every translation is of an English text and passes the Translate checks`, () => {
    for (const [key, message] of Object.entries(messages)) {
      assert.ok(key in english, `${key} is not an English text`);
      const problems = checkTranslation(message, english[key], code);
      assert.deepEqual(problems, [], `${key}: ${message}`);
    }
  });
}
