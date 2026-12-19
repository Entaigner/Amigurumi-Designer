import test from 'node:test';
import assert from 'node:assert/strict';
import {
  argumentsOf,
  buildStrings,
  compile,
  createTranslator,
  findMarks,
  flatten,
  mark,
  replaceMarked,
  stripMarks,
} from '../../src/ui/i18n/i18n.js';
import { createMarks } from '../../src/ui/i18n/marks.js';

const BASE = {
  hello: 'Hello',
  named: '{name} is done',
  parts: '{n, plural, one {# part} other {# parts}}',
  zero: '{n, plural, =0 {no parts} one {# part} other {# parts}}',
  kind: '{kind, select, ball {a ball} other {a shape}}',
  place: '{n, selectordinal, one {#st} two {#nd} few {#rd} other {#th}}',
  nested: '{lean, select, leans {It leans {towards}.} other {It stays.}}',
  count: '{n, number} stitches',
};

test('flatten keys messages by their path, lists by index', () => {
  assert.deepEqual(flatten({ a: 'A', b: { c: 'C', d: ['x', ['y', 'z']] } }), {
    a: 'A',
    'b.c': 'C',
    'b.d.0': 'x',
    'b.d.1.0': 'y',
    'b.d.1.1': 'z',
  });
});

test('English: plain, values, plurals, exact numbers, choices, ordinals, nesting', () => {
  const { t } = createTranslator({ lang: 'en', base: BASE });
  assert.equal(t('hello'), 'Hello');
  assert.equal(t('named', { name: 'Body' }), 'Body is done');
  assert.equal(t('parts', { n: 1 }), '1 part');
  assert.equal(t('parts', { n: 5 }), '5 parts');
  assert.equal(t('zero', { n: 0 }), 'no parts');
  assert.equal(t('kind', { kind: 'ball' }), 'a ball');
  assert.equal(t('kind', { kind: 'egg' }), 'a shape');
  assert.equal(t('place', { n: 2 }), '2nd');
  assert.equal(t('place', { n: 13 }), '13th');
  assert.equal(t('nested', { lean: 'leans', towards: 'back' }), 'It leans back.');
  assert.equal(t('count', { n: 1234 }), '1,234 stitches');
  assert.equal(t('hello', undefined), 'Hello');
});

test('German and Polish use their own plural rules', () => {
  const de = createTranslator({
    lang: 'de',
    base: BASE,
    extra: { parts: '{n, plural, one {# Teil} other {# Teile}}', count: '{n, number} Maschen' },
  });
  assert.equal(de.t('parts', { n: 1 }), '1 Teil');
  assert.equal(de.t('parts', { n: 2 }), '2 Teile');
  assert.equal(de.t('count', { n: 1234 }), '1.234 Maschen');
  const pl = createTranslator({
    lang: 'pl',
    base: BASE,
    extra: {
      parts: '{n, plural, one {# część} few {# części} many {# części!} other {# części?}}',
    },
  });
  assert.equal(pl.t('parts', { n: 1 }), '1 część');
  assert.equal(pl.t('parts', { n: 3 }), '3 części');
  assert.equal(pl.t('parts', { n: 5 }), '5 części!');
  assert.equal(pl.t('parts', { n: 22 }), '22 części');
});

test('a missing or broken translation falls back to English', () => {
  const { t } = createTranslator({
    lang: 'de',
    base: BASE,
    extra: { hello: 'Hallo {', named: '{who} ist fertig' },
  });
  assert.equal(t('hello'), 'Hello'); // doesn't parse
  assert.equal(t('named', { name: 'Body' }), 'Body is done'); // can't be filled
  assert.equal(t('parts', { n: 2 }), '2 parts'); // missing
  assert.throws(() => t('nope'), /No message called nope/);
  assert.throws(() => t('named'), 'English that can’t be filled is a mistake');
});

test('onFormat sees every formatted text', () => {
  const seen = [];
  const { t } = createTranslator({
    lang: 'en',
    base: BASE,
    onFormat: (key, values, text) => {
      seen.push([key, values]);
      return `[${text}]`;
    },
  });
  assert.equal(t('named', { name: 'A' }), '[A is done]');
  assert.deepEqual(seen, [['named', { name: 'A' }]]);
});

