/**
 * The languages of the app's own texts and which one this device uses: the one chosen
 * before, else the browser's if the app has it, else English. The pattern stays English.
 * @module ui/i18n/languages
 */
import de from '../locales/de.json' with { type: 'json' };

/** @typedef {{code: string, name: string, messages: Record<string, string>}} Language */

/** English first: the original every translation falls back to. */
export const LANGUAGES = Object.freeze([
  { code: 'en', name: 'English', messages: {} },
  { code: 'de', name: 'Deutsch', messages: de },
]);

/** localStorage key of the chosen language. */
const LANGUAGE_KEY = 'amigurumi-designer/language';

/**
 * @param {unknown} code
 * @returns {Language|undefined}
 */
export const languageOf = (code) => LANGUAGES.find((l) => l.code === code);

/**
 * The language to use.
 * @param {unknown} stored the code chosen before (anything: it comes from storage)
 * @param {readonly string[]} [preferred] the browser's languages, best first (`de-AT`, `en`)
 * @returns {string} a code of LANGUAGES
 */
export function pickLanguage(stored, preferred = []) {
  if (languageOf(stored)) return /** @type {string} */ (stored);
  for (const tag of preferred) {
    const found = languageOf(String(tag).toLowerCase().split('-')[0]);
    if (found) return found.code;
  }
  return 'en';
}

/** @returns {string} the language of this device; English outside a browser (tests) */
export function currentLanguage() {
  if (typeof document === 'undefined') return 'en';
  let stored = null;
  try {
    stored = localStorage.getItem(LANGUAGE_KEY);
  } catch {
    // Storage blocked: the browser's language.
  }
  return pickLanguage(stored, navigator.languages ?? [navigator.language]);
}

/**
 * Remember the chosen language on this device.
 * @param {string} code
 * @returns {boolean} whether it could be kept
 */
export function storeLanguage(code) {
  try {
    localStorage.setItem(LANGUAGE_KEY, code);
    return true;
  } catch {
    return false;
  }
}
