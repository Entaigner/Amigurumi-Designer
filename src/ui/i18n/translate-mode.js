/**
 * The translating setup (`VITE_TRANSLATE=true`): ✎ Translate and 🔍 Find a text in the
 * menu bar. While Translate is on, a tap on any text opens the Translate dialog for it instead of
 * working the app; Save writes the language file through the dev server and the page shows the
 * new text at once. Loaded only in that setup.
 * @module ui/i18n/translate-mode
 */
import '../styles/translate.css';
import { escapeHtml as esc } from '../dom.js';
import { LANG, STRINGS, marks, translator } from '../strings.js';
import { findMarks, replaceMarked, stripMarks } from './i18n.js';
import { languageOf } from './languages.js';
import { ENGLISH, showTranslate } from './translate-dialog.js';

/** Where the dev server takes translations (tools/vite-plugin-translations.js). */
const SAVE_URL = '/__translations';
/** Events that would work the app; while translating they don't reach it. */
const BLOCKED = [
  'pointerdown',
  'pointerup',
  'mousedown',
  'mouseup',
  'click',
  'dblclick',
  'touchstart',
  'touchend',
  'contextmenu',
];
/** Attributes that can hold a text. */
const TEXT_ATTRIBUTES = ['title', 'aria-label', 'placeholder'];

/**
 * The texts an element shows itself: its attributes, and its whole text when `deep`, else only
 * its own text nodes (an ancestor's whole text would mix in its other children).
 * @param {Element} el
 * @param {boolean} deep
 * @returns {string[]}
 */
function textsOf(el, deep) {
  const own = deep
    ? [el.textContent]
    : [...el.childNodes].filter((n) => n.nodeType === Node.TEXT_NODE).map((n) => n.data);
  const value = 'value' in el && typeof el.value === 'string' ? [el.value] : [];
  return [...own, ...value, ...TEXT_ATTRIBUTES.map((a) => el.getAttribute(a) ?? '')];
}

/**
 * The messages shown at a tapped element: its own texts, else the nearest ancestor's.
 * @param {Element} target
 * @returns {import('./marks.js').MarkEntry[]}
 */
function messagesAt(target) {
  for (
    let el = target, deep = true;
    el && el !== document.body;
    el = el.parentElement, deep = false
  ) {
    const ids = textsOf(el, deep).flatMap(findMarks);
    if (!ids.length) continue;
    const seen = new Set();
    return ids.map((id) => marks.entry(id)).filter((e) => e && !seen.has(e.key) && seen.add(e.key));
  }
  return [];
}

/** Write every shown text of `key` anew (texts and the attributes that hold texts). */
function rewrite(key) {
  const fresh = (id) => {
    const e = marks.entry(id);
    return e?.key === key ? translator.t(e.key, e.values) : null;
  };
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    if (findMarks(n.data).length) n.data = replaceMarked(n.data, fresh);
  }
  for (const el of document.querySelectorAll(TEXT_ATTRIBUTES.map((a) => `[${a}]`).join(','))) {
    for (const a of TEXT_ATTRIBUTES) {
      const v = el.getAttribute(a);
      if (v && findMarks(v).length) el.setAttribute(a, replaceMarked(v, fresh));
    }
  }
  for (const el of document.querySelectorAll('input, textarea')) {
    if (findMarks(el.value).length) el.value = replaceMarked(el.value, fresh);
  }
}

/**
 * Put the Translate and Find buttons in the menu bar.
 * @param {{menubar: HTMLElement, onTranslated: () => void}} o `onTranslated`: redraw the app
 */