test('listOr joins with "or" in the language', () => {
  assert.equal(createTranslator({ lang: 'en', base: BASE }).listOr(['a', 'b', 'c']), 'a, b, or c');
  assert.equal(createTranslator({ lang: 'de', base: BASE }).listOr(['a', 'b']), 'a oder b');
});

test('argumentsOf finds names and kinds, nested ones too', () => {
  assert.deepEqual(argumentsOf('Hello'), []);
  assert.deepEqual(argumentsOf(BASE.named), [{ name: 'name', kind: 'text' }]);
  assert.deepEqual(argumentsOf(BASE.zero), [
    { name: 'n', kind: 'plural', options: ['=0', 'one', 'other'] },
  ]);
  assert.deepEqual(argumentsOf(BASE.place)[0].kind, 'selectordinal');
  assert.deepEqual(argumentsOf(BASE.count), [{ name: 'n', kind: 'number' }]);
  assert.deepEqual(argumentsOf(BASE.nested), [
    { name: 'lean', kind: 'select', options: ['leans', 'other'] },
    { name: 'towards', kind: 'text' },
  ]);
});

test('compile gives null for what is not a message', () => {
  assert.equal(compile('a {', 'en'), null);
  assert.equal(compile(3, 'en'), null);
  assert.ok(compile('a <b> c', 'en'), 'a < is a letter, not markup');
});

test('buildStrings: texts stay texts, messages with values become functions', () => {
  const tree = { a: 'A', b: { c: '{n, plural, one {# x} other {# xs}}' }, l: ['one', ['two']] };
  const s = buildStrings(tree, createTranslator({ lang: 'en', base: flatten(tree) }));
  assert.equal(s.a, 'A');
  assert.equal(s.b.c({ n: 2 }), '2 xs');
  assert.deepEqual(s.l, ['one', ['two']]);
  assert.ok(Object.isFrozen(s) && Object.isFrozen(s.b));
});

test('marks: invisible, found again, nested, stripped and rewritten', () => {
  const inner = mark(5, 'Body');
  const text = `x ${mark(0, `Deleted ${inner}`)} ${mark(1234, 'Undo')}`;
  assert.equal(stripMarks(text), 'x Deleted Body Undo');
  assert.deepEqual(findMarks(text), [0, 5, 1234]);
  assert.equal(
    stripMarks(replaceMarked(text, (id) => (id === 5 ? mark(5, 'Kopf') : null))),
    'x Deleted Kopf Undo',
  );
  assert.equal(
    stripMarks(replaceMarked(text, (id) => (id === 0 ? 'Gelöscht' : null))),
    'x Gelöscht Undo',
  );
  assert.equal(
    replaceMarked('plain', () => 'never'),
    'plain',
  );
});

test('update: a new translation is used at once; empty brings English back', () => {
  const tr = createTranslator({ lang: 'de', base: BASE, extra: { hello: 'Hallo' } });
  assert.equal(tr.t('hello'), 'Hallo');
  tr.update('hello', 'Servus');
  assert.equal(tr.t('hello'), 'Servus');
  assert.equal(tr.own('hello'), 'Servus');
  tr.update('hello', '');
  assert.equal(tr.t('hello'), 'Hello');
  assert.equal(tr.own('hello'), undefined);
});

test('live strings read the newest translation', () => {
  const tree = { a: 'A', b: ['B'], c: '{n} C' };
  const tr = createTranslator({ lang: 'de', base: flatten(tree) });
  const s = buildStrings(tree, tr, { live: true });
  assert.equal(s.a, 'A');
  tr.update('a', 'Ä');
  tr.update('b.0', 'Bö');
  assert.equal(s.a, 'Ä');
  assert.deepEqual([...s.b], ['Bö']);
  assert.deepEqual(Object.keys(s), ['a', 'b', 'c']);
});

test('createMarks gives one id per message and values', () => {
  const { markText, entry } = createMarks();
  const a = markText('k', { n: 1 }, 'one');
  assert.equal(markText('k', { n: 1 }, 'one'), a);
  const b = markText('k', { n: 2 }, 'two');
  assert.deepEqual(findMarks(b), [1]);
  assert.deepEqual(entry(1), { key: 'k', values: { n: 2 } });
});
