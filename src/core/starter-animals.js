/**
 * Example designs: many small animals (about 18 stitches round, head and body in one piece, the
 * rest sewn on) and some bigger, more involved figures. Each is a list of parts, so a new one is a
 * few lines. Labels and icons live in the UI strings; these are the designs' own titles.
 * @module core/starter-animals
 */
import { hierarchyOrder } from './migrate.js';
import { distanceField } from './shape-geometry.js';
import { createProject } from './project.js';
import { EYE_PLACING } from './starter-eyes.js';
import { MEDIUM_FIGURES, MORE_BIG, MORE_SMALL } from './starter-more.js';
import {
  arms,
  birdFace,
  both,
  eyes,
  feet,
  floppyEars,
  HEAD_Y,
  longEars,
  longNeck,
  muzzle,
  neckWings,
  outlinePair,
  part,
  patch,
  pointedEars,
  roundEars,
  tail,
  trunk,
  YARNS,
} from './starter-parts.js';

export { MEDIUM_FIGURES };

/** @typedef {import('./starter-parts.js').Figure} Figure */
/** @typedef {import('./starter-parts.js').FigurePart} FigurePart */

/** The small animals, in menu order. @type {Record<string, Figure>} */
const SMALL_ANIMALS = {
  miniChick: {
    title: 'Mini chick',
    yarns: ['lemon', 'orange', 'black'],
    parts: [
      ...trunk('lemon'),
      ...eyes(),
      part('Beak', 'cone', [0, HEAD_Y - 0.4, 3.2], 1.2, [0, HEAD_Y - 0.6, 5, 1], 'orange'),
      part('Crest', 'ball', [0, HEAD_Y + 3.6, 0], 1.2),
      ...both('wing', 'egg', [3.6, 1.2, 0], 1.4, [4.4, -0.8, -0.2, 1.2]),
      ...feet('orange'),
    ],
  },
  miniDuck: {
    title: 'Mini duckling',
    yarns: ['white', 'orange', 'black'],
    parts: [
      ...trunk('white'),
      ...eyes(),
      part('Bill', 'egg', [0, HEAD_Y - 0.6, 3.1], 1.5, [0, HEAD_Y - 0.8, 5.4, 1.3], 'orange'),
      ...both('wing', 'egg', [3.6, 1.2, 0], 1.4, [4.4, -0.8, -0.2, 1.2]),
      part('Tail', 'cone', [0, 0.6, -3.6], 1.5, [0, 2.4, -5.6, 1]),
      ...feet('orange'),
    ],
  },
  miniFrog: {
    title: 'Mini frog',
    yarns: ['green', 'white', 'black', 'rose'],
    parts: [
      ...trunk('green'),
      ...both('eye bump', 'ball', [1.9, HEAD_Y + 2.9, 0.6], 1.5),
      ...both('eye', 'ball', [2.1, HEAD_Y + 3.2, 1.9], 1, null, 'black'),
      ...both('cheek', 'ball', [2.6, HEAD_Y - 0.6, 2.1], 1, null, 'rose'),
      ...arms('green'),
      ...both('foot', 'egg', [2, -3.5, 0.8], 1.4, [2.8, -3.8, 3.4, 1.3]),
    ],
  },
  miniBunny: {
    title: 'Mini bunny',
    yarns: ['cream', 'babyPink', 'black', 'white'],
    parts: [
      ...trunk('cream'),
      ...eyes(),
      part('Nose', 'ball', [0, HEAD_Y - 0.5, 3.5], 1, null, 'babyPink'),
      ...both('ear', 'egg', [1.5, HEAD_Y + 3, 0], 1.3, [2, HEAD_Y + 7.5, -0.2, 1.2]),
      ...arms('cream'),
      ...feet('cream'),
      tail('white', 1.6),
    ],
  },
  miniKitten: {
    title: 'Mini kitten',
    yarns: ['orange', 'cream', 'black'],
    parts: [
      ...trunk('orange'),
      ...eyes(),
      muzzle('cream', 1.5),
      ...pointedEars('orange'),
      ...arms('orange'),
      ...feet('cream'),
      part('Tail', 'tube', [0, -1, -3.6], 1, [0, 3.5, -6.5, 1]),
    ],
  },
  miniPuppy: {
    title: 'Mini puppy',
    yarns: ['tan', 'brown', 'cream', 'black'],
    parts: [
      ...trunk('tan'),
      ...eyes(),
      muzzle('cream'),
      part('Nose', 'ball', [0, HEAD_Y - 0.8, 4.1], 1, null, 'black'),
      ...floppyEars('brown'),
      ...arms('tan'),
      ...feet('tan'),
      part('Tail', 'cone', [0, 0, -3.6], 1.3, [0, 2.6, -5.6, 1], 'brown'),
    ],
  },
  miniBear: {
    title: 'Mini bear cub',
    yarns: ['caramel', 'cream', 'black'],
    parts: [
      ...trunk('caramel'),
      ...eyes(),
      muzzle('cream'),
      ...roundEars('caramel'),
      ...arms('caramel'),
      ...feet('caramel'),
      tail('caramel'),
    ],
  },
  miniPiglet: {
    title: 'Mini piglet',
    yarns: ['babyPink', 'rose', 'black'],
    parts: [
      ...trunk('babyPink'),
      ...eyes(),
      part('Snout', 'tube', [0, HEAD_Y - 0.8, 3.1], 1.5, [0, HEAD_Y - 0.8, 4.7, 1.5], 'rose'),
      ...both('ear', 'cone', [2.4, HEAD_Y + 2.4, 0.4], 1.3, [3.4, HEAD_Y + 3.8, 1.2, 1]),
      ...feet('rose'),
      ...both('front foot', 'ball', [2.8, -1, 3], 1.3, null, 'rose'),
      tail('rose', 1),
    ],
  },
  miniCalf: {
    title: 'Mini calf',
    yarns: ['white', 'black', 'babyPink', 'tan'],
    parts: [
      ...trunk('white'),
      ...eyes(),
      muzzle('babyPink', 1.9),
      part('Patch', 'ball', [2, 1.2, 2.8], 1.8, null, 'black'),
      ...both('ear', 'egg', [3.2, HEAD_Y + 1.4, 0], 1.1, [5, HEAD_Y + 1.8, 0, 1], 'black'),
      ...both('horn', 'cone', [1.6, HEAD_Y + 3, 0], 1.1, [1.9, HEAD_Y + 4.8, 0, 1], 'tan'),
      ...feet('black'),
      part('Tail', 'tube', [0, 0, -3.8], 1, [0, -2.6, -5, 1], 'black'),
    ],
  },
  miniLamb: {
    title: 'Mini lamb',
    yarns: ['cream', 'brown', 'black'],
    parts: [
      ...trunk('cream', 'brown'),
      ...eyes('cream'),
      part('Wool top', 'ball', [0, HEAD_Y + 2.9, -0.2], 2),
      ...both('wool', 'ball', [2.8, 2, -0.6], 2),
      ...both('wool back', 'ball', [2, -1, -2.6], 2),
      ...both('ear', 'egg', [3.2, HEAD_Y + 0.8, 0], 1.1, [4.8, HEAD_Y, 0, 1], 'brown'),
      ...feet('brown'),
    ],
  },
  miniFox: {
    title: 'Mini fox',
    yarns: ['orange', 'white', 'black'],
    parts: [
      ...trunk('orange'),
      ...eyes(),
      part('Snout', 'cone', [0, HEAD_Y - 0.8, 3], 1.7, [0, HEAD_Y - 1, 5.4, 1], 'white'),
      part('Chest', 'ball', [0, 0.4, 3.2], 1.8, null, 'white'),
      ...pointedEars('orange'),
      ...feet('black'),
      part('Tail', 'egg', [0, -1, -3.6], 1.8, [0, 2.4, -7, 1.3]),
      part('Tail tip', 'ball', [0, 3, -7.6], 1.3, null, 'white'),
    ],
  },
  miniMouse: {
    title: 'Mini mouse',
    yarns: ['lightGrey', 'babyPink', 'black'],
    parts: [
      ...trunk('lightGrey'),
      ...eyes(),
      part('Nose', 'ball', [0, HEAD_Y - 0.6, 3.6], 1, null, 'babyPink'),
      ...roundEars('babyPink', 2),
      ...arms('lightGrey'),
      ...feet('babyPink'),
      part('Tail', 'tube', [0, -2, -3.4], 1, [0, -3, -8, 1], 'babyPink'),
    ],
  },
  miniPenguin: {
    title: 'Mini penguin',
    yarns: ['navy', 'white', 'orange', 'black'],
    parts: [
      ...trunk('navy'),
      part('Tummy', 'ball', [0, 0, 2], 3, null, 'white'),
      ...eyes('white'),
      part('Beak', 'cone', [0, HEAD_Y - 0.4, 3.2], 1.1, [0, HEAD_Y - 0.6, 5, 1], 'orange'),
      ...both('wing', 'egg', [3.7, 1.6, 0], 1.3, [5, -1.2, 0, 1.1]),
      ...feet('orange'),
    ],
  },
  miniOwl: {
    title: 'Mini owl',
    yarns: ['brown', 'cream', 'mustard', 'black'],
    parts: [
      ...trunk('brown'),
      part('Tummy', 'ball', [0, -0.2, 2], 3, null, 'cream'),
      ...both('eye ring', 'ball', [1.5, HEAD_Y + 0.5, 2.3], 1.6, null, 'cream'),
      ...both('eye', 'ball', [1.6, HEAD_Y + 0.6, 3.6], 1, null, 'black'),
      part('Beak', 'ball', [0, HEAD_Y - 0.8, 3.5], 1, null, 'mustard'),
      ...both('tuft', 'cone', [2.2, HEAD_Y + 2.6, 0], 1.3, [2.9, HEAD_Y + 4.4, 0, 1]),
      ...both('wing', 'egg', [3.7, 1.4, 0], 1.3, [4.4, -1.4, 0.4, 1.1]),
      ...feet('mustard'),
    ],
  },
  miniBee: {
    title: 'Mini bee',
    yarns: ['lemon', 'black', 'white', 'brown'],
    parts: [
      ...trunk('lemon'),
      part('Stripe', 'tube', [0, -1, 0], 4.1, [0, 0.6, 0, 4.1], 'black'),
      ...eyes(),
      ...both('antenna', 'tube', [1.3, HEAD_Y + 3.2, 0], 1, [2.2, HEAD_Y + 6, 0, 1], 'black'),
      // Flat, leaf-shaped wings on the back, worked in rows.
      ...outlinePair('wing', 'leaf', [2, 1.8, -3], 1.5, [7.2, 5.6, -5.4], 'white', {
        worked: 'rows',
      }),
      part('Sting', 'cone', [0, -3.4, -1.6], 1.2, [0, -5.4, -2.6, 1], 'black'),
    ],
  },
  miniLadybird: {
    title: 'Mini ladybird',
    yarns: ['red', 'black', 'white'],
    parts: [
      part('Body', 'ball', [0, 0, 0], 5),
      part('Head', 'ball', [0, 1, 5.2], 2.6, null, 'black', 'Body'),
      ...both('eye', 'ball', [1.2, 1.9, 7], 1, null, 'white'),
      ...both('spot', 'ball', [2.8, 3.6, 1.4], 1.2, null, 'black'),
      ...both('spot back', 'ball', [2.4, 3.6, -2.4], 1.2, null, 'black'),
      ...both('antenna', 'tube', [1, 3.2, 5.6], 1, [1.8, 5.2, 6.2, 1], 'black'),
      ...both('leg', 'ball', [4, -3, 1.6], 1.2, null, 'black'),
      ...both('back leg', 'ball', [3.4, -3.4, -2], 1.2, null, 'black'),
    ],
  },
  miniTurtle: {
    title: 'Mini turtle',
    yarns: ['green', 'sage', 'black'],
    parts: [
      part('Shell', 'ball', [0, 0, 0], 5),
      part('Neck', 'ball', [0, 0.2, 5.2], 2.8, null, 'sage', 'Shell'),
      ...both('eye', 'ball', [1.4, 1.2, 7], 1, null, 'black'),
      part('Shell top', 'ball', [0, 4.6, 0], 1.8, null, 'sage'),
      ...both('front leg', 'egg', [4, -2.4, 2.8], 1.5, [5.8, -3, 4.2, 1.3], 'sage'),
      ...both('back leg', 'egg', [4, -2.4, -2.8], 1.5, [5.8, -3, -4.2, 1.3], 'sage'),
      part('Tail', 'cone', [0, -1, -4.6], 1.2, [0, -1.6, -6.4, 1], 'sage'),
    ],
  },
  miniSnail: {
    title: 'Mini snail',
    yarns: ['lilac', 'tan', 'black'],
    parts: [
      part('Shell', 'ball', [0, 2.6, -1.2], 4.4),
      part('Foot', 'egg', [0, -1.2, -3.6], 2.8, [0, -1.2, 4, 2.6], 'tan'),
      part('Neck', 'egg', [0, 0, 3.8], 2.4, [0, 3.6, 5.2, 2.2], 'tan'),
      part('Shell middle', 'ball', [0, 3, 2.8], 1.6, null, 'tan'),
      ...both('feeler', 'cone', [1, 4.8, 4.6], 1.3, [1.6, 8, 4.8, 1], 'tan'),
      ...both('eye', 'ball', [1.3, 4.4, 6.2], 1.1, null, 'black'),
    ],
  },
  miniHedgehog: {
    title: 'Mini hedgehog',
    yarns: ['brown', 'tan', 'black'],
    parts: [
      part('Body', 'ball', [0, 0, 0], 5),
      part('Face', 'egg', [0, -0.4, 3.4], 3, [0, -0.8, 6.6, 1.6], 'tan', 'Body'),
      part('Nose', 'ball', [0, -0.7, 7.3], 1, null, 'black'),
      ...both('eye', 'ball', [1.5, 0.4, 5], 1, null, 'black'),
      ...both('ear', 'ball', [2.6, 2, 3.2], 1.2, null, 'tan'),
      ...both('spike', 'cone', [2.2, 4, 0], 1.3, [3, 6.6, -0.6, 1]),
      ...both('spike back', 'cone', [2.2, 3.4, -2.6], 1.3, [3, 5.2, -4.8, 1]),
      part('Spike top', 'cone', [0, 4.6, -1], 1.3, [0, 7.2, -1.8, 1]),
      ...both('foot', 'ball', [2.6, -4.2, 2], 1.3, null, 'tan'),
    ],
  },
  miniElephant: {
    title: 'Mini elephant',
    yarns: ['grey', 'babyPink', 'black'],
    parts: [
      ...trunk('grey'),
      ...eyes(),
      part('Trunk', 'tube', [0, HEAD_Y - 0.8, 3], 1.4, [0, HEAD_Y - 4.6, 5.2, 1]),
      ...both('ear', 'egg', [3.6, HEAD_Y + 0.8, -0.4], 2, [6, HEAD_Y + 0.4, -0.8, 1.8], 'babyPink'),
      ...arms('grey'),
      ...feet('grey'),
      tail('grey', 1),
    ],
  },
  miniLion: {
    title: 'Mini lion',
    yarns: ['mustard', 'orange', 'cream', 'black'],
    parts: [
      ...trunk('mustard'),
      part('Mane', 'ball', [0, HEAD_Y, -1.6], 3.8, null, 'orange'),
      ...eyes(),
      muzzle('cream'),
      ...roundEars('mustard', 1.3),
      ...arms('mustard'),
      ...feet('mustard'),
      part('Tail', 'tube', [0, -1, -3], 1.5, [0, 1.2, -7, 1.1]),
      part('Tail tuft', 'ball', [0, 1.6, -7.6], 1.4, null, 'orange', 'Tail'),
    ],
  },
  miniMonkey: {
    title: 'Mini monkey',
    yarns: ['brown', 'tan', 'black'],
    parts: [
      ...trunk('brown'),
      ...eyes(),
      muzzle('tan', 2),
      ...both('ear', 'ball', [3.9, HEAD_Y + 0.4, 0], 1.5, null, 'tan'),
      ...both('arm', 'tube', [3.6, 1.6, 0.6], 1.1, [5.4, -1.4, 1.2, 1]),
      ...feet('tan'),
      part('Tail', 'tube', [0, -1.6, -3.4], 1, [0, 2.6, -7.2, 1]),
    ],
  },
  miniKoala: {
    title: 'Mini koala',
    yarns: ['lightGrey', 'white', 'black'],
    parts: [
      ...trunk('lightGrey'),
      ...eyes(),
      part('Nose', 'egg', [0, HEAD_Y + 0.2, 3.3], 1.2, [0, HEAD_Y - 1.2, 3.5, 1.2], 'black'),
      ...roundEars('white', 2.2),
      ...arms('lightGrey'),
      ...feet('lightGrey'),
    ],
  },
  miniPanda: {
    title: 'Mini panda',
    yarns: ['white', 'black'],
    parts: [
      ...trunk('white'),
      ...both('eye', 'ball', [1.5, HEAD_Y + 0.5, 2.9], 1.3, null, 'black'),
      part('Nose', 'ball', [0, HEAD_Y - 0.8, 3.4], 1, null, 'black'),
      ...roundEars('black'),
      ...arms('black'),
      ...feet('black'),
    ],
  },
  miniHamster: {
    title: 'Mini hamster',
    yarns: ['caramel', 'white', 'black'],
    parts: [
      part('Body', 'ball', [0, 0, 0], 5),
      ...both('cheek', 'ball', [3, 0.2, 3], 2, null, 'white'),
      ...both('eye', 'ball', [1.8, 1.4, 4.4], 1, null, 'black'),
      part('Nose', 'ball', [0, 0.2, 5.2], 1, null, 'black'),
      ...both('ear', 'ball', [3, 4.2, 0.6], 1.3),
      ...both('hand', 'ball', [1.4, -1.8, 4.6], 1.1, null, 'white'),
      ...both('foot', 'ball', [2.4, -4.4, 1.8], 1.3, null, 'white'),
    ],
  },
  miniFish: {
    title: 'Mini fish',
    yarns: ['coral', 'lemon', 'black', 'white'],
    parts: [
      part('Body', 'egg', [0, 0, -3], 3.6, [0, 0, 3, 4]),
      part('Tail', 'cone', [0, 0, -5.4], 1.8, [0, 0, -9.4, 3], 'lemon'),
      ...both('eye white', 'ball', [2.6, 1.2, 3.6], 1.6, null, 'white'),
      ...both('eye', 'ball', [3.1, 1.3, 4.6], 1, null, 'black'),
      ...both('fin', 'cone', [3.6, -0.6, 0], 1.4, [6.2, -1.6, -1.4, 1], 'lemon'),
      part('Top fin', 'cone', [0, 3.6, -0.6], 1.6, [0, 6.4, -2.4, 1], 'lemon'),
    ],
  },
  miniWhale: {
    title: 'Mini whale',
    yarns: ['blue', 'white', 'black'],
    parts: [
      part('Body', 'egg', [0, 0, -4], 3.4, [0, 0, 2.4, 4.6]),
      part('Tail', 'cone', [0, 0.8, -6.6], 1.6, [0, 3, -8.8, 1], undefined, 'Body'),
      ...both('fluke', 'egg', [0.8, 3.2, -9], 1.2, [3, 4, -9.6, 1]),
      part('Tummy', 'ball', [0, -2.2, 2.4], 3, null, 'white'),
      ...both('eye', 'ball', [3.5, 0.8, 3.4], 1, null, 'black'),
      ...both('fin', 'egg', [3.8, -1.6, 1.2], 1.2, [6, -3, 0.4, 1]),
      part('Spout', 'ball', [0, 5.2, 2.2], 1.2, null, 'white'),
    ],
  },
  miniCrab: {
    title: 'Mini crab',
    yarns: ['red', 'white', 'black'],
    parts: [
      part('Body', 'ball', [0, 0, 0], 5),
      ...both('eye stalk', 'tube', [1.4, 3, 2.2], 1.5, [1.9, 6.2, 2.8, 1.1]),
      ...both('eye white', 'ball', [2, 6.6, 2.9], 1.3, null, 'white', 'eye stalk'),
      ...both('eye', 'ball', [2.1, 6.8, 3.9], 1, null, 'black'),
      ...both('claw arm', 'tube', [4.4, 1, 1.8], 1, [6.8, 2.2, 2.6, 1]),
      ...both('claw', 'ball', [7.6, 2.6, 2.9], 1.8, null, undefined, 'claw arm'),
      ...both('front leg', 'tube', [4.2, -1.4, 1.6], 1, [6.4, -4, 2, 1]),
      ...both('back leg', 'tube', [4.2, -1.6, -1.4], 1, [6.4, -4, -2, 1]),
    ],
  },
  miniDino: {
    title: 'Mini dino',
    yarns: ['mint', 'green', 'black'],
    parts: [
      ...trunk('mint'),
      ...eyes(),
      muzzle('mint', 1.9),
      part('Plate top', 'cone', [0, HEAD_Y + 3, -0.6], 1.3, [0, HEAD_Y + 5, -1, 1], 'green'),
      part('Plate neck', 'cone', [0, 3.2, -3], 1.3, [0, 4.6, -4.8, 1], 'green'),
      part('Plate back', 'cone', [0, 0, -3.8], 1.3, [0, 0.2, -6, 1], 'green'),
      ...arms('mint'),
      ...feet('green'),
      part('Tail', 'cone', [0, -2.2, -3], 2, [0, -3, -8, 1]),
    ],
  },
  miniUnicorn: {
    title: 'Mini unicorn',
    yarns: ['white', 'lilac', 'lemon', 'black', 'babyPink'],
    parts: [
      ...trunk('white'),
      ...eyes(),
      muzzle('babyPink', 1.6),
      part('Horn', 'cone', [0, HEAD_Y + 3, 1.4], 1.3, [0, HEAD_Y + 6, 2.2, 1], 'lemon'),
      ...both('ear', 'cone', [2.4, HEAD_Y + 2.4, -0.4], 1.2, [3, HEAD_Y + 4.2, -0.4, 1]),
      part('Mane', 'tube', [0, HEAD_Y + 3, -1.6], 1.3, [0, HEAD_Y - 1, -3.6, 1.3], 'lilac'),
      ...feet('lilac'),
      part('Tail', 'egg', [0, -0.6, -3.8], 1.4, [0, -3, -6, 1.2], 'lilac'),
    ],
  },
  miniRaccoon: {
    title: 'Mini raccoon',
    yarns: ['grey', 'white', 'black'],
    parts: [
      ...trunk('grey'),
      ...both('eye patch', 'ball', [1.5, HEAD_Y + 0.5, 2.7], 1.5, null, 'black'),
      muzzle('white', 1.5),
      part('Nose', 'ball', [0, HEAD_Y - 0.8, 4.1], 1, null, 'black'),
      ...roundEars('grey'),
      ...feet('black'),
      part('Tail', 'egg', [0, -1, -3.6], 1.7, [0, 0, -5.6, 1.7]),
      part('Tail ring', 'tube', [0, 0, -5.6], 1.8, [0, 0.4, -7, 1.8], 'black', 'Tail'),
      part('Tail tip', 'ball', [0, 0.6, -8], 1.5, null, undefined, 'Tail ring'),
    ],
  },
  miniSeal: {
    title: 'Mini seal',
    yarns: ['lightGrey', 'white', 'black'],
    parts: [
      part('Body', 'egg', [0, 0, -4], 2.8, [0, 1, 1.6, 4.2]),
      part('Head', 'ball', [0, 4.6, 2.8], 3.4, null, undefined, 'Body'),
      ...both('eye', 'ball', [1.5, 5.2, 5.6], 1, null, 'black'),
      part('Muzzle', 'ball', [0, 3.6, 5.8], 1.6, null, 'white'),
      part('Nose', 'ball', [0, 4.2, 7.1], 1, null, 'black'),
      ...both('flipper', 'egg', [3.8, -0.8, 2], 1.3, [6, -2.8, 3, 1.1]),
      ...both('tail flipper', 'egg', [1.2, -0.8, -6.4], 1.2, [3, -1.2, -8.4, 1]),
    ],
  },
  miniDonkey: {
    title: 'Mini donkey',
    yarns: ['grey', 'cream', 'black'],
    parts: [
      ...trunk('grey'),
      ...eyes(),
      muzzle('cream'),
      ...longEars(),
      part('Mane', 'ball', [0, HEAD_Y + 3.4, -0.4], 1.3, null, 'black'),
      ...arms('grey'),
      ...feet('black'),
      part('Tail', 'tube', [0, -1, -3.6], 1, [0, -2.6, -6, 1]),
    ],
  },
  miniGoat: {
    title: 'Mini goat',
    yarns: ['white', 'tan', 'black'],
    parts: [
      ...trunk('white'),
      ...eyes(),
      muzzle('tan', 1.5),
      ...both('horn', 'cone', [1.3, HEAD_Y + 3, -0.4], 1.2, [1.9, HEAD_Y + 5.6, -1.6, 1], 'tan'),
      ...floppyEars('white'),
      ...arms('white'),
      ...feet('tan'),
      tail('white', 1.2),
    ],
  },
  miniPony: {
    title: 'Mini pony',
    yarns: ['brown', 'cream', 'black'],
    parts: [
      ...trunk('brown'),
      ...eyes(),
      muzzle('cream'),
      ...pointedEars('brown'),
      part('Mane', 'tube', [0, HEAD_Y + 3.2, 0.4], 1.2, [0, HEAD_Y + 1, -3.8, 1.2], 'black'),
      ...arms('brown'),
      ...feet('black'),
      part('Tail', 'tube', [0, -0.4, -3.6], 1.2, [0, -3, -6, 1.2], 'black'),
    ],
  },
  miniRooster: {
    title: 'Mini rooster',
    yarns: ['white', 'red', 'orange', 'green', 'black'],
    parts: [
      ...trunk('white'),
      ...eyes(),
      part('Beak', 'cone', [0, HEAD_Y - 0.4, 3.2], 1.2, [0, HEAD_Y - 0.6, 5, 1], 'orange'),
      part('Comb', 'egg', [0, HEAD_Y + 3.2, 1.2], 1.3, [0, HEAD_Y + 3.2, -1.2, 1.3], 'red'),
      part('Wattle', 'ball', [0, HEAD_Y - 2, 3], 1.1, null, 'red'),
      ...both('wing', 'egg', [3.6, 1.2, 0], 1.4, [4.4, -0.8, -0.2, 1.2]),
      part('Tail', 'cone', [0, 0.8, -3.6], 2, [0, 5, -6.4, 1], 'green'),
      ...feet('orange'),
    ],
  },
  miniGoose: {
    title: 'Mini goose',
    yarns: ['white', 'orange', 'black'],
    parts: [...longNeck('white'), ...birdFace('orange'), ...neckWings(), ...feet('orange')],
  },
  miniSwan: {
    title: 'Mini swan',
    yarns: ['white', 'black', 'orange'],
    parts: [
      ...longNeck('white'),
      ...birdFace('orange'),
      ...neckWings(),
      part('Tail', 'cone', [0, 1, -3.6], 1.6, [0, 3.4, -6, 1]),
    ],
  },
  miniFlamingo: {
    title: 'Mini flamingo',
    yarns: ['rose', 'black', 'babyPink'],
    parts: [
      ...longNeck('rose'),
      ...birdFace('black'),
      ...neckWings('babyPink'),
      ...both('leg', 'tube', [1.6, -3.2, 0], 1, [1.6, -7, 0.2, 1], 'babyPink'),
    ],
  },
  miniParrot: {
    title: 'Mini parrot',
    yarns: ['red', 'blue', 'lemon', 'black'],
    parts: [
      ...trunk('red'),
      ...eyes(),
      part('Beak', 'egg', [0, HEAD_Y - 0.4, 3.1], 1.3, [0, HEAD_Y - 1.6, 4.6, 1], 'lemon'),
      ...both('wing', 'egg', [3.6, 1.6, 0], 1.6, [4.4, -1.6, -0.6, 1.3], 'blue'),
      part('Tail', 'cone', [0, -1, -3.6], 1.8, [0, -4.6, -6.4, 1], 'blue'),
      ...feet('lemon'),
    ],
  },
  miniToucan: {
    title: 'Mini toucan',
    yarns: ['black', 'white', 'orange', 'blue'],
    parts: [
      ...trunk('black'),
      part('Bib', 'ball', [0, 0.6, 2.8], 2.4, null, 'white'),
      ...both('eye', 'ball', [1.5, HEAD_Y + 0.6, 3.1], 1, null, 'blue'),
      part('Beak', 'egg', [0, HEAD_Y - 0.2, 3.1], 1.8, [0, HEAD_Y - 1, 7, 1.1], 'orange'),
      ...both('wing', 'egg', [3.6, 1.2, 0], 1.4, [4.4, -0.8, -0.2, 1.2]),
      ...feet('blue'),
    ],
  },
  miniRobin: {
    title: 'Mini robin',
    yarns: ['brown', 'orange', 'cream', 'black', 'tan'],
    parts: [
      // One plump round bird: a big body and a slightly smaller head in one piece.
      part('Body', 'ball', [0, 0, 0], 4.4, null, 'brown'),
      part('Head', 'ball', [0, 5.2, 0.3], 3.6, null, 'brown', 'Body'),
      // Small sunk-in eyes on the side of the face, a tiny beak.
      ...both('eye', 'ball', [1.7, 5.7, 3.0], 1, null, 'black'),
      part('Beak', 'cone', [0, 4.8, 3.6], 1.1, [0, 4.6, 5, 1], 'brown'),
      // Flat-ish wings lying against the sides, a short tail tipped up.
      ...both('wing', 'egg', [3.8, 1.4, -0.6], 1.4, [4.2, -1.2, -2.2, 1.1]),
      part('Tail', 'cone', [0, -0.4, -3.8], 1.6, [0, 1.2, -6.4, 1]),
      ...both('foot', 'egg', [1.4, -4, 1.4], 1, [1.5, -4.1, 2.8, 1], 'tan'),
    ],
    paint: [
      // The orange face and breast, the cream belly: colour changes, not added parts.
      { on: 'Head', dir: [0, -0.35, 1], spread: 52, yarn: 'orange' },
      { on: 'Body', dir: [0, 0.55, 1], spread: 50, yarn: 'orange' },
      { on: 'Body', dir: [0, -0.6, 1], spread: 38, yarn: 'cream' },
    ],
  },
  miniBat: {
    title: 'Mini bat',
    yarns: ['purple', 'lilac', 'black', 'white'],
    parts: [
      ...trunk('purple'),
      ...eyes(),
      ...pointedEars('purple'),
      // Membrane wings: flat, in rows, scalloped between the fingers.
      ...outlinePair('wing', 'wing', [3.2, 1.6, -0.2], 3.4, [10, 3.8, -0.8], 'lilac', {
        worked: 'rows',
      }),
      ...feet('purple'),
    ],
  },
  miniSquirrel: {
    title: 'Mini squirrel',
    yarns: ['caramel', 'cream', 'black'],
    parts: [
      ...trunk('caramel'),
      ...eyes(),
      muzzle('cream', 1.5),
      ...pointedEars('caramel'),
      ...arms('caramel'),
      ...feet('caramel'),
      part('Tail', 'egg', [0, -0.6, -3.6], 1.6, [0, 4, -8, 2]),
    ],
  },
  miniBeaver: {
    title: 'Mini beaver',
    yarns: ['brown', 'tan', 'black', 'white'],
    parts: [
      ...trunk('brown'),
      ...eyes(),
      muzzle('tan'),
      ...both('tooth', 'ball', [0.8, HEAD_Y - 2.2, 3.6], 1, null, 'white'),
      ...roundEars('brown', 1.2),
      ...arms('brown'),
      ...feet('tan'),
      part('Tail', 'egg', [0, -2.6, -3.4], 2, [0, -3, -7.6, 2], 'black'),
    ],
  },
  miniOtter: {
    title: 'Mini otter',
    yarns: ['caramel', 'cream', 'black'],
    parts: [
      ...trunk('caramel', 'caramel'),
      part('Tummy', 'ball', [0, 0, 2.8], 2.8, null, 'cream'),
      ...eyes(),
      muzzle('cream', 1.5),
      ...roundEars('caramel', 1.1),
      ...arms('caramel'),
      ...feet('caramel'),
      part('Tail', 'cone', [0, -1.6, -3.6], 2, [0, -3.2, -8, 1]),
    ],
  },
  miniDeer: {
    title: 'Mini deer',
    yarns: ['caramel', 'cream', 'brown', 'black'],
    parts: [
      ...trunk('caramel'),
      ...eyes(),
      muzzle('cream', 1.5),
      ...pointedEars('caramel'),
      ...both('antler', 'tube', [1, HEAD_Y + 3.2, -0.4], 1, [1.8, HEAD_Y + 6, -0.8, 1], 'brown'),
      ...both('spot', 'ball', [3, 1.6, -2.2], 1, null, 'cream'),
      ...arms('caramel'),
      ...feet('brown'),
      tail('cream', 1.1),
    ],
  },
  miniMoose: {
    title: 'Mini moose',
    yarns: ['brown', 'tan', 'cream', 'black'],
    parts: [
      ...trunk('brown'),
      ...eyes(),
      muzzle('tan', 2),
      ...both('antler', 'egg', [2.2, HEAD_Y + 3, -0.4], 1.4, [6, HEAD_Y + 5.4, -0.8, 1.8], 'cream'),
      ...arms('brown'),
      ...feet('tan'),
      tail('brown', 1),
    ],
  },
  miniWolf: {
    title: 'Mini wolf',
    yarns: ['grey', 'white', 'black'],
    parts: [
      ...trunk('grey'),
      ...eyes(),
      part('Snout', 'cone', [0, HEAD_Y - 0.8, 3], 1.8, [0, HEAD_Y - 1, 5.4, 1.1], 'white'),
      ...pointedEars('grey'),
      ...arms('grey'),
      ...feet('white'),
      part('Tail', 'egg', [0, -0.6, -3.6], 1.5, [0, 1.6, -7, 1.3]),
    ],
  },
  miniTiger: {
    title: 'Mini tiger',
    yarns: ['orange', 'white', 'black'],
    parts: [
      ...trunk('orange'),
      ...eyes(),
      muzzle('white'),
      ...roundEars('orange', 1.3),
      ...[1, -1].flatMap((s) => [
        patch('Body', [s * 0.9, 0.35, 0.1], 11, 'black'),
        patch('Body', [s * 0.92, -0.05, -0.2], 11, 'black'),
        patch('Head', [s * 0.75, 0.55, -0.2], 12, 'black'),
      ]),
      ...arms('orange'),
      ...feet('white'),
      part('Tail', 'tube', [0, -1, -3.6], 1, [0, 3, -6.6, 1], 'black'),
    ],
  },
  miniLeopard: {
    title: 'Mini leopard',
    yarns: ['mustard', 'cream', 'black'],
    parts: [
      ...trunk('mustard'),
      ...eyes(),
      muzzle('cream', 1.5),
      ...roundEars('mustard', 1.2),
      ...both('spot', 'ball', [3.2, 1.8, 1.8], 1, null, 'black'),
      ...both('spot low', 'ball', [2.4, -1.6, 2.8], 1, null, 'black'),
      ...arms('mustard'),
      ...feet('cream'),
      part('Tail', 'tube', [0, -1, -3.6], 1, [0, 3, -6.6, 1]),
    ],
  },
  miniZebra: {
    title: 'Mini zebra',
    yarns: ['white', 'black', 'lightGrey'],
    parts: [
      ...trunk('white'),
      ...eyes(),
      muzzle('black', 1.6),
      ...pointedEars('white'),
      part('Mane', 'tube', [0, HEAD_Y + 3.2, 0.4], 1.2, [0, HEAD_Y + 1, -3.8, 1.2], 'black'),
      ...[1, -1].flatMap((s) => [
        patch('Body', [s * 0.9, 0.35, 0.1], 11, 'black'),
        patch('Body', [s * 0.92, -0.05, -0.2], 11, 'black'),
        patch('Head', [s * 0.75, 0.55, -0.2], 12, 'black'),
      ]),
      ...arms('white'),
      ...feet('black'),
      part('Tail', 'tube', [0, -1, -3.6], 1, [0, -2.6, -6, 1], 'black'),
    ],
  },
  miniGiraffe: {
    title: 'Mini giraffe',
    yarns: ['mustard', 'brown', 'black'],
    parts: [
      ...longNeck('mustard'),
      ...both('eye', 'ball', [1.2, 10, 4.2], 1, null, 'black'),
      ...both('horn', 'tube', [0.9, 11.6, 1.8], 1, [1.1, 13.6, 1.6, 1], 'brown'),
      ...both('ear', 'egg', [2.2, 10.2, 1.8], 1, [4, 10.8, 1.6, 1]),
      ...both('spot', 'ball', [3, 1.6, -2], 1.1, null, 'brown'),
      ...feet('brown'),
      tail('brown', 1),
    ],
  },
  miniHippo: {
    title: 'Mini hippo',
    yarns: ['lilac', 'babyPink', 'black'],
    parts: [
      ...trunk('lilac'),
      ...eyes(),
      muzzle('babyPink', 2.6),
      ...roundEars('lilac', 1.1),
      ...arms('lilac'),
      ...feet('lilac'),
      tail('lilac', 1),
    ],
  },
  miniRhino: {
    title: 'Mini rhino',
    yarns: ['lightGrey', 'white', 'black'],
    parts: [
      ...trunk('lightGrey'),
      ...eyes(),
      muzzle('lightGrey', 2),
      part('Horn', 'cone', [0, HEAD_Y + 0.6, 4.2], 1.3, [0, HEAD_Y + 3.4, 5.4, 1], 'white'),
      ...pointedEars('lightGrey'),
      ...arms('lightGrey'),
      ...feet('lightGrey'),
      tail('black', 1),
    ],
  },
  miniCamel: {
    title: 'Mini camel',
    yarns: ['tan', 'cream', 'brown', 'black'],
    parts: [
      ...trunk('tan'),
      ...eyes(),
      muzzle('cream'),
      ...roundEars('tan', 1),
      part('Hump', 'ball', [0, 2.4, -3.8], 2.4),
      ...arms('tan'),
      ...feet('brown'),
      part('Tail', 'tube', [0, -1.2, -3.6], 1, [0, -3, -5.8, 1], 'brown'),
    ],
  },
  miniKangaroo: {
    title: 'Mini kangaroo',
    yarns: ['caramel', 'cream', 'black'],
    parts: [
      ...trunk('caramel'),
      part('Pouch', 'ball', [0, -0.8, 3], 2.2, null, 'cream'),
      ...eyes(),
      muzzle('cream', 1.4),
      ...both('ear', 'egg', [1.6, HEAD_Y + 3, 0], 1.2, [2.4, HEAD_Y + 6.2, -0.2, 1.1]),
      ...arms('caramel'),
      ...both('foot', 'egg', [2, -3.5, 0.8], 1.4, [2.6, -3.8, 4.4, 1.3]),
      part('Tail', 'cone', [0, -1.6, -3.6], 2, [0, -3.4, -8.6, 1]),
    ],
  },
  miniSloth: {
    title: 'Mini sloth',
    yarns: ['tan', 'cream', 'brown', 'black'],
    parts: [
      ...trunk('tan'),
      part('Face', 'ball', [0, HEAD_Y - 0.2, 2.2], 2.6, null, 'cream'),
      ...both('eye patch', 'ball', [1.4, HEAD_Y + 0.2, 3.6], 1.2, null, 'brown'),
      part('Nose', 'ball', [0, HEAD_Y - 1, 4.2], 1.3, null, 'black'),
      ...both('arm', 'tube', [3.6, 1.4, 1], 1.2, [5.4, -2.6, 2.2, 1.1]),
      ...both('leg', 'tube', [2.4, -3, 1.4], 1.2, [3.4, -5, 3.4, 1.1]),
    ],
  },
  miniPolarBear: {
    title: 'Mini polar bear',
    yarns: ['white', 'black', 'lightGrey'],
    parts: [
      ...trunk('white'),
      ...eyes(),
      muzzle('white'),
      part('Nose', 'ball', [0, HEAD_Y - 0.8, 4.1], 1, null, 'black'),
      ...roundEars('white', 1.3),
      ...arms('white'),
      ...feet('lightGrey'),
      tail('white', 1),
    ],
  },
  miniRedPanda: {
    title: 'Mini red panda',
    yarns: ['coral', 'white', 'brown', 'black'],
    parts: [
      ...trunk('coral', 'coral'),
      ...eyes(),
      muzzle('white', 1.5),
      ...both('ear', 'ball', [2.7, HEAD_Y + 2.9, 0], 1.4, null, 'white'),
      ...arms('brown'),
      ...feet('brown'),
      part('Tail', 'egg', [0, -0.6, -3.6], 1.8, [0, 1.6, -8, 1.5]),
      part('Tail tip', 'ball', [0, 1.8, -8.8], 1.4, null, 'brown', 'Tail'),
    ],
  },
  miniSkunk: {
    title: 'Mini skunk',
    yarns: ['black', 'white', 'babyPink'],
    parts: [
      ...trunk('black'),
      part('Stripe', 'tube', [0, HEAD_Y + 3, 1.6], 1.2, [0, HEAD_Y + 3, -1.6, 1.2], 'white'),
      ...both('eye', 'ball', [1.5, HEAD_Y + 0.6, 3.1], 1, null, 'white'),
      part('Nose', 'ball', [0, HEAD_Y - 0.6, 3.5], 1, null, 'babyPink'),
      ...roundEars('black', 1.1),
      ...arms('black'),
      ...feet('black'),
      part('Tail', 'egg', [0, -0.6, -3.6], 1.6, [0, 4, -8, 2], 'white'),
    ],
  },
  miniMole: {
    title: 'Mini mole',
    yarns: ['grey', 'babyPink', 'black'],
    parts: [
      ...trunk('grey'),
      ...eyes(),
      part('Snout', 'cone', [0, HEAD_Y - 0.8, 3], 1.5, [0, HEAD_Y - 1, 5, 1], 'babyPink'),
      ...both('paw', 'egg', [3.6, 0.6, 1.4], 1.4, [6, 0.4, 2, 1.8], 'babyPink'),
      ...feet('babyPink'),
    ],
  },
  miniGuineaPig: {
    title: 'Mini guinea pig',
    yarns: ['white', 'caramel', 'babyPink', 'black'],
    parts: [
      ...trunk('white'),
      part('Patch', 'ball', [0, HEAD_Y + 2.6, -1], 2.2, null, 'caramel'),
      ...eyes(),
      part('Nose', 'ball', [0, HEAD_Y - 0.6, 3.5], 1, null, 'babyPink'),
      ...roundEars('caramel', 1.2),
      ...feet('babyPink'),
    ],
  },
  miniDolphin: {
    title: 'Mini dolphin',
    yarns: ['sky', 'white', 'black'],
    parts: [
      part('Body', 'egg', [0, 4, -5], 2, [0, 4.6, 0, 3.8]),
      part('Head', 'ball', [0, 5, 2.6], 3.4, null, undefined, 'Body'),
      part('Snout', 'cone', [0, 4.2, 5], 1.5, [0, 4, 8, 1], 'white'),
      ...both('eye', 'ball', [1.8, 5.6, 5], 1, null, 'black'),
      part('Back fin', 'cone', [0, 7.6, -1.4], 1.6, [0, 10, -3, 1]),
      ...both('fin', 'egg', [3, 2.4, 1.4], 1.2, [5, 0.8, 0.8, 1]),
      ...both('tail fin', 'egg', [1, 4, -6.4], 1.2, [3.4, 4, -8, 1]),
    ],
  },
  miniShark: {
    title: 'Mini shark',
    yarns: ['grey', 'white', 'black'],
    parts: [
      part('Body', 'egg', [0, 4, -5], 2, [0, 4.6, 0, 4]),
      part('Head', 'egg', [0, 5, 2], 3.6, [0, 4.8, 5, 2.6], undefined, 'Body'),
      part('Belly', 'ball', [0, 2.4, 3], 2.4, null, 'white'),
      ...both('eye', 'ball', [2.1, 5.8, 4.2], 1, null, 'black'),
      part('Back fin', 'cone', [0, 8, -0.8], 2, [0, 11.4, -2.6, 1]),
      ...both('fin', 'cone', [3.2, 2.4, 1], 1.6, [6.6, 0.6, 0, 1]),
      part('Tail fin', 'cone', [0, 4.2, -6.4], 1.6, [0, 8, -8.4, 1]),
    ],
  },
  miniOctopus: {
    title: 'Mini octopus',
    yarns: ['coral', 'black', 'white'],
    parts: [
      part('Head', 'ball', [0, 4, 0], 4.2),
      ...both('eye', 'ball', [1.6, 4.4, 3.5], 1, null, 'black'),
      ...both('front arm', 'cone', [1.4, 0.6, 2.4], 1.3, [2.4, -1.6, 6, 1]),
      ...both('side arm', 'cone', [2.8, 0.6, 0.8], 1.3, [6.4, -1.6, 2, 1]),
      ...both('back arm', 'cone', [2.2, 0.6, -2], 1.3, [5, -1.6, -5, 1]),
    ],
  },
  miniJellyfish: {
    title: 'Mini jellyfish',
    yarns: ['lilac', 'babyPink', 'black'],
    parts: [
      part('Bell', 'ball', [0, 4, 0], 4.2),
      ...both('eye', 'ball', [1.6, 4.4, 3.5], 1, null, 'black'),
      ...both('front string', 'tube', [1.4, 0.6, 1.6], 1, [1.6, -4, 2, 1], 'babyPink'),
      ...both('back string', 'tube', [1.8, 0.6, -1.4], 1, [2.2, -5, -1.8, 1], 'babyPink'),
    ],
  },
  miniStarfish: {
    title: 'Mini starfish',
    yarns: ['coral', 'black', 'cream'],
    parts: [
      part('Middle', 'ball', [0, 0, 0], 3.6),
      ...both('eye', 'ball', [1.3, 0.8, 3], 1, null, 'black'),
      part('Top arm', 'cone', [0, 2.4, 0], 2.2, [0, 7.6, 0, 1], undefined, 'Middle'),
      ...both('upper arm', 'cone', [2.4, 0.8, 0], 2.2, [7.2, 2.4, 0, 1]),
      ...both('lower arm', 'cone', [1.6, -2, 0], 2.2, [4.4, -6.2, 0, 1]),
    ],
  },
  miniButterfly: {
    title: 'Mini butterfly',
    yarns: ['black', 'lilac', 'lemon', 'white'],
    parts: [
      part('Body', 'egg', [0, -3, 0], 1.6, [0, 3, 0, 1.6]),
      part('Head', 'ball', [0, 4.6, 0], 2, null, undefined, 'Body'),
      ...both('eye', 'ball', [0.9, 5, 1.5], 1, null, 'white'),
      // Large flat wings worked in rows: the upper pair round, the lower pair a leaf.
      ...outlinePair('upper wing', 'halfCircle', [1.4, 1.6, -0.4], 3.6, [8, 6, -0.8], 'lilac', {
        worked: 'rows',
      }),
      ...outlinePair('lower wing', 'leaf', [1.4, -1, -0.4], 2.8, [6, -5.4, -0.8], 'lemon', {
        worked: 'rows',
      }),
      ...both('feeler', 'tube', [0.8, 6, 0], 1, [1.8, 8.8, 0.2, 1]),
    ],
  },
  miniCaterpillar: {
    title: 'Mini caterpillar',
    yarns: ['green', 'lemon', 'black', 'red'],
    parts: [
      part('Head', 'ball', [0, 3.4, 8], 3.2),
      part('Segment 1', 'ball', [0, 3, 3.6], 3, null, 'lemon', 'Head'),
      part('Segment 2', 'ball', [0, 3, -0.8], 3, null, undefined, 'Segment 1'),
      part('Segment 3', 'ball', [0, 3, -5.2], 3, null, 'lemon', 'Segment 2'),
      ...both('eye', 'ball', [1.3, 4, 10.6], 1, null, 'black'),
      ...both('feeler', 'tube', [1, 6, 8], 1, [1.8, 8.4, 8.2, 1], 'red'),
      ...both('foot', 'ball', [1.8, 0.4, 3.6], 1, null, 'black'),
      ...both('back foot', 'ball', [1.8, 0.4, -5.2], 1, null, 'black'),
    ],
  },
  miniSpider: {
    title: 'Mini spider',
    yarns: ['black', 'white', 'purple'],
    parts: [
      part('Body', 'ball', [0, 2.6, -1.6], 3.6),
      part('Head', 'ball', [0, 2.6, 2.2], 2.8, null, undefined, 'Body'),
      ...both('eye', 'ball', [1, 3.4, 4.8], 1, null, 'white'),
      ...both('front leg', 'tube', [2.6, 2.4, 1.6], 1, [6.8, 0.2, 4.4, 1], 'purple'),
      ...both('middle leg', 'tube', [3, 2.4, 0], 1, [7.8, 0.2, 1, 1], 'purple'),
      ...both('rear leg', 'tube', [3, 2.4, -1.8], 1, [7.8, 0.2, -2.4, 1], 'purple'),
      ...both('back leg', 'tube', [2.6, 2.4, -3.4], 1, [6.8, 0.2, -6, 1], 'purple'),
    ],
  },
  miniSnake: {
    title: 'Mini snake',
    yarns: ['green', 'lemon', 'black', 'red'],
    parts: [
      part('Coil', 'ball', [0, 2.6, 0], 4),
      part('Neck', 'tube', [0, 5, 0.6], 1.8, [0, 9.4, 1.6, 1.6], undefined, 'Coil'),
      part('Head', 'ball', [0, 10.6, 1.8], 2.4, null, undefined, 'Neck'),
      ...both('eye', 'ball', [1.1, 11.2, 3.8], 1, null, 'black'),
      part('Tongue', 'tube', [0, 10, 4], 1, [0, 9.8, 6, 1], 'red'),
      part('Band', 'tube', [0, 6.4, 0.9], 2, [0, 7.4, 1.2, 2], 'lemon'),
      part('Tail', 'cone', [0, 0.6, -3], 1.6, [0, 0.4, -7, 1]),
    ],
  },
  miniLizard: {
    title: 'Mini lizard',
    yarns: ['mint', 'green', 'black'],
    parts: [
      part('Body', 'egg', [0, 2.4, -3], 2.4, [0, 2.6, 1.6, 3]),
      part('Head', 'egg', [0, 3, 3.6], 2.8, [0, 2.8, 6.4, 2], undefined, 'Body'),
      ...both('eye', 'ball', [1.7, 4, 5.2], 1, null, 'black'),
      ...both('front leg', 'tube', [2.4, 2, 1], 1.1, [5, 0.4, 2.2, 1], 'green'),
      ...both('back leg', 'tube', [2.2, 2, -2.8], 1.1, [4.8, 0.4, -3.8, 1], 'green'),
      part('Tail', 'cone', [0, 2.4, -4.6], 2, [0, 1, -12, 1]),
    ],
  },
  miniCrocodile: {
    title: 'Mini crocodile',
    yarns: ['forest', 'sage', 'white', 'black'],
    parts: [
      part('Body', 'egg', [0, 3, -3], 2.8, [0, 3.2, 1.6, 3.4]),
      part('Head', 'egg', [0, 3.4, 3.6], 3.2, [0, 3, 9, 2], undefined, 'Body'),
      part('Jaw', 'egg', [0, 1.4, 4.4], 1.8, [0, 1.4, 8.4, 1.5], 'sage'),
      ...both('eye white', 'ball', [1.7, 6.2, 4], 1.3, null, 'white'),
      ...both('eye', 'ball', [1.9, 6.6, 5], 1, null, 'black'),
      ...both('front leg', 'tube', [2.8, 2, 1], 1.2, [5, 0.4, 2.2, 1.1]),
      ...both('back leg', 'tube', [2.6, 2, -2.8], 1.2, [4.8, 0.4, -3.8, 1.1]),
      part('Tail', 'cone', [0, 3, -4.8], 2.4, [0, 1.8, -13, 1]),
    ],
  },
};

