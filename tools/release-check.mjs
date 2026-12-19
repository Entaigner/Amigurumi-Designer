/* global caches, document, requestAnimationFrame -- used inside the page (page.evaluate) */
/**
 * Release gate: opens the BUILT app in a real (headless) Chrome and opens every example; any
 * page error, console error or failed request fails the check (exit code 1).
 *
 *   node tools/release-check.mjs                     check ./dist, as a first visit
 *   node tools/release-check.mjs --from <old-dist>   also the update: a page of the old build is
 *                                                    open while the new build takes over
 *   node tools/release-check.mjs --url <https://…/>  check a deployed site (first visit)
 *   add --quick to open a dozen typical examples only (run it first), --only a,b to pick,
 *   --app-only to open the app without any example (changes that can't touch the models)
 *
 * A build is told apart by its service worker's version (it changes with any file), so an update
 * whose code is unchanged (new icons, say) is checked too: after one reload the page's offline
 * copy must be the new version, and every file that changed must reach the page in its new form.
 *
 * The local builds are served under /app/, to check that the app works in a sub-folder.
 * @module tools/release-check
 */
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { extname, join, normalize, resolve } from 'node:path';
import puppeteer from 'puppeteer-core';
import { EXAMPLES } from '../src/core/starters.js';
import { chromePath } from './chrome.mjs';
import { VIEW_STATE_VERSION } from '../src/ui/safe-start.js';

const args = process.argv.slice(2);
const opt = (name) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};
const here = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const dist = resolve(opt('--dist') ?? join(here, 'dist'));
const from = opt('--from') && resolve(opt('--from'));
const liveUrl = opt('--url');
const BASE = '/app/';
/** --quick: a few examples of every kind, to find a broken build in seconds. */
const QUICK = [
  'teddyBobbles',
  'standingHorse',
  'miniRobin',
  'miniChick',
  'miniCaterpillar',
  'miniCalico',
  'medPanda',
  'medGirl',
  'dragon',
  'octopus',
  'bigPenguin',
  'king',
];
const KEYS = args.includes('--app-only')
  ? []
  : args.includes('--quick')
    ? QUICK.filter((k) => EXAMPLES.includes(k))
    : (opt('--only')?.split(',') ?? EXAMPLES);
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8',
  '.woff2': 'font/woff2',
};
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/** A static server for one build folder at a time; `serve.root` can be switched. */
function staticServer() {
  const serve = { root: dist };
  const server = createServer((req, res) => {
    const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (!path.startsWith(BASE)) {
      res.writeHead(302, { location: BASE }).end();
      return;
    }
    let file = normalize(join(serve.root, path.slice(BASE.length)));
    if (!file.startsWith(serve.root)) return void res.writeHead(403).end();
    if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
    if (!existsSync(file)) return void res.writeHead(404).end();
    res.writeHead(200, {
      'content-type': TYPES[extname(file)] ?? 'application/octet-stream',
      'cache-control': 'no-cache',
    });
    res.end(readFileSync(file));
  });
  return new Promise((ok) =>
    server.listen(0, '127.0.0.1', () => ok({ serve, server, port: server.address().port })),
  );
}

const problems = [];
/** Page reloads cut short during the update; problems unless the update ends well (see below). */
const abortedReloads = [];
/** [example, ms of the page's longest freeze while it was opened, ms until it was on screen] */
const timings = [];
/** Opening an example may freeze the page this long at most (--max-block <ms>). */
const MAX_BLOCK_MS = Number(opt('--max-block') ?? 8000);
/** Making an example may take this long at most. */
const LOAD_LIMIT_MS = 60000;
/** Whether a build's service worker fetches pages network-first (src/sw.js). */
const networkFirst = (folder) => readFileSync(join(folder, 'sw.js'), 'utf8').includes('no-store');
const mainScript = (page) =>
  page.$eval('script[type=module][src]', (s) => s.getAttribute('src')).catch(() => '?');
/** A build's main script, from its index.html. */
const scriptOf = (folder) =>
  readFileSync(join(folder, 'index.html'), 'utf8').match(
    /<script[^>]*type="module"[^>]*src="([^"]+)"/,
  )?.[1];
