/**
 * Which checks a release needs, from what changed since the last release (tools/deploy.mjs).
 *
 *   app   icons, other public files, styles, texts: no example can change, none is opened
 *   data  example designs (starter data) only: the changed examples are opened and checked
 *   full  code that makes or draws the pieces, or anything else: every example is checked
 *
 * What a release was made from is kept as a manifest: a checksum of every source file that goes
 * into the build, and one of every example as the app builds it.
 * @module tools/deploy-tier
 */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { EXAMPLES, starterProject } from '../src/core/starters.js';

/** Folders and files the build is made from (relative to the repo root). */
const SOURCES = ['src', 'public', 'index.html', 'package-lock.json', 'vite.config.js', 'tools'];
/** Source files that only feed the build (the rest of tools/ is checks, not the app). */
const BUILD_TOOLS = /^tools\/vite-plugin-[^/]+\.js$/;

/** Changes that can't touch any example: the app tier. */
const APP_ONLY = [
  /^public\//,
  /\.css$/,
  /^src\/ui\/locales\//,
  /^src\/ui\/strings\.js$/,
  /^src\/ui\/example-names\.js$/,
];
/** Example designs: the data tier (their effect is seen in the examples' checksums). */
const DATA = [/^src\/core\/starter[^/]*\.js$/];

const sha = (bytes) => createHash('sha256').update(bytes).digest('hex').slice(0, 16);

/** Files under `path` (a folder or one file), as paths relative to `root` with "/". */
function files(root, path) {
  const full = join(root, path);
  if (!existsSync(full)) return [];
  if (!statSync(full).isDirectory()) return [path];
  return readdirSync(full, { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile())
    .map((e) => relative(root, join(e.parentPath, e.name)).split(sep).join('/'));
}

/**
 * Checksums of the build's sources and of every example.
 * @param {string} root the repo root
 * @returns {{sources: Record<string, string>, examples: Record<string, string>}}
 */
export function makeManifest(root) {
  const sources = {};
  for (const path of SOURCES.flatMap((p) => files(root, p))) {
    if (path.startsWith('tools/') && !BUILD_TOOLS.test(path)) continue;
    if (path.endsWith('.orig')) continue;
    sources[path] = sha(readFileSync(join(root, path)));
  }
  const examples = {};
  for (const key of EXAMPLES) {
    let n = 0;
    const project = starterProject(key, { newId: () => `id${n++}`, now: '2000-01-01T00:00:00Z' });
    examples[key] = sha(JSON.stringify(project));
  }
  return { sources, examples };
}

/**
 * The tier a release needs.
 * @param {{sources: Record<string, string>, examples: Record<string, string>} | null} before
 *   the last release's manifest (null: unknown, so everything is checked)
 * @param {{sources: Record<string, string>, examples: Record<string, string>}} now
 * @returns {{tier: 'none'|'app'|'data'|'full', reason: string, keys: string[]}}
 */
export function chooseTier(before, now) {
  if (!before) return { tier: 'full', reason: 'no record of the last release', keys: [] };
  const paths = new Set([...Object.keys(before.sources), ...Object.keys(now.sources)]);
  const changed = [...paths].filter((p) => before.sources[p] !== now.sources[p]).sort();
  const keys = Object.keys(now.examples).filter((k) => before.examples[k] !== now.examples[k]);
  const code = changed.filter((p) => ![...APP_ONLY, ...DATA].some((re) => re.test(p)));
  const list = (xs) =>
    xs.length > 6 ? `${xs.slice(0, 6).join(', ')} and ${xs.length - 6} more` : xs.join(', ');
  if (code.length) return { tier: 'full', reason: `code changed: ${list(code)}`, keys };
  if (keys.length) return { tier: 'data', reason: `examples changed: ${list(keys)}`, keys };
  if (changed.length) return { tier: 'app', reason: `no example affected: ${list(changed)}`, keys };
  return { tier: 'none', reason: 'nothing changed since the last release', keys };
}