/** The bigger figures, in menu order. @type {Record<string, Figure>} */
const BIG_FIGURES = {
  dragon: {
    title: 'Dragon',
    yarns: ['forest', 'mint', 'mustard', 'black', 'white'],
    parts: [
      part('Body', 'egg', [0, 8, -5], 5.5, [0, 8.6, 3, 6.2]),
      part('Neck', 'tube', [0, 11, 5], 3, [0, 18, 8.4, 2.6], undefined, 'Body'),
      part('Head', 'egg', [0, 20, 8], 3.8, [0, 19, 13, 2.8], undefined, 'Neck'),
      part('Belly', 'ball', [0, 7, 4.2], 4.6, null, 'mint'),
      ...both('eye white', 'ball', [2.2, 21.6, 10.2], 1.5, null, 'white'),
      ...both('eye', 'ball', [2.8, 21.8, 11], 1, null, 'black'),
      ...both('nostril', 'ball', [1, 20, 14.2], 1, null, 'black'),
      ...both('horn', 'cone', [1.8, 23, 6.6], 1.5, [2.8, 27, 4.4, 1], 'mustard'),
      // Flat wings worked in rows, shaped by their outline.
      ...outlinePair('wing', 'wing', [3.6, 11, -1.4], 9, [16, 20, -4], 'mint', { worked: 'rows' }),
      ...both('arm', 'tube', [5, 7.6, 4], 1.8, [6.4, 3.6, 7, 1.6]),
      ...both('leg', 'tube', [4.4, 5, -2.6], 2.8, [5, 1.8, -1.6, 2.4]),
      ...both('foot', 'egg', [5, 1.8, -1.6], 2.2, [5.2, 1.8, 2, 2], 'mustard'),
      part('Tail', 'cone', [0, 7, -9], 4, [0, 3.4, -18, 1.6], undefined, 'Body'),
      part('Tail tip', 'cone', [0, 3.2, -18.6], 2, [0, 5.2, -22, 1], 'mustard'),
      part('Plate head', 'cone', [0, 22.8, 6.6], 1.5, [0, 25.2, 5.2, 1], 'mustard'),
      part('Plate neck', 'cone', [0, 16, 4.8], 1.6, [0, 18, 2.6, 1], 'mustard'),
      part('Plate back', 'cone', [0, 13.4, -1], 1.8, [0, 16.2, -2.4, 1], 'mustard'),
      part('Plate rear', 'cone', [0, 12.4, -6.2], 1.8, [0, 15, -8, 1], 'mustard'),
    ],
  },
  giraffe: {
    title: 'Giraffe',
    yarns: ['mustard', 'brown', 'cream', 'black'],
    parts: [
      part('Body', 'egg', [0, 11, -5], 4.8, [0, 12, 3, 5]),
      part('Neck', 'tube', [0, 14, 5], 3, [0, 27, 8.4, 2.2], undefined, 'Body'),
      part('Head', 'egg', [0, 29, 8.2], 2.8, [0, 27.4, 12.6, 2.2], undefined, 'Neck'),
      part('Muzzle', 'ball', [0, 27, 13.2], 2, null, 'cream'),
      ...both('eye', 'ball', [2, 30, 10], 1, null, 'black'),
      ...both('ear', 'egg', [2.6, 30.6, 7.6], 1.1, [5, 31.6, 7, 1]),
      ...both('horn', 'tube', [1, 31.4, 7.6], 1, [1.2, 34, 7.2, 1], 'brown'),
      ...both('front leg', 'tube', [3, 8.6, 3], 2, [3, 3, 3.6, 1.7]),
      ...both('front hoof', 'tube', [3, 3, 3.6], 1.7, [3, 0.6, 3.4, 1.9], 'brown', 'front leg'),
      ...both('back leg', 'tube', [3, 8.6, -4.4], 2, [3, 3, -5, 1.7]),
      ...both('back hoof', 'tube', [3, 3, -5], 1.7, [3, 0.6, -4.8, 1.9], 'brown', 'back leg'),
      part('Tail', 'tube', [0, 12, -8.8], 1, [0, 6.4, -10.4, 1]),
      part('Tail tuft', 'ball', [0, 5.8, -10.6], 1.5, null, 'brown', 'Tail'),
      ...both('spot', 'ball', [4, 14, -2], 1.5, null, 'brown'),
      ...both('spot side', 'ball', [4.2, 10.4, 1.8], 1.4, null, 'brown'),
      part('Mane', 'tube', [0, 28.4, 5.6], 1.2, [0, 18, 2.8, 1.2], 'brown'),
    ],
  },
  octopus: {
    title: 'Octopus',
    yarns: ['purple', 'lilac', 'white', 'black'],
    parts: [
      part('Head', 'ball', [0, 9, 0], 7),
      ...both('eye white', 'ball', [2.6, 9, 6.2], 1.9, null, 'white'),
      ...both('eye', 'ball', [2.8, 9, 7.8], 1, null, 'black'),
      ...both('front arm', 'cone', [2, 3.4, 4.2], 2.2, [4, 0.6, 12, 1.1]),
      ...both('side arm', 'cone', [4.4, 3.4, 2], 2.2, [12, 0.6, 4.4, 1.1]),
      ...both('side back arm', 'cone', [4.4, 3.4, -2], 2.2, [12, 0.6, -4.4, 1.1]),
      ...both('back arm', 'cone', [2, 3.4, -4.2], 2.2, [4, 0.6, -12, 1.1]),
      ...both('front arm tip', 'ball', [4.2, 0.8, 12.6], 1.2, null, 'lilac'),
      ...both('side arm tip', 'ball', [12.6, 0.8, 4.6], 1.2, null, 'lilac'),
      ...both('side back arm tip', 'ball', [12.6, 0.8, -4.6], 1.2, null, 'lilac'),
      ...both('back arm tip', 'ball', [4.2, 0.8, -12.6], 1.2, null, 'lilac'),
    ],
  },
  elephant: {
    title: 'Elephant',
    yarns: ['grey', 'lightGrey', 'babyPink', 'white', 'black'],
    parts: [
      part('Body', 'egg', [0, 10, -6], 6.4, [0, 10.6, 3, 7]),
      part('Head', 'ball', [0, 15, 8], 5.4, null, undefined, 'Body'),
      part('Trunk top', 'tube', [0, 13.6, 12.6], 2.6, [0, 9, 15.6, 2], undefined, 'Head'),
      part('Trunk tip', 'tube', [0, 9, 15.6], 2, [0, 3.6, 16.8, 1.5], undefined, 'Trunk top'),
      ...both('eye', 'ball', [3, 16.4, 12], 1, null, 'black'),
      ...both('ear', 'egg', [5, 16, 6.8], 3.4, [10, 14, 6, 3], 'babyPink'),
      ...both('tusk', 'cone', [2, 12, 12.6], 1.3, [2.6, 9, 15.4, 1], 'white'),
      ...both('front leg', 'tube', [4.2, 6, 4], 3, [4.2, 1.4, 4.2, 2.8], 'lightGrey'),
      ...both('back leg', 'tube', [4.2, 6, -6], 3, [4.2, 1.4, -6.2, 2.8], 'lightGrey'),
      part('Tail', 'tube', [0, 12, -10.6], 1.6, [0, 6.4, -13.6, 1.2]),
      part('Tail tuft', 'ball', [0, 5.8, -13.8], 1.4, null, 'black', 'Tail'),
    ],
  },
  tRex: {
    title: 'T. rex',
    yarns: ['green', 'mint', 'white', 'black', 'forest'],
    parts: [
      part('Body', 'egg', [0, 11, -3], 5.4, [0, 15, 2, 4.6]),
      part('Neck', 'tube', [0, 17, 3.4], 3.4, [0, 21, 5.4, 3.4], undefined, 'Body'),
      part('Head', 'egg', [0, 22.6, 4.6], 4, [0, 21.6, 11, 3], undefined, 'Neck'),
      part('Belly', 'ball', [0, 12, 2.2], 4, null, 'mint'),
      ...both('eye', 'ball', [2.8, 24.6, 7], 1, null, 'black'),
      ...both('nostril', 'ball', [1.2, 23, 12], 1, null, 'forest'),
      ...both('tooth', 'cone', [1.6, 19.4, 10.6], 1.1, [1.8, 17.8, 11, 1], 'white'),
      part('Jaw', 'egg', [0, 20.4, 6.4], 2.6, [0, 19.8, 11, 2.2], 'mint'),
      ...both('arm', 'tube', [4.6, 15.6, 3], 1.2, [6, 13, 5.4, 1]),
      ...both('thigh', 'egg', [4.2, 9.6, -2.6], 3.4, [4.8, 5.2, -1.4, 2.4]),
      ...both('shin', 'tube', [4.8, 5.2, -1.4], 2.2, [4.8, 1.8, -2.4, 1.9], undefined, 'thigh'),
      ...both('foot', 'ball', [4.8, 1.6, -1.6], 2.4, null, 'forest'),
      part('Tail', 'cone', [0, 10, -7], 4.6, [0, 7, -20, 1.2], undefined, 'Body'),
    ],
  },
  robot: {
    title: 'Robot',
    yarns: ['lightGrey', 'blue', 'red', 'lemon', 'black'],
    parts: [
      part('Body', 'tube', [0, 8, 0], 6, [0, 17, 0, 6]),
      part('Neck', 'tube', [0, 17, 0], 2.4, [0, 19.4, 0, 2.4], 'blue', 'Body'),
      part('Head', 'tube', [0, 19.4, 0], 5, [0, 26, 0, 5], undefined, 'Neck'),
      ...both('eye', 'ball', [2, 23, 4.2], 1.3, null, 'lemon'),
      part('Mouth', 'tube', [-1.6, 21, 4.4], 1, [1.6, 21, 4.4, 1], 'black'),
      part('Antenna', 'tube', [0, 26, 0], 1, [0, 29, 0, 1], 'blue'),
      part('Antenna tip', 'ball', [0, 29.6, 0], 1.4, null, 'red', 'Antenna'),
      ...both('ear', 'ball', [5.2, 23, 0], 1.6, null, 'blue'),
      part('Button', 'ball', [0, 14, 5.6], 1.4, null, 'red'),
      part('Button low', 'ball', [0, 10.6, 5.6], 1.4, null, 'lemon'),
      ...both('shoulder', 'ball', [7, 15.6, 0], 2.2, null, 'blue'),
      ...both('arm', 'tube', [7.4, 14, 0], 1.7, [7.6, 8, 0.8, 1.7]),
      ...both('hand', 'ball', [7.7, 7, 1], 2, null, 'blue'),
      ...both('leg', 'tube', [3, 8, 0], 2.4, [3, 2.4, 0, 2.4]),
      ...both('foot', 'egg', [3, 1.8, -0.6], 2.2, [3, 1.8, 3.4, 2], 'blue'),
    ],
  },
  doll: {
    title: 'Doll in a dress',
    yarns: ['tan', 'rose', 'brown', 'white', 'black'],
    parts: [
      part('Dress', 'cone', [0, 8, 0], 7, [0, 15, 0, 3.4], 'rose'),
      part('Chest', 'tube', [0, 15, 0], 3.4, [0, 17.4, 0, 3], 'rose', 'Dress'),
      part('Head', 'ball', [0, 21, 0], 5, null, undefined, 'Chest'),
      ...both('eye', 'ball', [1.9, 21.4, 4.3], 1, null, 'black'),
      part('Hair', 'ball', [0, 22, -1.4], 5, null, 'brown'),
      ...both('bun', 'ball', [4.2, 25.2, -0.6], 2.2, null, 'brown'),
      ...both('plait', 'tube', [4.4, 20, -1.8], 1.3, [5, 13.8, -1.6, 1.1], 'brown'),
      ...both('arm', 'tube', [3.4, 16.4, 0], 1.3, [6, 10.4, 1, 1.2]),
      ...both('sleeve', 'ball', [3.4, 16.4, 0], 1.8, null, 'white'),
      ...both('leg', 'tube', [2.4, 8, 0], 1.6, [2.4, 2, 0, 1.5]),
      ...both('shoe', 'ball', [2.4, 1.6, 0.4], 2, null, 'black'),
      part('Collar', 'tube', [0, 17.4, 0], 3.2, [0, 18, 0, 3.2], 'white'),
    ],
  },
  snowman: {
    title: 'Snowman with hat',
    yarns: ['white', 'black', 'orange', 'red', 'brown'],
    parts: [
      part('Bottom', 'ball', [0, 7, 0], 7),
      part('Middle', 'ball', [0, 16, 0], 5.4, null, undefined, 'Bottom'),
      part('Head', 'ball', [0, 23, 0], 4.2, null, undefined, 'Middle'),
      part('Hat brim', 'tube', [0, 26.4, 0], 4, [0, 27, 0, 4], 'black'),
      part('Hat', 'tube', [0, 27, 0], 2.8, [0, 31, 0, 2.8], 'black', 'Hat brim'),
      ...both('eye', 'ball', [1.6, 24, 3.4], 1, null, 'black'),
      part('Nose', 'cone', [0, 23, 3.8], 1.2, [0, 23, 7, 1], 'orange'),
      part('Scarf', 'tube', [0, 19.6, 0], 3.8, [0, 20.6, 0, 3.8], 'red'),
      part('Scarf end', 'tube', [2, 19.4, 3], 1.5, [2.6, 13.6, 5, 1.5], 'red'),
      part('Button', 'ball', [0, 17, 5.1], 1, null, 'black'),
      part('Button low', 'ball', [0, 14, 5], 1, null, 'black'),
      ...both('stick arm', 'tube', [5, 17, 0], 1, [10.4, 21, 0.6, 1], 'brown'),
    ],
  },
  unicorn: {
    title: 'Unicorn',
    yarns: ['white', 'lilac', 'rose', 'lemon', 'black'],
    parts: [
      part('Body', 'egg', [0, 10, -5], 5.2, [0, 10.6, 3, 5.6]),
      part('Neck', 'tube', [0, 13, 4.4], 3.2, [0, 20, 6.4, 2.8], undefined, 'Body'),
      part('Head', 'egg', [0, 21.6, 6.4], 3.6, [0, 20, 11.4, 2.8], undefined, 'Neck'),
      part('Muzzle', 'ball', [0, 19.6, 12], 2.4, null, 'rose'),
      ...both('eye', 'ball', [2.6, 22.6, 9], 1, null, 'black'),
      ...both('ear', 'cone', [2, 24.4, 5.4], 1.4, [2.6, 27, 5, 1]),
      part('Horn', 'cone', [0, 24.6, 8], 1.6, [0, 30, 10, 1], 'lemon'),
      part('Mane top', 'tube', [0, 25, 4.8], 1.6, [0, 21, 2.6, 1.6], 'lilac'),
      part('Mane low', 'tube', [0, 20, 2.6], 1.6, [0, 15, 1.2, 1.6], 'rose'),
      ...both('front leg', 'tube', [3.2, 7, 3], 2.2, [3.2, 1.6, 3.4, 2]),
      ...both('back leg', 'tube', [3.2, 7, -5], 2.2, [3.2, 1.6, -5.4, 2]),
      part('Tail', 'egg', [0, 11, -9.4], 1.8, [0, 3.6, -13, 2], 'lilac'),
    ],
  },
  lion: {
    title: 'Lion with a mane',
    yarns: ['mustard', 'caramel', 'cream', 'black'],
    parts: [
      part('Body', 'egg', [0, 8, -6], 5, [0, 8.6, 2, 5.6]),
      part('Head', 'ball', [0, 14, 5.4], 5, null, undefined, 'Body'),
      // The mane: tufts sewn on in a ring round the face, so the whole face shows.
      part('Mane top', 'ball', [0, 19.2, 4.6], 2.2, null, 'caramel'),
      ...both('mane 1', 'ball', [3.3, 18, 4.6], 2.2, null, 'caramel'),
      ...both('mane 2', 'ball', [5.1, 14.9, 4.6], 2.2, null, 'caramel'),
      ...both('mane 3', 'ball', [4.5, 11.4, 4.6], 2.2, null, 'caramel'),
      ...both('mane 4', 'ball', [2.2, 9.4, 5.6], 2, null, 'caramel'),
      part('Muzzle', 'ball', [0, 12.6, 9.6], 2.6, null, 'cream'),
      part('Nose', 'ball', [0, 13.6, 11.6], 1.4, null, 'black'),
      ...both('eye', 'ball', [2.2, 15.6, 9.2], 1, null, 'black'),
      ...both('ear', 'ball', [3.2, 17.6, 7.6], 1.6),
      ...both('front leg', 'tube', [3.4, 5.6, 2], 2.4, [3.4, 1.4, 3, 2.2]),
      ...both('back leg', 'tube', [3.4, 5.6, -6], 2.4, [3.4, 1.4, -5.6, 2.2]),
      part('Tail', 'tube', [0, 9, -10.6], 1.2, [0, 12, -15.4, 1.1]),
      part('Tail tuft', 'ball', [0, 12.6, -16], 1.8, null, 'caramel', 'Tail'),
    ],
  },
  bigPenguin: {
    title: 'Penguin with a scarf',
    yarns: ['navy', 'white', 'orange', 'red', 'black'],
    parts: [
      part('Body', 'egg', [0, 8, 0], 8, [0, 16, 0, 6.4]),
      part('Head', 'ball', [0, 22, 0], 5.8, null, undefined, 'Body'),
      part('Tummy', 'ball', [0, 9.4, 5.2], 5.4, null, 'white'),
      ...both('eye white', 'ball', [2.2, 23.4, 4.8], 1.6, null, 'white'),
      ...both('eye', 'ball', [2.5, 23.6, 6], 1, null, 'black'),
      part('Beak', 'cone', [0, 21.6, 5.2], 1.8, [0, 21, 8.6, 1], 'orange'),
      part('Scarf', 'tube', [0, 17, 0], 5.6, [0, 18.4, 0, 5.6], 'red'),
      part('Scarf end', 'tube', [3, 16.6, 4.4], 1.6, [3.6, 10.4, 7.6, 1.6], 'red'),
      ...both('wing', 'egg', [7, 13, 0], 2.2, [10, 6, 0.6, 1.8]),
      ...both('foot', 'egg', [3.4, 1, 3], 2.2, [4, 1, 8, 2], 'orange'),
    ],
  },
  mermaid: {
    title: 'Mermaid',
    yarns: ['tan', 'mint', 'coral', 'lilac', 'black'],
    parts: [
      part('Tail', 'cone', [0, 5, -8], 1.6, [0, 7, 0, 5], 'mint'),
      part('Hips', 'tube', [0, 7, 0], 5, [0, 13, 0, 3.8], 'mint', 'Tail'),
      part('Chest', 'tube', [0, 13, 0], 3.8, [0, 18, 0, 3.2], undefined, 'Hips'),
      part('Head', 'ball', [0, 22.4, 0], 4.6, null, undefined, 'Chest'),
      ...both('eye', 'ball', [1.8, 22.8, 3.9], 1, null, 'black'),
      part('Hair', 'ball', [0, 23.4, -1.4], 4.6, null, 'coral'),
      ...both('lock', 'tube', [3.6, 21, -1.6], 1.8, [4.4, 13, -2, 1.4], 'coral'),
      ...both('top', 'ball', [1.6, 16.4, 2.6], 1.6, null, 'lilac'),
      ...both('arm', 'tube', [3.2, 17, 0], 1.2, [6.4, 11.6, 1, 1.1]),
      ...both('tail fin', 'egg', [1, 4.8, -9.4], 1.6, [5, 5, -12.6, 2], 'lilac'),
    ],
  },
  wizard: {
    title: 'Wizard',
    yarns: ['blue', 'tan', 'white', 'lemon', 'black'],
    parts: [
      part('Robe', 'cone', [0, 8, 0], 8, [0, 18, 0, 3.6]),
      part('Head', 'ball', [0, 21.6, 0], 4.4, null, 'tan', 'Robe'),
      ...both('eye', 'ball', [1.7, 22.4, 3.7], 1, null, 'black'),
      part('Nose', 'ball', [0, 21.6, 4.6], 1.2, null, 'tan'),
      part('Beard', 'cone', [0, 20.4, 3], 3.4, [0, 11, 5.6, 1], 'white'),
      part('Hat brim', 'tube', [0, 24.4, 0], 5.6, [0, 25, 0, 5.6]),
      part('Hat', 'cone', [0, 25, 0], 4, [0, 34, -1.4, 1], undefined, 'Hat brim'),
      part('Star', 'ball', [0, 28, 3], 1.2, null, 'lemon'),
      ...both('sleeve', 'cone', [3, 17, 0], 1.6, [7, 11, 1.4, 2.4]),
      ...both('hand', 'ball', [7.4, 10, 1.6], 1.5, null, 'tan'),
    ],
  },
  sittingFox: {
    title: 'Sitting fox',
    yarns: ['orange', 'white', 'black'],
    parts: [
      part('Body', 'egg', [0, 7, 0], 7, [0, 14, 0, 4.6]),
      part('Head', 'egg', [0, 21, 0], 5.6, [0, 19.4, 6.4, 2.6], undefined, 'Body'),
      part('Chest', 'ball', [0, 11, 4.2], 3.8, null, 'white'),
      part('Snout tip', 'ball', [0, 19.6, 7.6], 1.2, null, 'black'),
      ...both('eye', 'ball', [2.6, 22.4, 4.2], 1, null, 'black'),
      ...both('ear', 'cone', [3.4, 25.4, -0.4], 2.4, [4.6, 30, -0.8, 1]),
      ...both('front leg', 'tube', [2.6, 11, 4], 1.8, [2.6, 1.6, 5.4, 1.7]),
      ...both('back paw', 'egg', [5.4, 2, 1], 2.2, [5.8, 2, 6, 2], 'black'),
      part('Tail', 'egg', [0, 4, -6.4], 3, [0, 11, -15, 3.2]),
      part('Tail tip', 'cone', [0, 11.4, -16.4], 2.8, [0, 14, -20, 1], 'white', 'Tail'),
    ],
  },
  bigTurtle: {
    title: 'Sea turtle',
    yarns: ['sage', 'forest', 'lemon', 'black'],
    parts: [
      part('Shell', 'egg', [0, 7, -5], 7.8, [0, 7.6, 4.4, 7.8], 'forest'),
      part('Belly', 'ball', [0, 4, 0], 6.4, null, 'lemon'),
      part('Neck', 'tube', [0, 7, 7.6], 3, [0, 9, 11.4, 2.8]),
      part('Head', 'ball', [0, 10.4, 14], 3.8, null, undefined, 'Neck'),
      ...both('eye', 'ball', [2.2, 11.6, 16.8], 1, null, 'black'),
      ...both('front flipper', 'egg', [6, 5, 5], 2.6, [16, 3, 8, 2.2]),
      ...both('back flipper', 'egg', [6, 5, -6], 2.2, [12, 3, -10, 1.8]),
      part('Tail', 'cone', [0, 5, -11.6], 1.8, [0, 4, -15, 1]),
    ],
  },
  astronaut: {
    title: 'Astronaut',
    yarns: ['white', 'navy', 'red', 'lightGrey', 'black'],
    parts: [
      part('Body', 'tube', [0, 8, 0], 5.4, [0, 16, 0, 5]),
      part('Helmet', 'ball', [0, 21.6, 0], 6, null, undefined, 'Body'),
      part('Visor', 'ball', [0, 22, 3.6], 3.8, null, 'navy'),
      part('Pack', 'egg', [0, 15.6, -5], 3.4, [0, 9, -5, 3.4], 'lightGrey'),
      part('Badge', 'ball', [0, 13, 4.8], 1.4, null, 'red'),
      ...both('arm', 'tube', [5, 15, 0], 2, [8.4, 9, 1.4, 1.8]),
      ...both('glove', 'ball', [8.8, 8, 1.6], 2, null, 'red'),
      ...both('leg', 'tube', [2.8, 8, 0], 2.4, [2.8, 2.4, 0, 2.4]),
      ...both('boot', 'ball', [2.8, 1.8, 0.4], 2.4, null, 'lightGrey'),
    ],
  },
};