/** A build's version: its service worker names its offline copy after it (src/sw.js). */
const versionOf = (folder) =>
  readFileSync(join(folder, 'sw.js'), 'utf8').match(/const VERSION = "([0-9a-f]+)"/)?.[1];
/** The files a build's service worker keeps offline (src/sw.js PRECACHE). */
const precacheOf = (folder) =>
  JSON.parse(readFileSync(join(folder, 'sw.js'), 'utf8').match(/const PRECACHE = (\[[^\]]*\])/)[1]);
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
/** Kept-offline files of the new build that the old build lacks or has with other bytes. */
const changedFiles = (oldDir, newDir) =>
  precacheOf(newDir).filter((f) => {
    const old = join(oldDir, f);
    return !existsSync(old) || sha256(readFileSync(old)) !== sha256(readFileSync(join(newDir, f)));
  });
/** The page's offline copies (the service worker's caches). */
const pageCaches = (page) =>
  page.evaluate(() => caches.keys().then((k) => k.filter((n) => n.startsWith('amigurumi-'))));
/** SHA-256 of a file as the page gets it (through its service worker). */
const pageHash = (page, file) =>
  page.evaluate(async (f) => {
    const bytes = await (await fetch(f)).arrayBuffer();
    const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
    return [...digest].map((b) => b.toString(16).padStart(2, '0')).join('');
  }, file);

function watch(page, label) {
  page.on('pageerror', (e) => problems.push(`${label()}: page error: ${e.message}`));
  page.on('console', (m) => {
    if (m.type() === 'error') problems.push(`${label()}: console error: ${m.text()}`);
  });
  page.on('requestfailed', (r) => {
    const failure = r.failure()?.errorText ?? '';
    const text = `${label()}: request failed: ${r.url()} ${failure}`;
    // During the update the old build reloads the page itself when the new service worker takes
    // over (src/ui/sw-register.js); that reload may cut short one of this check's own reloads.
    const cutShort =
      label() === 'update' &&
      failure === 'net::ERR_ABORTED' &&
      r.isNavigationRequest() &&
      r.frame() === page.mainFrame();
    (cutShort ? abortedReloads : problems).push(text);
  });
  page.on('response', (r) => {
    if (r.status() >= 400) problems.push(`${label()}: HTTP ${r.status()} ${r.url()}`);
  });
}

/**
 * Wait until the page has not navigated for a while (at most `limit` ms).
 * @param {import('puppeteer-core').Page} page
 */
async function settled(page, quiet = 4000, limit = 20000) {
  let last = Date.now();
  const seen = (f) => f === page.mainFrame() && (last = Date.now());
  page.on('framenavigated', seen);
  const start = Date.now();
  while (Date.now() - last < quiet && Date.now() - start < limit) await wait(250);
  page.off('framenavigated', seen);
  await wait(500);
}

/**
 * Until the page has had no long task for `calm` ms (at most `limit`): the start's own work (in
 * headless Chrome, compiling the toy's shaders takes seconds) is not counted as opening the first
 * example.
 * @param {import('puppeteer-core').Page} page
 */
async function quiet(page, calm = 1500, limit = 30000) {
  await page.evaluate(
    (calm, limit) =>
      new Promise((resolve) => {
        let last = performance.now();
        const watch = new PerformanceObserver((list) => {
          for (const t of list.getEntries()) last = Math.max(last, t.startTime + t.duration);
        });
        watch.observe({ type: 'longtask', buffered: true });
        const start = performance.now();
        const check = () => {
          const now = performance.now();
          if (now - last >= calm || now - start >= limit) {
            watch.disconnect();
            resolve();
          } else setTimeout(check, 100);
        };
        setTimeout(check, 100);
      }),
    calm,
    limit,
  );
}

/** Show the example picker if it isn't shown. */
async function picker(page, key) {
  const visible = await page
    .$(`#overlay [data-value="${key}"]`)
    .then((h) => h && h.evaluate((e) => e.getClientRects().length > 0));
  if (!visible) {
    await page.$eval('#menubar [data-action=home]', (e) => e.click());
    await wait(250);
  }
}

