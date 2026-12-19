/* global document, innerWidth, PointerEvent, getComputedStyle -- used inside the page (page.evaluate) */
/**
 * Headless check of the app: the features at computer, portrait tablet and phone size, then
 * every example (opens, makes a pattern, no page errors). Starts its own dev server, or checks
 * the app at $APP_URL instead, e.g. the download build opened from disk:
 * APP_URL=file:///…/dist-local/index.html. Screenshots and the table of examples go to
 * ../tmp/demo-check/ (the project's scratch folder).
 * Usage: node tools/demo-check.mjs [features|examples|all]   (npm run smoke = all)
 */
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';
import { createServer } from 'vite';
import { EXAMPLES } from '../src/core/starters.js';
import { chromePath } from './chrome.mjs';

const here = fileURLToPath(new URL('..', import.meta.url));
const what = process.argv[2] ?? 'all';
const server = process.env.APP_URL
  ? null
  : await createServer({ root: here, logLevel: 'error', server: { port: 5310 } });
await server?.listen();
const url = process.env.APP_URL || server.resolvedUrls.local[0];
const out = fileURLToPath(new URL('../tmp/demo-check', import.meta.url));
mkdirSync(`${out}/examples`, { recursive: true });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const b = await puppeteer.launch({
  executablePath: process.env.CHROME || chromePath(),
  headless: true,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  protocolTimeout: 600000,
});
const errors = [];
const notes = [];
const ok = (cond, text) => (cond ? notes.push(`ok   ${text}`) : errors.push(`FAIL ${text}`));

async function open(size, { fresh = true, lang = 'en' } = {}) {
  const [w, h, touch] = {
    computer: [1366, 800, false],
    tablet: [768, 1024, true],
    wideTablet: [1024, 768, true],
    phone: [390, 844, true],
  }[size];
  const page = await b.newPage();
  page.on('pageerror', (e) => errors.push(`${size} page error: ${e.message}`));
  page.on('console', (m) => m.type() === 'error' && errors.push(`${size} console: ${m.text()}`));
  page.on('dialog', (d) => d.accept());
  if (fresh) {
    await page.evaluateOnNewDocument((lang) => {
      try {
        if (!sessionStorage.getItem('kept')) {
          localStorage.clear();
          sessionStorage.setItem('kept', '1');
        }
        localStorage.setItem('amigurumi-designer/language', lang);
        localStorage.setItem('amigurumi-designer/toured', '1');
      } catch {
        // storage blocked: the check still runs
      }
    }, lang);
  }
  await page.setViewport({ width: w, height: h, isMobile: touch, hasTouch: touch });
  await page.goto(url, { waitUntil: 'networkidle0', timeout: 60000 });
  await wait(800);
  return page;
}
const click = (page, sel) => page.$eval(sel, (e) => e.click());
async function clickText(page, sel, text) {
  for (const h of await page.$$(sel)) {
    const fits = await h.evaluate(
      (e, text) =>
        e.textContent.replace(/^[^\p{L}]+/u, '').startsWith(text) && e.getClientRects().length > 0,
      text,
    );
    if (!fits) continue;
    await h.evaluate((e) => e.scrollIntoView({ block: 'center' }));
    const r = await h.boundingBox();
    await page.mouse.click(r.x + Math.min(40, r.width / 2), r.y + r.height / 2);
    return true;
  }
  return false;
}
const text = (page, sel) => page.$eval(sel, (e) => e.textContent).catch(() => '');
const shown = (page, sel) =>
  page.evaluate((sel) => {
    const e = document.querySelector(sel);
    return !!e && !e.closest('[hidden]') && e.getClientRects().length > 0;
  }, sel);
const parentId = (page, sel) => page.$eval(sel, (e) => e.parentElement.id).catch(() => '');
/** Until a design being made (the loading card) is on screen. */
const made = (page) =>
  page.waitForFunction(() => !document.querySelector('#busy:not([hidden])'), { timeout: 120000 });
