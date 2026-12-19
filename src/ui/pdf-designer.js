/**
 * File → Make a PDF…: the PDF designer over the whole screen. The app suggests every
 * page; the maker chooses, moves, resizes, turns, adds and removes elements and pages, then saves
 * the PDF. The pages are part of the design (`project.pdf`); every change goes through the app's
 * undo (one gesture = one step).
 * @module ui/pdf-designer
 */
import {
  BORDER_KINDS,
  COLUMN_CHOICES,
  MARGIN_RANGE,
  PICTURE_SIZE,
  TOY_LOOKS,
  pageSetup,
  createDoc,
  FONT_KEYS,
  LAYOUT_KEYS,
  LIVE_KINDS,
  ROLES,
  TOY_VIEWS,
} from '../core/pdf-doc.js';
import {
  addElement,
  addPage,
  arrange,
  changeLayout,
  deleteElement,
  deletePage,
  duplicateElement,
  duplicatePage,
  fillToys,
  movePage,
  newElement,
  patchElement,
  elementAt,
  setLook,
  moveElementToPage,
  changeSetup,
  pageLines,
  setPageShown,
  TEXT_SIZES,
} from '../core/pdf-doc-ops.js';
import { drawDoc, drawPageOps, layoutDoc, roleColor, roleFont } from '../core/pdf-draw.js';
import { pdfContent } from '../core/pdf-content.js';
import { lookData, makeLook, MY_LOOKS_MAX } from '../core/pdf-look.js';
import { GREY, INK, liveText, PAGE } from '../core/pdf-layout.js';
import { PDF_STYLE_KEYS } from '../core/pdf-settings.js';
import { ASSET_MAX_CHARS } from '../core/project.js';
import { escapeHtml as esc } from './dom.js';
import { loadMakerInfo, saveMakerInfo, showMakerForm } from './pdf-maker-form.js';
import { askLookName, loadMyLooks, readLookFile, saveMyLooks } from './my-looks.js';
import { createPageView } from './pdf-page-view.js';
import { drawPage, loadPdfMaker, measurer, renderPdf } from './pdf-render.js';
import { loadImage, shrinkPicture } from './pictures.js';
import { openPopup } from './popup.js';
import { shareOrDownload } from './share.js';
import { lookFileName, pdfFileName, pickProjectFile } from './storage.js';
import { STRINGS } from './strings.js';
import { YARN_COLORS } from './yarn-colors.js';

/** Longest side of the toy picture, in pixels. */
const TOY_MAX_PX = 1200;
/** Page thumbnails: pixels per mm. */
const THUMB_SCALE = 0.45;
/** Pictures of the looks: pixels per mm. */
const DESIGN_SCALE = 0.34;
/** The toy in the start screen's pictures, before there are pages. */
const START_TOY = 'start-toy';
const ADDABLE = [
  'text',
  'photo',
  'toy',
  'box',
  'circle',
  'line',
  'logo',
  'pageNumber',
  '-',
  ...LIVE_KINDS,
];
/** Longest side of a photo, in pixels. */
const PHOTO_MAX_PX = 1600;
const ALIGNS = ['left', 'center', 'right'];
/** The look's font family as a font the maker can choose. */
const FONT_OF_FAMILY = { helvetica: 'sans', times: 'serif', courier: 'typewriter' };
const WHITE = '#ffffff';

/**
 * @typedef {import('../core/pdf-doc.js').PdfDoc} PdfDoc
 * @typedef {object} DesignerState
 * @property {import('../core/project.js').Project} project
 * @property {import('../core/pattern.js').Result} result
 * @property {boolean} canUndo
 * @property {boolean} canRedo
 */

/** Distance the options window keeps from the window edge (px). */
const OPTIONS_EDGE = 8;
/** The words for each number of columns in `pdf.live.columnWays`. */
const COLUMN_NAMES = { 1: 'one', 2: 'two', 3: 'three' };

/**
 * @param {HTMLElement} el `#pdf-designer`
 * @param {object} deps
 * @param {HTMLElement} deps.overlay
 * @param {() => string} deps.newId
 * @param {(view?: string) => Promise<string>} deps.snapshot the toy as it looks now, from a view
 *   or as on screen (JPEG data URL)
 * @param {(doc: PdfDoc|null, added?: Record<string, string>) => void} deps.onPdf one undo step
 * @param {() => void} deps.onUndo
 * @param {() => void} deps.onRedo
 */
