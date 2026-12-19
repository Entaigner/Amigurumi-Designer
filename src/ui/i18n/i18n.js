/**
 * Translating the app's own texts. Every text is an ICU MessageFormat message
 * (`{name}`, `{n, number}`, `{n, plural, one {# part} other {# parts}}` with the plural rules of
 * each language, `{kind, select, …}`, `selectordinal`), formatted by FormatJS. A translation that
 * is missing or broken falls back to English. Pure: no DOM, no storage.
 * @module ui/i18n/i18n
 */
import { IntlMessageFormat } from 'intl-messageformat';
import { MARK_RE, stripMarks } from '../../core/text-marks.js';

export { stripMarks };

/**
 * @typedef {{[key: string]: string | Messages | (string | Messages)[]}} Messages a tree of
 *   messages (arrays are lists of texts, keyed by their index)
 * @typedef {Record<string, string|number|null|undefined>} Values what fills a message's arguments
 * @typedef {{name: string, kind: 'text'|'number'|'plural'|'select'|'selectordinal',
 *   options?: string[]}} Argument an argument of a message; `options` of a select or plural
 * @typedef {object} Translator
 * @property {string} lang
 * @property {(key: string, values?: Values) => string} t the text for `key`
 * @property {(items: string[]) => string} listOr "a, b or c" in this language
 * @property {(key: string) => string|undefined} own this language's message for `key`, if any
 * @property {(key: string, message: string) => void} update use `message` for `key` from now on
 *   (empty: none, English shows)
 */

/** Parts of a parsed message (FormatJS `TYPE`). */
const PART = Object.freeze({ argument: 1, number: 2, select: 5, plural: 6 });
/** Messages are plain text, never markup: `<` is a letter. */
const FORMAT_OPTIONS = Object.freeze({ ignoreTag: true });
/**
 * Invisible marks around a translated text while translating: open + the id in
 * bits + middle, the text, close. All are zero-width characters that browsers don't draw.
 */
const MARK = Object.freeze({
  open: '\u2063',
  mid: '\u2064',
  close: '\u2062',
  bits: ['\u200b', '\u200c'],
});

/**
 * Every message of a tree by its path: `group.started`, `help.rule.0`.
 * @param {Messages | (string | Messages)[]} tree
 * @param {string} [prefix]
 * @returns {Record<string, string>}
 */
export function flatten(tree, prefix = '') {
  const out = {};
  for (const [k, v] of Object.entries(tree)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (typeof v === 'string') out[key] = v;
    else Object.assign(out, flatten(v, key));
  }
  return out;
}

/**
 * A parsed message, or null when it isn't one or doesn't parse.
 * @param {unknown} message
 * @param {string} lang
 * @returns {IntlMessageFormat|null}
 */
export function compile(message, lang) {
  if (typeof message !== 'string') return null;
  try {
    return new IntlMessageFormat(message, lang, undefined, FORMAT_OPTIONS);
  } catch {
    return null;
  }
}

/**
 * The arguments of a message, in the order they first appear (nested ones too).
 * @param {string} message a message that parses
 * @returns {Argument[]}
 */
export function argumentsOf(message) {
  const found = new Map();
  const walk = (parts) => {
    for (const p of parts) {
      if (p.type === PART.argument && !found.has(p.value)) {
        found.set(p.value, { name: p.value, kind: 'text' });
      } else if (p.type === PART.number && !found.has(p.value)) {
        found.set(p.value, { name: p.value, kind: 'number' });
      } else if (p.type === PART.select || p.type === PART.plural) {
        const kind =
          p.type === PART.select
            ? 'select'
            : p.pluralType === 'ordinal'
              ? 'selectordinal'
              : 'plural';
        if (!found.has(p.value) || found.get(p.value).kind === 'text') {
          found.set(p.value, { name: p.value, kind, options: Object.keys(p.options) });
        }
        for (const option of Object.values(p.options)) walk(option.value);
      }
    }
  };
  walk(compile(message, 'en')?.getAst() ?? []);
  return [...found.values()];
}