async function openEveryExample(page, state) {
  await quiet(page);
  // Warm-up, not timed: the first toy drawn after the start waits for the 3D
  // shaders, which headless Chrome's software graphics takes seconds to compile.
  if (KEYS.length) {
    state.at = `warm-up ${KEYS[0]}`;
    await picker(page, KEYS[0]);
    await page.$eval(`#overlay [data-value="${KEYS[0]}"]`, (e) => e.click());
    await page
      .waitForFunction(() => !document.querySelector('#busy:not([hidden])'), {
        timeout: LOAD_LIMIT_MS,
      })
      .catch(() => problems.push(`warm-up ${KEYS[0]}: still being made`));
    await quiet(page);
  }
  let opened = 0;
  for (const key of KEYS) {
    state.at = key;
    const before = problems.length;
    await picker(page, key);
    let opening;
    try {
      // The pattern is made in a worker while a card shows; a build without the card
      // makes it in the click. Either way: the longest freeze (long tasks, the click itself)
      // until the example is on screen.
      opening = await page.$eval(
        `#overlay [data-value="${key}"]`,
        (e, limit) =>
          new Promise((resolve) => {
            let longest = 0;
            const watch = new PerformanceObserver((list) => {
              for (const t of list.getEntries()) longest = Math.max(longest, t.duration);
            });
            watch.observe({ type: 'longtask' });
            const t0 = performance.now();
            e.click();
            longest = performance.now() - t0;
            const busy = () => !!document.querySelector('#busy:not([hidden])');
            const check = () => {
              if (busy() && performance.now() - t0 < limit) return setTimeout(check, 50);
              const stuck = busy();
              const ms = performance.now() - t0;
              // Long tasks are reported a little later.
              requestAnimationFrame(() =>
                setTimeout(() => {
                  watch.disconnect();
                  resolve({ longest, ms, stuck });
                }, 100),
              );
            };
            check();
          }),
        LOAD_LIMIT_MS,
      );
    } catch (e) {
      problems.push(`${key}: could not open: ${e.message}`);
      continue;
    }
    await wait(300);
    timings.push([key, Math.round(opening.longest), Math.round(opening.ms)]);
    if (opening.stuck) problems.push(`${key}: still being made after ${LOAD_LIMIT_MS} ms`);
    if (opening.longest > MAX_BLOCK_MS)
      problems.push(`${key}: the page froze for ${Math.round(opening.longest)} ms`);
    const title = await page.$eval('#menubar [data-title]', (e) => e.value).catch(() => '');
    if (!title) problems.push(`${key}: no title after opening`);
    if (problems.length === before) opened++;
  }
  return opened;
}