export function createPdfDesigner(el, { overlay, newId, snapshot, onPdf, onUndo, onRedo }) {
  const s = STRINGS.pdf;
  const e = STRINGS.menubar;
  el.innerHTML = `<div class="pdf-top">
      <button type="button" data-act="close" aria-label="${esc(s.close)}" title="${esc(s.close)}">✕</button>
      <button type="button" data-act="undo" aria-label="${esc(e.undo)}" title="${esc(e.undo)}">↶</button>
      <button type="button" data-act="redo" aria-label="${esc(e.redo)}" title="${esc(e.redo)}">↷</button>
      <h2>${esc(s.title)}</h2>
      <button type="button" data-act="pageSetup" data-needs-doc aria-label="${esc(s.setup.title)}" title="${esc(s.setup.title)}">⚙<span class="pdf-word"> ${esc(s.setup.title)}</span></button>
      <button type="button" data-act="look" data-needs-doc>${esc(s.look)}<span class="pdf-word"> ▾</span></button>
      <button type="button" data-act="add" data-needs-doc>${esc(s.add)}<span class="pdf-word"> ▾</span></button>
      <button type="button" class="primary" data-act="save" data-needs-doc disabled>${esc(s.save)}</button>
    </div>
    <div class="pdf-main">
      <nav class="pdf-strip" aria-label="${esc(s.pages)}" data-needs-doc>
        <div class="pdf-thumbs"></div>
        <button type="button" data-act="addPage">${esc(s.addPage)}</button>
        <button type="button" data-act="pageMenu">${esc(s.pageMenu)} ▾</button>
      </nav>
      <div class="pdf-work">
        <div class="pdf-bar" data-needs-doc>
          <p class="pdf-bar-hint muted">${esc(s.chooseHint)}</p>
          <span class="pdf-bar-crop"></span>
        </div>
        <div class="pdf-options" role="dialog" aria-label="${esc(s.options)}" hidden>
          <div class="pdf-options-head"><b>${esc(s.options)}</b>
            <button type="button" data-act="closeOptions" aria-label="${esc(s.close)}" title="${esc(s.close)}">✕</button></div>
          <div class="pdf-options-kind"></div>
          <hr />
          <div class="pdf-options-all">
            <button type="button" data-act="front">${esc(s.bar.front)}</button>
            <button type="button" data-act="back">${esc(s.bar.back)}</button>
            <button type="button" data-act="copy">${esc(s.bar.copy)}</button>
            <button type="button" data-act="lock"></button>
            <button type="button" data-act="delete">${esc(s.bar.delete)}</button>
          </div>
        </div>
        <div class="pdf-options pdf-setup" role="dialog" aria-label="${esc(s.setup.title)}" hidden>
          <div class="pdf-options-head"><b>${esc(s.setup.title)}</b>
            <button type="button" data-act="closeSetup" aria-label="${esc(s.close)}" title="${esc(s.close)}">✕</button></div>
          <div class="pdf-setup-body"></div>
        </div>
        <div class="pdf-options pdf-designs" role="dialog" aria-label="${esc(s.designTitle)}" hidden>
          <div class="pdf-options-head"><b>${esc(s.designTitle)}</b>
            <button type="button" data-act="closeDesigns" aria-label="${esc(s.close)}" title="${esc(s.close)}">✕</button></div>
          <p class="muted">${esc(s.designHint)}</p>
          <div class="pdf-design-grid" data-design-grid></div>
          <div class="pdf-designs-mine"></div>
          <hr />
          <div class="pdf-options-all">
            <button type="button" data-look-act="save">${esc(s.looks.save)}</button>
            <button type="button" data-look-act="share">${esc(s.looks.share)}</button>
            <button type="button" data-look-act="open">${esc(s.looks.open)}</button>
            <button type="button" data-look-act="remove">${esc(s.looks.remove)}</button>
            <button type="button" data-look-act="maker">${esc(s.aboutYou)}</button>
          </div>
        </div>
        <div class="pdf-view"></div>
        <div class="pdf-start" hidden>
          <h2>${esc(s.startTitle)}</h2>
          <p class="muted">${esc(s.startText)}</p>
          <div class="pdf-design-grid" data-design-grid></div>
          <div class="choices" data-my-looks></div>
        </div>
        <p class="pdf-note muted" role="status"></p>
      </div>
    </div>
    <input type="file" class="sr" accept="image/*" data-photo-file tabindex="-1" aria-hidden="true" />`;
  const q = (sel) => /** @type {HTMLElement} */ (el.querySelector(sel));
  const note = q('.pdf-note');
  const options = q('.pdf-options');
  const setupWindow = q('.pdf-setup');
  const designsWindow = q('.pdf-designs');
  /** A picture of the toy for the start screen's pictures; null until it is made. */
  let startToy = null;
  let startToyAsked = false;
  const photoFile = /** @type {HTMLInputElement} */ (q('[data-photo-file]'));
  const view = createPageView(q('.pdf-view'), {
    onChoose(id) {
      chosenId = id;
      cropping = false;
      const c = chosen();
      const live = c && LIVE_KINDS.includes(c.kind);
      say(
        c?.kind === 'photo' && !c.asset
          ? s.photo.empty
          : c?.kind === 'toy'
            ? s.toy.hint
            : live
              ? s.live.hint
              : '',
      );
      if (c?.kind === 'logo' && !loadMakerInfo().logo) say(s.photo.noLogo);
      draw();
    },
    onMoveToPage(id, toPage, box) {
      const d = moveElementToPage(doc(), pageId, toPage, id, box);
      if (d === doc()) {
        say(s.pageFull);
        return draw();
      }
      [pageId, extra, chosenId] = [toPage, 0, id];
      onPdf(d);
    },
    onCrop(id, crop, final) {
      const changed = patchElement(doc(), pageId, id, { crop });
      if (final) onPdf(changed);
      else drawMain(changed);
    },
    onOptions(button) {
      if (options.hidden) openOptions(button);
      else closeOptions();
    },
    onOpen(id) {
      const kind = page()?.elements.find((x) => x.id === id)?.kind;
      if (kind === 'photo') choosePhoto();
      if (LIVE_KINDS.includes(kind)) say(s.live.ownFirst);
    },
    onBox(id, box, final) {
      const changed = patchElement(doc(), pageId, id, box);
      if (final) onPdf(changed);
      else drawMain(changed);
    },
    onEditText(id, text) {
      const live = LIVE_KINDS.includes(page()?.elements.find((x) => x.id === id)?.kind);
      onPdf(patchElement(doc(), pageId, id, live ? { own: text } : { text, bind: null }));
    },
  });

  /** @type {string|null} the element whose options window is open */
  let optionsFor = null;
  /** @type {DesignerState|null} */
  let state = null;
  let pageId = '';
  /** 0: the page `pageId` itself; 1…: a drawn page after it with the rest of the pattern. */
  let extra = 0;
  let chosenId = /** @type {string|null} */ (null);
  /** Whether dragging the chosen photo moves the picture inside its frame. */
  let cropping = false;
  /** @type {import('./pdf-render.js').JsPdf|null} */
  let maker = null;
  let measure = null;
  /** Pictures for the screen by key (asset id, 'logo'): the data URL and the loaded picture. */
  const pictures = new Map();
  let starting = false;
  /** The maker's own starting looks (on the device). */
  let looks = loadMyLooks(newId);

  const doc = () => state?.project.pdf ?? null;
  const pageIndex = () => doc().pages.findIndex((p) => p.id === pageId);
  const page = () => doc().pages[pageIndex()];
  const chosen = () => page()?.elements.find((x) => x.id === chosenId) || null;
  const say = (text) => (note.textContent = text);

  /** The lines of page `i` to line up with. */
  const guideLines = (d, i) => ({
    lines: pageLines(d, d.pages[i]),
    margin: pageSetup(d).margin,
  });

  /** Put a window at a button: under it if there is room, else above it. */
  function placeWindow(win, button) {
    const a = button.getBoundingClientRect();
    const w = win.offsetWidth;
    const h = win.offsetHeight;
    const below = a.bottom + h + OPTIONS_EDGE <= window.innerHeight;
    win.style.left = `${Math.max(OPTIONS_EDGE, Math.min(a.left, window.innerWidth - w - OPTIONS_EDGE))}px`;
    win.style.top = `${below ? a.bottom : Math.max(OPTIONS_EDGE, a.top - h)}px`;
  }

  /** The page settings window's contents (each field shows its value). */
  function fillSetup() {
    const set = pageSetup(doc());
    const t = s.setup;
    const p = page();
    const number = (key, label, value) =>
      `<label class="pdf-setup-row"><span>${esc(label)}</span><input type="number" data-setup="${key}" min="${MARGIN_RANGE.min}" max="${MARGIN_RANGE.max}" step="1" value="${value}" inputmode="numeric" /></label>`;
    const text = (key, label, value, hint) =>
      `<label class="pdf-setup-row wide"><span>${esc(label)}</span><input type="text" data-setup="${key}" value="${esc(value)}" placeholder="${esc(hint)}" /></label>`;
    const pick = (act, label) => `<button type="button" data-act="${act}">${esc(label)} ▾</button>`;
    const shown = (what, label) =>
      `<button type="button" data-act="pageShown" data-what="${what}" aria-pressed="${!p[what]}">${esc(label)}</button>`;
    const footer = set.footer ?? drawContext(loadMakerInfo(), true).ctx.content.footer;
    const body = q('.pdf-setup-body');
    // Typing in a field isn't disturbed by the redraw its change causes.
    const typing = body.contains(document.activeElement) && document.activeElement.matches('input');
    if (typing) return;
    body.innerHTML = `<h3>${esc(t.allPages)}</h3>
      ${number('margin', t.margin, set.margin)}
      <p class="muted">${esc(t.marginHint)}</p>
      <div class="pdf-options-kind">${pick('borderKind', `${t.border}: ${t.borders[set.border]}`)}${
        set.border === 'none' ? '' : pick('borderColor', t.borderColor)
      }</div>
      ${set.border === 'none' ? '' : number('borderAt', t.borderAt, set.borderAt)}
      ${text('header', t.header, set.header, t.none)}
      <div class="pdf-options-kind">${pick('headerAlign', `${t.lineUp}: ${s.aligns[set.headerAlign]}`)}</div>
      ${text('footer', t.footer, footer, t.none)}
      <div class="pdf-options-kind">${pick('footerAlign', `${t.lineUp}: ${s.aligns[set.footerAlign]}`)}${
        set.footer === null
          ? ''
          : `<button type="button" data-act="footerSuggested">${esc(t.footerSuggested)}</button>`
      }</div>
      <hr /><h3>${esc(t.thisPage)}</h3>
      <div class="pdf-options-kind">${shown('hideHeader', t.header)}${shown('hideFooter', t.footer)}${shown('hideBorder', t.border)}</div>`;
  }
  function closeSetup() {
    setupWindow.hidden = true;
    document.removeEventListener('pointerdown', outsideSetup, true);
  }
  function outsideSetup(ev) {
    const t = /** @type {HTMLElement} */ (ev.target);
    if (!t.closest('.pdf-setup, #popup, [data-act=pageSetup], [data-act=undo], [data-act=redo]'))
      closeSetup();
  }
  el.addEventListener('change', (ev) => {
    const t = /** @type {HTMLInputElement} */ (ev.target);
    const key = t.dataset?.setup;
    if (!key) return;
    t.blur();
    const value = t.type === 'number' ? Number(t.value) : t.value;
    change(changeSetup(doc(), { [key]: value }));
    fillSetup();
  });

  /** Open the options window of the chosen element at its gear button. */
  function openOptions(button) {
    optionsFor = chosenId;
    options.hidden = false;
    const a = button.getBoundingClientRect();
    const w = options.offsetWidth;
    const h = options.offsetHeight;
    const below = a.bottom + h + OPTIONS_EDGE <= window.innerHeight;
    options.style.left = `${Math.max(OPTIONS_EDGE, Math.min(a.right - w, window.innerWidth - w - OPTIONS_EDGE))}px`;
    options.style.top = `${below ? a.bottom : Math.max(OPTIONS_EDGE, a.top - h)}px`;
    document.addEventListener('pointerdown', outsideOptions, true);
  }
  function closeOptions() {
    optionsFor = null;
    options.hidden = true;
    document.removeEventListener('pointerdown', outsideOptions, true);
  }
  /** A tap elsewhere closes the window; its own pop-ups don't. */
  function outsideOptions(ev) {
    const t = /** @type {HTMLElement} */ (ev.target);
    if (t.closest('.pdf-options, #popup, [data-gear], [data-act=undo], [data-act=redo]')) return;
    closeOptions();
  }

  /** The pictures the pages use, by key; loads new ones and draws again when they arrive. */
  function images(settings) {
    const urls = { ...state.project.assets, ...(settings.logo ? { logo: settings.logo } : {}) };
    for (const [key, url] of Object.entries(urls)) {
      const known = pictures.get(key);
      if (known?.url === url) continue;
      const entry = { url, img: null };
      pictures.set(key, entry);
      loadImage(url).then((img) => {
        entry.img = img;
        if (pictures.get(key) === entry) draw();
      });
    }
    const loaded = [...pictures].filter(([key, p]) => p.img && urls[key] === p.url);
    return {
      urls,
      sizes: Object.fromEntries(loaded.map(([k, p]) => [k, { w: p.img.width, h: p.img.height }])),
      imgs: Object.fromEntries(loaded.map(([k, p]) => [k, p.img])),
    };
  }

  function drawContext(settings, screen) {
    const content = pdfContent(state.result, state.project, {
      author: settings.author,
      shop: settings.shop,
      year: new Date().getFullYear(),
    });
    const pics = images(settings);
    return {
      pics,
      ctx: {
        content,
        accent: settings.accent,
        measure,
        images: pics.sizes,
        placeholders: screen ? s.placeholders : null,
      },
    };
  }

  /** The page being worked on, from `d` (a change not yet kept while a finger moves). */
  function drawMain(d) {
    const { ctx, pics } = drawContext(loadMakerInfo(), true);
    const i = d.pages.findIndex((p) => p.id === pageId);
    const ops = drawPageOps(d, i, ctx);
    view.render({
      page: d.pages[i],
      ops,
      images: pics.imgs,
      chosenId,
      cropping,
      ...guideLines(d, i),
    });
  }

  /** The drawn pages before and after `shown`, in print order. */
  function otherPages(laid, shown) {
    const pages = laid.map((p, n) => ({
      id: doc().pages[p.page].id,
      extra: p.extra,
      ops: p.ops,
      label: p.extra ? s.restPage({ n: n + 1 }) : s.page({ n: n + 1 }),
    }));
    const at = laid.indexOf(shown);
    return { before: pages.slice(0, at), after: pages.slice(at + 1) };
  }

  /**
   * @param {import('../core/pdf-draw.js').PageDrawing[]} laid
   * @param {Record<string, HTMLImageElement>} imgs
   */
  function drawThumbs(laid, imgs) {
    const d = doc();
    const thumbs = q('.pdf-thumbs');
    thumbs.innerHTML = laid
      .map((p, n) => {
        const id = d.pages[p.page].id;
        const current = id === pageId && p.extra === extra ? ' aria-current="page"' : '';
        const label = p.extra ? s.restPage({ n: n + 1 }) : s.page({ n: n + 1 });
        return `<button type="button" class="pdf-thumb${p.extra ? ' extra' : ''}" data-page="${esc(id)}" data-extra="${p.extra}" aria-label="${esc(label)}"${current}><canvas></canvas><span>${n + 1}</span></button>`;
      })
      .join('');
    const dpr = window.devicePixelRatio || 1;
    thumbs.querySelectorAll('canvas').forEach((c, i) => {
      c.width = Math.round(PAGE.w * THUMB_SCALE * dpr);
      c.height = Math.round(PAGE.h * THUMB_SCALE * dpr);
      drawPage(c.getContext('2d'), laid[i].ops, THUMB_SCALE * dpr, imgs);
    });
    thumbs.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }

  function draw() {
    if (!state || el.hidden || view.busy()) return;
    const d = doc();
    q('[data-act=undo]').toggleAttribute('disabled', !state.canUndo);
    q('[data-act=redo]').toggleAttribute('disabled', !state.canRedo);
    for (const node of el.querySelectorAll('[data-needs-doc]')) node.hidden = !d;
    q('.pdf-start').hidden = !!d;
    q('.pdf-view').hidden = !d;
    q('[data-act=save]').toggleAttribute('disabled', !maker);
    if (!d) {
      fillDesignGrid(q('.pdf-start [data-design-grid]'), loadMakerInfo().style);
      if (!startToyAsked) makeStartToy();
      q('[data-my-looks]').innerHTML = looks
        .map(
          (l) =>
            `<button type="button" class="choice" data-start-my="${esc(l.id)}"><b>${esc(l.name)}</b><small>${esc(s.looks.yours)}</small></button>`,
        )
        .join('');
      return;
    }
    if (!d.pages.some((p) => p.id === pageId)) [pageId, extra] = [d.pages[0].id, 0];
    if (!chosen() || extra) chosenId = null;
    const c = chosen();
    if (c?.kind !== 'photo' || !c.asset) cropping = false;
    if (c?.id !== optionsFor) closeOptions();
    if (c) {
      q('.pdf-options-kind').innerHTML = kindButtons(c);
      q('[data-act=lock]').textContent = c.locked ? s.bar.unlock : s.bar.lock;
    }
    // While a photo is moved in its frame, the window is out of the way: its size is in the bar.
    q('.pdf-bar-hint').hidden = cropping;
    q('.pdf-bar-crop').innerHTML = cropping
      ? `<label class="pdf-crop-zoom">${esc(s.photo.zoom)} <input type="range" min="1" max="5" step="0.1" value="${c.crop.zoom}" data-zoom /></label>`
      : '';
    if (!measure) return;
    const { ctx, pics } = drawContext(loadMakerInfo(), true);
    const laid = layoutDoc(d, ctx);
    const i = pageIndex();
    // The design got smaller: that drawn page is gone, show its page.
    let shown = laid.find((p) => p.page === i && p.extra === extra);
    if (!shown) [extra, shown] = [0, laid.find((p) => p.page === i)];
    q('[data-act=add]').toggleAttribute('disabled', extra > 0);
    q('[data-act=pageMenu]').toggleAttribute('disabled', extra > 0);
    q('.pdf-bar-hint').textContent = extra ? s.restHint : c ? s.optionsHint : s.chooseHint;
    // A drawn page has nothing to choose; its own id starts it at the whole page.
    const restPage = { ...page(), id: `${pageId}+${extra}`, elements: [] };
    view.render({
      page: extra ? restPage : page(),
      ops: shown.ops,
      images: pics.imgs,
      chosenId,
      cropping,
      ...guideLines(d, i),
      others: otherPages(laid, shown),
    });
    drawThumbs(laid, pics.imgs);
    if (!setupWindow.hidden) fillSetup();
    if (!designsWindow.hidden) fillDesigns();
  }

  /** The cover and pattern page of `d`, as a look's picture shows them. */
  function samplePages(d) {
    const pattern = d.pages.find((p) => p.elements.some((e) => e.kind === 'pattern'));
    const pages = [...new Set([d.pages[0], pattern ?? d.pages[1]])].filter(Boolean);
    return { ...d, pages };
  }

  /**
   * One picture per look, of the maker's own pages in that look.
   * @param {HTMLElement} grid
   * @param {string} current the look marked as chosen
   */
  function fillDesignGrid(grid, current) {
    // The buttons stay: a tap must not lose its button when the pictures are drawn again.
    if (!grid.children.length)
      grid.innerHTML = PDF_STYLE_KEYS.map(
        (key) =>
          `<button type="button" class="pdf-design" data-design="${key}"><span class="pdf-design-pages"></span><b>${esc(s.styles[key].title)}</b><small>${esc(s.styles[key].text)}</small></button>`,
      ).join('');
    for (const tile of grid.querySelectorAll('[data-design]'))
      tile.setAttribute('aria-pressed', String(tile.dataset.design === current));
    if (!measure) return;
    const { ctx, pics } = drawContext(loadMakerInfo(), true);
    const d = doc();
    if (startToy)
      ctx.images = { ...ctx.images, [START_TOY]: { w: startToy.width, h: startToy.height } };
    const imgs = startToy ? { ...pics.imgs, [START_TOY]: startToy } : pics.imgs;
    const dpr = window.devicePixelRatio || 1;
    for (const tile of grid.querySelectorAll('[data-design]')) {
      const key = /** @type {any} */ (tile.dataset.design);
      const shown = d
        ? setLook(d, key, newId)
        : fillToys(createDoc(key, { newId }), startToy ? START_TOY : null);
      const place = tile.querySelector('.pdf-design-pages');
      place.replaceChildren();
      for (const { ops } of layoutDoc(samplePages(shown), ctx).filter((p) => !p.extra)) {
        const c = document.createElement('canvas');
        c.width = Math.round(PAGE.w * DESIGN_SCALE * dpr);
        c.height = Math.round(PAGE.h * DESIGN_SCALE * dpr);
        drawPage(c.getContext('2d'), ops, DESIGN_SCALE * dpr, imgs);
        place.append(c);
      }
    }
  }

  /** The start screen's pictures show the real toy once its picture is ready. */
  function makeStartToy() {
    startToyAsked = true;
    snapshot().then((url) => {
      const img = new Image();
      img.onload = () => {
        startToy = img;
        draw();
      };
      img.src = url;
    });
  }

  function fillDesigns() {
    fillDesignGrid(q('.pdf-designs [data-design-grid]'), doc().look);
    q('.pdf-designs-mine').innerHTML = looks.length
      ? `<h3>${esc(s.myLooks)}</h3><div class="pdf-options-all">${looks
          .map((l) => `<button type="button" data-my-look="${esc(l.id)}">${esc(l.name)}</button>`)
          .join('')}</div>`
      : '';
    q('[data-look-act=remove]').hidden = !looks.length;
  }

  function closeDesigns() {
    designsWindow.hidden = true;
    document.removeEventListener('pointerdown', outsideDesigns, true);
  }
  function outsideDesigns(ev) {
    const t = /** @type {HTMLElement} */ (ev.target);
    if (!t.closest('.pdf-designs, #popup, [data-act=look], [data-act=undo], [data-act=redo]'))
      closeDesigns();
  }

  /**
   * A new picture of the toy for a toy place (one undo step).
   * @param {string} id
   * @param {import('../core/pdf-doc.js').ToyView} view
   * @param {string} [look] one of `TOY_LOOKS`; left out: as on screen
   */
  async function takeToyPicture(id, view, look) {
    const onPage = pageId;
    const shot = await snapshot(view === 'screen' ? undefined : view, look);
    const url = await shrinkPicture(shot, TOY_MAX_PX, ASSET_MAX_CHARS, false);
    if (!url) return say(s.failed);
    const asset = newId();
    const d = patchElement(doc(), onPage, id, { asset, view, look });
    if (d !== doc()) onPdf(d, { [asset]: url });
  }

  async function start(look) {
    if (starting) return;
    starting = true;
    saveMakerInfo({ style: look });
    try {
      const toy = await shrinkPicture(await snapshot(), TOY_MAX_PX, ASSET_MAX_CHARS, false);
      const fresh = createDoc(look, { newId });
      if (!toy) return onPdf(fresh);
      const id = newId();
      onPdf(fillToys(fresh, id), { [id]: toy });
      say(s.hint);
    } finally {
      starting = false;
    }
  }

  /**
   * Replace the pages with one of my looks and a new picture of the toy (one undo step).
   * @param {import('../core/pdf-look.js').MyLook} look
   */
  async function useLook(look) {
    if (starting) return;
    starting = true;
    const before = doc();
    try {
      const toy = await shrinkPicture(await snapshot(), TOY_MAX_PX, ASSET_MAX_CHARS, false);
      const id = newId();
      const pdf = toy ? fillToys(look.pdf, id) : look.pdf;
      onPdf(structuredClone(pdf), { ...look.assets, ...(toy ? { [id]: toy } : {}) });
      say(before ? s.looks.replaced({ name: look.name }) : s.hint);
    } finally {
      starting = false;
    }
  }

  /** Keep `look` with my looks; false (and a note) when there is no room. */
  function keepLook(look) {
    const next = [...looks, look];
    if (next.length > MY_LOOKS_MAX || !saveMyLooks(next)) {
      say(s.looks.full);
      return false;
    }
    looks = next;
    return true;
  }

  /** The current pages as a look, named by the maker; null when cancelled. */
  async function lookFromPages(title, action) {
    const name = await askLookName(overlay, { title, name: state.project.meta.title, action });
    return name === null ? null : makeLook(name, doc(), state.project.assets ?? {}, newId);
  }

  const lookActions = {
    async save() {
      const look = await lookFromPages(s.looks.saveTitle, s.looks.keep);
      if (look && keepLook(look)) say(s.looks.saved({ name: look.name }));
    },
    async share() {
      const look = await lookFromPages(s.looks.shareTitle, s.looks.shareButton);
      if (!look) return;
      const file = new File([JSON.stringify(lookData(look))], lookFileName(look.name), {
        type: 'application/json',
      });
      await shareOrDownload(file, look.name);
    },
    async open() {
      const file = await pickProjectFile();
      if (!file) return;
      const look = await readLookFile(file, newId);
      if (!look) return say(s.looks.notALook);
      if (keepLook(look)) say(s.looks.added({ name: look.name }));
    },
    remove(button) {
      const items = looks.map((l) => ({ id: l.id, label: l.name }));
      openPopup(button, items, (id) => {
        const gone = looks.find((l) => l.id === id);
        looks = looks.filter((l) => l !== gone);
        saveMyLooks(looks);
        closeDesigns();
        say(s.looks.removed({ name: gone.name }));
      });
    },
  };

  async function save() {
    const button = /** @type {HTMLButtonElement} */ (q('[data-act=save]'));
    button.disabled = true;
    try {
      const { ctx, pics } = drawContext(loadMakerInfo(), false);
      const blob = renderPdf(maker, { pages: drawDoc(doc(), ctx) }, pics.urls);
      const title = state.project.meta.title;
      await shareOrDownload(
        new File([blob], pdfFileName(title), { type: 'application/pdf' }),
        title,
      );
      say(s.ready);
    } catch {
      say(s.failed);
    } finally {
      button.disabled = false;
    }
  }

  /** The text style of `t` as drawn: the look's unless the text sets its own. */
  function textStyle(t) {
    const base = roleFont(doc().look, t.role);
    return {
      font: t.font ?? FONT_OF_FAMILY[base.font],
      lookFont: FONT_OF_FAMILY[base.font],
      size: t.size ?? base.size,
      lookSize: base.size,
      bold: t.bold ?? base.fontStyle === 'bold',
      color: t.color ?? roleColor(doc().look, t.role, 'accent'),
    };
  }

  /** The buttons of the element bar for the chosen element's kind (each shows its value). */
  function kindButtons(c) {
    const st = s.style;
    const button = (act, label, title, pressed, attrs = '') =>
      `<button type="button" data-act="${act}" ${attrs} aria-label="${esc(title)}" title="${esc(title)}"${
        pressed === undefined ? '' : ` aria-pressed="${pressed}"`
      }>${label}</button>`;
    const accent = loadMakerInfo().accent;
    const dot = (color) =>
      `<span class="dot" style="background:${esc(color === 'accent' ? accent : (color ?? 'transparent'))}"></span>`;
    const align = button(
      'align',
      `${esc(s.aligns[c.align])} ▾`,
      st.align({ name: s.aligns[c.align] }),
    );
    if (c.kind === 'pageNumber') return align;
    if (c.kind === 'shape') {
      const line = button('stroke', `${dot(c.stroke)}${esc(st.line)} ▾`, st.line);
      if (c.shape === 'line') return line;
      return button('fill', `${dot(c.fill)}${esc(st.fill)} ▾`, st.fill) + line;
    }
    if (c.kind === 'photo') {
      const p = s.photo;
      const choose = button(
        'photo',
        esc(c.asset ? p.replace : p.choose),
        c.asset ? p.replace : p.choose,
      );
      if (!c.asset) return choose;
      return (
        choose +
        button('crop', esc(p.crop), p.crop, cropping) +
        button('round', esc(p.round), p.round, c.round)
      );
    }
    const sizeSlider = `<label class="pdf-crop-zoom">${esc(s.pictureSize)} <input type="range" min="${PICTURE_SIZE.min}" max="${PICTURE_SIZE.max}" step="0.05" value="${c.size ?? 1}" data-picture-size /></label>`;
    if (c.kind === 'logo') return sizeSlider;
    if (c.kind === 'toy') {
      const names = s.toy.views;
      const lookLabel = c.look ? STRINGS.options.looks[c.look] : s.toy.lookAsShown;
      return (
        sizeSlider +
        button('toyLook', `${esc(lookLabel)} ▾`, s.toy.look) +
        TOY_VIEWS.map((v) =>
          button(
            'view',
            esc(names[v]),
            s.toy.viewLabel({ name: names[v] }),
            c.view === v,
            `data-view="${v}"`,
          ),
        ).join('')
      );
    }
    if (LIVE_KINDS.includes(c.kind)) {
      const l = s.live;
      const columns = button(
        'columns',
        `${esc(l.columnWays[COLUMN_NAMES[c.columns ?? 1]])} ▾`,
        l.columns,
      );
      if (c.own !== null) return button('follow', esc(l.follow), l.follow) + columns;
      const own = button('own', esc(l.own), l.own);
      const pieces = c.kind === 'pattern' ? button('pieces', `${esc(l.pieces)} ▾`, l.pieces) : '';
      return own + pieces + columns;
    }
    if (c.kind !== 'text') return '';
    const t = textStyle(c);
    return [
      button('kind', `${esc(s.kinds[c.role])} ▾`, st.kind({ name: s.kinds[c.role] })),
      button('font', `${esc(s.fonts[t.font])} ▾`, st.font({ name: s.fonts[t.font] })),
      button('size', `${esc(s.points({ n: t.size }))} ▾`, st.size({ n: t.size })),
      button('bold', 'B', st.bold, t.bold),
      button('italic', 'I', st.italic, !!c.italic),
      align,
      button('color', `${dot(t.color)}${esc(st.color)} ▾`, st.color),
    ].join('');
  }

  /** Colours to choose from: the look's (texts), none (shapes), then accent, ink and yarns. */
  function colorItems(current, { look = false, none = false } = {}) {
    const c = s.colors;
    const items = [
      ...(look ? [{ id: '', label: c.look }] : []),
      ...(none ? [{ id: 'none', label: c.none }] : []),
      { id: 'accent', label: c.accent, dot: loadMakerInfo().accent },
      { id: INK, label: c.black, dot: INK },
      { id: GREY, label: c.grey, dot: GREY },
      { id: WHITE, label: c.white, dot: WHITE },
      ...state.project.yarns.map((y) => ({
        id: y.color.toLowerCase(),
        label: y.name,
        dot: y.color,
      })),
    ];
    return items
      .filter((item, i) => items.findIndex((other) => other.id === item.id) === i)
      .map((item) => ({ ...item, checked: item.id === current }));
  }

  /** Open the device's photos (or camera) for the chosen photo place. */
  function choosePhoto() {
    photoFile.value = '';
    photoFile.click();
  }
  photoFile.addEventListener('change', async () => {
    const file = photoFile.files[0];
    const [onPage, id] = [pageId, chosenId];
    if (!file || !id) return;
    const url = await shrinkPicture(file, PHOTO_MAX_PX, ASSET_MAX_CHARS, false);
    if (!url) return say(s.photo.failed);
    const asset = newId();
    const crop = { x: 0, y: 0, zoom: 1 };
    const d = patchElement(doc(), onPage, id, { asset, crop });
    if (d !== doc()) onPdf(d, { [asset]: url });
    say('');
  });
  /** The crop slider: the picture follows while it moves; letting go is one undo step. */
  const zoomTo = (input, final) => {
    const crop = { ...chosen().crop, zoom: Number(input.value) };
    const d = patchElement(doc(), pageId, chosenId, { crop });
    if (final) onPdf(d);
    else drawMain(d);
  };
  /** The picture size slider: the same, for a toy picture or logo in its box. */
  const sizeTo = (input, final) => {
    const d = patchElement(doc(), pageId, chosenId, { size: Number(input.value) });
    if (final) onPdf(d);
    else drawMain(d);
  };
  el.addEventListener('input', (ev) => {
    const t = /** @type {HTMLInputElement} */ (ev.target);
    if (t.matches('[data-zoom]')) zoomTo(t, false);
    if (t.matches('[data-picture-size]')) sizeTo(t, false);
  });
  el.addEventListener('change', (ev) => {
    const t = /** @type {HTMLInputElement} */ (ev.target);
    if (t.matches('[data-zoom]')) zoomTo(t, true);
    if (t.matches('[data-picture-size]')) sizeTo(t, true);
  });

  const change = (d) => d !== doc() && onPdf(d);
  /** Change the chosen element (one undo step). */
  const patch = (fields) => change(patchElement(doc(), pageId, chosenId, fields));
  /** A pop-up of choices for the chosen element; `fields(id)` is the change for a choice. */
  const choose = (button, items, fields) => openPopup(button, items, (id) => patch(fields(id)));
  const accents = () =>
    [
      ...state.project.yarns.map((y) => ({ color: y.color, name: y.name })),
      ...YARN_COLORS.map((c) => ({ color: c.color, name: STRINGS.yarnColors[c.key] })),
    ].filter((a, i, all) => all.findIndex((b) => b.color === a.color) === i);

  /** A pop-up of Left / Middle / Right for a page setting. */
  function alignPopup(button, key) {
    const now = pageSetup(doc())[key];
    const items = ALIGNS.map((a) => ({ id: a, label: s.aligns[a], checked: a === now }));
    openPopup(button, items, (a) => change(changeSetup(doc(), { [key]: a })));
  }

  const actions = {
    close: () => designer.close(),
    undo: onUndo,
    redo: onRedo,
    save,
    look(button) {
      if (!designsWindow.hidden) return closeDesigns();
      designsWindow.hidden = false;
      fillDesigns();
      placeWindow(designsWindow, button);
      document.addEventListener('pointerdown', outsideDesigns, true);
    },
    closeDesigns,
    add(button) {
      const items = ADDABLE.map((kind) =>
        kind === '-' ? kind : { id: kind, label: s.addItems[kind] },
      );
      openPopup(button, items, (kind) => {
        const element = newElement(/** @type {any} */ (kind), newId, doc().look, s.newText);
        const d = addElement(doc(), pageId, element);
        if (d === doc()) return say(s.pageFull);
        chosenId = element.id;
        onPdf(d);
        if (kind === 'photo') choosePhoto();
        if (kind === 'toy') takeToyPicture(element.id, 'screen');
        if (kind === 'logo' && !loadMakerInfo().logo) say(s.photo.noLogo);
      });
    },
    addPage(button) {
      const items = LAYOUT_KEYS.map((key) => ({ id: key, label: s.layouts[key] }));
      openPopup(button, items, (layout) => {
        const at = pageIndex() + 1;
        const d = addPage(doc(), at, /** @type {any} */ (layout), newId);
        if (d === doc()) return say(s.docFull);
        [pageId, extra] = [d.pages[at].id, 0];
        chosenId = null;
        onPdf(d);
      });
    },
    pageMenu(button) {
      const i = pageIndex();
      const last = doc().pages.length - 1;
      const p = s.pageItems;
      const items = [
        { id: 'layout', label: p.layout },
        '-',
        { id: 'copy', label: p.copy },
        { id: 'earlier', label: p.earlier, disabled: i === 0 },
        { id: 'later', label: p.later, disabled: i === last },
        '-',
        { id: 'delete', label: p.delete, disabled: last === 0 },
      ];
      openPopup(button, items, (id) => {
        if (id === 'layout') {
          const layouts = LAYOUT_KEYS.map((key) => ({
            id: key,
            label: s.layouts[key],
            checked: key === page().layout,
          }));
          openPopup(button, layouts, (layout) => {
            change(changeLayout(doc(), pageId, /** @type {any} */ (layout), newId));
            say(s.layoutDone);
          });
        }
        if (id === 'copy') {
          const d = duplicatePage(doc(), pageId, newId);
          if (d === doc()) return say(s.docFull);
          pageId = d.pages[i + 1].id;
          onPdf(d);
        }
        if (id === 'earlier' || id === 'later')
          change(movePage(doc(), pageId, i + (id === 'later' ? 1 : -1)));
        if (id === 'delete') change(deletePage(doc(), pageId));
      });
    },
    front: () => change(arrange(doc(), pageId, chosenId, 'front')),
    back: () => change(arrange(doc(), pageId, chosenId, 'back')),
    copy() {
      const id = newId();
      const d = duplicateElement(doc(), pageId, chosenId, id);
      if (d === doc()) return say(s.pageFull);
      chosenId = id;
      onPdf(d);
    },
    lock: () => patch({ locked: chosen().locked ? undefined : true }),
    kind(button) {
      const items = ROLES.map((role) => ({
        id: role,
        label: s.kinds[role],
        checked: chosen().role === role,
      }));
      // The kind of text decides its size and weight again; font, slant and colour stay.
      choose(button, items, (role) => ({ role, size: undefined, bold: undefined }));
    },
    font(button) {
      const c = chosen();
      const items = [
        { id: '', label: s.fromLook({ value: s.fonts[textStyle(c).lookFont] }), checked: !c.font },
        ...FONT_KEYS.map((key) => ({ id: key, label: s.fonts[key], checked: c.font === key })),
      ];
      choose(button, items, (key) => ({ font: key || undefined }));
    },
    size(button) {
      const c = chosen();
      const items = [
        {
          id: '',
          label: s.fromLook({ value: s.points({ n: textStyle(c).lookSize }) }),
          checked: c.size === undefined,
        },
        ...TEXT_SIZES.map((n) => ({
          id: String(n),
          label: s.points({ n }),
          checked: c.size === n,
        })),
      ];
      choose(button, items, (n) => ({ size: n ? Number(n) : undefined }));
    },
    photo: choosePhoto,
    own() {
      const { content } = drawContext(loadMakerInfo(), true).ctx;
      const c = chosen();
      patch({ own: liveText(c.kind, content, c.kind === 'pattern' ? c.parts : null) });
      closeOptions();
      say(s.live.typeHint);
    },
    follow: () => patch({ own: null }),
    closeOptions,
    closeSetup,
    pageSetup(button) {
      if (!setupWindow.hidden) return closeSetup();
      setupWindow.hidden = false;
      fillSetup();
      placeWindow(setupWindow, button);
      document.addEventListener('pointerdown', outsideSetup, true);
    },
    pageShown(button) {
      const what = /** @type {any} */ (button.dataset.what);
      change(setPageShown(doc(), pageId, what, !!page()[what]));
    },
    borderKind(button) {
      const now = pageSetup(doc()).border;
      const items = BORDER_KINDS.map((id) => ({
        id,
        label: s.setup.borders[id],
        checked: id === now,
      }));
      openPopup(button, items, (id) =>
        change(changeSetup(doc(), { border: /** @type {any} */ (id) })),
      );
    },
    borderColor(button) {
      const items = colorItems(pageSetup(doc()).borderColor);
      openPopup(button, items, (id) => change(changeSetup(doc(), { borderColor: id })));
    },
    headerAlign(button) {
      alignPopup(button, 'headerAlign');
    },
    footerAlign(button) {
      alignPopup(button, 'footerAlign');
    },
    footerSuggested: () => change(changeSetup(doc(), { footer: null })),
    columns(button) {
      const now = chosen().columns ?? 1;
      const items = COLUMN_CHOICES.map((n) => ({
        id: String(n),
        label: s.live.columnWays[COLUMN_NAMES[n]],
        checked: n === now,
      }));
      choose(button, items, (n) => ({ columns: n === '1' ? undefined : Number(n) }));
    },
    pieces(button) {
      const all = drawContext(loadMakerInfo(), true).ctx.content.parts;
      const on = (c) => c.parts ?? all.map((p) => p.id);
      const items = [
        { id: '', label: s.live.allPieces, checked: !chosen().parts },
        '-',
        ...all.map((p) => ({ id: p.id, label: p.name, pressed: on(chosen()).includes(p.id) })),
      ];
      openPopup(button, items, (id) => {
        if (!id) return patch({ parts: null, flow: 'pattern' });
        const c = chosen();
        const parts = on(c).includes(id) ? on(c).filter((p) => p !== id) : [...on(c), id];
        // A pattern box always shows at least one piece: the switch flips back.
        if (!parts.length) {
          document
            .querySelector(`#popup [data-id="${CSS.escape(id)}"]`)
            ?.setAttribute('aria-pressed', 'true');
          return;
        }
        const every = all.every((p) => parts.includes(p.id));
        patch(every ? { parts: null, flow: 'pattern' } : { parts, flow: c.id });
      });
    },
    view: (button) =>
      takeToyPicture(chosenId, /** @type {any} */ (button.dataset.view), chosen().look),
    toyLook(button) {
      const c = chosen();
      const items = TOY_LOOKS.map((id) => ({
        id,
        label: STRINGS.options.looks[id],
        checked: c.look === id,
      }));
      openPopup(button, items, (look) => takeToyPicture(chosenId, c.view, look));
    },
    crop() {
      cropping = !cropping;
      closeOptions();
      say(cropping ? s.photo.cropHint : '');
      draw();
    },
    round: () => patch({ round: !chosen().round }),
    bold: () => patch({ bold: !textStyle(chosen()).bold }),
    italic: () => patch({ italic: chosen().italic ? undefined : true }),
    align(button) {
      const items = ALIGNS.map((a) => ({
        id: a,
        label: s.aligns[a],
        checked: chosen().align === a,
      }));
      choose(button, items, (align) => ({ align }));
    },
    color(button) {
      const items = colorItems(chosen().color ?? '', { look: true });
      choose(button, items, (id) => ({ color: id || undefined }));
    },
    fill(button) {
      const items = colorItems(chosen().fill ?? 'none', { none: true });
      choose(button, items, (id) => ({ fill: id === 'none' ? null : id }));
    },
    stroke(button) {
      const c = chosen();
      const items = colorItems(c.stroke ?? 'none', { none: c.shape !== 'line' });
      choose(button, items, (id) => ({ stroke: id === 'none' ? null : id }));
    },
    delete: () => designer.deleteChosen(),
  };

  el.addEventListener('click', (ev) => {
    const t = /** @type {HTMLElement} */ (ev.target);
    const pageButton = t.closest('[data-page]');
    if (pageButton) {
      pageId = pageButton.dataset.page;
      extra = Number(pageButton.dataset.extra);
      chosenId = null;
      // A tap on a page beside the chosen one also chooses what is under the finger.
      if (!extra && pageButton.classList.contains('pdf-other')) {
        const r = pageButton.getBoundingClientRect();
        const mm = PAGE.w / r.width;
        const x = (ev.clientX - r.left) * mm;
        const y = (ev.clientY - r.top) * mm;
        chosenId = elementAt(page(), x, y);
      }
      say(extra ? s.restNote : '');
      return draw();
    }
    const design = t.closest('[data-design]');
    if (design) {
      const key = /** @type {any} */ (design.dataset.design);
      if (!doc()) return start(key);
      saveMakerInfo({ style: key });
      return change(setLook(doc(), key, newId));
    }
    const lookAct = t.closest('[data-look-act]');
    if (lookAct) {
      const id = lookAct.dataset.lookAct;
      if (id === 'remove') return lookActions.remove(lookAct);
      closeDesigns();
      if (id === 'maker') return showMakerForm(overlay, { accents: accents(), onChange: draw });
      return lookActions[id](lookAct);
    }
    const myLook = t.closest('[data-my-look]');
    if (myLook) {
      closeDesigns();
      return useLook(looks.find((l) => l.id === myLook.dataset.myLook));
    }
    const mine = t.closest('[data-start-my]');
    if (mine) return useLook(looks.find((l) => l.id === mine.dataset.startMy));
    const act = t.closest('[data-act]');
    if (act && actions[act.dataset.act]) actions[act.dataset.act](act);
  });

  const designer = {
    open() {
      el.hidden = false;
      [startToy, startToyAsked] = [null, false];
      say(doc() ? s.hint : '');
      if (maker) return draw();
      say(s.preparing);
      draw();
      loadPdfMaker()
        .then((JsPDF) => {
          maker = JsPDF;
          measure = measurer(JsPDF);
          say(doc() ? s.hint : '');
          draw();
        })
        .catch(() => say(s.failed));
    },
    close() {
      view.stopTyping();
      closeOptions();
      closeSetup();
      el.hidden = true;
      chosenId = null;
    },
    shown: () => !el.hidden,
    /** @param {DesignerState} next */
    render(next) {
      state = next;
      draw();
    },
    /** Esc: stop typing, else stop moving the photo, else choose nothing, else back to the toy. */
    escape() {
      if (view.stopTyping()) return;
      if (!setupWindow.hidden) return closeSetup();
      if (!options.hidden) return closeOptions();
      if (cropping) {
        cropping = false;
        say('');
        draw();
      } else if (chosenId) {
        chosenId = null;
        draw();
      } else designer.close();
    },
    /** Delete the chosen element (Delete key, element bar). */
    deleteChosen() {
      if (!chosenId || !doc()) return;
      const d = deleteElement(doc(), pageId, chosenId);
      chosenId = null;
      change(d);
    },
  };
  return designer;
}
