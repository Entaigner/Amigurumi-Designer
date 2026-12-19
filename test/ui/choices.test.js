import test from 'node:test';
import assert from 'node:assert/strict';
import {
  casesFor,
  checkTranslation,
  fits,
  joinChoice,
  sampleValues,
  splitChoice,
} from '../../src/ui/i18n/choices.js';

test('splitChoice gives the cases of a message that is one choice', () => {
  assert.deepEqual(splitChoice('{n, plural, one {# part} other {# parts}}'), {
    name: 'n',
    kind: 'plural',
    options: [
      ['one', '# part'],
      ['other', '# parts'],
    ],
  });
  assert.deepEqual(splitChoice(' {lean, select, up {It {x} stands.} other {No}} ').options, [
    ['up', 'It {x} stands.'],
    ['other', 'No'],
  ]);
  assert.deepEqual(splitChoice('{n, plural, =0 {none} other {#}}').options[0], ['=0', 'none']);
  assert.equal(splitChoice('{n, selectordinal, one {#st} other {#th}}').kind, 'selectordinal');
  assert.deepEqual(splitChoice("{n, plural, other {a '{' b}}").options, [['other', "a '{' b"]]);
  for (const not of ['Hello', '{name}', '{n, plural, one {x}} more', 'x {n, plural, other {y}}']) {
    assert.equal(splitChoice(not), null, not);
  }
});

test('joinChoice puts the cases back and leaves empty ones out', () => {
  const choice = {
    name: 'n',
    kind: 'plural',
    options: [
      ['one', '# Teil'],
      ['few', ' '],
      ['other', '# Teile'],
    ],
  };
  assert.equal(joinChoice(choice), '{n, plural, one {# Teil} other {# Teile}}');
  const msg = '{k, select, a {A {x}} other {B}}';
  assert.equal(joinChoice(splitChoice(msg)), msg);
});

test('casesFor: the language’s own number cases, exact numbers first; options for a select', () => {
  assert.deepEqual(casesFor('plural', 'de', ['one', 'other']), ['one', 'other']);
  assert.deepEqual(casesFor('plural', 'pl', ['one', 'other']), ['one', 'few', 'many', 'other']);
  assert.deepEqual(casesFor('plural', 'de', ['one', 'other'], ['=10', '=0']), [
    '=0',
    '=10',
    'one',
    'other',
  ]);
  assert.deepEqual(casesFor('selectordinal', 'en', ['other']), ['one', 'two', 'few', 'other']);
  assert.deepEqual(casesFor('select', 'de', ['other', 'up', 'down']), ['up', 'down', 'other']);
});

test('fits: which ways of showing a value match the English', () => {
  assert.ok(fits('text', 'text') && fits('text', 'number') && fits('plural', 'number'));
  assert.ok(fits('number', 'plural') && fits('plural', 'text'));
  assert.ok(!fits('text', 'plural') && !fits('select', 'text') && !fits('plural', 'select'));
});

test('checkTranslation: unreadable, missing other, unknown, wrong kind block; missing warns', () => {
  const en = '{name} has {n, plural, one {# part} other {# parts}}';
  assert.deepEqual(checkTranslation('', en, 'de'), []);
  assert.deepEqual(
    checkTranslation('{name} hat {n, plural, one {# Teil} other {# Teile}}', en, 'de'),
    [],
  );
  assert.deepEqual(checkTranslation('{name hat', en, 'de'), [{ kind: 'unreadable' }]);
  assert.deepEqual(checkTranslation('{n, plural, one {x}}', en, 'de'), [{ kind: 'needOther' }]);
  assert.deepEqual(checkTranslation('{who} {n, number}', en, 'de'), [
    { kind: 'unknown', name: 'who' },
    { kind: 'missing', name: 'name' },
  ]);
  assert.deepEqual(checkTranslation('{name, select, a {A} other {B}} {n}', en, 'de'), [
    { kind: 'wrongKind', name: 'name' },
  ]);
});

test('sampleValues fills every value', () => {
  assert.deepEqual(sampleValues('{name} {n, plural, other {#}} {k, select, up {} other {}}', 3), {
    name: 'name',
    n: 3,
    k: 'up',
  });
});