/** Every figure by key. */
const FIGURES = { ...SMALL_ANIMALS, ...MORE_SMALL, ...MEDIUM_FIGURES, ...BIG_FIGURES, ...MORE_BIG };

export const ALL_SMALL = { ...SMALL_ANIMALS, ...MORE_SMALL };
export const ALL_BIG = { ...BIG_FIGURES, ...MORE_BIG };

const apart = (a, b) => Math.round((a - b) * 100) / 100;

/** How far a sewn part's start sits inside what it sits on, as a share of its own radius. */
const SEAT_DEPTH = 0.4;
/** How far a flat part's root sits inside what it is sewn onto (figure units): just in, so it touches. */
const SHAPED_SEAT = 0.15;
/** A small ball sewn on is worked from its sewn edge: this long, as a share of its radius. */
const SMALL_BALL_LENGTH = 0.8;

/** The closest point on a part's line to `p`, and that part's radius there. */
function closestOnPart(q, p) {
  if (!q.end) return { point: q.at, r: q.r };
  const [ax, ay, az] = q.at;
  const d = [q.end[0] - ax, q.end[1] - ay, q.end[2] - az];
  const len2 = d[0] ** 2 + d[1] ** 2 + d[2] ** 2 || 1;
  const t = ((p[0] - ax) * d[0] + (p[1] - ay) * d[1] + (p[2] - az) * d[2]) / len2;
  const k = Math.min(1, Math.max(0, t));
  return {
    point: [ax + k * d[0], ay + k * d[1], az + k * d[2]],
    r: q.r + k * (q.end[3] - q.r),
  };
}

