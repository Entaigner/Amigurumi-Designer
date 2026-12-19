/* global document -- used inside the page (page.evaluate) */
// Does the built app (dist/) run under the Content-Security-Policy proposed in INSTALL.md?
// Run after npm run build: npm run check:headers
import { readFile } from 'node:fs/promises';
import { preview } from 'vite';
import puppeteer from 'puppeteer-core';
import { chromePath } from './chrome.mjs';

const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "connect-src 'self' data: blob:",
  "worker-src 'self' blob:",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'none'",
  "frame-ancestors 'none'",
].join('; ');

const server = await preview({
  root: process.cwd(),
  preview: { port: 5320, headers: { 'Content-Security-Policy': CSP } },
  logLevel: 'error',
});
const url = server.resolvedUrls.local[0];
const b = await puppeteer.launch({
  executablePath: chromePath(),
  headless: true,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
const problems = [];
const p = await b.newPage();
p.on('console', (m) => m.type() === 'error' && problems.push(`console: ${m.text()}`));
p.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
await p.evaluateOnNewDocument(() => {
  document.addEventListener('securitypolicyviolation', (e) =>
    console.error(`CSP blocked ${e.blockedURI} (${e.violatedDirective})`),
  );
  localStorage.setItem('amigurumi-designer/language', 'en');
  localStorage.setItem('amigurumi-designer/toured', '1');
});
await p.setViewport({ width: 1366, height: 800 });
await p.goto(url, { waitUntil: 'networkidle0' });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
await wait(1500);
await p.$eval('#overlay [data-value="teddy"]', (e) => e.click()).catch(() => {});
await wait(1500);
/**
 * Open a big example; its pattern is made by the pattern worker, which the policy
 * must let run (a worker that can't start is reported as a console error).
 * @param {string} what for the message
 */
async function bigExample(what, key) {
  const title = () => p.$eval('#menubar [data-title]', (e) => e.value);
  const before = await title();
  await p.$eval('#menubar [data-action=home]', (e) => e.click());
  await wait(300);
  await p.$eval(`#overlay [data-value="${key}"]`, (e) => e.click());
  await p
    .waitForFunction(() => !document.querySelector('#busy:not([hidden])'), { timeout: 60000 })
    .catch(() => problems.push(`${what}: ${key} was never made`));
  if ((await title()) === before) problems.push(`${what}: ${key} did not open`);
}
await bigExample('online', 'brontosaurus');
// Yarn look, See it made, the PDF maker (loads jsPDF), service worker.
await p.$eval('#stage-look select', (e) => {
  e.value = 'yarn';
  e.dispatchEvent(new Event('change'));
});
await wait(3000);
await p.$eval('#menubar [data-action=making]', (e) => e.click());
await wait(1500);
await p.$eval('#menubar [data-action=making]', (e) => e.click());
await p.$eval('#menubar [data-action=more]', (e) => e.click());
await wait(300);
await p.evaluate(() =>
  [...document.querySelectorAll('#popup button')]
    .find((x) => x.textContent.includes('PDF'))
    ?.click(),
);
await wait(4000);
await p
  .$eval('#pdf-designer [data-design]', (e) => e.click())
  .catch((e) => problems.push(`no design tile: ${e.message}`));
await wait(3000);
// The Impressum and privacy page: no CSP problems, and its [[ … ]] placeholders filled in.
await p.goto(new URL('legal.html', url).href, { waitUntil: 'networkidle0' });
const legal = await readFile('dist/legal.html', 'utf8');
const blanks = legal.replace(/<!--[\s\S]*?-->/g, '').match(/\[\[[^\]]*\]\]/g) ?? [];
if (blanks.length) problems.push(`legal.html: fill in ${blanks.length} [[ … ]] placeholders first`);
await p.goto(url, { waitUntil: 'networkidle0' });
const sw = await p.evaluate(async () => !!(await navigator.serviceWorker?.getRegistration()));
console.log('service worker registered:', sw);
// Offline: the page and the pattern worker come from the service worker's copy.
if (sw) {
  await p.evaluate(() => navigator.serviceWorker.ready);
  await wait(1500);
  await p.setOfflineMode(true);
  await p.reload({ waitUntil: 'load' });
  await wait(2000);
  await bigExample('offline', 'griffin');
  await p.setOfflineMode(false);
}
console.log(problems.length ? problems.join('\n') : 'no CSP problems');
await b.close();
await server.close();
process.exit(problems.length ? 1 : 0);