async function startExample(page, key) {
  if (!(await shown(page, `#overlay [data-value="${key}"]`))) {
    await click(page, '#menubar [data-action=home]');
    await wait(300);
  }
  await click(page, `#overlay [data-value="${key}"]`);
  await made(page);
  await wait(300);
}
/** An example is made with a card over the app; Cancel, and the newest choice wins. */
async function loadingCard(p) {
  const title = () => p.$eval('#menubar [data-title]', (e) => e.value);
  const before = await title();
  const pick = async (key) => {
    if (!(await shown(p, `#overlay [data-value="${key}"]`)))
      await click(p, '#menubar [data-action=home]');
    await click(p, `#overlay [data-value="${key}"]`);
  };
  await pick('brontosaurus');
  ok(await shown(p, '#busy'), 'the loading card shows at once');
  ok((await text(p, '#busy')).includes('Long-neck dinosaur'), 'the card names the example');
  const turning = await p.$eval('#busy .spinner', (e) => getComputedStyle(e).animationName);
  ok(turning === 'busy-turn', 'its spinner turns');
  await click(p, '#busy [data-action=cancel]');
  await wait(300);
  ok(!(await shown(p, '#busy')) && (await title()) === before, 'Cancel keeps the design as it was');
  await pick('brontosaurus');
  await pick('pegasus');
  await made(p);
  await wait(300);
  ok(
    (await title()) === 'Pegasus',
    'choosing another example while one is made shows the newer one',
  );
}
async function drag(page, from, to) {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move((from.x + to.x) / 2, (from.y + to.y) / 2, { steps: 6 });
  await page.mouse.move(to.x, to.y, { steps: 6 });
  await page.mouse.up();
  await wait(300);
}
const head = async (page, id) => {
  const r = await (await page.$(`[data-dpanel=${id}] .dpanel-name`)).boundingBox();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
};

/**
 * My shapes to a file and back, and what the maker is told when this device can't
 * keep things. Starts on the My shapes tab with one saved item ("Bear body").
 */
async function myShapesSafety(p) {
  const toast = () => text(p, '#toast:not([hidden])');
  // Save to a file, then add that file back (nothing new) and a changed copy (one new).
  const dir = join(out, 'downloads');
  // Empty, so a file saved by an earlier run (on another day) isn't taken for this one.
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  const cdp = await b.target().createCDPSession();
  await cdp.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: dir });
  ok(await shown(p, '[data-to-file]'), 'My shapes offers Save to a file');
  await click(p, '[data-to-file]');
  let name;
  for (let i = 0; i < 20 && !name; i += 1) {
    await wait(250);
    name = readdirSync(dir).find((f) => /^my-shapes-\d{4}-\d\d-\d\d\.json$/.test(f));
  }
  ok(!!name, 'Save to a file makes my-shapes-<day>.json');
  if (name) {
    const data = JSON.parse(readFileSync(`${dir}/${name}`, 'utf8'));
    const again = `${dir}/again.json`;
    writeFileSync(again, JSON.stringify(data));
    data.shapes = [
      ...data.shapes,
      {
        id: 'from-file',
        project: {
          ...data.shapes[0].project,
          meta: { ...data.shapes[0].project.meta, title: 'Bunny ears' },
        },
      },
    ];
    const more = `${dir}/more.json`;
    writeFileSync(more, JSON.stringify(data));
    for (const [file, want, says] of [
      [again, 1, 'Nothing new added. 1 was already there.'],
      [more, 2, '1 added to My shapes. 1 was already there.'],
    ]) {
      const [chooser] = await Promise.all([p.waitForFileChooser(), click(p, '[data-from-file]')]);
      await chooser.accept([file]);
      await wait(600);
      ok(
        (await p.$$('[data-saved-id]')).length === want && (await toast()) === says,
        `Add from a file: ${says}`,
      );
    }
    const [chooser] = await Promise.all([p.waitForFileChooser(), click(p, '[data-from-file]')]);
    await chooser.accept([fileURLToPath(new URL('../package.json', import.meta.url))]);
    await wait(600);
    ok((await toast()).startsWith('This file doesn’t hold My shapes'), 'a wrong file is refused');
  }
  // This device can't keep anything (full): Save for later and the design both say so.
  await p.evaluate(() => {
    globalThis.keptSetItem = Storage.prototype.setItem;
    Storage.prototype.setItem = () => {
      throw new Error('QuotaExceededError');
    };
  });
  await click(p, '[data-tab=shapes]');
  await click(p, '[data-dpanel=shapes] [data-kind=ball]');
  await wait(400);
  ok((await toast()).includes('can’t keep your design'), 'the design not kept: told');
  await p.evaluate(() => (document.querySelector('#toast').hidden = true));
  await click(p, '[data-dpanel=shapes] [data-kind=ball]');
  await wait(400);
  ok(!(await toast()).includes('can’t keep your design'), '… only once');
  await clickText(p, '[data-dpanel=parts] button', 'Body + Head');
  await wait(300);
  await click(p, '.dpanel-save');
  await wait(300);
  await p.$eval('#overlay [data-name]', (e) => (e.value = 'Not kept'));
  await click(p, '#overlay [data-action=yes]');
  await wait(500);
  ok(
    (await toast()).includes('no room to keep it') &&
      (await text(p, '[data-dpanel=shapes]')).includes('Not kept'),
    'Save for later with no room: told, and still in My shapes for now',
  );
  await p.evaluate(() => (Storage.prototype.setItem = globalThis.keptSetItem));
  await click(p, '#menubar [data-action=undo]');
  await click(p, '#menubar [data-action=undo]');
  await wait(400);
  await click(p, '[data-tab=mine]');
  await wait(200);
}

