/**
 * Vite plugin for the download build (`npm run build:local`): a dist-local/ folder
 * whose index.html works when opened from disk (file://), with no server. Browsers block module
 * scripts, `crossorigin` files, workers from files and service workers there, so this plugin
 * - starts the pattern worker from a Blob URL (pattern-worker-start-local.js),
 * - leaves out the service worker and the web-app manifest (both need a web address),
 * - leaves out the legal page and its menu entry (they are a web server operator's; a copy on
 *   someone's own computer has none),
 * - puts the one script and the styles inside index.html.
 * @module tools/vite-plugin-local
 */
import { rm } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const WORKER_START = /\/pattern-worker-start\.js$/;
const WORKER_START_LOCAL = fileURLToPath(
  new URL('../src/ui/pattern-worker-start-local.js', import.meta.url),
);
const SW_REGISTER = /\/sw-register\.js$/;
const NO_SW = '\0local-no-service-worker';
const DOWNLOAD_FLAG = /\/download-build\.js$/;
const IS_DOWNLOAD = '\0local-download-build';
const HTML = 'index.html';
const LEFT_OUT = ['manifest.webmanifest', 'legal.html'];

/**
 * index.html with each script and stylesheet tag of the build replaced by the file's text:
 * styles in place, the script as a classic script at the end of the body (so the page is there
 * when it runs, as with a deferred module). Tags of other files stay as they are.
 * @param {string} html
 * @param {Record<string, string>} files built file name (as the tags name it, without "./") → text
 * @returns {{html: string, used: string[]}} the page and the file names put into it
 */
export function inlineIntoHtml(html, files) {
  const used = [];
  const scripts = [];
  const fileOf = (src) => {
    const name = src.replace(/^\.?\//, '');
    return Object.hasOwn(files, name) ? name : null;
  };
  let out = html.replace(/<script\b[^>]*\bsrc="([^"]+)"[^>]*><\/script>\s*/g, (tag, src) => {
    const name = fileOf(src);
    if (!name) return tag;
    used.push(name);
    // "</script" inside the code would end the tag early; "<\/script" means the same in JS.
    scripts.push(`<script>${files[name].replace(/<\/script/gi, '<\\/script')}</script>`);
    return '';
  });
  out = out.replace(/<link\b[^>]*\brel="stylesheet"[^>]*>/g, (tag) => {
    const href = /\bhref="([^"]+)"/.exec(tag)?.[1];
    const name = href && fileOf(href);
    if (!name) return tag;
    used.push(name);
    return `<style>${files[name].replace(/<\/style/gi, '<\\/style')}</style>`;
  });
  if (scripts.length) {
    const at = out.lastIndexOf('</body>');
    const tags = scripts.join('\n') + '\n';
    out = at < 0 ? out + tags : out.slice(0, at) + tags + out.slice(at);
  }
  return { html: out, used };
}

/**
 * The page without the web-app manifest link (a manifest can't be read from disk).
 * @param {string} html
 * @returns {string}
 */
export const withoutManifest = (html) => html.replace(/\s*<link\b[^>]*\brel="manifest"[^>]*>/g, '');

/** @returns {import('vite').Plugin} */
export function localPlugin() {
  let outDir = '';
  return {
    name: 'amigurumi-local',
    apply: 'build',
    enforce: 'pre',
    configResolved(config) {
      outDir = resolve(config.root, config.build.outDir);
    },
    resolveId(source) {
      if (WORKER_START.test(source)) return WORKER_START_LOCAL;
      if (SW_REGISTER.test(source)) return NO_SW;
      if (DOWNLOAD_FLAG.test(source)) return IS_DOWNLOAD;
      return null;
    },
    load(id) {
      if (id === NO_SW) return 'export function registerServiceWorker() {}';
      return id === IS_DOWNLOAD ? 'export const DOWNLOAD_BUILD = true;' : null;
    },
    transformIndexHtml: { order: 'post', handler: withoutManifest },
    generateBundle: {
      order: 'post',
      handler(_, bundle) {
        const page = bundle[HTML];
        if (!page || page.type !== 'asset') return;
        /** @type {Record<string, string>} */
        const files = {};
        for (const [name, item] of Object.entries(bundle)) {
          if (item.type === 'chunk') files[name] = item.code;
          else if (name.endsWith('.css')) files[name] = String(item.source);
        }
        const { html, used } = inlineIntoHtml(String(page.source), files);
        page.source = html;
        for (const name of used) delete bundle[name];
        const left = Object.values(bundle).filter((i) => i.type === 'chunk');
        if (left.length) {
          this.error(`not inside index.html: ${left.map((c) => c.fileName).join(', ')}`);
        }
      },
    },
    // public/ is copied as it is; the manifest is of no use without a web address, and the
    // legal page is a web server operator's.
    async closeBundle() {
      await Promise.all(LEFT_OUT.map((name) => rm(resolve(outDir, name), { force: true })));
    },
  };
}
