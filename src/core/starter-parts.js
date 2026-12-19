/**
 * The parts example figures are made of, and the yarns they use.
 * @module core/starter-parts
 */
import { STARTING_OUTLINES } from './outline.js';

/**
 * @typedef {[number, number, number]} Point
 * @typedef {[number, number, number, number]} End x, y, z, r of a shape's other end
 * @typedef {{name: string, kind: string, at: Point, r: number, end: End|null, yarn?: string,
 *   to?: string}} FigurePart `to`: the part it is crocheted in one piece with
 * @typedef {{title: string, yarns: string[], parts: FigurePart[]}} Figure the first yarn is the main yarn
 */

/** The yarns designs use: named colours of the palette. */
export const YARNS = {
  white: ['White', '#fbfaf5'],
  cream: ['Cream', '#f3ead3'],
  babyPink: ['Baby pink', '#f4b6c2'],
  rose: ['Rose', '#e07a8f'],
  red: ['Red', '#c8323c'],
  coral: ['Coral', '#f08a6c'],
  orange: ['Orange', '#ee8a2c'],
  mustard: ['Mustard', '#d9a62e'],
  lemon: ['Lemon', '#f5e27a'],
  mint: ['Mint', '#a8dcc0'],
  sage: ['Sage', '#9bb08a'],
  green: ['Green', '#4f9a52'],
  forest: ['Forest green', '#2f5d3a'],
  sky: ['Sky blue', '#9cc9ec'],
  blue: ['Blue', '#3f74c4'],
  navy: ['Navy', '#24365e'],
  lilac: ['Lilac', '#c4aee0'],
  purple: ['Purple', '#7a4fa3'],
  tan: ['Tan', '#d4b48c'],
  caramel: ['Caramel', '#b07a45'],
  brown: ['Brown', '#6e4a32'],
  lightGrey: ['Light grey', '#c9c9c9'],
  grey: ['Grey', '#7d7d7d'],
  black: ['Black', '#2a2a2a'],
};

/** One part on the middle, or anywhere when it has no partner. */
export const part = (name, kind, at, r, end = null, yarn = undefined, to = undefined) => ({
  name,
  kind,
  at,
  r,
  end,
  yarn,
  to,
});

/** A left and right pair: given for the right side (+x), mirrored for the left. */
export const both = (name, kind, [x, y, z], r, end = null, yarn = undefined, to = undefined) => [
  part(`Right ${name}`, kind, [x, y, z], r, end, yarn, to && `Right ${to}`),
  part(
    `Left ${name}`,
    kind,
    [-x, y, z],
    r,
    end && [-end[0], end[1], end[2], end[3]],
    yarn,
    to && `Left ${to}`,
  ),
];

const BODY_R = 4;
const HEAD_R = 3.6;
export const HEAD_Y = 5.2;

/** A small animal's body and head, in one piece, standing on the ground line. */
export const trunk = (bodyYarn, headYarn = bodyYarn) => [
  part('Body', 'ball', [0, 0, 0], BODY_R, null, bodyYarn),
  part('Head', 'ball', [0, HEAD_Y, 0], HEAD_R, null, headYarn, 'Body'),
];
/** Eyes a little below the middle of the face and well apart: the classic amigurumi look. */
export const eyes = (yarn = 'black') => [
  ...[1, -1].flatMap((x) => [
    { stitch: { on: 'Head', dir: [x * 0.44, 0.06, 0.9], type: 'bobble' } },
    { paint: { on: 'Head', dir: [x * 0.44, 0.06, 0.9], spread: 0, yarn, eye: true } },
  ]),
];
/** Short arms hanging down the front of the body. */
export const arms = (yarn) => both('arm', 'egg', [3.2, 1.4, 1.6], 1.2, [3.7, -0.6, 2.4, 1.1], yarn);
/** Small oval feet pointing forwards. */
export const feet = (yarn) => both('foot', 'egg', [1.7, -3.5, 1.3], 1.2, [1.8, -3.7, 3, 1.1], yarn);
export const roundEars = (yarn, r = 1.5) =>
  both('ear', 'ball', [2.7, HEAD_Y + 2.9, 0], r, null, yarn);
export const pointedEars = (yarn) =>
  both('ear', 'cone', [2.2, HEAD_Y + 2.6, 0], 1.5, [2.8, HEAD_Y + 5, 0, 1], yarn);
export const floppyEars = (yarn) =>
  both('ear', 'egg', [3.4, HEAD_Y + 1.4, 0], 1.3, [4.4, HEAD_Y - 1.2, 0.4, 1.2], yarn);
export const muzzle = (yarn, r = 1.8) =>
  part('Muzzle', 'ball', [0, HEAD_Y - 1.2, 2.8], Math.min(r, 1.5), null, yarn);
export const tail = (yarn, r = 1.3) => part('Tail', 'ball', [0, -0.6, -4.2], r, null, yarn);
export const longEars = () =>
  both('ear', 'egg', [1.5, HEAD_Y + 3, 0], 1.2, [2, HEAD_Y + 7, -0.2, 1.1]);
/** A long-necked animal: body, neck and small head in one piece. */
export const longNeck = (yarn) => [
  part('Body', 'ball', [0, 0, -0.6], BODY_R, null, yarn),
  part('Neck', 'tube', [0, 3, 1.4], 1.6, [0, 8, 1.8, 1.4], yarn, 'Body'),
  part('Head', 'ball', [0, 9.4, 2], 2.6, null, yarn, 'Neck'),
];
export const birdFace = (beak) => [
  ...both('eye', 'ball', [1.2, 10, 4.1], 1, null, 'black'),
  part('Beak', 'cone', [0, 9.2, 4.2], 1.1, [0, 9, 6, 1], beak),
];
export const neckWings = (yarn) =>
  both('wing', 'egg', [3.6, 1, -0.6], 1.5, [4.6, -0.6, -2.6, 1.3], yarn);

/**
 * A left and right pair of parts shaped by an outline, given for the right side. The
 * left one is turned half round its length, so its outline faces the same way, mirrored.
 * @param {string} name
 * @param {string} start a starting outline (`core/outline` STARTING_OUTLINES)
 * @param {Point} at where it starts
 * @param {number} r its widest half-width
 * @param {Point} to where it ends
 * @param {string} yarn
 * @param {object} [more] section, worked, top, curve
 */
export const outlinePair = (name, start, at, r, to, yarn, more = {}) => {
  const { outline, section } = STARTING_OUTLINES[start];
  const shaped = (spin) => ({
    outline: structuredClone(outline),
    section,
    ...more,
    ...(spin ? { spin } : {}),
  });
  return [
    { ...part(`Right ${name}`, start, at, r, [...to, r], yarn), shaped: shaped(0) },
    {
      ...part(`Left ${name}`, start, [-at[0], at[1], at[2]], r, [-to[0], to[1], to[2], r], yarn),
      shaped: shaped(180),
    },
  ];
};

/**
 * A colour patch instead of a part: the stitches of `on` within `spread` degrees of `dir` are
 * worked in `yarn` (colour changes in the rounds), so markings lie flat in the fabric.
 */
export const patch = (on, dir, spread, yarn) => ({ paint: { on, dir, spread, yarn } });
/** The usual markings of the small figures. */
export const tummy = (yarn, spread = 42) => patch('Body', [0, -0.1, 1], spread, yarn);
export const face = (yarn, spread = 40) => patch('Head', [0, -0.45, 1], spread, yarn);
export const cap = (yarn, spread = 70) => patch('Head', [0, 1, -0.35], spread, yarn);