export function startTranslating({ menubar, onTranslated }) {
  const t = STRINGS.translate;
  const canTranslate = LANG !== 'en';
  const layer = document.createElement('div');
  layer.id = 'translate-layer';
  layer.hidden = true;
  const strip = document.createElement('div');
  strip.id = 'translate-strip';
  strip.hidden = true;
  document.body.append(layer, strip);
  menubar.querySelector('[data-action=language]').insertAdjacentHTML(
    'beforebegin',
    `<button type="button" data-translate aria-pressed="false">${esc(t.button)}</button>
    <button type="button" data-translate-find hidden>${esc(t.find)}</button>`,
  );
  const toggle = menubar.querySelector('[data-translate]');
  const find = menubar.querySelector('[data-translate-find]');
  let on = false;

  const save = async (key, message) => {
    try {
      const res = await fetch(SAVE_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ lang: LANG, key, message }),
      });
      if (!res.ok) return false;
    } catch {
      return false;
    }
    translator.update(key, message);
    rewrite(key);
    onTranslated();
    return true;
  };
  const translate = (entry, onClose = () => {}) =>
    showTranslate(layer, { key: entry.key, values: entry.values, onSave: save, onClose });

  /** A small card in the layer: `html` and a Close button. */
  const card = (html, onPick) => {
    layer.hidden = false;
    layer.innerHTML = `<div class="tr-card" role="dialog" aria-modal="true">${html}
      <div class="card-actions"><button type="button" data-action="close">${esc(t.close)}</button></div></div>`;
    layer.onclick = (e) => {
      const pick = e.target.closest('[data-pick]');
      if (pick) return onPick(pick.dataset.pick);
      if (e.target === layer || e.target.closest('[data-action=close]')) {
        layer.hidden = true;
        layer.innerHTML = '';
      }
    };
    layer.onkeydown = (e) => {
      if (e.key === 'Escape') layer.click();
    };
    return layer.firstElementChild;
  };

  const pick = (target) => {
    const found = messagesAt(target);
    if (found.length === 1) return translate(found[0]);
    if (!found.length) return card(`<p>${esc(t.nothing)}</p>`);
    card(
      `<h2>${esc(t.which)}</h2><ul class="tr-list">${found
        .map(
          (e, i) =>
            `<li><button type="button" data-pick="${i}">${esc(stripMarks(translator.t(e.key, e.values)))}</button></li>`,
        )
        .join('')}</ul>`,
      (i) => translate(found[Number(i)]),
    );
  };

  const showFind = (query = '') => {
    const lang = languageOf(LANG).name;
    const keys = Object.keys(ENGLISH);
    const done = keys.filter((k) => translator.own(k) !== undefined).length;
    const el = card(
      `<h2>${esc(t.find)}</h2>
      <input type="search" data-find-query placeholder="${esc(stripMarks(t.search({ language: lang })))}" />
      <p class="tr-note">${esc(t.count({ done, total: keys.length }))}</p>
      <ul class="tr-list" data-find-list></ul>`,
      (key) => translate({ key, values: undefined }, () => showFind(input.value)),
    );
    const input = el.querySelector('[data-find-query]');
    const list = el.querySelector('[data-find-list]');
    const fill = () => {
      const words = input.value.trim().toLowerCase();
      const shown = keys
        .filter((k) =>
          [k, ENGLISH[k], translator.own(k) ?? ''].some((s) => s.toLowerCase().includes(words)),
        )
        .sort(
          (a, b) =>
            (translator.own(a) === undefined ? 0 : 1) - (translator.own(b) === undefined ? 0 : 1),
        );
      list.innerHTML = shown
        .map(
          (k) => `<li><button type="button" data-pick="${esc(k)}">
            <span class="tr-en">${esc(ENGLISH[k])}</span>
            <span class="tr-own">${esc(translator.own(k) ?? t.untranslated)}</span></button></li>`,
        )
        .join('');
    };
    input.value = query;
    input.oninput = fill;
    fill();
    input.focus();
  };

  const ours = (target) =>
    !!target.closest?.(
      '#translate-layer, #translate-strip, [data-translate], [data-translate-find]',
    );
  const block = (e) => {
    if (!on || !canTranslate || ours(e.target)) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (e.type === 'pointerup' && layer.hidden) pick(e.target);
  };
  for (const type of BLOCKED)
    window.addEventListener(type, block, { capture: true, passive: false });

  toggle.onclick = () => {
    on = !on;
    toggle.setAttribute('aria-pressed', String(on));
    find.hidden = !on || !canTranslate;
    strip.hidden = !on;
    strip.textContent = canTranslate ? t.strip({ language: languageOf(LANG).name }) : t.chooseFirst;
    strip.style.top = `${menubar.getBoundingClientRect().bottom}px`;
  };
  find.onclick = () => showFind();
}