const browser = await puppeteer.launch({
  executablePath: process.env.CHROME || chromePath(),
  headless: true,
  args: ['--no-proxy-server', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  protocolTimeout: 600000,
});
const local = liveUrl ? null : await staticServer();
const url = liveUrl ?? `http://127.0.0.1:${local.port}${BASE}`;
const state = { at: 'start' };
const page = await browser.newPage();
watch(page, () => state.at);
// --layout: a saved panel layout, as a returning visitor has it (e.g. '{"panels":{"card":{"open":false}}}').
const savedLayout = opt('--layout');
const lang = opt('--lang') ?? 'en';
await page.evaluateOnNewDocument(
  (layout, lang, version) => {
    if (sessionStorage.getItem('seeded')) return;
    sessionStorage.setItem('seeded', '1');
    localStorage.setItem('amigurumi-designer/toured', '1');
    localStorage.setItem('amigurumi-designer/language', lang);
    if (layout) {
      localStorage.setItem('amigurumi-designer/dock', layout);
      localStorage.setItem('amigurumi-designer/view-version', version);
    }
  },
  savedLayout,
  lang,
  String(VIEW_STATE_VERSION),
);
await page.setViewport({ width: 1100, height: 760 });

let upgraded = '';
if (from) {
  // The old build is open and has installed its service worker …
  local.serve.root = from;
  state.at = 'old build';
  await page.goto(url, { waitUntil: 'load' });
  await page.evaluate(() => navigator.serviceWorker.ready);
  await wait(500);
  const oldScript = await mainScript(page);
  const [oldVersion, newVersion] = [versionOf(from), versionOf(dist)];
  // Only a change of code renames the main script; any change makes a new version.
  const codeChanged = scriptOf(from) !== scriptOf(dist);
  const changed = changedFiles(from, dist);
  if (oldVersion === newVersion) problems.push(`update: both builds are version ${newVersion}`);
  // … then the new build is released, and the visitor reloads the page once.
  local.serve.root = dist;
  state.at = 'update';
  const problemsBefore = problems.length;
  await page.reload({ waitUntil: 'load' });
  if (!codeChanged) {
    // Same page and code: nothing to see right after the reload; the takeover is checked below.
  } else if ((await mainScript(page)) === oldScript) {
    // Builds before network-first pages serve their cached page once more: say so, reload again.
    if (networkFirst(from)) problems.push('update: one reload did not bring the new build');
    else {
      console.log('note: the old build predates network-first pages; it needs a second reload');
      // Its service worker is replaced once the browser checks for an update: ask for that.
      await page.evaluate(() =>
        navigator.serviceWorker.getRegistration().then((r) => r && r.update()),
      );
      // Its takeover reloads the page: wait for that before reloading by hand.
      await page.waitForNavigation({ waitUntil: 'load', timeout: 10000 }).catch(() => {});
      for (let t = 0; t < 10 && (await mainScript(page)) === oldScript; t++) {
        await wait(1000);
        await page.reload({ waitUntil: 'load' });
      }
    }
  }
  // The new service worker's takeover reloads the page once more, seconds later: wait for quiet.
  await settled(page);
  const newScript = await mainScript(page);
  if (codeChanged && newScript === oldScript) {
    problems.push(`update: still running the old build (${oldScript})`);
  }
  // The new service worker has taken over: the offline copy is the new version, and only it.
  const offline = await pageCaches(page);
  if (offline.join() !== `amigurumi-${newVersion}`) {
    problems.push(`update: offline copy is [${offline.join(', ')}], not amigurumi-${newVersion}`);
  }
  // Every changed file reaches the page in its new form.
  for (const file of changed) {
    const want = sha256(readFileSync(join(dist, file)));
    if ((await pageHash(page, file)) !== want)
      problems.push(`update: ${file} is still the old one`);
  }
  // A reload cut short is harmless only if the page still ended on the new build, error-free.
  if (problems.length > problemsBefore) problems.push(...abortedReloads);
  else if (abortedReloads.length) {
    console.log(`note: ${abortedReloads.length} reload(s) cut short by the page's own reload`);
  }
  upgraded =
    ` after updating from version ${oldVersion} to ${newVersion}` +
    ` (${oldScript} → ${newScript}; ${changed.length} changed files reach the page new)`;
} else {
  await page.goto(url, { waitUntil: 'load' });
  await wait(1500);
  // --version <v>: the site must serve that build (its service worker's offline copy).
  const expected = opt('--version');
  if (expected) {
    await page.evaluate(() => navigator.serviceWorker.ready);
    await settled(page, 1000, 10000);
    const offline = await pageCaches(page);
    if (offline.join() !== `amigurumi-${expected}`) {
      problems.push(`version: offline copy is [${offline.join(', ')}], not amigurumi-${expected}`);
    } else upgraded = `, version ${expected}`;
  }
}
if (liveUrl) {
  // The page and the service worker must never come from a cache without asking the server.
  for (const file of ['', 'sw.js']) {
    const res = await fetch(new URL(file, liveUrl), { method: 'HEAD' }).catch((e) => e);
    const cc = res instanceof Response ? (res.headers.get('cache-control') ?? '') : '';
    if (!/no-cache|no-store|max-age=0/.test(cc)) {
      problems.push(`headers: ${file || 'index.html'} is cacheable (cache-control: "${cc}")`);
    }
  }
}
const opened = await openEveryExample(page, state);
await browser.close();
local?.server.close();

console.log(`${url}: ${opened} of ${KEYS.length} examples opened cleanly${upgraded}`);
const slow = [...timings].sort((a, b) => b[1] - a[1]).slice(0, 5);
console.log(
  `longest freeze while opening: ${slow.map(([k, ms, all]) => `${k} ${ms} ms (on screen after ${all} ms)`).join(', ')}`,
);
if (problems.length) {
  console.log(`FAILED, ${problems.length} problems:`);
  for (const p of problems.slice(0, 40)) console.log(`  ${p}`);
  process.exit(1);
}
console.log('OK');
