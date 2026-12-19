/**
 * Finding the right help description: pure, so it is easy to test.
 * @module ui/help-search
 */

/** @typedef {{id: string, title: string, text: string}} HelpArticle */

/** Small letters without accents, so "hakeln" finds "häkeln". */
const fold = (/** @type {string} */ s) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/**
 * The descriptions that hold every word of `query`: those with all of them in the title first,
 * otherwise in their own order.
 * @param {HelpArticle[]} articles
 * @param {string} query
 * @returns {HelpArticle[]} all of them for an empty query
 */
export function searchHelp(articles, query) {
  const words = fold(query).split(/\s+/).filter(Boolean);
  const hasAll = (/** @type {string} */ text) => words.every((w) => fold(text).includes(w));
  const found = articles.filter((a) => hasAll(`${a.title} ${a.text}`));
  return [...found.filter((a) => hasAll(a.title)), ...found.filter((a) => !hasAll(a.title))];
}
