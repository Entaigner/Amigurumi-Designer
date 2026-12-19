/**
 * Browser side of persistence: autosave in localStorage and project files (save/open).
 * Everything loaded is validated by the core (`parseProject`).
 * @module ui/storage
 */
import { parseProject } from '../core/project.js';

/** localStorage key of the autosaved project. */
const AUTOSAVE_KEY = 'amigurumi-designer/project';
const FILE_EXTENSION = '.amigurumi.json';
const FALLBACK_FILE_NAME = 'design';
/** Longest file name stem (characters). */
const FILE_NAME_MAX = 60;
/** The object URL of a download is released after this delay (ms). */
const DOWNLOAD_URL_LIFETIME_MS = 1000;

/**
 * @typedef {import('../core/project.js').Project} Project
 * @typedef {import('../core/project.js').ParseResult} ParseResult
 */

/**
 * @param {string} now ISO date
 * @returns {Project|null} the autosaved project, or null if none or invalid
 */
export function loadAutosave(now) {
  try {
    const text = localStorage.getItem(AUTOSAVE_KEY);
    if (!text) return null;
    const res = parseProject(JSON.parse(text), now);
    return res.ok ? res.project : null;
  } catch {
    return null; // storage blocked or corrupt data: start fresh
  }
}

/**
 * @param {Project} project
 * @returns {boolean} kept; false when storage is full or blocked (private mode): the user can
 *   still save a file
 */
export function saveAutosave(project) {
  try {
    localStorage.setItem(AUTOSAVE_KEY, JSON.stringify(project));
    return true;
  } catch {
    return false;
  }
}

let askedToKeep = false;

/**
 * Ask the browser once per visit to keep this app's storage when space runs low.
 * Called after the user saves something, since some browsers ask the user.
 */
export function askToKeepStorage() {
  if (askedToKeep) return;
  askedToKeep = true;
  try {
    navigator.storage?.persist?.().catch(() => {});
  } catch {
    // Not offered by this browser: nothing to do.
  }
}

/**
 * @param {string} title
 * @returns {string} e.g. "teddy-bear.amigurumi.json"
 */
export function fileNameFor(title) {
  return fileStem(title) + FILE_EXTENSION;
}

/**
 * @param {string} title
 * @returns {string} e.g. "teddy-bear.pdf"
 */
export function pdfFileName(title) {
  return fileStem(title) + '.pdf';
}

/**
 * @param {string} name
 * @returns {string} e.g. "my-shop.look.json"
 */
export function lookFileName(name) {
  return fileStem(name) + '.look.json';
}

function fileStem(title) {
  const stem = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, FILE_NAME_MAX);
  return stem || FALLBACK_FILE_NAME;
}

/**
 * @param {Blob} blob
 * @param {string} name
 */
export function downloadFile(blob, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), DOWNLOAD_URL_LIFETIME_MS);
}

/**
 * Let the user pick a project file.
 * @returns {Promise<File|null>} null if nothing was picked
 */
export function pickProjectFile() {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json,application/json';
    input.onchange = () => resolve((input.files && input.files[0]) || null);
    input.oncancel = () => resolve(null);
    input.click();
  });
}

/**
 * @param {File} file
 * @param {string} now ISO date
 * @returns {Promise<ParseResult>}
 */
export async function readProjectFile(file, now) {
  try {
    return parseProject(JSON.parse(await file.text()), now);
  } catch {
    return { ok: false, error: 'not-a-project' };
  }
}
