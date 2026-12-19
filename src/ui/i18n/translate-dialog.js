/**
 * The Translate dialog: the English original, the translation for the app's language
 * in one text box, or one box per case when the text is a choice (numbers, options), a preview
 * with values to try, the checks, and Save. Part of the translating setup only.
 * @module ui/i18n/translate-dialog
 */
import { escapeHtml as esc } from '../dom.js';
import { LANG, MESSAGES, STRINGS, translator } from '../strings.js';
import { casesFor, checkTranslation, joinChoice, sampleValues, splitChoice } from './choices.js';
import { argumentsOf, compile, flatten, stripMarks } from './i18n.js';
import { languageOf } from './languages.js';

/** The English messages by key. */
export const ENGLISH = flatten(MESSAGES);

/**
 * The label of a case box.
 * @param {import('./choices.js').ChoiceKind} kind
 * @param {string} k the case: `one`, `=0`, an option of a select
 */
function caseLabel(kind, k) {
  const t = STRINGS.translate;
  if (k.startsWith('=')) return t.exactly({ n: k.slice(1) });
  if (kind !== 'select') return t.case({ case: k });
  return k === 'other' ? t.otherOption : t.option({ option: k });
}

/**
 * @param {HTMLElement} layer the translating layer
 * @param {{key: string, values?: import('./i18n.js').Values,
 *   onSave: (key: string, message: string) => Promise<boolean>, onClose: () => void}} o `values`
 *   the ones the tapped text was shown with
 */