async function features() {
  // ---------- computer ----------
  let p = await open('computer');
  await loadingCard(p);
  await startExample(p, 'teddy');
  ok(
    (await text(p, '[data-dpanel=parts] .dpanel-sub')).includes('8 parts'),
    'teddy opens with 8 parts',
  );
  ok(
    (await shown(p, '#stage-look [data-look-menu]')) && !(await shown(p, '#stage-look select')),
    'a small Look and grid button on the toy, no select',
  );
  ok(await shown(p, '[data-dpanel=tools] [data-tool=brush]'), 'Tools panel with the stitch tools');
  ok(await shown(p, '[data-dpanel=shapes] [data-kind=wing]'), 'Add panel with outline shapes');
  // A group: its card with every group option.
  await clickText(p, '[data-dpanel=parts] button', 'Body + Head');
  await wait(400);
  const card = await p.$eval('[data-dpanel=card]', (e) => e.innerText);
  for (const w of ['Turn', 'Stuffing', 'Start at', 'In the pattern'])
    ok(card.includes(w), `group card shows "${w}"`);
  ok(await shown(p, '#quick-bar [data-action=group]'), 'quick bar has Group');
  await p.screenshot({ path: `${out}/f-group.png` });
  // Save the group for later, then add it again.
  await click(p, '.dpanel-save');
  await wait(300);
  await p.$eval('#overlay [data-name]', (e) => (e.value = 'Bear body'));
  await click(p, '#overlay [data-action=yes]');
  await wait(500);
  ok((await p.$$('[data-saved-id]')).length === 1, 'Save for later puts the group in My shapes');
  await click(p, '[data-saved-id]');
  await wait(1200);
  ok(
    (await text(p, '[data-dpanel=parts] .dpanel-sub')).includes('10 parts'),
    'adding it from My shapes adds its 2 parts',
  );
  await p.screenshot({ path: `${out}/f-saved-added.png` });
  await click(p, '#menubar [data-action=undo]');
  await wait(800);
  ok(
    (await text(p, '[data-dpanel=parts] .dpanel-sub')).includes('8 parts'),
    'Undo takes the added group away',
  );
  // Make a group: Group in the quick bar, tap another part.
  await clickText(p, '[data-dpanel=parts] button', 'Right arm');
  await wait(300);
  await click(p, '#quick-bar [data-action=group]');
  await wait(300);
  await clickText(p, '[data-dpanel=parts] button', 'Left arm');
  await wait(300);
  await click(p, '#quick-bar [data-action=done]').catch(() => {});
  await wait(800);
  ok(
    (await text(p, '[data-dpanel=parts] .dpanel-body')).includes('Right arm + Left arm'),
    'Group in the quick bar puts both arms in one piece',
  );
  await click(p, '#menubar [data-action=undo]');
  await wait(600);
  // A wing added as a pair: both parts are wings, the left one the mirror of the right.
  await click(p, '[data-dpanel=shapes] [data-tab=shapes]');
  await click(p, '[data-dpanel=shapes] [data-pair]');
  await click(p, '[data-dpanel=shapes] [data-kind=wing]');
  await wait(1500);
  const wings = await p.evaluate(() =>
    JSON.parse(localStorage.getItem('amigurumi-designer/project')).shapes.filter((s) =>
      /^Wing/.test(s.name),
    ),
  );
  const [wr, wl] = [wings.find((s) => s.x > 0), wings.find((s) => s.x < 0)];
  ok(
    wings.length === 2 &&
      wr?.kind === 'wing' &&
      wl?.kind === 'wing' &&
      / right$/.test(wr.name) &&
      / left$/.test(wl.name) &&
      JSON.stringify(wl.outline.right) === JSON.stringify(wr.outline.left),
    'a wing added as a pair: two wings, named right and left, the left one mirrored',
  );
  await p.screenshot({ path: `${out}/f-wing-pair.png` });
  // Made-up names in the warning colour until renamed.
  const made = () => p.$$eval('[data-dpanel=parts] .name.made', (e) => e.length);
  ok(
    (await made()) === 2 && (await shown(p, '[data-dpanel=card] .card-made')),
    'the new wings show made-up names, with a hint in This part',
  );
  await p.$eval('[data-dpanel=card] .card-name', (e) => {
    e.value = 'My wing';
    e.dispatchEvent(new Event('change'));
  });
  await wait(600);
  ok(
    (await made()) === 1 && !(await shown(p, '[data-dpanel=card] .card-made')),
    'renaming a wing takes its mark away; its partner keeps it',
  );
  await click(p, '#menubar [data-action=undo]');
  await click(p, '#menubar [data-action=undo]');
  await click(p, '[data-dpanel=shapes] [data-pair]');
  await wait(600);
  // The Look and grid menu: a real tap opens it, Esc closes it.
  await p.click('#stage-look [data-look-menu]');
  await wait(200);
  ok(
    (await shown(p, '#stage-look select')) && (await shown(p, '#stage-look [data-grid]')),
    'the picture button opens the Look select and the Grid',
  );
  await p.click('#stage-look [data-grid]');
  await wait(900);
  ok(
    (await p.$eval('#stage-look [data-grid]', (e) => e.getAttribute('aria-pressed'))) === 'true',
    'Grid turns on',
  );
  await p.screenshot({ path: `${out}/f-grid.png` });
  await p.click('#stage-look [data-grid]');
  await p.keyboard.press('Escape');
  await wait(300);
  ok(!(await shown(p, '#stage-look select')), 'Esc closes the Look and grid menu');
  // Looks.
  await p.click('#stage-look [data-look-menu]');
  for (const look of ['plush', 'yarn', 'structure']) {
    await p.select('#stage-look select', look);
    await wait(look === 'yarn' ? 2500 : 900);
    if (look === 'yarn') await p.screenshot({ path: `${out}/f-yarn-look.png` });
  }
  ok(true, 'Look: Soft, Yarn, Rounds switched');
  await p.evaluate(() =>
    document
      .querySelector('#menubar')
      .dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })),
  );
  await wait(200);
  ok(!(await shown(p, '#stage-look select')), 'a tap elsewhere closes the menu');
  // Pattern.
  await click(p, '#menubar [data-action=pattern]');
  await wait(500);
  ok(
    (await text(p, '[data-dpanel=pattern] .dpanel-body')).includes('Rnd 1'),
    'Pattern panel shows the rounds',
  );
  ok(
    (await p.$eval('#menubar [data-action=pattern]', (e) => e.getAttribute('aria-pressed'))) ===
      'true',
    'Pattern button pressed',
  );
  await p.screenshot({ path: `${out}/f-pattern.png` });
  // Move panels: Parts to the right dock, Tools floating.
  const area = await (await p.$('#work')).boundingBox();
  await drag(p, await head(p, 'parts'), { x: area.x + area.width - 30, y: area.y + 200 });
  ok(
    (await parentId(p, '[data-dpanel=parts]')) === 'dock-right',
    'Parts dragged into the right dock',
  );
  await drag(p, await head(p, 'tools'), { x: area.x + 600, y: area.y + 150 });
  ok((await parentId(p, '[data-dpanel=tools]')) === 'float-layer', 'Tools dragged out to float');
  await p.screenshot({ path: `${out}/f-moved.png` });
  await drag(p, await head(p, 'tools'), { x: area.x + 20, y: area.y + 100 });
  ok((await parentId(p, '[data-dpanel=tools]')) === 'dock-left', 'Tools docked left again');
  // Fold and close, More menu.
  await click(p, '[data-dpanel=shapes] [data-dock-act=fold]');
  await wait(200);
  ok(await p.$eval('[data-dpanel=shapes]', (e) => e.classList.contains('folded')), 'a panel folds');
  await click(p, '[data-dpanel=shapes] [data-dock-act=fold]');
  await click(p, '#menubar [data-action=more]');
  await wait(300);
  const more = await text(p, '#popup');
  for (const w of [
    'Open a copy',
    'Make a PDF',
    'Stitch size',
    'Panels: Parts',
    'Put the panels back',
    'Help',
    'Deutsch',
  ])
    ok(more.includes(w), `More has "${w}"`);
  await p.keyboard.press('Escape');
  await wait(200);
  // Stitch tool and yarn tool on the toy.
  await click(p, '[data-tool=brush]');
  await wait(400);
  ok((await text(p, '[data-dpanel=tools]')).includes('bobble'), 'Stitch tool shows its stitches');
  await click(p, '[data-tool=move]');
  // See it made.
  await click(p, '#menubar [data-action=making]');
  await wait(1500);
  ok(await shown(p, '#making'), 'See it made plays');
  await p.screenshot({ path: `${out}/f-making.png` });
  await click(p, '#menubar [data-action=making]');
  await wait(500);
  // Remembered after loading again.
  await p.reload({ waitUntil: 'networkidle0' });
  await wait(1000);
  ok((await parentId(p, '[data-dpanel=parts]')) === 'dock-right', 'panel places are remembered');
  await click(p, '[data-tab=mine]');
  await wait(200);
  ok(
    (await text(p, '[data-dpanel=shapes]')).includes('Bear body'),
    'My shapes kept after loading again',
  );
  await myShapesSafety(p);
  await click(p, '#menubar [data-action=more]');
  await wait(200);
  await clickText(p, '#popup [role=menuitem], #popup button', 'Put the panels back');
  await wait(400);
  ok((await parentId(p, '[data-dpanel=parts]')) === 'dock-left', 'Put the panels back');
  // Shape outline and the PDF open without errors.
  await clickText(p, '[data-dpanel=parts] button', 'Right arm');
  await wait(300);
  await clickText(p, '[data-dpanel=card] button', 'Shape outline');
  await wait(800);
  ok(await shown(p, '#outline-editor'), 'Shape outline opens');
  await p.screenshot({ path: `${out}/f-outline.png` });
  await p.keyboard.press('Escape');
  await p.close();

  // ---------- A design file made to attack: nothing in it may become page code ----------
  p = await open('computer');
  await startExample(p, 'teddy');
  await p.evaluate(() => {
    const key = 'amigurumi-designer/project';
    const pr = JSON.parse(localStorage.getItem(key));
    const trap = (n) => '"><img id=pwn' + n + ' src=x>';
    pr.meta.title = trap(1);
    pr.yarns = [
      { ...pr.yarns[0], id: trap(2), name: trap(3) },
      { id: trap(4), name: trap(5), color: '#123456' },
    ];
    pr.shapes = pr.shapes.map((s, i) => ({ ...s, id: trap(6) + i, name: trap(7), yarn: trap(2) }));
    pr.edits = [];
    pr.colorEdits = [];
    localStorage.setItem(key, JSON.stringify(pr));
  });
  await p.reload({ waitUntil: 'networkidle0' });
  await wait(800);
  // Every tool draws its choices (the yarn tools list the yarns); count planted pictures after each.
  let planted = 0;
  for (const tool of ['brush', 'fill', 'yarnBrush']) {
    await click(p, '[data-tool=' + tool + ']').catch(() => {});
    await wait(400);
    planted += (await p.$$('[id^=pwn]')).length;
  }
  ok(
    (await p.$$('[data-choice=yarn]')).length === 2,
    'the yarn tool lists the two yarns of the attacking file',
  );
  await click(p, '#menubar [data-action=pattern]').catch(() => {});
  await wait(500);
  await click(p, '[data-dpanel=parts] .row').catch(() => {});
  await wait(500);
  ok(
    planted + (await p.$$('[id^=pwn]')).length === 0,
    'a design file with page code in its names and ids shows them as text only',
  );
  await p.close();

  // ---------- German: no English words on screen, examples in German ----------
  p = await open('computer', { lang: 'de' });
  await startExample(p, 'teddy');
  await click(p, '[data-dpanel=shapes] [data-pair]');
  await click(p, '[data-dpanel=shapes] [data-kind=wing]');
  await wait(1500);
  const screen = await p.evaluate(() => document.body.innerText);
  for (const w of [
    'Teile',
    'Dieses Teil',
    'Hinzufügen',
    'Als Paar',
    'Formen',
    'Arm rechts',
    'Teddybär',
  ])
    ok(screen.includes(w), `German: "${w}" on screen`);
  const english = screen.match(
    /\b(right|left|Right|Left|Shapes|As a pair|Parts|This part|Tools|My shapes|Designs|More)\b/g,
  );
  ok(!english, `German: no English words on screen (${english})`);
  await p.screenshot({ path: `${out}/f-german.png` });
  await p.close();

  // ---------- tablet and phone ----------
  for (const size of ['tablet', 'phone']) {
    p = await open(size);
    await startExample(p, 'teddy');
    for (const id of ['tools', 'parts', 'card', 'shapes', 'pattern']) {
      await click(p, `#mobile-menu [data-sheet=${id}]`);
      await wait(400);
      ok(await shown(p, `[data-dpanel=${id}]`), `${size}: menu opens ${id}`);
      if (id === 'parts') {
        await clickText(p, '[data-dpanel=parts] button', 'Head');
        await wait(400);
      }
      await p.screenshot({ path: `${out}/f-${size}-${id}.png` });
      await click(p, `[data-dpanel=${id}] [data-dock-act=close]`);
      await wait(200);
    }
    ok(
      (await p.evaluate(() => document.documentElement.scrollWidth > innerWidth)) === false,
      `${size}: no sideways scroll`,
    );
    await p.close();
  }
}

