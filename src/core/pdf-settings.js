/**
 * The maker's PDF choices (look, name, shop, logo, accent colour). They are the same for every
 * design, so they are kept on the device, not in the design; anything read back is untrusted.
 * @module core/pdf-settings
 */

/**
 * @typedef {'classic'|'playful'|'simple'|'storybook'|'poster'|'toyFirst'|'notebook'|'compact'} PdfStyleKey
 * @typedef {object} PdfSettings
 * @property {PdfStyleKey} style
 * @property {string} author
 * @property {string} shop
 * @property {string} accent '#rrggbb'
 * @property {string|null} logo PNG or JPEG data URL
 */

export const PDF_STYLE_KEYS = Object.freeze([
  'classic',
  'playful',
  'simple',
  'storybook',
  'poster',
  'toyFirst',
  'notebook',
  'compact',
]);
/** @type {Readonly<PdfSettings>} */
export const DEFAULT_PDF_SETTINGS = Object.freeze({
  style: 'classic',
  author: '',
  shop: '',
  accent: '#c75b7a',
  logo: null,
});
const AUTHOR_MAX = 60;
const SHOP_MAX = 100;
/** Longest logo data URL kept (a 400 px picture fits easily). */
export const LOGO_MAX_CHARS = 400_000;

const COLOR = /^#[0-9a-f]{6}$/i;
const LOGO = /^data:image\/(png|jpeg);base64,[A-Za-z0-9+/=]+$/;

/**
 * @param {unknown} raw e.g. parsed from storage
 * @returns {PdfSettings}
 */
export function parsePdfSettings(raw) {
  const s = raw && typeof raw === 'object' ? /** @type {Record<string, unknown>} */ (raw) : {};
  const text = (value, max) => (typeof value === 'string' ? value.trim().slice(0, max) : '');
  return {
    style: PDF_STYLE_KEYS.includes(/** @type {any} */ (s.style))
      ? /** @type {PdfStyleKey} */ (s.style)
      : DEFAULT_PDF_SETTINGS.style,
    author: text(s.author, AUTHOR_MAX),
    shop: text(s.shop, SHOP_MAX),
    accent:
      typeof s.accent === 'string' && COLOR.test(s.accent)
        ? s.accent.toLowerCase()
        : DEFAULT_PDF_SETTINGS.accent,
    logo:
      typeof s.logo === 'string' && s.logo.length <= LOGO_MAX_CHARS && LOGO.test(s.logo)
        ? s.logo
        : null,
  };
}