/** A band stands off the surface it wraps by less than this share of its radius all round. */
const BAND_WIDTH = 0.3;
/** Of the 8 sides looked at round a band, this many may be under another part. */
const BAND_COVERED = 2;
/** A band's colour is aimed where no other part comes this close (figure units). */
const BAND_CLEAR = 0.7;
/** Rounds of a band are found this often along it (figure units). */
const BAND_STEP = 0.25;

/**
 * A belt, scarf, collar, skirt or stripe is a short wide tube round a part, nearly all inside it.
 * Crocheted on its own it would stop after its first rounds, hidden inside (the pattern stops an
 * appendage where it goes into what it is sewn onto). It is worked instead as it is in the round:
 * the rounds of that part it covers change to its yarn.
 * @param {FigurePart[]} parts
 * @returns {{parts: FigurePart[], bands: {paint: object}[]}}
 */
function colourBands(parts) {
  const bands = [];
  const kept = parts.filter((q) => {
    if (!q.end || q.to || q.shaped || !['tube', 'cone'].includes(q.kind)) return true;
    if (/^(Right|Left) /.test(q.name) || parts.some((o) => o.to === q.name)) return true;
    const axis = q.end.slice(0, 3).map((v, i) => v - q.at[i]);
    const len = Math.hypot(...axis) || 1;
    // Short and wide: a ring, not a limb.
    if (len > Math.min(q.r, q.end[3])) return true;
    const mid = q.at.map((v, i) => v + axis[i] / 2);
    // What it sits on comes before it (a hat put on a brim comes after the brim).
    const others = parts
      .slice(0, parts.indexOf(q))
      .filter((o) => !o.shaped && !/^(Right|Left) /.test(o.name))
      .map((o) => ({ o, field: distanceField(solidOf(o)) }));
    const inside = others
      .map(({ o, field }) => ({ o, d: field(mid[0], mid[1], mid[2]) }))
      .sort((a, b) => a.d - b.d)[0];
    if (!inside || inside.d >= 0) return true;
    const host = inside.o;
    // It lies on the surface all round (a brim standing out of it is a part of its own).
    const surface = (p) => Math.min(...others.map(({ field }) => field(p[0], p[1], p[2])));
    const along = axis.map((v) => v / len);
    const sides = [0, 1, 2, 3, 4, 5, 6, 7].map((k) => {
      const t = [
        Math.cos((k * Math.PI) / 4),
        Math.sin((k * Math.PI) / 4) * 0.7,
        Math.sin((k * Math.PI) / 4),
      ];
      const d = t.reduce((sum, v, i) => sum + v * along[i], 0);
      const n = t.map((v, i) => v - d * along[i]);
      const nl = Math.hypot(...n) || 1;
      return Math.abs(surface(mid.map((v, i) => v + (n[i] / nl) * q.r)));
    });
    // (all round but where another part covers it: a cape over a belt).
    if (sides.filter((d) => d > BAND_WIDTH * q.r).length > BAND_COVERED) return true;
    // Worked from an end that stands out (a hat brim), it is a part of its own; with both ends'
    // tips inside, the pattern would stop after the first rounds.
    const poles = [
      q.at.map((v, i) => v - along[i] * q.r),
      q.end.slice(0, 3).map((v, i) => v + along[i] * q.end[3]),
    ];
    if (poles.some((p) => surface(p) >= 0)) return true;
    const centre = host.end ? host.at.map((v, i) => (v + host.end[i]) / 2) : host.at;
    // A direction across the band where no other part covers it, the front first (a colour
    // change aimed under a beard would land on the beard).
    const flat = (t) => {
      const d = t.reduce((sum, v, i) => sum + v * along[i], 0);
      const n = t.map((v, i) => v - d * along[i]);
      const l = Math.hypot(...n);
      return l < 0.1 ? null : n.map((v) => v / l);
    };
    const covers = parts.filter((o) => o !== q && o !== host).map((o) => distanceField(solidOf(o)));
    const free = (n) => covers.every((f) => f(...mid.map((v, i) => v + n[i] * q.r)) > BAND_CLEAR);
    const ways = [
      [0, 0, 1],
      [1, 0, 0],
      [-1, 0, 0],
      [0, 0, -1],
      [0, 1, 0],
      [0, -1, 0],
    ]
      .map(flat)
      .filter(Boolean);
    const across = ways.find(free) ?? ways[0];
    const steps = Math.max(1, Math.round(len / BAND_STEP));
    for (let k = 0; k <= steps; k++) {
      const p = q.at.map((v, i) => v + (axis[i] * k) / steps + across[i] * q.r);
      const dir = unit(p.map((v, i) => v - centre[i]));
      bands.push({ paint: { on: host.name, dir, spread: 0, yarn: q.yarn, whole: true } });
    }
    return false;
  });
  return { parts: kept, bands };
}

