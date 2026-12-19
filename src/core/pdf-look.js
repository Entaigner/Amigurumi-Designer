/**
 * "My looks": PDF pages kept as a starting look for other designs, on the device and
 * as a file others can open. A look keeps photos, own texts and styles; what belongs to one design
 * (live blocks' own words, chosen pieces, toy pictures) starts again. Anything read back is
 * untrusted and checked like a design file. Pure.
 * @module core/pdf-look
 */
import { assetIdsOf, LIVE_KINDS } from './pdf-doc.js';
import { parsePdfWithAssets } from './project.js';

/**
 * @typedef {object} MyLook
 * @property {string} id
 * @property {string} name
 * @property {import('./pdf-doc.js').PdfDoc} pdf
 * @property {Record<string, string>} assets pictures the pages use: id → data URL
 */

const LOOK_FORMAT = 'amigurumi-look';
const LOOK_VERSION = 1;
export const LOOK_NAME_MAX = 40;
export const MY_LOOKS_MAX = 12;
const DEFAULT_NAME = 'My look';
/** Ids of looks kept on the device. */
const ID = /^[\w-]{1,40}$/;

/**
 * A starting look from a design's pages.
 * @param {string} name
 * @param {import('./pdf-doc.js').PdfDoc} doc
 * @param {Record<string, string>} assets
 * @param {() => string} newId
 * @returns {MyLook}
 */
export function makeLook(name, doc, assets, newId) {
  const pdf = {
    ...doc,
    pages: doc.pages.map((p) => ({
      ...p,
      elements: p.elements.map((e) => {
        if (e.kind === 'pattern') return { ...e, own: null, parts: null, flow: 'pattern' };
        if (LIVE_KINDS.includes(e.kind)) return { ...e, own: null };
        if (e.kind === 'toy') return { ...e, asset: null };
        return e;
      }),
    })),
  };
  const used = assetIdsOf(pdf);
  const kept = Object.fromEntries(Object.entries(assets).filter(([id]) => used.has(id)));
  return { id: newId(), name: lookName(name), pdf, assets: kept };
}

/**
 * A look as it is written down (a file, or one entry on the device).
 * @param {MyLook} look
 */
export function lookData({ name, pdf, assets }) {
  return { format: LOOK_FORMAT, version: LOOK_VERSION, name, pdf, assets };
}

/**
 * A look read back from a file or the device.
 * @param {unknown} raw parsed JSON
 * @param {() => string} newId
 * @returns {MyLook|null} null when it is not a look this app can read
 */
export function parseLook(raw, newId) {
  if (!raw || typeof raw !== 'object') return null;
  const data = /** @type {Record<string, unknown>} */ (raw);
  if (data.format !== LOOK_FORMAT || data.version !== LOOK_VERSION) return null;
  const { pdf, assets = {} } = parsePdfWithAssets(data.pdf, data.assets);
  if (!pdf) return null;
  return { id: newId(), name: lookName(data.name), pdf, assets };
}

/**
 * The looks kept on the device (`lookData` plus `id`); they keep their ids.
 * @param {unknown} raw
 * @param {() => string} newId
 * @returns {MyLook[]}
 */
export function parseLooks(raw, newId) {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((r) => {
      const look = parseLook(r, newId);
      return look && typeof r.id === 'string' && ID.test(r.id) ? { ...look, id: r.id } : look;
    })
    .filter(Boolean)
    .slice(0, MY_LOOKS_MAX);
}

function lookName(raw) {
  const name = typeof raw === 'string' ? raw.trim().slice(0, LOOK_NAME_MAX) : '';
  return name || DEFAULT_NAME;
}
