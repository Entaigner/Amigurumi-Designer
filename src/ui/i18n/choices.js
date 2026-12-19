/**
 * Helpers of the Translate dialog, pure: a message that is one choice
 * (`{n, plural, one {…} other {…}}`) split into one box per case and joined again, the cases a
 * language needs, and the checks of a translation against its English original.
 * @module ui/i18n/choices
 */
import { IntlMessageFormat } from 'intl-messageformat';
import { argumentsOf } from './i18n.js';

/**
 * @typedef {'plural'|'select'|'selectordinal'} ChoiceKind
 * @typedef {{name: string, kind: ChoiceKind, options: [string, string][]}} Choice a choice and
 *   its cases in order: `['one', '# part']`
 * @typedef {{kind: 'unreadable'|'needOther'|'unknown'|'wrongKind'|'missing', name?: string}}
 *   Problem `missing` is only a warning; the others block saving
 */

/** CLDR order of the plural cases. */
const CATEGORY_ORDER = ['zero', 'one', 'two', 'few', 'many', 'other'];
const HEAD = /^\{\s*([\p{L}\p{N}_]+)\s*,\s*(plural|selectordinal|select)\s*,/u;
const CASE = /^\s*(=?[\p{L}\p{N}_]+)\s*\{/u;

/**
 * Index of the `}` that closes the `{` at `open`, or -1. Quoted text ('{') is skipped.
 * @param {string} s
 * @param {number} open
 */
function closing(s, open) {
  let depth = 0;
  for (let i = open; i < s.length; i++) {
    const c = s[i];
    if (c === "'" && (s[i + 1] === '{' || s[i + 1] === '}')) {
      const end = s.indexOf("'", i + 1);
      if (end < 0) return -1;
      i = end;
    } else if (c === '{') depth++;
    else if (c === '}' && --depth === 0) return i;
  }
  return -1;
}

/**
 * The cases of a message that is one choice and nothing else, or null.
 * @param {string} message
 * @returns {Choice|null}
 */
export function splitChoice(message) {
  const s = message.trim();
  const head = HEAD.exec(s);
  if (!head || closing(s, 0) !== s.length - 1) return null;
  const end = s.length - 1;
  const options = [];
  let i = head[0].length;
  while (s.slice(i, end).trim()) {
    const m = CASE.exec(s.slice(i, end));
    if (!m) return null;
    const open = i + m[0].length - 1;
    const close = closing(s, open);
    if (close < 0 || close >= end) return null;
    options.push(/** @type {[string, string]} */ ([m[1], s.slice(open + 1, close)]));
    i = close + 1;
  }
  return options.length
    ? { name: head[1], kind: /** @type {ChoiceKind} */ (head[2]), options }
    : null;
}

/**
 * The message of a choice; cases with an empty text are left out.
 * @param {Choice} choice
 * @returns {string}
 */
export function joinChoice({ name, kind, options }) {
  const cases = options.filter(([, text]) => text.trim()).map(([k, text]) => `${k} {${text}}`);
  return `{${name}, ${kind}, ${cases.join(' ')}}`;
}

/**
 * The cases to offer for a choice in `lang`: for numbers the language's own (German: one, other;
 * Polish: one, few, many, other) after any exact numbers (`=0`); for a select the English ones.
 * @param {ChoiceKind} kind
 * @param {string} lang
 * @param {string[]} english the English cases
 * @param {string[]} [own] the cases of the translation so far
 * @returns {string[]}
 */
export function casesFor(kind, lang, english, own = []) {
  const all = [...new Set([...english, ...own])];
  if (kind === 'select') return [...all.filter((k) => k !== 'other'), 'other'];
  const type = kind === 'plural' ? 'cardinal' : 'ordinal';
  const named = new Intl.PluralRules(lang, { type }).resolvedOptions().pluralCategories;
  const exact = all.filter((k) => k.startsWith('=')).sort((a, b) => a.slice(1) - b.slice(1));
  return [...exact, ...CATEGORY_ORDER.filter((k) => named.includes(k))];
}

/**
 * Whether a value shown as `own` in a translation fits what the English does with it: the same,
 * a text shown as a number, or a number shown another way (as a number, a text, a plural).
 * @param {string} english kind in the English
 * @param {string} own kind in the translation
 */
export function fits(english, own) {
  const numeric = ['number', 'plural', 'selectordinal'];
  if (english === own) return true;
  if (english === 'text') return own === 'number';
  return numeric.includes(english) && (numeric.includes(own) || own === 'text');
}

/**
 * What is wrong with a translation (an empty one is fine: English shows).
 * @param {string} message the translation
 * @param {string} english its English original
 * @param {string} lang
 * @returns {Problem[]}
 */
export function checkTranslation(message, english, lang) {
  if (!message.trim()) return [];
  try {
    new IntlMessageFormat(message, lang, undefined, { ignoreTag: true });
  } catch (e) {
    return [{ kind: /MISSING_OTHER_CLAUSE/.test(e.message) ? 'needOther' : 'unreadable' }];
  }
  const base = new Map(argumentsOf(english).map((a) => [a.name, a.kind]));
  const own = argumentsOf(message);
  const problems = [];
  for (const a of own) {
    if (!base.has(a.name)) problems.push({ kind: 'unknown', name: a.name });
    else if (!fits(base.get(a.name), a.kind)) problems.push({ kind: 'wrongKind', name: a.name });
  }
  for (const name of base.keys()) {
    if (!own.some((a) => a.name === name)) problems.push({ kind: 'missing', name });
  }
  return problems;
}

/**
 * Sample values to show a message with: texts get their name, numbers 1 or `n`, a select its
 * first case.
 * @param {string} message
 * @param {number} [n]
 * @returns {Record<string, string|number>}
 */
export function sampleValues(message, n = 1) {
  return Object.fromEntries(
    argumentsOf(message).map((a) => [
      a.name,
      a.kind === 'text' ? a.name : a.kind === 'select' ? a.options[0] : n,
    ]),
  );
}