/**
 * The way out of `host` for a part that starts right on its middle line: along that line towards
 * the part's own far end (up for a ball).
 * @param {FigurePart} host
 * @param {FigurePart} q
 */
function alongAxis(host, q) {
  if (!host.end) return [0, 1, 0];
  const d = host.end.slice(0, 3).map((v, i) => v - host.at[i]);
  const l = Math.hypot(...d) || 1;
  const far = q.end ? q.end.slice(0, 3) : q.at;
  const mid = host.at.map((v, i) => v + d[i] / 2);
  const side = far.reduce((sum, v, i) => sum + (v - mid[i]) * d[i], 0) < 0 ? -1 : 1;
  return d.map((v) => (side * v) / l);
}

/**
 * Sewn-on parts sink into what they sit on, so they have an edge to sew around. Only moves a part
 * that stands further out than that; a left part copies its right partner, so pairs stay mirrored.
 * @param {FigurePart[]} parts
 * @returns {FigurePart[]}
 */
function seated(parts) {
  /** @type {FigurePart[]} */
  const done = [];
  /** How far clearTip moved a part's far end: what sits in that end moves with it. */
  const moved = new Map();
  const keep = (q, seat) => {
    done.push(seat);
    if (q.end && seat.end && seat.end.some((v, i) => i < 3 && v !== q.end[i]))
      moved.set(q.name, { shift: [0, 1, 2].map((i) => seat.end[i] - q.end[i]), end: q.end });
  };
  const by = (p, shift) =>
    p && [...[0, 1, 2].map((i) => Math.round((p[i] + shift[i]) * 100) / 100 + 0), ...p.slice(3)];
  for (const raw of parts) {
    // Sitting in the end of a part that moved (a tip on an antenna, a nose on a face that now
    // stands out): it moves with it.
    const under = raw.to
      ? moved.get(raw.to)
      : [...moved.values()].find(
          ({ end }) => Math.hypot(...raw.at.map((v, i) => v - end[i])) < end[3],
        );
    const q = under ? { ...raw, at: by(raw.at, under.shift), end: by(raw.end, under.shift) } : raw;
    if (under && raw.to) moved.set(raw.name, under);
    const partner = q.name.startsWith('Left ')
      ? done.find((o) => o.name === q.name.replace('Left ', 'Right '))
      : null;
    if (partner) {
      const { at, end } = partner;
      done.push({
        ...q,
        kind: partner.kind,
        at: [-at[0], at[1], at[2]],
        end: end && [-end[0], end[1], end[2], end[3]],
      });
      continue;
    }
    if (q.to || !done.length) {
      done.push(q);
      continue;
    }
    const gap = (o) => {
      const c = closestOnPart(o, q.at);
      return { ...c, o, gap: Math.hypot(...q.at.map((v, i) => v - c.point[i])) - c.r };
    };
    // A flat part shaped by its outline is thin: nothing sits on it.
    const host = done
      .filter((o) => !o.shaped)
      .map(gap)
      .reduce((a, b) => (b.gap < a.gap ? b : a));
    const away = q.at.map((v, i) => v - host.point[i]);
    const distance = Math.hypot(...away) || 1;
    const out = Math.hypot(...away) > 1e-6 ? away.map((v) => v / distance) : alongAxis(host.o, q);
    const onAxis = q.kind === 'ball' && Math.abs(out[1]) > 0.9;
    const round = (v) => Math.round(v * 100) / 100 + 0; // + 0: never -0
    if (q.kind === 'ball' && !onAxis) {
      // Its rounds run around the line away from what it sits on, so it has an edge to sew.
      const start = host.point.map((v, i) => round(v + out[i] * (host.r - SEAT_DEPTH * q.r)));
      const tip = start.map((v, i) => round(v + out[i] * SMALL_BALL_LENGTH * q.r));
      done.push({ ...q, kind: 'egg', at: start, end: [...tip, q.r] });
      moved.set(q.name, { shift: tip.map((v, i) => v - q.at[i]), end: [...q.at, q.r] });
      continue;
    }
    // A flat part worked in rows from its root: the root sits on the surface, never inside it,
    // or its first rows would be worked inside what it is sewn onto.
    const wanted = q.shaped ? host.r - SHAPED_SEAT : host.r - SEAT_DEPTH * q.r;
    if (q.shaped ? Math.abs(distance - wanted) < 0.01 : distance <= wanted) {
      keep(q, clearTip(q, out));
      continue;
    }
    const move = out.map((v) => v * (wanted - distance));
    const seat = {
      ...q,
      at: [0, 1, 2].map((i) => round(q.at[i] + move[i])),
      end: q.end && [...[0, 1, 2].map((i) => round(q.end[i] + move[i])), q.end[3]],
    };
    keep(seat, clearTip(seat, out));
  }
  return done;

  /**
   * A part with two ends is worked from its far end. When that end is buried in what it is sewn
   * onto, the pattern stops after its first rounds, all of them hidden: so the far end is moved
   * the way the part stands out (`out`) until it stands clear of the surface by its radius. The end
   * that is sewn on stays.
   * @param {FigurePart} q
   * @param {number[]} out
   */
  function clearTip(q, out) {
    if (!q.end || q.shaped) return q;
    // A ring (shorter than it is wide) is no limb: it has no tip to bring out.
    const reach = Math.hypot(...q.end.slice(0, 3).map((v, i) => v - q.at[i]));
    if (reach <= Math.min(q.r, q.end[3])) return q;
    const fields = done.filter((o) => !o.shaped).map((o) => distanceField(solidOf(o)));
    const depth = ([x, y, z]) => Math.min(...fields.map((f) => f(x, y, z)));
    let tip = q.end.slice(0, 3);
    const axis = tip.map((v, i) => v - q.at[i]);
    const len = Math.hypot(...axis) || 1;
    const pole = tip.map((v, i) => v + (axis[i] / len) * q.end[3]);
    if (depth(pole) >= 0) return q;
    const round = (v) => Math.round(v * 100) / 100 + 0;
    /** The least `m` (up to `most`) for which `ok(m)`, by halving; null if not even `most`. */
    const least = (ok, most) => {
      if (!ok(most)) return null;
      let [lo, hi] = [0, most];
      for (let k = 0; k < 24; k++) {
        const m = (lo + hi) / 2;
        if (ok(m)) hi = m;
        else lo = m;
      }
      return hi;
    };
    const clear = q.end[3];
    // Standing out: its tip comes out the way it stands, by at most its own length.
    const by = least((m) => depth(tip.map((v, i) => v + out[i] * m)) >= clear, reach);
    if (by === null) return q;
    tip = tip.map((v, i) => v + out[i] * by);
    return { ...q, end: [...tip.map(round), q.end[3]] };
  }
}

