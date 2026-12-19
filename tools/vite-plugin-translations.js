/**
 * Dev-server side of the translating setup: `POST /__translations {lang, key,
 * message}` writes the translation into `src/ui/locales/<lang>.json`. Only in `vite` (serve) with
 * `VITE_TRANSLATE=true`; a build never has it.
 * @module tools/vite-plugin-translations
 */
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const SAVE_PATH = '/__translations';
/** Largest request body taken (bytes): one message is far smaller. */
const MAX_BODY = 64 * 1024;

/**
 * A language file with `key` set to `message` (empty: removed), keys sorted.
 * @param {Record<string, string>} catalog
 * @param {string} key
 * @param {string} message
 * @returns {Record<string, string>}
 */
export function updateCatalog(catalog, key, message) {
  const next = { ...catalog, [key]: message };
  if (!message) delete next[key];
  return Object.fromEntries(Object.entries(next).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
}

/**
 * @typedef {object} AppTexts what the plugin needs from the app
 * @property {Record<string, string>} english the English messages by key
 * @property {string[]} languages the language codes
 * @property {typeof import('../src/ui/i18n/choices.js').checkTranslation} check
 */

/**
 * The app's texts and checks. Loaded when first needed, by a path the config bundler doesn't
 * follow: a static import would make the language files part of the config, and saving one
 * would restart the server and reload the page.
 * @param {string} root
 * @returns {Promise<AppTexts>}
 */
export async function loadAppTexts(root) {
  const load = (path) => import(pathToFileURL(join(root, path)).href);
  const [{ checkTranslation }, { flatten }, { LANGUAGES }, { MESSAGES }] = await Promise.all([
    load('src/ui/i18n/choices.js'),
    load('src/ui/i18n/i18n.js'),
    load('src/ui/i18n/languages.js'),
    load('src/ui/strings.js'),
  ]);
  return {
    english: flatten(MESSAGES),
    languages: LANGUAGES.map((l) => l.code),
    check: checkTranslation,
  };
}

/**
 * What is wrong with a request, or null.
 * @param {unknown} body
 * @param {AppTexts} app
 * @returns {string|null}
 */
export function requestProblem(body, { english, languages, check }) {
  if (!body || typeof body !== 'object') return 'not an object';
  const { lang, key, message } = /** @type {Record<string, unknown>} */ (body);
  if (lang === 'en' || !languages.includes(lang)) return `unknown language ${lang}`;
  if (typeof key !== 'string' || !Object.hasOwn(english, key)) return `unknown text ${key}`;
  if (typeof message !== 'string') return 'message is not a text';
  const blocking = check(message, english[key], lang).filter((p) => p.kind !== 'missing');
  return blocking.length ? `message: ${blocking.map((p) => p.kind).join(', ')}` : null;
}

/** @param {import('node:http').IncomingMessage} req */
async function readJson(req) {
  let text = '';
  for await (const chunk of req) {
    text += chunk;
    if (text.length > MAX_BODY) throw new Error('too long');
  }
  return JSON.parse(text);
}

/**
 * @param {{root: string}} o `root`: the project folder (where `src/` is)
 * @returns {import('vite').Plugin}
 */
export function translationsPlugin({ root }) {
  const locales = join(root, 'src', 'ui', 'locales');
  let app = null;
  return {
    name: 'translations',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use(SAVE_PATH, async (req, res) => {
        const reply = (status, text) => {
          res.statusCode = status;
          res.setHeader('Content-Type', 'text/plain; charset=utf-8');
          res.end(text);
        };
        if (req.method !== 'POST') return reply(405, 'POST only');
        try {
          const body = await readJson(req);
          app ??= await loadAppTexts(root);
          const problem = requestProblem(body, app);
          if (problem) return reply(400, problem);
          const file = join(locales, `${body.lang}.json`);
          const catalog = JSON.parse(await readFile(file, 'utf8'));
          const next = updateCatalog(catalog, body.key, body.message.trim());
          await writeFile(file, `${JSON.stringify(next, null, 2)}\n`);
          reply(200, 'saved');
        } catch (e) {
          reply(400, e.message);
        }
      });
    },
    // The page already shows a saved translation; reloading it would lose the design's undo steps.
    handleHotUpdate({ file }) {
      if (file.replaceAll('\\', '/').includes('/src/ui/locales/')) return [];
    },
  };
}
