/**
 * Examples in the chosen language: the examples are written with English names; when
 * one is opened in another language its title, yarn names and part names are translated ("Right
 * arm" → "Arm rechts"). From then on the names are the maker's own, like any name they type.
 * @module ui/example-names
 */
import { stripMarks } from '../core/text-marks.js';
import { LANG, MESSAGES, STRINGS } from './strings.js';

/**
 * @typedef {import('../core/project.js').Project} Project
 * @typedef {{title: string|null, yarnName: (english: string) => string|null,
 *   partName: (noun: string) => string|null, sides: {right: string, left: string}}} NameBook
 */

/** "back arm tip" → "backArmTip": the key of a part's noun in `partNames`. */
export const camelKey = (noun) =>
  noun.toLowerCase().replace(/ +([a-z0-9])/g, (_, c) => c.toUpperCase());

/** "Right arm", "arm right 2", "Segment 3": the side, the noun (lower case) and the number. */
export function readPartName(name) {
  let side = null;
  let rest = name.trim();
  const front = /^(right|left) (.+)$/i.exec(rest);
  const back = /^(.+) (right|left)$/i.exec(rest);
  if (front) [side, rest] = [front[1].toLowerCase(), front[2]];
  else if (back) [side, rest] = [back[2].toLowerCase(), back[1]];
  const numbered = /^(.*?)(?: (\d+))?$/.exec(rest);
  return { side, noun: numbered[1].toLowerCase(), number: numbered[2] ?? null };
}

/**
 * The project with its title, yarn names and part names from `book`. A name the book doesn't know
 * stays as it is.
 * @param {Project} project
 * @param {NameBook} book
 * @returns {Project}
 */
export function localizeExample(project, book) {
  const partName = (name) => {
    const { side, noun, number } = readPartName(name);
    const word = book.partName(noun);
    if (!word) return name;
    return [word, number, side && book.sides[side]].filter(Boolean).join(' ');
  };
  return {
    ...project,
    meta: { ...project.meta, title: book.title ?? project.meta.title },
    yarns: project.yarns.map((y) => ({ ...y, name: book.yarnName(y.name) ?? y.name })),
    shapes: project.shapes.map((s) => ({ ...s, name: partName(s.name) })),
  };
}

/** English yarn name → its key in `yarnColors`. */
const YARN_KEYS = new Map(Object.entries(MESSAGES.yarnColors).map(([key, name]) => [name, key]));

/**
 * An example as just opened, in the app's language (English: unchanged).
 * @param {Project} project
 * @param {string} key the example's key
 * @returns {Project}
 */
export function inLanguage(project, key) {
  if (LANG === 'en') return project;
  const text = (value) => (typeof value === 'string' ? stripMarks(value) : null);
  return localizeExample(project, {
    title: text(STRINGS.newDesign.starters[key]?.label),
    yarnName: (name) => text(YARN_KEYS.has(name) && STRINGS.yarnColors[YARN_KEYS.get(name)]),
    partName: (noun) => text(STRINGS.partNames[camelKey(noun)]),
    sides: { right: text(STRINGS.names.right), left: text(STRINGS.names.left) },
  });
}