/** A figure part as the solid the pattern is made from. */
const solidOf = (o) => ({
  x: o.at[0],
  y: o.at[1],
  z: o.at[2],
  r: o.r,
  ...(o.end
    ? {
        end: {
          dx: o.end[0] - o.at[0],
          dy: o.end[1] - o.at[1],
          dz: o.end[2] - o.at[2],
          r: o.end[3],
        },
      }
    : {}),
});
/**
 * @param {string} key a key of `SMALL_ANIMALS` or `BIG_FIGURES`
 * @param {{newId: () => string, now: string}} deps
 * @returns {import('./project.js').Project|null} null: no such figure
 */
export function figureProject(key, deps) {
  const figure = FIGURES[key];
  if (!figure) return null;
  return buildFigure(figure, deps, EYE_PLACING[key] ?? { lift: 0, bobbles: true });
}

/**
 * A figure with its eyes placed as given (for tools/eye-placing.mjs, which finds the placing
 * where every bobble eye sits on a plain stitch of its own part).
 * @param {string} key
 * @param {{newId: () => string, now: string}} deps
 * @param {{lift: number, bobbles: boolean}} placing
 */
export const figureVariant = (key, deps, placing) => buildFigure(FIGURES[key], deps, placing);

function buildFigure(figure, { newId, now }, { lift, bobbles }) {
  const [main] = figure.yarns;
  const { parts: raw, marks } = bobbles
    ? bobbleEyes(figure.parts.filter((p) => !p.paint && !p.stitch))
    : { parts: figure.parts.filter((p) => !p.paint && !p.stitch), marks: [] };
  const { parts: unwrapped, bands } = colourBands(raw);
  const parts = seated(unwrapped);
  figure = { ...figure, parts: [...figure.parts, ...marks, ...bands] };
  const patches = [
    ...(figure.paint ?? []),
    ...figure.parts.filter((p) => p.paint).map((p) => p.paint),
  ];
  // Eyes last: a colour patch that reaches an eye must not paint over it.
  const paint = [...patches.filter((p) => !p.eye), ...patches.filter((p) => p.eye)];
  const shapes = parts.map(({ name, kind, at: [x, y, z], r, end, yarn, shaped }) => ({
    id: newId(),
    name,
    kind,
    x,
    y,
    z,
    r,
    ...(end
      ? { end: { dx: apart(end[0], x), dy: apart(end[1], y), dz: apart(end[2], z), r: end[3] } }
      : {}),
    ...(yarn && yarn !== main ? { yarn } : {}),
    ...(shaped ?? {}),
  }));
  const idOf = (name) => shapes.find((s) => s.name === name).id;
  const linked = shapes.map((s, i) => {
    const { to } = parts[i];
    const paired = /^(Right|Left) /.test(s.name)
      ? { pair: idOf(s.name.replace(/^Left /, 'Right ')) }
      : {};
    return { ...s, ...paired, ...(to ? { join: 'piece', with: idOf(to) } : {}) };
  });
  return createProject({
    title: figure.title,
    colorEdits: paintEdits(
      paint.map((p) => (p.eye ? { ...p, dir: [p.dir[0], p.dir[1] + lift, p.dir[2]] } : p)),
      idOf,
      parts,
    ),
    edits: [
      ...(figure.stitches ?? []),
      ...figure.parts.filter((p) => p.stitch).map((p) => p.stitch),
    ].map(({ on, dir, type }) => ({
      shapeId: idOf(on),
      dir: unit(type === 'bobble' ? [dir[0], dir[1] + lift, dir[2]] : dir),
      type,
    })),
    shapes: hierarchyOrder(linked),
    yarns: figure.yarns.map((id) => ({ id, name: YARNS[id][0], color: YARNS[id][1] })),
    now,
  });
}

