/**
 * Fill check: the pieces of a few examples are drawn in their own yarn colour.
 *
 *   node tools/fill-check.mjs [--dist dir] [--only key,key]
 *
 * Guards against a view that leaves a piece without its coloured backing, so it shows white
 * (it happened to every piece worked in rows). For each example, every flat piece or piece in
 * rows, and the first piece (the body), is checked: a point of its fabric near its middle is
 * projected with the app's own camera, and the pixels around it must mostly have the piece's yarn
 * colour in at least one view (another piece may be in front of it in the others). Flat pieces
 * are seen from the front and the back (edge-on they show what is behind them), the body also
 * from the side and the top. Only tinted yarns are checked: white can't be told from a missing
 * backing. Exit code 1 when a piece fails. Checked against the broken view of 2026-12-15: its
 * wings showed 1-31 % yarn colour, the fixed ones 77-95 %.
 * @module tools/fill-check
 */
/* global document, Image, OffscreenCanvas -- used in functions run in the page */
import { createServer } from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';
import { chromePath } from './chrome.mjs';
import { starterProject } from '../src/core/starters.js';
import { toPatternInput } from '../src/core/project.js';
import { generate } from '../src/core/pattern.js';
import { ringPoints } from '../src/core/geometry.js';

const here = fileURLToPath(new URL('..', import.meta.url));
const args = process.argv.slice(2);
const opt = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
const DIST = resolve(here, opt('--dist') ?? 'dist');
const BASE = '/app/';
const KEYS = opt('--only')?.split(',') ?? [
  'pegasus',
  'miniBat',
  'miniButterfly',
  'dragon',
  'teddyBobbles',
];
/** Points taken along each round. */
const SAMPLES = 24;
const VIEWS = ['front', 'side', 'back', 'top'];
const FLAT_VIEWS = ['front', 'back'];
/** Half the side of the square of pixels looked at (CSS px). */
const HALF = 4;
/** Share of those pixels that must have the yarn colour. */
const ENOUGH = 0.5;
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
};

/**
 * The pieces to check, with a fabric point near their middle and their main yarn colour.
 * @param {string} key example key
 * @returns {{name: string, at: {x: number, y: number, z: number}, color: string}[]}
 */
export function piecesToCheck(key) {
  let n = 0;
  const project = starterProject(key, { newId: () => `i${n++}`, now: '2026-01-01T00:00:00.000Z' });
  const input = toPatternInput(project);
  const { parts } = generate(input.balls, input.options, input.edits, input.colors);
  const colorOf = new Map(project.yarns.map((y) => [y.id, y.color]));
  return parts
    .filter((part, i) => i === 0 || part.flat || part.worked === 'rows')
    .map((part) => {
      const counts = new Map();
      for (const rd of part.rounds)
        for (const s of rd.stitches) counts.set(s.yarn, (counts.get(s.yarn) ?? 0) + 1);
      const yarn = [...counts].sort((a, b) => b[1] - a[1])[0][0];
      const points = part.rounds.flatMap((rd) => ringPoints(part, rd, SAMPLES).slice(0, SAMPLES));
      if (!points.length) throw new Error(`${key}: ${part.name} has no stitch positions`);
      const mean = { x: 0, y: 0, z: 0 };
      for (const p of points) for (const c of 'xyz') mean[c] += p[c] / points.length;
      const d = (p) => (p.x - mean.x) ** 2 + (p.y - mean.y) ** 2 + (p.z - mean.z) ** 2;
      const at = points.reduce((a, b) => (d(b) < d(a) ? b : a));
      // A flat piece faces the front or the back; seen edge-on it shows what's behind it.
      const flat = Boolean(part.flat) || part.worked === 'rows';
      return { name: part.name, at, color: colorOf.get(yarn), views: flat ? FLAT_VIEWS : VIEWS };
    });
}

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