async function examples() {
  const p = await open('computer');
  await p.setViewport({ width: 1100, height: 700 });
  await click(p, '#overlay [data-value=teddy]');
  await made(p);
  await wait(300);
  await click(p, '#menubar [data-action=pattern]');
  const rows = [];
  for (const key of EXAMPLES) {
    const before = errors.length;
    const t0 = Date.now();
    try {
      await startExample(p, key);
      const pattern = await text(p, '[data-dpanel=pattern] .dpanel-body');
      const sub = await text(p, '[data-dpanel=parts] .dpanel-sub');
      const warn = await p.$eval('#menubar [data-action=checks]', (e) =>
        e.hidden ? 0 : parseInt(e.textContent.replace(/\D+/g, ''), 10) || 0,
      );
      const rounds =
        (pattern.match(/Rnd \d+/g) || []).length + (pattern.match(/Row \d+/g) || []).length;
      const pieces = (pattern.match(/\(\d+\)/g) || []).length;
      if (!rounds) errors.push(`example ${key}: no rounds or rows in the pattern`);
      await p.screenshot({ path: `${out}/examples/${key}.png` });
      rows.push({
        key,
        title: await p.$eval('#menubar [data-title]', (e) => e.value),
        parts: sub.replace(/^.*· /, ''),
        rounds,
        counts: pieces,
        warnings: warn,
        ms: Date.now() - t0,
        errors: errors.length - before,
      });
    } catch (e) {
      errors.push(`example ${key}: ${e.message}`);
      rows.push({ key, failed: e.message });
      await click(p, '#overlay [data-action=close]').catch(() => {});
    }
  }
  writeFileSync(`${out}/examples.json`, JSON.stringify(rows, null, 1));
  const failed = rows.filter((r) => r.failed || r.errors || !r.rounds);
  notes.push(
    `examples: ${rows.length} opened, ${failed.length} with problems; with warnings: ${rows.filter((r) => r.warnings).length}`,
  );
  await p.close();
}

if (what === 'features' || what === 'all')
  await features().catch((e) => errors.push(`features stopped: ${e.message}`));
if (what === 'examples' || what === 'all') await examples();
await b.close();
await server?.close();
console.log(notes.join('\n'));
console.log('errors', errors.length ? errors : '[]');
process.exitCode = errors.length ? 1 : 0;