const unit = (d) => {
  const l = Math.hypot(...d) || 1;
  return d.map((v) => Math.round((v / l) * 1000) / 1000 + 0);
};
/**
 * Colour patches: {on, dir, yarn, spread (degrees), whole?, flat?}. A patch paints every stitch
 * within `spread` degrees of `dir`, sampled finely enough to hit each stitch; `whole` paints rounds.
 */
function paintEdits(paint, idOf, parts) {
  const missing = paint.filter((p) => !parts.some((q) => q.name === p.on));
  if (missing.length)
    throw new Error(`paint on missing part: ${missing.map((p) => p.on).join(', ')}`);
  const piece = (name) => {
    const q = parts.find((p) => p.name === name);
    return q.to ? [q.name, ...piece(q.to)] : [q.name];
  };
  const out = [];
  for (const { on, dir, yarn, spread = 0, whole = false, step = 5 } of paint) {
    const d = unit(dir);
    if (!spread) {
      out.push({ shapeId: idOf(on), dir: d, yarn, whole });
      continue;
    }
    const cos = Math.cos((spread * Math.PI) / 180);
    for (let lat = -80; lat <= 80; lat += step) {
      const ring = Math.max(1, Math.round((360 / step) * Math.cos((lat * Math.PI) / 180)));
      for (let k = 0; k < ring; k++) {
        const lon = (k / ring) * 2 * Math.PI,
          la = (lat * Math.PI) / 180;
        const v = [Math.cos(la) * Math.sin(lon), Math.sin(la), Math.cos(la) * Math.cos(lon)];
        if (v[0] * d[0] + v[1] * d[1] + v[2] * d[2] < cos) continue;
        // Not where a sewn-on part covers it: the nearest stitch there would be that part's.
        const host = parts.find((p) => p.name === on);
        const own = new Set(piece(on));
        const spot = surfaceOf(host, v);
        const covered = parts.some((o) => {
          if (o === host) return false;
          const c = closestOnPart(o, spot);
          const d = Math.hypot(...spot.map((x, i) => x - c.point[i]));
          // Sewn-on parts cover a little round them; parts of the same piece only inside them.
          return own.has(o.name) || o.to === on ? d < c.r + 0.3 : d < c.r + 0.7;
        });
        if (!covered) out.push({ shapeId: idOf(on), dir: unit(v), yarn, whole });
      }
    }
  }
  return out;
}