/**
 * Whether a drawn pixel has a yarn's colour: the same tint, lit brighter or darker, not grey.
 * Only tinted yarns can be told from white this way.
 * @param {number[]} px drawn [r, g, b]
 * @param {number[]} yarn yarn [r, g, b]
 */
export function looksLike(px, yarn) {
  const tint = (c) => {
    const m = (c[0] + c[1] + c[2]) / 3;
    return { m, d: c.map((v) => v - m) };
  };
  const a = tint(px);
  const b = tint(yarn);
  const len = (v) => Math.hypot(...v);
  if (a.m < 8 || len(a.d) === 0) return false;
  const cos = (a.d[0] * b.d[0] + a.d[1] * b.d[1] + a.d[2] * b.d[2]) / (len(a.d) * len(b.d));
  // The tint scales with the brightness; half of the yarn's tint at least.
  return cos > 0.85 && len(a.d) / a.m > (0.5 * len(b.d)) / b.m;
}

/** A tinted yarn (white, grey and black can't be told from a missing backing by colour). */
export const tinted = (hex) => {
  const c = rgb(hex);
  const m = (c[0] + c[1] + c[2]) / 3;
  return Math.hypot(...c.map((v) => v - m)) / m > 0.08;
};

function staticServer(root) {
  const server = createServer((q, r) => {
    const path = decodeURIComponent(new URL(q.url, 'http://x').pathname);
    if (!path.startsWith(BASE)) return void r.writeHead(404).end();
    let f = normalize(join(root, path.slice(BASE.length)));
    if (!f.startsWith(root)) return void r.writeHead(403).end();
    if (existsSync(f) && statSync(f).isDirectory()) f = join(f, 'index.html');
    if (!existsSync(f)) return void r.writeHead(404).end();
    r.writeHead(200, { 'content-type': TYPES[extname(f)] ?? 'application/octet-stream' });
    r.end(readFileSync(f));
  });
  return new Promise((ok) => server.listen(0, '127.0.0.1', () => ok(server)));
}

/**
 * The app's camera: the one perspective camera of the page, found among the page's objects
 * (the app hands nothing out for tests).
 */
async function cameraHandle(page, cdp) {
  const canvas = await page.$('#stage canvas, canvas');
  const { result: proto } = await cdp.send('Runtime.evaluate', { expression: 'Object.prototype' });
  const { objects } = await cdp.send('Runtime.queryObjects', { prototypeObjectId: proto.objectId });
  const { result } = await cdp.send('Runtime.callFunctionOn', {
    objectId: objects.objectId,
    // The big camera has the canvas's shape; the side view's camera has its corner's.
    functionDeclaration: `function () {
      const c = document.querySelector('#stage canvas') || document.querySelector('canvas');
      const r = c.getBoundingClientRect();
      const found = this.filter(
        (o) => o.isPerspectiveCamera && Math.abs(o.aspect - r.width / r.height) < 0.01,
      );
      return found.length === 1 ? found[0] : undefined;
    }`,
  });
  if (!result.objectId) throw new Error('the camera was not found (or not told apart)');
  return { canvas, cameraId: result.objectId };
}

async function project(cdp, cameraId, points) {
  const { result } = await cdp.send('Runtime.callFunctionOn', {
    objectId: cameraId,
    functionDeclaration: `function (pts) {
      this.updateMatrixWorld();
      const V = this.position.constructor;
      const c = document.querySelector('#stage canvas') || document.querySelector('canvas');
      const r = c.getBoundingClientRect();
      return pts.map((p) => {
        const v = new V(p.x, p.y, p.z).project(this);
        return { x: ((v.x + 1) / 2) * r.width, y: ((1 - v.y) / 2) * r.height, z: v.z };
      });
    }`,
    arguments: [{ value: points }],
    returnByValue: true,
  });
  return result.value;
}

