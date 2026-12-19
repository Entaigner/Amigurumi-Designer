/**
 * Vite plugin: emits dist/THIRD-PARTY-NOTICES.txt with the name, version, licence and full
 * licence text of every npm package whose code ends up in the build. The minifier drops the
 * libraries' own licence comments, and MIT, BSD, Zlib, Apache and MPL all ask that the notice
 * travels with the code.
 * @module tools/vite-plugin-notices
 */
import { readFile, readdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';

const NOTICES_FILE = 'THIRD-PARTY-NOTICES.txt';
const LICENSE_FILE = /^(licen[cs]e|copying|notice)(\.(md|txt|markdown))?$/i;
const RULE = '-'.repeat(78);

/**
 * The package directory of a module id inside node_modules (the innermost one for nested
 * packages), or null for the app's own files.
 * @param {string} id module id as Rollup reports it (absolute path, maybe with \0 or a query)
 * @returns {string|null}
 */
export function packageDirOf(id) {
  const path = id.replace(/^\0/, '').split('?')[0].replaceAll('\\', '/');
  const at = path.lastIndexOf('/node_modules/');
  if (at < 0) return null;
  const rest = path.slice(at + '/node_modules/'.length).split('/');
  const depth = rest[0].startsWith('@') ? 2 : 1;
  if (rest.length <= depth) return null;
  return path.slice(0, at) + '/node_modules/' + rest.slice(0, depth).join('/');
}

/**
 * @param {{name: string, version: string, license: string, text: string}[]} packages
 * @returns {string}
 */
export function formatNotices(packages) {
  const sorted = [...packages].sort((a, b) => (a.name < b.name ? -1 : 1));
  const head = [
    'Amigurumi Designer includes the following open-source packages.',
    'Each is used under the licence shown, whose full text follows its name.',
    '',
    ...sorted.map((p) => `  ${p.name} ${p.version} (${p.license})`),
  ];
  const bodies = sorted.map((p) =>
    [RULE, `${p.name} ${p.version}`, `Licence: ${p.license}`, '', p.text.trim()].join('\n'),
  );
  return [...head, '', ...bodies, ''].join('\n');
}

/**
 * @param {string} dir a package directory
 * @returns {Promise<{name: string, version: string, license: string, text: string}>}
 */
async function describePackage(dir) {
  const pkg = JSON.parse(await readFile(join(dir, 'package.json'), 'utf8'));
  const license = typeof pkg.license === 'string' ? pkg.license : (pkg.license?.type ?? 'see text');
  const files = (await readdir(dir)).filter((f) => LICENSE_FILE.test(f)).sort();
  const texts = await Promise.all(files.map((f) => readFile(join(dir, f), 'utf8')));
  const text =
    texts.join('\n\n') || `No licence file in the package; package.json says ${license}.`;
  return { name: pkg.name, version: pkg.version, license, text };
}

/**
 * Where Node would find package `name` when required from package directory `from`.
 * @param {string} from
 * @param {string} name
 * @returns {string|null}
 */
function resolvePackage(from, name) {
  for (let dir = from; ; dir = dirname(dir)) {
    const candidate = join(dir, 'node_modules', name);
    if (existsSync(join(candidate, 'package.json'))) return candidate.replaceAll('\\', '/');
    if (dirname(dir) === dir) return null;
  }
}

/**
 * The given package directories and everything they depend on at run time. Some packages
 * (html2canvas) ship their dependencies already bundled, so Rollup never sees those modules.
 * @param {Iterable<string>} dirs
 * @returns {Promise<string[]>}
 */
async function withDependencies(dirs) {
  const seen = new Set(dirs);
  const todo = [...seen];
  while (todo.length) {
    const dir = /** @type {string} */ (todo.pop());
    const pkg = JSON.parse(await readFile(join(dir, 'package.json'), 'utf8'));
    for (const name of Object.keys(pkg.dependencies ?? {})) {
      const dep = resolvePackage(dir, name);
      if (dep && !seen.has(dep)) (seen.add(dep), todo.push(dep));
    }
  }
  return [...seen];
}

/** @returns {import('vite').Plugin} */
export function noticesPlugin() {
  return {
    name: 'amigurumi-notices',
    apply: 'build',
    async generateBundle(_, bundle) {
      const dirs = new Set();
      for (const item of Object.values(bundle)) {
        if (item.type !== 'chunk') continue;
        for (const id of Object.keys(item.modules)) {
          const dir = packageDirOf(id);
          if (dir) dirs.add(dir);
        }
      }
      const packages = await Promise.all((await withDependencies(dirs)).map(describePackage));
      this.emitFile({ type: 'asset', fileName: NOTICES_FILE, source: formatNotices(packages) });
    },
  };
}