/**
 * Small black eyes sewn on as balls look like goggles at this size: they become a black bobble
 * in the head itself (as with safety eyes, set between rounds). Eyes on stalks, eyes with a white
 * behind them and bigger eyes stay parts.
 */
const MARKING =
  /^(Tummy|Belly|Chest|Bib|Patch|Dot top|Spot.*|(Right |Left )?(cheek|spot.*|patch|eye patch|dot))$/;
function bobbleEyes(parts) {
  const isEye = (p) =>
    /^(Right|Left) eye$/.test(p.name) &&
    p.kind === 'ball' &&
    !p.to &&
    p.r <= 1.6 &&
    (p.yarn ?? '') === 'black';
  const marks = [];
  const keepEyes = parts.some((p) => /eye white|pupil/i.test(p.name));
  let rest = keepEyes ? parts : parts.filter((p) => !isEye(p));
  for (const e of keepEyes ? [] : parts.filter(isEye)) {
    const hosts = rest.filter(
      (o) => !o.shaped && !(MARKING.test(o.name) && o.kind === 'ball' && !o.to),
    );
    const gap = (o) => {
      const c = closestOnPart(o, e.at);
      return Math.hypot(...e.at.map((v, i) => v - c.point[i])) - c.r;
    };
    const host = hosts.reduce((a, b) => (gap(b) < gap(a) ? b : a));
    const centre = host.end ? host.at.map((v, i) => (v + host.end[i]) / 2) : host.at;
    const dir = unit(e.at.map((v, i) => v - centre[i]));
    marks.push(
      { stitch: { on: host.name, dir, type: 'bobble' } },
      { paint: { on: host.name, dir, spread: 0, yarn: e.yarn, eye: true } },
    );
  }
  // Markings stuck on as balls bulge out like blobs: they become colour patches of what they sit on.
  for (const m of rest.filter((p) => MARKING.test(p.name) && p.kind === 'ball' && !p.to)) {
    const hosts = rest.filter((o) => o !== m && !o.shaped && !MARKING.test(o.name));
    const gap = (o) => {
      const c = closestOnPart(o, m.at);
      return Math.hypot(...m.at.map((v, i) => v - c.point[i])) - c.r;
    };
    const host = hosts.reduce((a, b) => (gap(b) < gap(a) ? b : a));
    const c = closestOnPart(host, m.at);
    const centre = host.end ? host.at.map((v, i) => (v + host.end[i]) / 2) : host.at;
    const dir = unit(m.at.map((v, i) => v - centre[i]));
    const spread = Math.min(70, (Math.atan2(m.r * 0.95, c.r) * 180) / Math.PI);
    marks.push({ paint: { on: host.name, dir, spread, yarn: m.yarn } });
  }
  rest = rest.filter((p) => !(MARKING.test(p.name) && p.kind === 'ball' && !p.to));
  // A small nose on a muzzle is a few stitches of colour on its front, embroidered-nose style.
  const nose = rest.find((p) => p.name === 'Nose' && p.kind === 'ball' && p.r <= 1.3 && !p.to);
  const snout = rest.find((p) => p.name === 'Muzzle' && p.kind === 'ball');
  if (nose && snout) {
    marks.push({ paint: { on: 'Muzzle', dir: [0, 0.3, 1], spread: 15, yarn: nose.yarn } });
    return { parts: rest.filter((p) => p !== nose), marks };
  }
  return { parts: rest, marks };
}

/** The surface point of a figure part seen from its centre in direction `v` (as the app does). */
function surfaceOf(q, v) {
  const centre = q.end ? q.at.map((c, i) => (c + q.end[i]) / 2) : q.at;
  if (!q.end) return centre.map((c, i) => c + v[i] * q.r);
  const inside = (m) => {
    const p = centre.map((c, i) => c + v[i] * m);
    const c = closestOnPart(q, p);
    return Math.hypot(...p.map((x, i) => x - c.point[i])) < c.r;
  };
  let [lo, hi] = [
    0,
    Math.hypot(...q.end.slice(0, 3).map((x, i) => x - q.at[i])) + 2 * Math.max(q.r, q.end[3]),
  ];
  for (let k = 0; k < 24; k++) {
    const m = (lo + hi) / 2;
    if (inside(m)) lo = m;
    else hi = m;
  }
  return centre.map((c, i) => c + v[i] * lo);
}
