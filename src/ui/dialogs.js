/**
 * Dialogs: New design, Help (search over every description), the first-start card, the home-screen
 * card and a question to confirm. All are cards in the overlay; they close with their buttons,
 * Esc or a tap outside.
 * @module ui/dialogs
 */
import { EXAMPLE_GROUPS } from '../core/starters.js';
import { escapeHtml as esc } from './dom.js';
import { closeOverlay, openOverlay } from './overlay.js';
import { searchHelp } from './help-search.js';
import { STRINGS } from './strings.js';

/** localStorage flag: the first-start card was shown on this device. */
const FIRST_START_KEY = 'amigurumi-designer/toured';

const button = (action, label, cls = '') =>
  `<button type="button" class="${cls}" data-action="${action}">${label}</button>`;

/** Call `actions[name]` for clicks on `[data-action=name]` inside `card`. */
function wire(card, actions) {
  card.onclick = (e) => {
    const b = e.target.closest('[data-action]');
    if (b && actions[b.dataset.action]) actions[b.dataset.action](b.dataset.value);
  };
}

/** A card with a title, `body` html and one closing button. */
function simpleCard(el, title, body, closeLabel) {
  const close = () => closeOverlay(el);
  const card = openOverlay(
    el,
    `<h2>${esc(title)}</h2>${body}${button('close', esc(closeLabel), 'primary wide')}`,
    { onClose: close, wide: true },
  );
  wire(card, { close });
}

/**
 * "What would you like to make?" On the very first visit it has no Cancel.
 * @param {HTMLElement} el overlay
 * @param {{canCancel: boolean, onStarter: (key: string) => void}} h
 */
export function showNewDesign(el, { canCancel, onStarter }) {
  const s = STRINGS.newDesign;
  const card = (key, { icon, label }) =>
    `<button type="button" class="pick" data-action="starter" data-value="${key}">
      <span class="pick-icon">${icon}</span><span>${esc(label)}</span></button>`;
  const examples = EXAMPLE_GROUPS.map(
    ({ group, keys }) =>
      `<h3 data-group>${esc(s.groups[group])} <small>${keys.length}</small></h3><div class="picks">${keys
        .map((key) => card(key, s.starters[key]))
        .join('')}</div>`,
  ).join('');
  const close = () => closeOverlay(el);
  const dialog = openOverlay(
    el,
    `<h2>${esc(s.title)}</h2><div class="picks">${card('empty', s.empty)}</div>
     <label class="field find"><span class="sr">${esc(s.find)}</span><input type="search" data-find placeholder="${esc(s.find)}" /></label>
     ${examples}
     ${canCancel ? button('cancel', esc(s.cancel), 'quiet wide') : ''}`,
    { onClose: canCancel ? close : undefined, wide: true },
  );
  // Find an example by its name (294 examples).
  const find = /** @type {HTMLInputElement} */ (dialog.querySelector('[data-find]'));
  find.oninput = () => {
    const q = find.value.trim().toLowerCase();
    for (const list of dialog.querySelectorAll('h3[data-group] + .picks')) {
      let shown = 0;
      for (const b of list.querySelectorAll('.pick')) {
        b.hidden = !!q && !b.textContent.toLowerCase().includes(q);
        if (!b.hidden) shown++;
      }
      list.hidden = !shown;
      list.previousElementSibling.hidden = !shown;
    }
  };
  wire(dialog, {
    starter(key) {
      close();
      onStarter(key);
    },
    cancel: close,
  });
}

/**
 * How far a stitch may stretch or bunch. Each change is applied at once.
 * @param {HTMLElement} el overlay
 * @param {{min: number, max: number, ranges: {stitchMin: {min: number, max: number}, stitchMax: {min: number, max: number}},
 *   normal: {min: number, max: number}, onChange: (limits: {stitchMin: number, stitchMax: number}) => void}} h
 */
export function showStitchLimits(el, { min, max, ranges, normal, onChange }) {
  const s = STRINGS.limits;
  const pct = (x) => Math.round(x * 100);
  const row = (key, label, value, range) =>
    `<label class="limit"><span>${esc(label)} <b data-show="${key}">${pct(value)}</b>${esc(s.ofEven)}</span>
      <input type="range" data-limit="${key}" min="${pct(range.min)}" max="${pct(range.max)}" step="5" value="${pct(value)}" /></label>`;
  const close = () => closeOverlay(el);
  const card = openOverlay(
    el,
    `<h2>${esc(s.title)}</h2><p>${esc(s.intro)}</p>
     ${row('stitchMax', s.stretch, max, ranges.stitchMax)}
     ${row('stitchMin', s.bunch, min, ranges.stitchMin)}
     ${button('normal', esc(s.normal), 'quiet wide')}${button('close', esc(s.done), 'primary wide')}`,
    { onClose: close, wide: true },
  );
  const inputs = [...card.querySelectorAll('[data-limit]')];
  const show = (i) => (card.querySelector(`[data-show=${i.dataset.limit}]`).textContent = i.value);
  const send = () =>
    onChange(Object.fromEntries(inputs.map((i) => [i.dataset.limit, Number(i.value) / 100])));
  for (const i of inputs) {
    i.oninput = () => show(i);
    i.onchange = send;
  }
  wire(card, {
    close,
    normal() {
      for (const i of inputs) {
        i.value = String(pct(i.dataset.limit === 'stitchMin' ? normal.min : normal.max));
        show(i);
      }
      send();
    },
  });
}