export function showTranslate(layer, { key, values, onSave, onClose }) {
  const t = STRINGS.translate;
  const english = ENGLISH[key];
  const args = argumentsOf(english);
  const choice = splitChoice(english);
  const shown = Object.fromEntries(
    Object.entries(values ?? {}).map(([k, v]) => [k, typeof v === 'string' ? stripMarks(v) : v]),
  );
  const tryValues = { ...sampleValues(english, 2), ...shown };
  let draft = translator.own(key) ?? '';
  let inBoxes = !!choice && (!draft || !!splitChoice(draft));
  const extraCases = [];

  const close = () => {
    layer.hidden = true;
    layer.innerHTML = '';
    onClose();
  };
  const cases = () => {
    const own = splitChoice(draft);
    const englishCases = choice.options.map(([k]) => k);
    const ownCases = [...(own?.options.map(([k]) => k) ?? []), ...extraCases];
    return casesFor(choice.kind, LANG, englishCases, ownCases);
  };
  const editorHtml = () => {
    if (!inBoxes) {
      return `<textarea data-whole rows="3" placeholder="${esc(english)}">${esc(draft)}</textarea>`;
    }
    const own = new Map(splitChoice(draft)?.options ?? []);
    const base = new Map(choice.options);
    const rows = cases().map(
      (k) => `<label class="tr-case"><span>${esc(caseLabel(choice.kind, k))}</span>
        <textarea data-case="${esc(k)}" rows="1" placeholder="${esc(base.get(k) ?? base.get('other'))}">${esc(own.get(k) ?? '')}</textarea></label>`,
    );
    const exact =
      choice.kind === 'select'
        ? ''
        : `<button type="button" data-action="exact">${esc(t.addExact)}</button>`;
    return rows.join('') + exact;
  };
  const tryHtml = () =>
    args
      .map((a) => {
        const v = tryValues[a.name];
        const input =
          a.kind === 'select'
            ? `<select data-try="${esc(a.name)}">${a.options
                .map((o) => `<option${o === v ? ' selected' : ''}>${esc(o)}</option>`)
                .join('')}</select>`
            : `<input data-try="${esc(a.name)}" type="${a.kind === 'text' ? 'text' : 'number'}" value="${esc(String(v))}" />`;
        return `<label class="tr-try"><span>{${esc(a.name)}}</span>${input}</label>`;
      })
      .join('');

  layer.hidden = false;
  layer.innerHTML = `<div class="tr-card" role="dialog" aria-modal="true" aria-labelledby="tr-title">
    <h2 id="tr-title">${esc(t.title)}</h2>
    <p class="tr-label">${esc(t.english)}</p>
    <p class="tr-english">${esc(english)}</p>
    ${args.length ? `<p class="tr-note">${esc(t.keep({ names: args.map((a) => `{${a.name}}`).join(', ') }))}</p>` : ''}
    <p class="tr-label">${esc(languageOf(LANG).name)}</p>
    <div class="tr-editor" data-editor>${editorHtml()}</div>
    ${choice ? `<button type="button" data-action="switch">${esc(inBoxes ? t.whole : t.boxes)}</button>` : ''}
    ${args.length ? `<p class="tr-label">${esc(t.tryWith)}</p><div class="tr-tries">${tryHtml()}</div>` : ''}
    <p class="tr-label">${esc(t.preview)}</p>
    <p class="tr-preview" data-preview></p>
    <ul class="tr-problems" data-problems></ul>
    <div class="card-actions">
      <button type="button" data-action="cancel">${esc(t.cancel)}</button>
      <button type="button" class="primary" data-action="save">${esc(t.save)}</button>
    </div>
  </div>`;
  const card = layer.firstElementChild;
  const q = (sel) => card.querySelector(sel);

  /** The translation as the boxes or the text box say. */
  const read = () => {
    if (!inBoxes) return q('[data-whole]').value.trim();
    const options = [...card.querySelectorAll('[data-case]')].map((b) => [b.dataset.case, b.value]);
    if (options.every(([, text]) => !text.trim())) return '';
    return joinChoice({ name: choice.name, kind: choice.kind, options });
  };
  const show = () => {
    draft = read();
    const problems = checkTranslation(draft, english, LANG);
    const format = compile(draft || english, draft ? LANG : 'en');
    let preview = '';
    try {
      preview = format ? stripMarks(String(format.format(tryValues))) : '';
    } catch {
      // Values that don't fit (yet): no preview.
    }
    q('[data-preview]').textContent = preview;
    q('[data-problems]').innerHTML = [
      ...(draft ? [] : [t.empty]),
      ...problems.map((p) => (p.name ? t[p.kind]({ name: `{${p.name}}` }) : t[p.kind])),
    ]
      .map((text) => `<li>${esc(text)}</li>`)
      .join('');
    q('[data-action=save]').disabled = problems.some((p) => p.kind !== 'missing');
  };
  const redrawEditor = () => {
    q('[data-editor]').innerHTML = editorHtml();
    const toggle = q('[data-action=switch]');
    if (toggle) {
      toggle.textContent = inBoxes ? t.whole : t.boxes;
      toggle.disabled = !inBoxes && !!draft && !splitChoice(draft);
    }
    show();
  };

  card.oninput = (e) => {
    const name = e.target.dataset?.try;
    if (name) {
      const kind = args.find((a) => a.name === name).kind;
      tryValues[name] =
        kind === 'text' || kind === 'select' ? e.target.value : Number(e.target.value);
    }
    show();
  };
  card.onclick = async (e) => {
    const action = e.target.closest('[data-action]')?.dataset.action;
    if (action === 'cancel') close();
    else if (action === 'switch') {
      draft = read();
      inBoxes = !inBoxes;
      redrawEditor();
    } else if (action === 'exact') {
      const n = Number.parseInt(prompt(t.exactNumber) ?? '', 10);
      if (Number.isInteger(n) && n >= 0) {
        draft = read();
        extraCases.push(`=${n}`);
        redrawEditor();
      }
    } else if (action === 'save') {
      q('[data-action=save]').disabled = true;
      if (await onSave(key, read())) close();
      else {
        q('[data-problems]').innerHTML = `<li>${esc(t.saveFailed)}</li>`;
        q('[data-action=save]').disabled = false;
      }
    }
  };
  layer.onkeydown = (e) => {
    if (e.key === 'Escape') close();
  };
  layer.onclick = (e) => {
    if (e.target === layer) close();
  };
  redrawEditor();
  (q('[data-whole]') || q('[data-case]'))?.focus();
}
