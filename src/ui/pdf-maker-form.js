/**
 * Look → About you… in the PDF designer: the maker's name, shop, logo and accent colour.
 * They are the maker's, the same for every design, so they are kept on this device.
 * @module ui/pdf-maker-form
 */
import { LOGO_MAX_CHARS, parsePdfSettings } from '../core/pdf-settings.js';
import { escapeHtml as esc } from './dom.js';
import { closeOverlay, openOverlay } from './overlay.js';
import { shrinkPicture } from './pictures.js';
import { STRINGS } from './strings.js';

/** localStorage key of the maker's PDF choices. */
const PDF_SETTINGS_KEY = 'amigurumi-designer/pdf';
/** Longest side of a logo picture, in pixels. */
const LOGO_MAX_PX = 400;

/** @returns {import('../core/pdf-settings.js').PdfSettings} */
export function loadMakerInfo() {
  try {
    return parsePdfSettings(JSON.parse(localStorage.getItem(PDF_SETTINGS_KEY) || 'null'));
  } catch {
    return parsePdfSettings(null);
  }
}

/**
 * Keep changed choices on the device.
 * @param {Partial<import('../core/pdf-settings.js').PdfSettings>} patch
 * @returns {import('../core/pdf-settings.js').PdfSettings} all choices after the change
 */
export function saveMakerInfo(patch) {
  const settings = parsePdfSettings({ ...loadMakerInfo(), ...patch });
  try {
    localStorage.setItem(PDF_SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Storage full or blocked: the choices last until the page is closed.
  }
  return settings;
}

/**
 * @param {HTMLElement} overlay
 * @param {object} o
 * @param {{color: string, name: string}[]} o.accents colours to choose from
 * @param {() => void} o.onChange after every change (already kept)
 */
export function showMakerForm(overlay, { accents, onChange }) {
  const s = STRINGS.pdf.maker;
  let settings = loadMakerInfo();
  const swatches = accents
    .map(
      (a) =>
        `<button type="button" class="swatch-pick" data-accent="${esc(a.color)}" aria-label="${esc(a.name)}" title="${esc(a.name)}" style="background:${esc(a.color)}"></button>`,
    )
    .join('');
  const close = () => closeOverlay(overlay);
  const card = openOverlay(
    overlay,
    `<h2>${esc(s.title)}</h2>
    <p class="muted">${esc(s.intro)}</p>
    <label class="field"><span>${esc(s.author)}</span><input type="text" data-author maxlength="60" enterkeyhint="done" /></label>
    <label class="field"><span>${esc(s.shop)}</span><input type="text" data-shop maxlength="100" enterkeyhint="done" /></label>
    <div class="field"><span>${esc(s.logo)}</span>
      <div class="pdf-row">
        <button type="button" data-action="logo">${esc(s.addLogo)}</button>
        <button type="button" data-action="removeLogo">${esc(s.removeLogo)}</button>
      </div>
      <p class="warn" data-bad-logo hidden>⚠ ${esc(s.badLogo)}</p>
      <input type="file" class="sr" accept="image/png,image/jpeg" data-logo-file tabindex="-1" aria-hidden="true" />
    </div>
    <div class="field"><span>${esc(s.accent)}</span><div class="swatches">${swatches}</div></div>
    <div class="pdf-actions"><button type="button" class="primary" data-action="close">${esc(s.done)}</button></div>`,
    { onClose: close, wide: true },
  );
  const q = (sel) => card.querySelector(sel);
  const author = /** @type {HTMLInputElement} */ (q('[data-author]'));
  const shop = /** @type {HTMLInputElement} */ (q('[data-shop]'));
  const logoFile = /** @type {HTMLInputElement} */ (q('[data-logo-file]'));
  author.value = settings.author;
  shop.value = settings.shop;

  function show() {
    for (const b of card.querySelectorAll('[data-accent]')) {
      b.setAttribute('aria-pressed', String(b.dataset.accent === settings.accent));
    }
    q('[data-action=removeLogo]').hidden = !settings.logo;
  }
  function change(patch) {
    settings = saveMakerInfo(patch);
    show();
    onChange();
  }

  card.onclick = (e) => {
    const t = /** @type {HTMLElement} */ (e.target);
    const accent = t.closest('[data-accent]');
    if (accent) change({ accent: accent.dataset.accent });
    const action = t.closest('[data-action]')?.dataset.action;
    if (action === 'close') close();
    if (action === 'logo') logoFile.click();
    if (action === 'removeLogo') change({ logo: null });
  };
  author.oninput = () => change({ author: author.value });
  shop.oninput = () => change({ shop: shop.value });
  logoFile.onchange = async () => {
    const file = logoFile.files[0];
    logoFile.value = '';
    if (!file) return;
    const url = await shrinkPicture(file, LOGO_MAX_PX, LOGO_MAX_CHARS, true);
    q('[data-bad-logo]').hidden = !!url;
    if (url) change({ logo: url });
  };
  show();
}