/** The one rule and the named areas of the first-start card. */
function ruleHtml() {
  const h = STRINGS.help;
  return `<ol class="rule">${h.rule.map((r) => `<li>${esc(r)}</li>`).join('')}</ol>
    <h3>${esc(h.areasTitle)}</h3>
    <dl class="areas">${h.areas.map(([name, text]) => `<dt>${esc(name)}</dt><dd>${esc(text)}</dd>`).join('')}</dl>
    <p class="muted">${esc(h.keepNote)}</p>`;
}

/**
 * Help: search over one description per feature.
 * @param {HTMLElement} el overlay
 * @param {{onTips: () => void}} h `onTips`: show the first tips again
 */
export function showHelpSearch(el, { onTips }) {
  const h = STRINGS.help;
  const articles = Object.entries(h.articles).map(([id, a]) => ({ id, ...a }));
  const close = () => closeOverlay(el);
  const card = openOverlay(
    el,
    `<h2>${esc(h.title)}</h2>
     <input type="search" data-search placeholder="${esc(h.search)}" aria-label="${esc(h.search)}" />
     <div class="help-list" data-list></div>
     ${button('tips', esc(h.tips), 'quiet wide')}${button('close', esc(h.close), 'primary wide')}`,
    { onClose: close, wide: true },
  );
  const search = /** @type {HTMLInputElement} */ (card.querySelector('[data-search]'));
  const list = card.querySelector('[data-list]');
  const draw = () => {
    const found = searchHelp(articles, search.value);
    list.innerHTML = found.length
      ? found
          .map(
            (a) =>
              `<details data-article="${a.id}"><summary>${esc(a.title)}</summary><p>${esc(a.text)}</p></details>`,
          )
          .join('')
      : `<p class="muted">${esc(h.nothing)}</p>`;
  };
  search.oninput = draw;
  draw();
  // A phone's keyboard would cover the list, so only a mouse gets the box ready.
  if (matchMedia('(pointer: fine)').matches) search.focus();
  wire(card, {
    close,
    tips() {
      close();
      onTips();
    },
  });
}

/**
 * The first-start card: the one rule and where things are. Once per device.
 * @param {HTMLElement} el overlay
 * @param {{force?: boolean}} [options] `force`: show it even if it was shown before (Help)
 * @returns {boolean} true if it is shown
 */
export function maybeShowFirstStart(el, { force = false } = {}) {
  try {
    if (!force && localStorage.getItem(FIRST_START_KEY)) return false;
    localStorage.setItem(FIRST_START_KEY, '1');
  } catch {
    if (!force) return false; // storage blocked: better no card than one on every start
  }
  simpleCard(el, STRINGS.help.ruleTitle, ruleHtml(), STRINGS.help.start);
  return true;
}

/**
 * The two taps for "Add to Home Screen" on iPhone and iPad.
 * @param {HTMLElement} el overlay
 */
export function showHomeScreenHelp(el) {
  const s = STRINGS.homeScreen;
  simpleCard(el, s.title, `<p>${esc(s.ios)}</p>`, s.done);
}

/**
 * A question with a yes and a no button; only yes does something.
 * @param {HTMLElement} el overlay
 * @param {{title: string, text: string, yes: string, no: string, onYes: () => void}} q
 */
export function showConfirm(el, { title, text, yes, no, onYes }) {
  const close = () => closeOverlay(el);
  const card = openOverlay(
    el,
    `<h2>${esc(title)}</h2><p>${esc(text)}</p>
    <div class="card-actions">${button('no', esc(no))}${button('yes', esc(yes), 'primary')}</div>`,
    { onClose: close },
  );
  wire(card, {
    no: close,
    yes() {
      close();
      onYes();
    },
  });
}

/**
 * Ask for a name (Save for later).
 * @param {HTMLElement} el overlay
 * @param {{title: string, label: string, value: string, help: string, ok: string, cancel: string,
 *   onOk: (name: string) => void}} q
 */
export function showAskName(el, { title, label, value, help, ok, cancel, onOk }) {
  const close = () => closeOverlay(el);
  const card = openOverlay(
    el,
    `<h2>${esc(title)}</h2><p>${esc(help)}</p>
    <label class="field"><span>${esc(label)}</span><input type="text" data-name maxlength="40" value="${esc(value)}" enterkeyhint="done" /></label>
    <div class="card-actions">${button('no', esc(cancel))}${button('yes', esc(ok), 'primary')}</div>`,
    { onClose: close },
  );
  const input = /** @type {HTMLInputElement} */ (card.querySelector('[data-name]'));
  const yes = () => {
    const name = input.value.trim();
    if (!name) return input.focus();
    close();
    onOk(name);
  };
  input.onkeydown = (e) => {
    if (e.key === 'Enter') yes();
  };
  wire(card, { no: close, yes });
  input.focus();
  input.select();
}