/**
 * @param {{lang: string, base: Record<string, string>, extra?: Record<string, string>,
 *   onFormat?: (key: string, values: Values|undefined, text: string) => string}} o `base` the
 *   English messages, `extra` this language's (missing ones fall back to English); `onFormat` may
 *   change every formatted text (translation mode marks them)
 * @returns {Translator}
 */
export function createTranslator({ lang, base, extra = {}, onFormat }) {
  const cache = new Map();
  const messages = { ...extra };
  const formats = (key) => {
    if (!cache.has(key)) {
      if (!(key in base)) throw new Error(`No message called ${key}`);
      const own = key in messages ? compile(messages[key], lang) : null;
      const english = compile(base[key], 'en');
      if (!english) throw new Error(`The English text ${key} can't be read`);
      cache.set(key, [own, english].filter(Boolean));
    }
    return cache.get(key);
  };
  const list = new Intl.ListFormat(lang, { type: 'disjunction' });
  return {
    lang,
    t(key, values) {
      const [own, english] = formats(key);
      let text;
      try {
        text = String(own.format(values));
      } catch (e) {
        // A translation that can't be filled with these values: English instead. English that
        // can't be filled is a mistake in the app, so it isn't hidden.
        if (!english) throw e;
        text = String(english.format(values));
      }
      return onFormat ? onFormat(key, values, text) : text;
    },
    listOr: (items) => list.format(items),
    own: (key) => messages[key],
    update(key, message) {
      if (message) messages[key] = message;
      else delete messages[key];
      cache.delete(key);
    },
  };
}

/**
 * `text` with invisible marks around it, so a tap on it can tell which message it is.
 * @param {number} id a whole number ≥ 0
 * @param {string} text
 * @returns {string}
 */
export function mark(id, text) {
  const bits = [...id.toString(2)].map((b) => MARK.bits[Number(b)]).join('');
  return `${MARK.open}${bits}${MARK.mid}${text}${MARK.close}`;
}

/**
 * The ids of the marked texts in `text`, outer ones before the texts inside them.
 * @param {string} text
 * @returns {number[]}
 */
export function findMarks(text) {
  return [...text.matchAll(MARK_RE)].filter((m) => m[1]).map((m) => markId(m[1]));
}

/**
 * @param {string} text
 * @returns {string} `text` without marks
 */

/**
 * `text` with some marked texts written anew.
 * @param {string} text
 * @param {(id: number) => string|null} fresh the new text (marked again) for a mark, or null to
 *   keep it
 * @returns {string}
 */
export function replaceMarked(text, fresh) {
  const out = [];
  const open = [];
  let at = 0;
  for (const m of text.matchAll(MARK_RE)) {
    out.push(text.slice(at, m.index));
    at = m.index + m[0].length;
    if (m[1]) {
      open.push({ id: markId(m[1]), from: out.length });
      out.push(m[0]);
      continue;
    }
    const frame = open.pop();
    const next = frame ? fresh(frame.id) : null;
    if (next === null) {
      out.push(m[0]);
      continue;
    }
    out.length = frame.from;
    out.push(next);
  }
  out.push(text.slice(at));
  return out.join('');
}

/** @param {string} bits the bit characters of a mark */
const markId = (bits) => parseInt([...bits].map((c) => MARK.bits.indexOf(c)).join(''), 2);

/**
 * The messages as the app uses them: a message without arguments is its text, one with
 * arguments a function of their values (`STRINGS.group.started({name, where})`).
 * @param {Messages | (string | Messages)[]} tree
 * @param {Translator} translator
 * @param {{live?: boolean, prefix?: string}} [o] `live`: a text is formatted on every read, so a
 *   changed translation shows the next time it is read (translating)
 * @returns {any}
 */
export function buildStrings(tree, translator, { live = false, prefix = '' } = {}) {
  const out = Array.isArray(tree) ? [] : {};
  for (const [k, v] of Object.entries(tree)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (typeof v !== 'string') out[k] = buildStrings(v, translator, { live, prefix: key });
    else if (argumentsOf(v).length)
      out[k] = (/** @type {Values} */ values) => translator.t(key, values);
    else if (live)
      Object.defineProperty(out, k, { get: () => translator.t(key), enumerable: true });
    else out[k] = translator.t(key);
  }
  return Object.freeze(out);
}
