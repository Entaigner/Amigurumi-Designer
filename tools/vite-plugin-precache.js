/**
 * Vite plugin: emits dist/sw.js from the src/sw.js template with the list of every built file
 * and a version that changes whenever any file changes (so clients pick up new builds).
 * @module tools/vite-plugin-precache
 */
import { createHash } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import { join, relative, sep } from 'node:path';

const TEMPLATE = new URL('../src/sw.js', import.meta.url);
const SW_FILE = 'sw.js';
const VERSION_PLACEHOLDER = '__VERSION__';
const PRECACHE_PLACEHOLDER = '__PRECACHE__';
/** Hex characters of the content hash used as cache version. */
const VERSION_LENGTH = 12;

/**
 * Cache version from file names and contents; independent of input order.
 * @param {{name: string, content: string|Uint8Array}[]} entries
 * @returns {string}
 */
export function computeVersion(entries) {
  const hash = createHash('sha256');
  for (const { name, content } of [...entries].sort((a, b) => (a.name < b.name ? -1 : 1))) {
    hash.update(name).update('\0').update(content).update('\0');
  }
  return hash.digest('hex').slice(0, VERSION_LENGTH);
}

/**
 * Fill the service worker template.
 * @param {string} template source of src/sw.js
 * @param {string[]} files relative URLs to precache
 * @param {string} version
 * @returns {string}
 * @throws {Error} when a placeholder is missing from the template
 */
export function buildServiceWorker(template, files, version) {
  for (const placeholder of [VERSION_PLACEHOLDER, PRECACHE_PLACEHOLDER]) {
    if (!template.includes(placeholder)) throw new Error(`sw template lacks ${placeholder}`);
  }
  return template
    .replaceAll(VERSION_PLACEHOLDER, JSON.stringify(version))
    .replaceAll(PRECACHE_PLACEHOLDER, JSON.stringify(files));
}

async function listFiles(dir) {
  const out = [];
  for (const entry of await readdir(dir, { withFileTypes: true, recursive: true })) {
    if (entry.isFile()) out.push(join(entry.parentPath, entry.name));
  }
  return out;
}

/** @returns {import('vite').Plugin} */
export function precachePlugin() {
  let publicDir = '';
  return {
    name: 'amigurumi-precache',
    apply: 'build',
    configResolved(config) {
      publicDir = config.publicDir;
    },
    async generateBundle(_, bundle) {
      const entries = Object.values(bundle).map((item) => ({
        name: item.fileName,
        content: item.type === 'chunk' ? item.code : item.source,
      }));
      if (publicDir) {
        for (const path of await listFiles(publicDir)) {
          entries.push({
            name: relative(publicDir, path).split(sep).join('/'),
            content: await readFile(path),
          });
        }
      }
      const files = entries
        .map((e) => e.name)
        .filter((name) => name !== SW_FILE)
        .sort();
      const template = await readFile(TEMPLATE, 'utf8');
      this.emitFile({
        type: 'asset',
        fileName: SW_FILE,
        source: buildServiceWorker(template, files, computeVersion(entries)),
      });
    },
  };
}
