/**
 * The invisible marks the translating setup puts round app texts (ui/i18n). They must
 * never stay in a design.
 * @module core/text-marks
 */

export const MARK_RE = /\u2063([\u200b\u200c]+)\u2064|\u2062/g;

/**
 * @param {string} text
 * @returns {string} `text` without marks
 */
export const stripMarks = (text) => text.replace(MARK_RE, '');
