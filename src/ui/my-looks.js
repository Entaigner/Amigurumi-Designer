/**
 * "My looks" on the device and as files, and the card that asks for a look's name.
 * @module ui/my-looks
 */
import { LOOK_NAME_MAX, lookData, parseLook, parseLooks } from '../core/pdf-look.js';
import { escapeHtml as esc } from './dom.js';
import { closeOverlay, openOverlay } from './overlay.js';
import { STRINGS } from './strings.js';

/** localStorage key of the maker's looks. */
const MY_LOOKS_KEY = 'amigurumi-designer/looks';

/**
 * @param {() => string} newId
 * @returns {import('../core/pdf-look.js').MyLook[]}
 */
export function loadMyLooks(newId) {
  try {
    return parseLooks(JSON.parse(localStorage.getItem(MY_LOOKS_KEY) || '[]'), newId);
  } catch {
    return [];
  }
}

/**
 * @param {import('../core/pdf-look.js').MyLook[]} looks
 * @returns {boolean} false when the device has no room for them
 */
export function saveMyLooks(looks) {
  try {
    const data = looks.map((look) => ({ ...lookData(look), id: look.id }));
    localStorage.setItem(MY_LOOKS_KEY, JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}

/**
 * @param {File} file
 * @param {() => string} newId
 * @returns {Promise<import('../core/pdf-look.js').MyLook|null>} null when it is not a look
 */
export async function readLookFile(file, newId) {
  try {
    return parseLook(JSON.parse(await file.text()), newId);
  } catch {
    return null;
  }
}

/**
 * Ask for a look's name.
 * @param {HTMLElement} overlay
 * @param {{title: string, name: string, action: string}} o the card's title, the suggested name
 *   and the words on its button
 * @returns {Promise<string|null>} null when cancelled
 */
export function askLookName(overlay, { title, name, action }) {
  const s = STRINGS.pdf.looks;
  return new Promise((resolve) => {
    const done = (value) => {
      closeOverlay(overlay);
      resolve(value);
    };
    const card = openOverlay(
      overlay,
      `<h2>${esc(title)}</h2>
      <label class="field"><span>${esc(s.name)}</span><input type="text" data-look-name maxlength="${LOOK_NAME_MAX}" enterkeyhint="done" /></label>
      <div class="pdf-actions">
        <button type="button" data-action="cancel">${esc(s.cancel)}</button>
        <button type="button" class="primary" data-action="keep">${esc(action)}</button>
      </div>`,
      { onClose: () => done(null) },
    );
    const input = /** @type {HTMLInputElement} */ (card.querySelector('[data-look-name]'));
    input.value = name;
    input.select();
    input.focus();
    input.onkeydown = (e) => {
      if (e.key === 'Enter') done(input.value);
    };
    card.onclick = (e) => {
      const action = /** @type {HTMLElement} */ (e.target).closest('[data-action]')?.dataset.action;
      if (action) done(action === 'keep' ? input.value : null);
    };
  });
}