/** Pixels of the canvas, as drawn on screen, around each point (CSS px). */
async function pixelsAround(page, canvas, points) {
  const png = await canvas.screenshot({ encoding: 'base64' });
  return page.evaluate(
    async (data, pts, half) => {
      const img = new Image();
      img.src = `data:image/png;base64,${data}`;
      await img.decode();
      const c = new OffscreenCanvas(img.width, img.height);
      const g = c.getContext('2d');
      g.drawImage(img, 0, 0);
      const scale = img.width / document.querySelector('canvas').getBoundingClientRect().width;
      return pts.map(({ x, y }) => {
        const out = [];
        for (let dy = -half; dy <= half; dy++)
          for (let dx = -half; dx <= half; dx++) {
            const px = Math.round((x + dx) * scale);
            const py = Math.round((y + dy) * scale);
            if (px < 0 || py < 0 || px >= img.width || py >= img.height) continue;
            out.push([...g.getImageData(px, py, 1, 1).data.slice(0, 3)]);
          }
        return out;
      });
    },
    png,
    points,
    HALF,
  );
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  if (!existsSync(join(DIST, 'index.html'))) throw new Error(`no build in ${DIST}`);
  const server = await staticServer(DIST);
  const browser = await puppeteer.launch({
    executablePath: chromePath(),
    headless: true,
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  });
  const problems = [];
  try {
    const page = await browser.newPage();
    page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
    await page.evaluateOnNewDocument(() => {
      localStorage.setItem('amigurumi-designer/toured', '1');
      localStorage.setItem('amigurumi-designer/language', 'en');
    });
    await page.setViewport({ width: 1100, height: 760 });
    await page.goto(`http://127.0.0.1:${server.address().port}${BASE}`, { waitUntil: 'load' });
    await wait(1500);
    const cdp = await page.createCDPSession();
    for (const key of KEYS) {
      const pieces = piecesToCheck(key).filter((p) => p.color && tinted(p.color));
      const shown = await page.$(`#overlay [data-value="${key}"]`);
      if (!shown || !(await shown.evaluate((e) => e.getClientRects().length > 0))) {
        await page.$eval('#menubar [data-action=home]', (e) => e.click());
        await wait(400);
      }
      await page.$eval(`#overlay [data-value="${key}"]`, (e) => e.click());
      // Until it is made (the loading card), then drawn.
      await page.waitForFunction(() => !document.querySelector('#busy:not([hidden])'), {
        timeout: 120000,
      });
      await wait(1200);
      await page.$eval('[data-tool=turn]', (e) => e.click()).catch(() => {});
      await wait(200);
      const { canvas, cameraId } = await cameraHandle(page, cdp);
      const best = pieces.map(() => 0);
      for (const view of VIEWS) {
        const ok = await page
          .$eval(`[data-choice][data-id="${view}"]`, (e) => (e.click(), true))
          .catch(() => false);
        if (!ok) throw new Error(`no "${view}" view button`);
        await wait(700);
        const at = await project(
          cdp,
          cameraId,
          pieces.map((p) => p.at),
        );
        const around = await pixelsAround(page, canvas, at);
        pieces.forEach((p, i) => {
          if (!p.views.includes(view)) return;
          const px = around[i];
          const share = px.length
            ? px.filter((c) => looksLike(c, rgb(p.color))).length / px.length
            : 0;
          best[i] = Math.max(best[i], share);
        });
      }
      pieces.forEach((p, i) => {
        const line = `${key}: ${p.name} ${Math.round(best[i] * 100)}% ${p.color}`;
        if (best[i] < ENOUGH) problems.push(`${line} (not drawn in its yarn colour)`);
        else console.log(`ok ${line}`);
      });
    }
  } finally {
    await browser.close();
    server.close();
  }
  if (problems.length) {
    console.error(`fill check FAILED:\n${problems.join('\n')}`);
    process.exit(1);
  }
  console.log(`fill check: ${KEYS.length} examples, every checked piece in its yarn colour`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
