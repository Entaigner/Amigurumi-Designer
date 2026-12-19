/**
 * The maker's own words in the written pattern: a text the app writes between the
 * round lines, changed, and texts added between any two lines. Round lines stay the app's. A text
 * belongs to the piece that holds its `shapeId`, so it stays when the design changes. Pure.
 * @module core/pattern-texts
 */

/** Longest text (characters). */
export const PATTERN_TEXT_MAX = 500;
/** The note key of a part's sewing line. */
export const SEW_KEY = 'sew';

/**
 * @typedef {{shapeId: string, key: string, text: string}} ChangedText
 * @typedef {object} AddedText
 * @property {string} id
 * @property {string} shapeId
 * @property {number} after the round it follows (0: the top of the piece)
 * @property {string} [afterKey] the note it follows, if it follows a note
 * @property {string} text
 * @typedef {{changed: ChangedText[], added: AddedText[]}} PatternTexts
 * @typedef {{type: 'change', shapeId: string, key: string, text: string|null}
 *   | {type: 'add', shapeId: string, after: number, afterKey?: string, text: string}
 *   | {type: 'edit', id: string, text: string}
 *   | {type: 'remove', id: string}} TextChange `text` empty or null: the app's words again
 */

const ownKey = (id) => `own:${id}`;

/** Where an added text goes: after its note, else its round, else at the end of the piece. */
function placeOf(lines, { after, afterKey }) {
  const note = afterKey ? lines.findIndex((l) => l.key === afterKey) : -1;
  if (note >= 0) return note + 1;
  if (after === 0) return 0;
  const round = lines.findIndex((l) => l.kind === 'round' && l.from <= after && after <= l.to);
  return round >= 0 ? round + 1 : lines.length;
}

/**
 * Put the maker's words into a part's lines and sewing line.
 * @param {import('./parts.js').Part} part with `lines`
 * @param {PatternTexts} texts
 */
export function applyPatternTexts(part, texts) {
  const holds = (t) => part.balls.some((b) => b.id === t.shapeId);
  for (const { key, text } of texts.changed.filter(holds)) {
    const target =
      key === SEW_KEY
        ? part.attachment
        : part.lines.find((l) => l.kind === 'note' && l.key === key);
    if (target) Object.assign(target, { app: target.text, text });
  }
  for (const a of texts.added.filter(holds)) {
    const line = { kind: 'note', key: ownKey(a.id), text: a.text, own: true, id: a.id };
    part.lines.splice(placeOf(part.lines, a), 0, line);
  }
}

/** The project with these texts: none left means none in the project. */
function withTexts(project, changed, added) {
  const { patternTexts: _, ...rest } = project;
  return changed.length || added.length ? { ...rest, patternTexts: { changed, added } } : rest;
}

/** A free id among the added texts. */
function freeId(added) {
  const used = new Set(added.map((a) => a.id));
  let n = added.length + 1;
  while (used.has(`text-${n}`)) n++;
  return `text-${n}`;
}

/**
 * @param {import('./project.js').Project} project
 * @param {TextChange} change
 * @returns {import('./project.js').Project} the project with the change
 */
export function changePatternText(project, change) {
  const { changed = [], added = [] } = project.patternTexts ?? {};
  const words = change.text?.trim().slice(0, PATTERN_TEXT_MAX) ?? '';
  if (change.type === 'change') {
    const { shapeId, key } = change;
    const others = changed.filter((c) => c.shapeId !== shapeId || c.key !== key);
    return withTexts(project, words ? [...others, { shapeId, key, text: words }] : others, added);
  }
  if (change.type === 'add') {
    if (!words) return project;
    const { shapeId, after, afterKey } = change;
    const item = {
      id: freeId(added),
      shapeId,
      after,
      ...(afterKey ? { afterKey } : {}),
      text: words,
    };
    return withTexts(project, changed, [...added, item]);
  }
  if (change.type === 'edit' && words) {
    const next = added.map((a) => (a.id === change.id ? { ...a, text: words } : a));
    return withTexts(project, changed, next);
  }
  return withTexts(
    project,
    changed,
    added.filter((a) => a.id !== change.id),
  );
}
