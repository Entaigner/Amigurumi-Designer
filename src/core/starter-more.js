/**
 * More example designs, built from a few body plans, so that one figure is one line: small figures
 * on the small animals' plan, medium and big ones scaled from the same four-legged, upright and
 * person plans.
 * @module core/starter-more
 */
import {
  arms,
  both,
  eyes,
  feet,
  floppyEars,
  HEAD_Y,
  longEars,
  longNeck,
  outlinePair,
  muzzle,
  part,
  pointedEars,
  roundEars,
  trunk,
  tummy,
  patch,
  cap,
} from './starter-parts.js';

const H = HEAD_Y;

/** @typedef {import('./starter-parts.js').Figure} Figure */

/**
 * A figure: the yarns come from its parts, the first part's yarn is the main yarn.
 * @param {string} title
 * @param {import('./starter-parts.js').FigurePart[]} parts
 * @returns {Figure}
 */
function fig(title, parts) {
  const yarns = [...new Set(parts.map((p) => p.yarn ?? p.paint?.yarn).filter(Boolean))];
  return { title, yarns, parts };
}

/** The same parts `s` times the size; nothing gets thinner than a yarn can make. */
function scaled(parts, s) {
  const at = (p) => p.map((v) => Math.round(v * s * 100) / 100);
  const size = (r) => Math.max(1, Math.round(r * s * 100) / 100);
  return parts.map((p) =>
    p.paint || p.stitch
      ? p
      : {
          ...p,
          at: at(p.at),
          r: size(p.r),
          end: p.end && [...at(p.end.slice(0, 3)), size(p.end[3])],
        },
  );
}

const smallEars = {
  round: (y) => roundEars(y, 1.4),
  tiny: (y) => roundEars(y, 1.1),
  point: pointedEars,
  floppy: floppyEars,
  long: (y) => longEars().map((p) => ({ ...p, yarn: y })),
};
const smallTails = {
  ball: (y) => part('Tail', 'ball', [0, -0.6, -4.2], 1.3, null, y),
  tube: (y) => part('Tail', 'tube', [0, -1, -3.6], 1, [0, 3.5, -6.5, 1], y),
  down: (y) => part('Tail', 'tube', [0, -1, -3.6], 1, [0, -2.6, -6, 1], y),
  cone: (y) => part('Tail', 'cone', [0, 0, -3.6], 1.3, [0, 2.6, -5.6, 1], y),
  long: (y) => part('Tail', 'cone', [0, -1.6, -3.6], 2, [0, -3.2, -8, 1], y),
  bushy: (y) => part('Tail', 'egg', [0, -0.6, -3.6], 1.6, [0, 4, -8, 2], y),
};

/** Small extras: each gives parts to add. */
const belly = (y) => tummy(y);
const spots = (y) => [
  ...[1, -1].flatMap((s) => [
    patch('Body', [s * 0.8, 0.45, 0.4], 16, y),
    patch('Body', [s * 0.55, -0.4, 0.75], 14, y),
  ]),
  patch('Head', [-0.6, 0.6, 0.3], 16, y),
];
const stripes = (y) =>
  [1, -1].flatMap((s) => [
    patch('Body', [s * 0.9, 0.35, 0.1], 11, y),
    patch('Body', [s * 0.92, -0.05, -0.2], 11, y),
    patch('Head', [s * 0.75, 0.55, -0.2], 12, y),
  ]);
const horns = (y) => both('horn', 'cone', [1.3, H + 3, -0.4], 1.2, [1.9, H + 5.6, -1.6, 1], y);
const antlers = (y) => both('antler', 'tube', [1, H + 3.2, -0.4], 1, [1.8, H + 6, -0.8, 1], y);
const tuft = (y) => part('Tuft', 'ball', [0, H + 3.5, 0], 1.3, null, y);
const hump = (y) => part('Hump', 'ball', [0, 2.4, -3.8], 2.4, null, y);
const snout = (y) => part('Snout', 'cone', [0, H - 0.8, 3], 1.8, [0, H - 1, 5.4, 1.1], y);
const longSnout = (y) => part('Snout', 'cone', [0, H - 0.8, 3], 1.5, [0, H - 1.6, 7, 1], y);
const nose = (y) => part('Nose', 'ball', [0, H - 0.8, 4.1], 1, null, y);
const tusks = (y) => both('tusk', 'cone', [1.4, H - 2, 2.8], 1.1, [1.7, H - 3.6, 4.4, 1], y);
const teeth = (y) => both('tooth', 'ball', [0.8, H - 2.2, 3.6], 1, null, y);
const backSpikes = (y) => [
  part('Spike top', 'cone', [0, H + 3, -0.6], 1.2, [0, H + 5.4, -1.2, 1], y),
  part('Spike back', 'cone', [0, 2, -3.4], 1.3, [0, 3.8, -5.6, 1], y),
];
const flippers = (y) => both('flipper', 'egg', [3.8, 0.6, 1], 1.3, [6.2, -1.6, 1.8, 1.1], y);

/**
 * A small animal on the two-ball plan.
 * @param {string} title
 * @param {{c: string, m?: string, mr?: number, n?: string, ears?: string, ec?: string, a?: string|null,
 *   f?: string|null, tail?: string, tc?: string, h?: string, e?: string, x?: any[]}} o
 */
function mini(title, { c, h, m, mr, n, ears, ec, a, f, tail, tc, e, x = [] }) {
  return fig(title, [
    ...trunk(c, h ?? c),
    ...eyes(e),
    ...(m ? [muzzle(m, mr)] : []),
    ...(n ? [nose(n)] : []),
    ...(ears ? smallEars[ears](ec ?? c) : []),
    ...x.flat(),
    ...(a === null ? [] : arms(a ?? c)),
    ...(f === null ? [] : feet(f ?? c)),
    ...(tail ? [smallTails[tail](tc ?? c)] : []),
  ]);
}

/** A small bird. */
function birdie(title, { c, beak = 'orange', w, f = 'orange', tail, x = [] }) {
  return fig(title, [
    ...trunk(c),
    ...eyes(),
    part('Beak', 'cone', [0, H - 0.4, 3.2], 1.2, [0, H - 0.6, 5, 1], beak),
    // Out from the body, so the open edge lies on it (along the body, the edge stood open).
    ...both('wing', 'egg', [3.3, 1.2, -0.2], 1.4, [4.9, -0.6, -1.6, 1.2], w ?? c),
    ...x.flat(),
    part('Tail', 'cone', [0, 0.6, -3.6], 1.5, [0, 2.4, -5.6, 1], tail ?? c),
    ...feet(f),
  ]);
}

/** A long-necked small bird or animal. */
function necky(title, { c, beak, w, f, x = [] }) {
  return fig(title, [
    ...longNeck(c),
    ...both('eye', 'ball', [1.2, 10, 4.1], 1, null, 'black'),
    ...(beak ? [part('Beak', 'cone', [0, 9.2, 4.2], 1.1, [0, 9, 6, 1], beak)] : []),
    ...both('wing', 'egg', [3.6, 1, -0.6], 1.5, [4.6, -0.6, -2.6, 1.3], w ?? c),
    ...x.flat(),
    ...feet(f ?? c),
  ]);
}

/** A small low animal on four legs, seen from the side: lizards and their like. */
function creeper(title, { c, l, x = [] }) {
  return fig(title, [
    part('Body', 'egg', [0, 2.4, -3], 2.4, [0, 2.6, 1.6, 3], c),
    part('Head', 'egg', [0, 3, 3.6], 2.8, [0, 2.8, 6.4, 2], c, 'Body'),
    ...both('eye', 'ball', [1.7, 4, 5.2], 1, null, 'black'),
    ...both('front leg', 'tube', [2.4, 2, 1], 1.1, [5, 0.4, 2.2, 1], l ?? c),
    ...both('back leg', 'tube', [2.2, 2, -2.8], 1.1, [4.8, 0.4, -3.8, 1], l ?? c),
    part('Tail', 'cone', [0, 2.4, -4.6], 2, [0, 1, -12, 1], c),
    ...x.flat(),
  ]);
}

/** A small swimmer, seen from the side. */
function swimmer(title, { c, fin, b, x = [], top = true }) {
  return fig(title, [
    part('Body', 'egg', [0, 4, -5], 2, [0, 4.6, 0, 3.8], c),
    part('Head', 'ball', [0, 5, 2.6], 3.4, null, c, 'Body'),
    ...both('eye', 'ball', [1.8, 5.6, 5], 1, null, 'black'),
    ...(b ? [patch('Head', [0, -0.75, 0.65], 45, b)] : []),
    ...(top ? [part('Back fin', 'cone', [0, 7.6, -1.4], 1.6, [0, 10, -3, 1], fin ?? c)] : []),
    ...both('fin', 'egg', [3, 2.4, 1.4], 1.2, [5, 0.8, 0.8, 1], fin ?? c),
    ...both('tail fin', 'egg', [1, 4, -6.4], 1.2, [3.4, 4, -8, 1], fin ?? c),
    ...x.flat(),
  ]);
}

/** Flat insect wings worked in rows, leaf-shaped, on the back (right side given). */
const insectWings = (name, at, r, to, yarn) =>
  outlinePair(name, 'leaf', at, r, to, yarn, { worked: 'rows' });

/** A small insect: round body, round head, legs or wings (`wr`: wing width, `wingTo`: tip). */
function buggy(
  title,
  { c, h, w, wr = 1.5, wingTo = [8.4, 7.8, -4.4], l, feelers = 'black', x = [] },
) {
  return fig(title, [
    part('Body', 'ball', [0, 3, -1.6], 3.6, null, c),
    part('Head', 'ball', [0, 3.2, 2.2], 3, null, h ?? c, 'Body'),
    ...both('eye', 'ball', [1.2, 3.8, 4.7], 1, null, 'black'),
    ...both('feeler', 'tube', [1, 5.6, 2.8], 1, [1.8, 8, 3.6, 1], feelers),
    ...(w ? insectWings('wing', [2.2, 4.6, -2.6], wr, wingTo, w) : []),
    ...(l
      ? [
          ...both('front leg', 'tube', [2.8, 1.6, 0.6], 1, [6, 0.2, 2.6, 1], l),
          ...both('back leg', 'tube', [3, 1.6, -2.6], 1, [6.4, 0.2, -4.6, 1], l),
        ]
      : []),
    ...x.flat(),
  ]);
}

/** Something small and round with a face. */
const facedBall = (c, r = 4.2) => [
  part('Main', 'ball', [0, 4, 0], r, null, c),
  ...both('eye', 'ball', [1.6, 4.4, r - 0.7], 1, null, 'black'),
];

/** A small person on the two-ball plan. */
function tiny(title, { skin = 'tan', top, hair, x = [], f = 'black', a }) {
  return fig(title, [
    ...trunk(top, skin),
    ...eyes(),
    ...(hair ? [cap(hair)] : []),
    ...x.flat(),
    ...arms(a ?? skin),
    ...feet(f),
  ]);
}

// ---- medium and big plans, drawn at the size of a big figure ----

const earsOf = {
  round: (y, hy, hz) => both('ear', 'ball', [3.8, hy + 4.4, hz - 0.6], 1.9, null, y),
  point: (y, hy, hz) =>
    both('ear', 'cone', [3, hy + 4, hz - 0.6], 1.9, [3.8, hy + 7.4, hz - 1, 1], y),
  floppy: (y, hy, hz) =>
    both('ear', 'egg', [4.6, hy + 1.6, hz - 0.4], 1.8, [6.2, hy - 3, hz, 1.6], y),
  long: (y, hy, hz) =>
    both('ear', 'egg', [2.2, hy + 4.2, hz - 0.6], 1.6, [3, hy + 10, hz - 1, 1.5], y),
  wide: (y, hy, hz) =>
    both('ear', 'egg', [4.4, hy + 0.6, hz - 0.6], 2.6, [10, hy - 0.4, hz - 1, 2.4], y),
};

/**
 * Standing on four legs.
 * @param {string} title
 * @param {number} s size
 */
function fourLegs(
  title,
  s,
  { c, m, ears = 'point', ec, l, tail = 'tube', tc, tuftC, neck = 0, x = () => [] },
) {
  const [hy, hz] = [15.5 + neck, 7.4 + neck * 0.3];
  return fig(
    title,
    scaled(
      [
        part('Body', 'egg', [0, 10, -6], 6, [0, 10.6, 3, 6.6], c),
        ...(neck
          ? [part('Neck', 'tube', [0, 13, 4], 3.2, [0, hy - 2, hz - 1.4, 2.8], c, 'Body')]
          : []),
        part('Head', 'ball', [0, hy, hz], 5, null, c, neck ? 'Neck' : 'Body'),
        ...both('eye', 'ball', [2.6, hy + 1.4, hz + 4], 1, null, 'black'),
        ...(m ? [part('Muzzle', 'ball', [0, hy - 1.6, hz + 4.2], 2.8, null, m)] : []),
        ...(ears ? earsOf[ears](ec ?? c, hy, hz) : []),
        ...both('front leg', 'tube', [4, 6.4, 3.4], 2.8, [4, 1.4, 3.8, 2.6], l ?? c),
        ...both('back leg', 'tube', [4, 6.4, -6], 2.8, [4, 1.4, -6.2, 2.6], l ?? c),
        ...(tail === 'tube'
          ? [
              part('Tail', 'tube', [0, 12, -10.6], 1.3, [0, 6.4, -13.6, 1.2], tc ?? c),
              ...(tuftC
                ? [part('Tail tuft', 'ball', [0, 5.8, -13.8], 1.5, null, tuftC, 'Tail')]
                : []),
            ]
          : tail === 'bushy'
            ? [part('Tail', 'egg', [0, 11, -10.6], 2.2, [0, 13, -17, 3], tc ?? c)]
            : []),
        ...x(hy, hz).flat(),
      ],
      s,
    ),
  );
}

/**
 * Sitting upright.
 * @param {string} title
 * @param {number} s size
 */
function upright(title, s, { c, h, m, ears = 'round', ec, a, f, t, tc, b, x = () => [] }) {
  return fig(
    title,
    scaled(
      [
        part('Body', 'ball', [0, 6.4, 0], 6.4, null, c),
        part('Head', 'ball', [0, 15, 0], 5.2, null, h ?? c, 'Body'),
        ...both('eye', 'ball', [2, 16, 4.4], 1, null, 'black'),
        ...(m ? [part('Muzzle', 'ball', [0, 14, 4.6], 2.4, null, m)] : []),
        ...(b ? [tummy(b)] : []),
        ...(ears ? earsOf[ears](ec ?? c, 15, 0) : []),
        ...both('arm', 'tube', [5.4, 9.6, 1.4], 1.8, [8, 5.6, 3.4, 1.6], a ?? c),
        ...both('leg', 'egg', [3.6, 1.8, 3], 2.2, [4.2, 1.8, 8, 2], f ?? c),
        ...(t ? [part('Tail', 'ball', [0, 3.4, -6.6], 2.2, null, tc ?? c)] : []),
        ...x().flat(),
      ],
      s,
    ),
  );
}

/**
 * A person standing.
 * @param {string} title
 * @param {number} s size
 */
function person(title, s, { skin = 'tan', top, legs, dress, shoes = 'black', hair, x = () => [] }) {
  return fig(
    title,
    scaled(
      [
        dress
          ? part('Dress', 'cone', [0, 7, 0], 6.6, [0, 15, 0, 3.4], dress)
          : part('Body', 'tube', [0, 7, 0], 4.6, [0, 15, 0, 4], top),
        part('Head', 'ball', [0, 19, 0], 4.8, null, skin, dress ? 'Dress' : 'Body'),
        ...both('eye', 'ball', [1.9, 19.6, 4.1], 1, null, 'black'),
        ...(hair ? [cap(hair, 75)] : []),
        ...both('arm', 'tube', [4, 14, 0], 1.5, [6.6, 8.4, 1, 1.4], top ?? dress),
        ...both('leg', 'tube', [2.4, 7, 0], 1.8, [2.4, 2, 0, 1.7], legs ?? skin),
        ...both('shoe', 'ball', [2.4, 1.6, 0.4], 2, null, shoes),
        ...x().flat(),
      ],
      s,
    ),
  );
}
const crown = (y) => [part('Crown', 'tube', [0, 23, 0], 3, [0, 25.4, 0, 3], y)];
const pointyHat = (y, h = 10) => [part('Hat', 'cone', [0, 22, 0], 4.4, [0, 22 + h, -0.8, 1], y)];
const flatHat = (y) => [
  part('Hat brim', 'tube', [0, 23, 0], 5, [0, 23.6, 0, 5], y),
  part('Hat', 'tube', [0, 23.6, 0], 3.4, [0, 27, 0, 3.4], y, 'Hat brim'),
];
const halo = (y) => [part('Halo', 'tube', [0, 25, 0], 2.6, [0, 25.6, 0, 2.6], y)];
/** Flat wings worked in rows, shaped by their outline (as the dragon's). */
const wingsOn = (y, r = 4.6) =>
  outlinePair('wing', 'wing', [2.2, 14, -3.8], r, [10, 20.6, -5.6], y, { worked: 'rows' });
const beard = (y) => [part('Beard', 'cone', [0, 17.6, 3], 3, [0, 10.6, 5, 1], y)];
const capeOn = (y) => [part('Cape', 'cone', [0, 12, -3.4], 2.4, [0, 4, -5, 3.2], y)];
/** A button on the front; `h` lower for figures whose beard would cover it. */
const buttonsOn = (y, h = 12.4) => [part('Button', 'ball', [0, h, 4.2], 1.2, null, y)];
const beltOn = (y) => [part('Belt', 'tube', [0, 9.4, 0], 4.7, [0, 10.6, 0, 4.7], y)];

/** More small figures, in menu order. @type {Record<string, Figure>} */
export const MORE_SMALL = {
  miniAardvark: mini('Mini aardvark', {
    c: 'tan',
    ears: 'long',
    tail: 'long',
    x: [longSnout('babyPink')],
  }),
  miniAlpaca: mini('Mini alpaca', {
    c: 'cream',
    m: 'white',
    ears: 'point',
    tail: 'ball',
    f: 'tan',
    x: [tuft('white')],
  }),
  miniAnteater: mini('Mini anteater', {
    c: 'grey',
    ears: 'tiny',
    tail: 'bushy',
    tc: 'black',
    x: [longSnout('lightGrey')],
  }),
  miniArmadillo: mini('Mini armadillo', {
    c: 'tan',
    m: 'cream',
    ears: 'point',
    tail: 'long',
    x: [stripes('brown')],
  }),
  miniBadger: mini('Mini badger', {
    c: 'grey',
    h: 'white',
    ears: 'tiny',
    ec: 'black',
    a: 'black',
    f: 'black',
    tail: 'ball',
    x: [snout('white')],
  }),
  miniBison: mini('Mini bison', {
    c: 'brown',
    m: 'black',
    ears: 'tiny',
    tail: 'down',
    f: 'black',
    x: [horns('black'), hump('brown')],
  }),
  miniBoar: mini('Mini boar', {
    c: 'brown',
    m: 'tan',
    ears: 'point',
    tail: 'tube',
    x: [tusks('white')],
  }),
  miniBulldog: mini('Mini bulldog', {
    c: 'tan',
    m: 'white',
    mr: 2,
    n: 'black',
    ears: 'tiny',
    ec: 'brown',
    tail: 'ball',
    f: 'white',
  }),
  miniDachshund: mini('Mini dachshund', {
    c: 'caramel',
    ears: 'floppy',
    ec: 'brown',
    f: 'brown',
    tail: 'tube',
    x: [snout('caramel')],
  }),
  miniPoodle: mini('Mini poodle', {
    c: 'white',
    m: 'white',
    n: 'black',
    ears: 'floppy',
    tail: 'ball',
    x: [tuft('white')],
  }),
  miniDalmatian: mini('Mini Dalmatian', {
    c: 'white',
    m: 'white',
    n: 'black',
    ears: 'floppy',
    ec: 'black',
    tail: 'cone',
    x: [spots('black')],
  }),
  miniHusky: mini('Mini husky', {
    c: 'grey',
    m: 'white',
    n: 'black',
    ears: 'point',
    f: 'white',
    tail: 'bushy',
    tc: 'white',
  }),
  miniBeagle: mini('Mini beagle', {
    c: 'white',
    h: 'caramel',
    m: 'white',
    n: 'black',
    ears: 'floppy',
    ec: 'brown',
    tail: 'cone',
    tc: 'white',
  }),
  miniBlackCat: mini('Mini black cat', { c: 'black', e: 'lemon', ears: 'point', tail: 'tube' }),
  miniSiamese: mini('Mini Siamese cat', {
    c: 'cream',
    m: 'brown',
    mr: 1.5,
    e: 'blue',
    ears: 'point',
    ec: 'brown',
    f: 'brown',
    a: 'brown',
    tail: 'tube',
    tc: 'brown',
  }),
  miniCalico: mini('Mini calico cat', {
    c: 'white',
    m: 'cream',
    mr: 1.5,
    ears: 'point',
    ec: 'orange',
    tail: 'tube',
    tc: 'orange',
    x: [spots('orange')],
  }),
  miniCheetah: mini('Mini cheetah', {
    c: 'lemon',
    m: 'white',
    mr: 1.5,
    ears: 'tiny',
    tail: 'tube',
    x: [spots('black')],
  }),
  miniChinchilla: mini('Mini chinchilla', {
    c: 'lightGrey',
    ears: 'round',
    ec: 'babyPink',
    tail: 'bushy',
    x: [nose('babyPink')],
  }),
  miniChipmunk: mini('Mini chipmunk', {
    c: 'caramel',
    m: 'cream',
    mr: 1.5,
    ears: 'tiny',
    tail: 'bushy',
    x: [stripes('black')],
  }),
  miniLynx: mini('Mini lynx', {
    c: 'tan',
    m: 'white',
    mr: 1.5,
    ears: 'point',
    ec: 'brown',
    tail: 'ball',
    tc: 'black',
    x: [spots('brown')],
  }),
  miniFerret: mini('Mini ferret', {
    c: 'cream',
    ears: 'tiny',
    a: 'brown',
    f: 'brown',
    tail: 'long',
    tc: 'brown',
    x: [snout('white')],
  }),
  miniGazelle: mini('Mini gazelle', {
    c: 'caramel',
    m: 'white',
    mr: 1.5,
    ears: 'point',
    f: 'black',
    tail: 'ball',
    tc: 'white',
    x: [horns('black')],
  }),
  miniGorilla: mini('Mini gorilla', {
    c: 'black',
    m: 'grey',
    mr: 2,
    ears: 'tiny',
    e: 'white',
    x: [belly('grey')],
  }),
  miniHare: mini('Mini hare', {
    c: 'tan',
    ears: 'long',
    tail: 'ball',
    tc: 'white',
    x: [nose('babyPink')],
  }),
  miniJaguar: mini('Mini jaguar', {
    c: 'orange',
    m: 'cream',
    mr: 1.5,
    ears: 'tiny',
    tail: 'tube',
    x: [spots('brown')],
  }),
  miniLemur: mini('Mini lemur', {
    c: 'lightGrey',
    h: 'white',
    ears: 'round',
    ec: 'black',
    e: 'orange',
    tail: 'tube',
    tc: 'black',
    x: [nose('black')],
  }),
  miniLlama: necky('Mini llama', {
    c: 'cream',
    f: 'tan',
    x: [both('ear', 'cone', [1.8, 11.4, 1.8], 1.1, [2.4, 13.8, 1.4, 1], 'cream')],
  }),
  miniManatee: mini('Mini manatee', {
    c: 'grey',
    m: 'lightGrey',
    mr: 2.2,
    a: null,
    f: null,
    tail: 'long',
    x: [flippers('grey')],
  }),
  miniMeerkat: mini('Mini meerkat', {
    c: 'tan',
    ears: 'tiny',
    ec: 'black',
    e: 'black',
    tail: 'tube',
    tc: 'black',
    x: [snout('cream'), belly('cream')],
  }),
  miniNarwhal: swimmer('Mini narwhal', {
    c: 'lightGrey',
    top: false,
    x: [part('Tusk', 'cone', [0, 6, 5.4], 1.1, [0, 9, 11, 1], 'cream')],
  }),
  miniOpossum: mini('Mini opossum', {
    c: 'lightGrey',
    h: 'white',
    ears: 'round',
    ec: 'black',
    tail: 'long',
    tc: 'babyPink',
    x: [snout('white')],
  }),
  miniOrangutan: mini('Mini orangutan', {
    c: 'orange',
    m: 'tan',
    mr: 2.2,
    ears: 'tiny',
    x: [tuft('orange')],
  }),
  miniOx: mini('Mini ox', {
    c: 'brown',
    m: 'cream',
    ears: 'floppy',
    f: 'black',
    tail: 'down',
    x: [horns('cream')],
  }),
  miniArcticFox: mini('Mini Arctic fox', {
    c: 'white',
    ears: 'point',
    tail: 'bushy',
    x: [snout('white')],
  }),
  miniPorcupine: mini('Mini porcupine', {
    c: 'brown',
    m: 'tan',
    ears: 'tiny',
    x: [backSpikes('white'), stripes('white')],
  }),
  miniReindeer: mini('Mini reindeer', {
    c: 'brown',
    m: 'tan',
    n: 'red',
    ears: 'point',
    tail: 'ball',
    tc: 'white',
    x: [antlers('cream')],
  }),
  miniSeaLion: mini('Mini sea lion', {
    c: 'caramel',
    m: 'tan',
    n: 'black',
    a: null,
    f: null,
    tail: 'long',
    x: [flippers('brown')],
  }),
  miniSheepdog: mini('Mini sheepdog', {
    c: 'black',
    m: 'white',
    n: 'black',
    ears: 'floppy',
    f: 'white',
    tail: 'bushy',
    x: [belly('white')],
  }),
  miniTapir: mini('Mini tapir', {
    c: 'black',
    ears: 'tiny',
    ec: 'white',
    tail: 'ball',
    x: [belly('white'), snout('grey')],
  }),
  miniWalrus: mini('Mini walrus', {
    c: 'caramel',
    m: 'tan',
    mr: 2.2,
    a: null,
    f: null,
    tail: 'long',
    x: [tusks('white'), flippers('brown')],
  }),
  miniWarthog: mini('Mini warthog', {
    c: 'grey',
    m: 'lightGrey',
    ears: 'point',
    tail: 'tube',
    x: [tusks('cream'), tuft('black')],
  }),
  miniWombat: mini('Mini wombat', { c: 'tan', m: 'brown', mr: 2, ears: 'tiny', tail: 'ball' }),
  miniYak: mini('Mini yak', {
    c: 'brown',
    m: 'tan',
    ears: 'tiny',
    tail: 'down',
    x: [horns('white'), tuft('black')],
  }),
  miniCapybara: mini('Mini capybara', { c: 'caramel', m: 'brown', mr: 2.2, ears: 'tiny' }),
  miniHyena: mini('Mini hyena', {
    c: 'tan',
    m: 'black',
    mr: 1.6,
    ears: 'round',
    tail: 'bushy',
    tc: 'black',
    x: [spots('brown')],
  }),
  miniPlatypus: mini('Mini platypus', {
    c: 'brown',
    ears: null,
    f: 'black',
    tail: 'long',
    x: [part('Bill', 'egg', [0, H - 0.6, 3.1], 1.5, [0, H - 0.8, 5.4, 1.3], 'black')],
  }),
  miniBlackbird: birdie('Mini blackbird', { c: 'black', beak: 'orange', f: 'orange' }),
  miniBluebird: birdie('Mini bluebird', {
    c: 'blue',
    beak: 'black',
    f: 'black',
    x: [belly('coral', 2.4)],
  }),
  miniCanary: birdie('Mini canary', { c: 'lemon', beak: 'coral', f: 'coral' }),
  miniCockatoo: birdie('Mini cockatoo', {
    c: 'white',
    beak: 'black',
    f: 'grey',
    x: [part('Crest', 'cone', [0, H + 3, 0], 1.6, [0, H + 6.6, -1.6, 1], 'lemon')],
  }),
  miniCrow: birdie('Mini crow', { c: 'black', beak: 'grey', w: 'grey', f: 'grey', tail: 'grey' }),
  miniEagle: fig('Mini eagle', [
    ...trunk('brown', 'white'),
    ...eyes(),
    part('Beak', 'cone', [0, H - 0.4, 3.2], 1.2, [0, H - 1.2, 5, 1], 'lemon'),
    ...both('wing', 'cone', [3.4, 1.4, 0], 2.4, [9, 3, -0.6, 1], 'brown'),
    ...feet('lemon'),
  ]),
  miniFalcon: birdie('Mini falcon', { c: 'grey', beak: 'lemon', f: 'lemon', x: [belly('cream')] }),
  miniHen: birdie('Mini hen', {
    c: 'caramel',
    beak: 'lemon',
    f: 'lemon',
    x: [part('Comb', 'ball', [0, H + 3.5, 0], 1.2, null, 'red')],
  }),
  miniKiwi: fig('Mini kiwi bird', [
    part('Body', 'ball', [0, 3, 0], 4.4, null, 'brown'),
    ...both('eye', 'ball', [1.7, 4.4, 3.4], 1, null, 'black'),
    part('Beak', 'cone', [0, 3.6, 4], 1.3, [0, 1.6, 9.4, 1], 'tan'),
    ...both('foot', 'ball', [1.8, -0.8, 1], 1.6, null, 'tan'),
  ]),
  miniMagpie: birdie('Mini magpie', {
    c: 'black',
    beak: 'black',
    w: 'blue',
    f: 'black',
    x: [belly('white')],
  }),
  miniOstrich: necky('Mini ostrich', { c: 'black', beak: 'tan', w: 'white', f: 'babyPink' }),
  miniPeacock: necky('Mini peacock', {
    c: 'blue',
    beak: 'lemon',
    w: 'green',
    f: 'tan',
    x: [part('Tail', 'cone', [0, 0.6, -4], 2, [0, 3.6, -7.6, 2.8], 'green')],
  }),
  miniPelican: fig('Mini pelican', [
    ...trunk('white'),
    ...eyes(),
    part('Beak', 'egg', [0, H - 0.8, 3.1], 1.6, [0, H - 1.8, 7.4, 1.3], 'orange'),
    ...both('wing', 'egg', [3.6, 1.2, 0], 1.4, [4.4, -0.8, -0.2, 1.2], 'white'),
    ...feet('orange'),
  ]),
  miniPigeon: birdie('Mini pigeon', {
    c: 'lightGrey',
    h: 'grey',
    beak: 'black',
    w: 'grey',
    f: 'coral',
  }),
  miniPuffin: birdie('Mini puffin', {
    c: 'black',
    beak: 'orange',
    f: 'orange',
    x: [belly('white', 3)],
  }),
  miniSeagull: birdie('Mini seagull', {
    c: 'white',
    beak: 'lemon',
    w: 'lightGrey',
    f: 'lemon',
    tail: 'lightGrey',
  }),
  miniSparrow: birdie('Mini sparrow', {
    c: 'brown',
    beak: 'black',
    w: 'tan',
    f: 'tan',
    x: [belly('cream', 2.4)],
  }),
  miniStork: necky('Mini stork', { c: 'white', beak: 'red', w: 'black', f: 'red' }),
  miniTurkey: birdie('Mini turkey', {
    c: 'brown',
    beak: 'lemon',
    f: 'orange',
    tail: 'orange',
    x: [
      part('Wattle', 'ball', [0, H - 2, 3], 1.1, null, 'red'),
      part('Fan', 'egg', [0, 2, -4], 2, [0, 4.6, -7.6, 2.6], 'mustard'),
    ],
  }),
  miniWoodpecker: birdie('Mini woodpecker', {
    c: 'black',
    beak: 'grey',
    f: 'grey',
    x: [part('Cap', 'ball', [0, H + 3.4, -0.4], 1.6, null, 'red'), belly('white', 2.4)],
  }),
  miniChameleon: creeper('Mini chameleon', {
    c: 'green',
    l: 'lemon',
    x: [part('Crest', 'cone', [0, 5.4, 3], 1.6, [0, 8, 1.6, 1], 'lemon')],
  }),
  miniGecko: creeper('Mini gecko', { c: 'lemon', l: 'orange' }),
  miniIguana: creeper('Mini iguana', {
    c: 'sage',
    l: 'forest',
    x: [part('Spike', 'cone', [0, 4.8, -1], 1.4, [0, 7, -1.8, 1], 'forest')],
  }),
  miniSalamander: creeper('Mini salamander', {
    c: 'black',
    l: 'lemon',
    x: [both('spot', 'ball', [1.8, 3.8, -1], 1, null, 'lemon')],
  }),
  miniTadpole: fig('Mini tadpole', [
    part('Body', 'ball', [0, 3, 0], 3.6, null, 'forest'),
    ...both('eye', 'ball', [1.4, 4, 3], 1, null, 'black'),
    part('Tail', 'cone', [0, 3, -2.4], 2, [0, 3.4, -10, 1], 'forest'),
  ]),
  miniTreeFrog: fig('Mini tree frog', [
    ...trunk('mint'),
    ...both('eye bump', 'ball', [1.9, H + 2.9, 0.6], 1.5, null, 'red'),
    ...both('eye', 'ball', [2.1, H + 3.2, 1.9], 1, null, 'black'),
    ...arms('orange'),
    ...both('foot', 'egg', [2, -3.5, 0.8], 1.4, [2.8, -3.8, 3.4, 1.3], 'orange'),
  ]),
  miniToad: fig('Mini toad', [
    ...trunk('brown'),
    ...both('eye bump', 'ball', [1.9, H + 2.9, 0.6], 1.5, null, 'tan'),
    ...both('eye', 'ball', [2.1, H + 3.2, 1.9], 1, null, 'black'),
    ...spots('tan'),
    ...both('foot', 'egg', [2, -3.5, 0.8], 1.4, [2.8, -3.8, 3.4, 1.3], 'brown'),
  ]),
  miniTortoise: fig('Mini tortoise', [
    part('Shell', 'ball', [0, 3.6, 0], 4.6, null, 'brown'),
    part('Head', 'ball', [0, 4, 5.4], 2.2, null, 'sage'),
    ...both('eye', 'ball', [1, 4.6, 7], 1, null, 'black'),
    ...both('front leg', 'ball', [3.4, 0.4, 2.6], 1.5, null, 'sage'),
    ...both('back leg', 'ball', [3.4, 0.4, -2.6], 1.5, null, 'sage'),
    part('Tail', 'cone', [0, 2, -4.2], 1.2, [0, 1.6, -6, 1], 'sage'),
  ]),
  miniClownfish: swimmer('Mini clownfish', {
    c: 'orange',
    fin: 'black',
    x: [part('Band', 'tube', [0, 4.8, -0.8], 3.7, [0, 4.8, 0.4, 3.7], 'white')],
  }),
  miniGoldfish: swimmer('Mini goldfish', { c: 'mustard', fin: 'orange' }),
  miniPufferfish: fig('Mini pufferfish', [
    ...facedBall('lemon', 4.4),
    part('Spike top', 'cone', [0, 7.6, 0], 1.2, [0, 10, 0, 1], 'brown'),
    ...both('spike', 'cone', [3.4, 5, 0], 1.2, [6.6, 6.2, 0, 1], 'brown'),
    ...both('fin', 'egg', [3, 3, -2], 1.2, [5.4, 2, -3.4, 1.2], 'orange'),
  ]),
  miniSeahorse: fig('Mini seahorse', [
    part('Body', 'egg', [0, 0, 0], 2.8, [0, 5, 0.6, 3], 'coral'),
    part('Head', 'ball', [0, 8.6, 1], 2.8, null, 'coral', 'Body'),
    ...both('eye', 'ball', [1.2, 9.4, 3], 1, null, 'black'),
    part('Snout', 'tube', [0, 8.2, 3.2], 1.1, [0, 8, 5.8, 1], 'coral'),
    part('Tail', 'cone', [0, -2, -0.6], 2, [0, -7, 2, 1], 'coral'),
    part('Fin', 'cone', [0, 3, -2.4], 1.6, [0, 3.6, -5, 1], 'lemon'),
  ]),
  miniStingray: fig('Mini stingray', [
    part('Body', 'ball', [0, 2.8, 0], 3.6, null, 'grey'),
    ...both('eye', 'ball', [1.4, 4.4, 2.4], 1, null, 'black'),
    ...both('wing', 'cone', [2.6, 2.8, 0], 2.6, [9, 2.4, -1, 1], 'grey'),
    part('Tail', 'cone', [0, 2.6, -3], 1.3, [0, 2, -11, 1], 'black'),
  ]),
  miniLobster: buggy('Mini lobster', {
    c: 'red',
    feelers: 'red',
    l: 'red',
    x: [
      both('claw', 'egg', [2.4, 2.4, 4], 1.4, [5.4, 2.8, 7.6, 1.8], 'red'),
      part('Tail', 'cone', [0, 3, -4.6], 2.6, [0, 2, -9.4, 1.4], 'red'),
    ],
  }),
  miniShrimp: buggy('Mini shrimp', {
    c: 'coral',
    feelers: 'coral',
    l: 'coral',
    x: [part('Tail', 'cone', [0, 2.4, -4.6], 2.4, [0, 0.6, -9, 1], 'coral')],
  }),
  miniSquid: fig('Mini squid', [
    part('Head', 'egg', [0, 3, 0], 3.6, [0, 8.4, 0, 2.6], 'babyPink'),
    ...both('eye', 'ball', [1.5, 3.6, 2.9], 1, null, 'black'),
    ...both('fin', 'cone', [1.8, 9, 0], 1.6, [5.4, 11, 0, 1], 'rose'),
    ...both('front arm', 'tube', [1.4, 0.4, 1.4], 1, [1.8, -5, 2, 1], 'rose'),
    ...both('back arm', 'tube', [1.6, 0.4, -1.4], 1, [2.2, -4.4, -2, 1], 'rose'),
  ]),
  miniClam: fig('Mini clam', [
    part('Shell', 'egg', [0, 0, -3], 2, [0, 0.4, 2.4, 4.4], 'lilac'),
    part('Lid', 'ball', [0, 3.2, -0.4], 3.4, null, 'purple'),
    ...both('eye', 'ball', [1.6, 3.4, 2.6], 1, null, 'black'),
  ]),
  miniAnglerfish: swimmer('Mini anglerfish', {
    c: 'navy',
    top: false,
    fin: 'purple',
    x: [
      part('Rod', 'tube', [0, 8, 2.2], 1, [0, 10.6, 5.4, 1], 'lightGrey'),
      part('Light', 'ball', [0, 11.4, 6.2], 1.5, null, 'lemon', 'Rod'),
    ],
  }),
  miniOrca: swimmer('Mini orca', {
    c: 'black',
    b: 'white',
    fin: 'black',
    x: [both('patch', 'ball', [2, 6.4, 3.6], 1.1, null, 'white')],
  }),
  miniBeluga: swimmer('Mini beluga', { c: 'white', fin: 'lightGrey', top: false }),
  miniSeaUrchin: fig('Mini sea urchin', [
    ...facedBall('purple'),
    part('Spike top', 'cone', [0, 7.4, 0], 1.2, [0, 10, 0, 1], 'lilac'),
    ...both('spike', 'cone', [3.2, 5.4, 0], 1.2, [6.6, 7, 0, 1], 'lilac'),
    ...both('low spike', 'cone', [3.2, 2.4, 0], 1.2, [6.6, 0.8, 0, 1], 'lilac'),
    part('Back spike', 'cone', [0, 4, -3.4], 1.2, [0, 4, -6.8, 1], 'lilac'),
  ]),
  miniAnt: buggy('Mini ant', { c: 'brown', l: 'black' }),
  miniBeetle: buggy('Mini beetle', { c: 'green', h: 'black', l: 'black' }),
  miniDragonfly: buggy('Mini dragonfly', {
    c: 'blue',
    // Two narrow pairs, spread flat to the sides.
    x: [
      part('Tail', 'cone', [0, 2.8, -4.4], 1.8, [0, 2.4, -12, 1], 'blue', 'Body'),
      insectWings('front wing', [2, 5, -1], 1.2, [10.4, 5.8, -1], 'sky'),
      insectWings('back wing', [2, 4.8, -2.8], 1.2, [9.6, 5.4, -4.6], 'sky'),
    ],
  }),
  miniFirefly: buggy('Mini firefly', { c: 'lemon', h: 'black', w: 'lightGrey', l: 'black' }),
  miniGrasshopper: buggy('Mini grasshopper', {
    c: 'green',
    feelers: 'forest',
    l: 'forest',
    x: [both('jump leg', 'tube', [3, 3, -3], 1.2, [5, 8, -5, 1], 'forest')],
  }),
  miniMoth: buggy('Mini moth', {
    c: 'tan',
    w: 'cream',
    wr: 3,
    wingTo: [10, 7.6, -3.6],
    feelers: 'brown',
  }),
  miniScorpion: buggy('Mini scorpion', {
    c: 'brown',
    l: 'black',
    x: [
      both('claw', 'egg', [2.4, 2.4, 4], 1.4, [5.4, 2.8, 7.6, 1.8], 'black'),
      part('Sting', 'cone', [0, 4, -4.6], 2, [0, 10, -6, 1], 'black'),
    ],
  }),
  miniStagBeetle: buggy('Mini stag beetle', {
    c: 'black',
    h: 'brown',
    l: 'brown',
    x: [both('antler', 'cone', [1.4, 3, 3.8], 1.8, [2.6, 3.8, 8.6, 1], 'brown')],
  }),
  miniWasp: buggy('Mini wasp', {
    c: 'lemon',
    h: 'black',
    w: 'white',
    l: 'black',
    x: [part('Band', 'tube', [0, 3, -2.4], 3.5, [0, 3, -1, 3.5], 'black')],
  }),
  miniWorm: fig('Mini worm', [
    part('Head', 'ball', [0, 3.2, 8], 2.8, null, 'rose'),
    part('Middle', 'ball', [0, 2.8, 3.8], 2.6, null, 'rose', 'Head'),
    part('Back', 'ball', [0, 2.6, -0.2], 2.4, null, 'rose', 'Middle'),
    part('Tail', 'cone', [0, 2.6, -1.8], 2, [0, 1.8, -6.4, 1], 'rose', 'Back'),
    ...both('eye', 'ball', [1.2, 4, 10.2], 1, null, 'black'),
  ]),
  miniSlug: fig('Mini slug', [
    part('Body', 'egg', [0, 2, -6], 1.6, [0, 2.8, 2, 3], 'sage'),
    part('Head', 'ball', [0, 4.4, 3.4], 2.8, null, 'sage', 'Body'),
    ...both('stalk', 'tube', [1, 6.6, 3.6], 1, [1.4, 9, 3.8, 1], 'sage'),
    ...both('eye', 'ball', [1.4, 9.4, 3.9], 1, null, 'black', 'stalk'),
  ]),
  miniGhost: fig('Mini ghost', [
    part('Body', 'egg', [0, 7, 0], 3.6, [0, 0, 0, 4.4], 'white'),
    ...both('eye', 'ball', [1.4, 7, 2.9], 1, null, 'black'),
    part('Mouth', 'ball', [0, 5, 3.3], 1, null, 'black'),
    ...both('arm', 'ball', [3.8, 3.4, 1], 1.4, null, 'white'),
  ]),
  miniPumpkin: fig('Mini pumpkin', [
    ...facedBall('orange', 4.6),
    part('Stem', 'tube', [0, 8, 0], 1.2, [0, 10, 0, 1], 'forest'),
    ...both('leaf', 'egg', [1.2, 8, 0.4], 1.2, [3.6, 9.2, 0.6, 1.1], 'green'),
  ]),
  miniMushroom: fig('Mini mushroom', [
    part('Stem', 'tube', [0, 0, 0], 2.6, [0, 4, 0, 2.2], 'cream'),
    part('Cap', 'ball', [0, 6, 0], 4.2, null, 'red', 'Stem'),
    ...both('dot', 'ball', [2.4, 7.4, 2.2], 1, null, 'white'),
    part('Dot top', 'ball', [0, 10, 0], 1.5, null, 'white'),
    ...both('eye', 'ball', [1, 2.6, 2], 1, null, 'black'),
  ]),
  miniApple: fig('Mini apple', [
    ...facedBall('red'),
    part('Stem', 'tube', [0, 8, 0], 1, [0, 10, 0, 1], 'brown'),
    part('Leaf', 'egg', [1, 8, 0], 1.2, [3.6, 9.4, 0, 1.1], 'green'),
  ]),
  miniPear: fig('Mini pear', [
    part('Main', 'egg', [0, 3, 0], 4, [0, 8, 0, 2.6], 'lemon'),
    ...both('eye', 'ball', [1.4, 4.4, 3.1], 1, null, 'black'),
    part('Stem', 'tube', [0, 10.4, 0], 1, [0, 12, 0, 1], 'brown'),
  ]),
  miniStrawberry: fig('Mini strawberry', [
    part('Main', 'egg', [0, 1, 0], 2.8, [0, 6, 0, 4], 'red'),
    ...both('eye', 'ball', [1.5, 5, 3.2], 1, null, 'black'),
    ...both('seed', 'ball', [2, 2.6, 2.2], 1, null, 'lemon'),
    part('Leaves', 'tube', [0, 9.4, 0], 2, [0, 10.6, 0, 1.4], 'green'),
  ]),
  miniCherry: fig('Mini cherry', [
    ...facedBall('red', 3.8),
    part('Stem', 'tube', [0, 7.4, 0], 1, [0.6, 11, 0, 1], 'green'),
    part('Leaf', 'egg', [0.8, 7.6, 0], 1.1, [3, 9, 0, 1], 'green'),
  ]),
  miniCarrot: fig('Mini carrot', [
    part('Main', 'cone', [0, 8, 0], 3.6, [0, -2, 0, 1], 'orange'),
    ...both('eye', 'ball', [1.3, 7, 2.7], 1, null, 'black'),
    part('Top', 'tube', [0, 10.8, 0], 1.6, [0, 14, 0, 1.4], 'green'),
  ]),
  miniPineapple: fig('Mini pineapple', [
    part('Main', 'egg', [0, 2, 0], 4, [0, 6, 0, 3.6], 'mustard'),
    ...both('eye', 'ball', [1.5, 5, 3], 1, null, 'black'),
    part('Crown', 'cone', [0, 9, 0], 2.6, [0, 13.4, 0, 1], 'green'),
    ...both('leaf', 'cone', [1.4, 9, 0], 1.4, [4, 12, 0, 1], 'green'),
  ]),
  miniCupcake: fig('Mini cupcake', [
    part('Case', 'cone', [0, -1, 0], 3, [0, 3, 0, 4.2], 'sky'),
    part('Icing', 'ball', [0, 5, 0], 4.2, null, 'babyPink', 'Case'),
    part('Cherry', 'ball', [0, 9.4, 0], 1.4, null, 'red'),
    ...both('eye', 'ball', [1.6, 1.6, 3.2], 1, null, 'black'),
  ]),
  miniIceCream: fig('Mini ice cream', [
    part('Cone', 'cone', [0, 5, 0], 3.4, [0, -4, 0, 1], 'tan'),
    part('Scoop', 'ball', [0, 7.4, 0], 3.6, null, 'babyPink', 'Cone'),
    ...both('eye', 'ball', [1.4, 7.8, 2.9], 1, null, 'black'),
    part('Cherry', 'ball', [0, 11.4, 0], 1.3, null, 'red'),
  ]),
  miniEgg: fig('Mini egg', [
    part('Main', 'egg', [0, 2, 0], 4, [0, 6, 0, 3], 'cream'),
    ...both('eye', 'ball', [1.4, 5, 2.9], 1, null, 'black'),
    ...both('foot', 'ball', [2, -1.4, 1.6], 1.5, null, 'orange'),
  ]),
  miniAcorn: fig('Mini acorn', [
    part('Main', 'egg', [0, 1, 0], 2.8, [0, 4.4, 0, 3.6], 'caramel'),
    part('Cap', 'ball', [0, 6.2, 0], 3.8, null, 'brown', 'Main'),
    part('Stem', 'tube', [0, 9.6, 0], 1, [0, 11.4, 0, 1], 'brown'),
    ...both('eye', 'ball', [1.4, 3, 2.7], 1, null, 'black'),
  ]),
  miniCactus: fig('Mini cactus', [
    part('Pot', 'cone', [0, -2, 0], 3, [0, 2, 0, 4], 'coral'),
    part('Main', 'tube', [0, 2, 0], 2.8, [0, 10, 0, 2.6], 'green', 'Pot'),
    ...both('eye', 'ball', [1.1, 8, 2.2], 1, null, 'black'),
    ...both('arm', 'tube', [2.2, 6, 0], 1.2, [5.4, 9, 0, 1.2], 'green'),
    part('Flower', 'ball', [0, 12.6, 0], 1.3, null, 'rose'),
  ]),
  miniTulip: fig('Mini tulip', [
    part('Stem', 'tube', [0, -3, 0], 1.3, [0, 4, 0, 1.3], 'green'),
    part('Flower', 'egg', [0, 5, 0], 3.4, [0, 8, 0, 2.6], 'rose', 'Stem'),
    ...both('eye', 'ball', [1.2, 6.2, 2.5], 1, null, 'black'),
    ...both('leaf', 'cone', [0.9, -1, 0], 1.5, [3.8, 4, 0, 1], 'green'),
  ]),
  miniSunflower: fig('Mini sunflower', [
    part('Stem', 'tube', [0, -4, 0], 1.3, [0, 2, 0, 1.3], 'green'),
    part('Middle', 'ball', [0, 4, 0], 3, null, 'brown', 'Stem'),
    ...both('eye', 'ball', [1.1, 4.4, 2.3], 1, null, 'black'),
    part('Top petal', 'cone', [0, 6, 0], 1.5, [0, 9, 0, 1], 'lemon'),
    ...both('upper petal', 'cone', [2.2, 5, 0], 1.5, [5.6, 6.6, 0, 1], 'lemon'),
    ...both('lower petal', 'cone', [2.2, 3, 0], 1.5, [5.6, 1.4, 0, 1], 'lemon'),
  ]),
  miniTree: fig('Mini tree', [
    part('Trunk', 'tube', [0, -3, 0], 2, [0, 3, 0, 1.8], 'brown'),
    part('Crown', 'ball', [0, 6.6, 0], 4.6, null, 'green', 'Trunk'),
    ...both('eye', 'ball', [1.7, 7, 3.9], 1, null, 'black'),
    part('Apple', 'ball', [0, 11, 0.6], 1.2, null, 'red'),
  ]),
  miniFir: fig('Mini fir tree', [
    part('Trunk', 'tube', [0, -3, 0], 1.8, [0, 0, 0, 1.8], 'brown'),
    part('Tree', 'cone', [0, 0, 0], 4.6, [0, 11, 0, 1], 'forest', 'Trunk'),
    ...both('eye', 'ball', [1.2, 3.4, 2.9], 1, null, 'black'),
    ...both('bauble', 'ball', [1.6, 1, 3.4], 1, null, 'red'),
    part('Star', 'ball', [0, 11.6, 0], 1.3, null, 'lemon'),
  ]),
  miniSanta: tiny('Mini Santa', {
    top: 'red',
    skin: 'tan',
    a: 'red',
    x: [
      part('Hat', 'cone', [0, H + 2.6, 0], 2.8, [0, H + 6.6, -1.4, 1], 'red'),
      part('Pompom', 'ball', [0, H + 7, -1.8], 1.2, null, 'white'),
      part('Beard', 'ball', [0, H - 2, 2.6], 2, null, 'white'),
    ],
  }),
  miniElf: tiny('Mini elf', {
    top: 'green',
    a: 'green',
    f: 'red',
    x: [
      part('Hat', 'cone', [0, H + 2.6, 0], 2.8, [0, H + 7, -1.4, 1], 'red'),
      ...both('ear', 'cone', [3.2, H, 0], 1.1, [5.2, H + 1, 0, 1], 'tan'),
    ],
  }),
  miniGnome: tiny('Mini gnome', {
    top: 'blue',
    a: 'blue',
    f: 'brown',
    x: [
      part('Hat', 'cone', [0, H + 2.6, 0], 3, [0, H + 8, -1, 1], 'red'),
      part('Beard', 'cone', [0, H - 1.2, 2.8], 2.2, [0, H - 5.6, 4.4, 1], 'white'),
    ],
  }),
  miniAngel: tiny('Mini angel', {
    top: 'white',
    hair: 'lemon',
    f: 'white',
    x: [
      outlinePair('wing', 'wing', [2.4, 2, -2.8], 2.6, [7.4, 5.6, -3.8], 'sky', { worked: 'rows' }),
    ],
  }),
  miniDevil: tiny('Mini devil', {
    skin: 'red',
    top: 'red',
    x: [horns('black'), part('Tail', 'tube', [0, -1, -3.6], 1, [0, 3, -6.6, 1], 'black')],
  }),
  miniAlien: tiny('Mini alien', {
    skin: 'mint',
    top: 'purple',
    f: 'purple',
    x: [both('feeler', 'tube', [1, H + 3, 0], 1, [1.8, H + 6, 0, 1], 'mint')],
  }),
  miniMonster: mini('Mini monster', {
    c: 'purple',
    e: 'lemon',
    f: 'lemon',
    a: 'lilac',
    x: [horns('lemon'), teeth('white')],
  }),
  miniRobot: tiny('Mini robot', {
    skin: 'lightGrey',
    top: 'blue',
    a: 'lightGrey',
    f: 'grey',
    x: [part('Antenna', 'tube', [0, H + 3, 0], 1, [0, H + 5.6, 0, 1], 'red')],
  }),
  miniRocket: fig('Mini rocket', [
    part('Main', 'egg', [0, -2, 0], 3.4, [0, 6, 0, 3], 'white'),
    part('Nose', 'cone', [0, 7.4, 0], 2.6, [0, 11.6, 0, 1], 'red', 'Main'),
    part('Window', 'ball', [0, 4, 2.6], 1.5, null, 'sky'),
    ...both('fin', 'cone', [2.8, -2, 0], 1.6, [6, -5, 0, 1], 'red'),
  ]),
};

/** Medium figures, in menu order. @type {Record<string, Figure>} */
export const MEDIUM_FIGURES = {
  medCow: fourLegs('Cow', 0.7, {
    c: 'white',
    m: 'babyPink',
    ears: 'floppy',
    ec: 'black',
    l: 'black',
    tuftC: 'black',
    x: (y, z) => [
      both('patch', 'ball', [6, 11, 0], 2.4, null, 'black'),
      both('horn', 'cone', [2.4, y + 4, z - 0.6], 1.3, [3.4, y + 7, z - 1, 1], 'cream'),
    ],
  }),
  medFoal: fourLegs('Foal', 0.7, {
    c: 'caramel',
    m: 'cream',
    neck: 4,
    l: 'brown',
    tuftC: 'brown',
    x: (y, z) => [
      [part('Mane', 'tube', [0, y + 4, z - 2.4], 1.4, [0, y - 4, z - 6, 1.4], 'brown')],
    ],
  }),
  medSheep: fourLegs('Sheep', 0.7, {
    c: 'white',
    ears: 'floppy',
    ec: 'black',
    l: 'black',
    tail: 'none',
    m: 'black',
    x: (y, z) => [[part('Wool', 'ball', [0, y + 4.6, z - 1], 2.4, null, 'white')]],
  }),
  medPig: fourLegs('Pig', 0.7, {
    c: 'babyPink',
    m: 'rose',
    ears: 'point',
    l: 'rose',
    tail: 'tube',
  }),
  medGoat: fourLegs('Goat', 0.7, {
    c: 'lightGrey',
    m: 'white',
    ears: 'floppy',
    l: 'grey',
    x: (y, z) => [
      both('horn', 'cone', [1.8, y + 4.2, z - 1], 1.3, [2.8, y + 8, z - 2.6, 1], 'tan'),
    ],
  }),
  medDog: fourLegs('Dog', 0.7, { c: 'tan', m: 'cream', ears: 'floppy', ec: 'brown', tail: 'tube' }),
  medCat: fourLegs('Cat', 0.7, { c: 'grey', m: 'white', ears: 'point', l: 'white', tail: 'tube' }),
  medFox: fourLegs('Fox', 0.7, {
    c: 'orange',
    m: 'white',
    ears: 'point',
    l: 'black',
    tail: 'bushy',
  }),
  medWolf: fourLegs('Wolf', 0.7, {
    c: 'grey',
    m: 'lightGrey',
    ears: 'point',
    tail: 'bushy',
    tc: 'grey',
  }),
  medDeer: fourLegs('Deer', 0.7, {
    c: 'caramel',
    m: 'cream',
    neck: 3,
    ears: 'point',
    l: 'brown',
    tail: 'none',
    x: (y, z) => [
      both('antler', 'tube', [1.8, y + 4.2, z - 1], 1.2, [4, y + 9, z - 2, 1], 'cream'),
    ],
  }),
  medBear: fourLegs('Bear', 0.7, { c: 'brown', m: 'tan', ears: 'round', tail: 'none' }),
  medTiger: fourLegs('Tiger', 0.7, {
    c: 'orange',
    m: 'white',
    ears: 'round',
    tc: 'black',
    x: () => [both('stripe', 'tube', [6, 13, 0], 1.2, [6.4, 8, 0, 1.2], 'black')],
  }),
  medZebra: fourLegs('Zebra', 0.7, {
    c: 'white',
    m: 'black',
    neck: 3,
    ears: 'point',
    l: 'black',
    tuftC: 'black',
    x: () => [both('stripe', 'tube', [6, 13, 0], 1.2, [6.4, 8, 0, 1.2], 'black')],
  }),
  medHippo: fourLegs('Hippo', 0.7, {
    c: 'lilac',
    m: 'babyPink',
    ears: 'round',
    tail: 'none',
    l: 'purple',
  }),
  medRhino: fourLegs('Rhino', 0.7, {
    c: 'lightGrey',
    m: 'grey',
    ears: 'point',
    tuftC: 'black',
    x: (y, z) => [
      [part('Horn', 'cone', [0, y + 0.6, z + 5.6], 1.8, [0, y + 5, z + 7, 1], 'white')],
    ],
  }),
  medLlama: fourLegs('Llama', 0.7, {
    c: 'cream',
    m: 'white',
    neck: 7,
    ears: 'long',
    l: 'tan',
    tail: 'none',
  }),
  medReindeer: fourLegs('Reindeer', 0.7, {
    c: 'brown',
    m: 'tan',
    ears: 'point',
    tail: 'none',
    x: (y, z) => [
      [part('Nose', 'ball', [0, y - 1, z + 7], 1.4, null, 'red')],
      both('antler', 'tube', [1.8, y + 4.2, z - 1], 1.2, [4, y + 9, z - 2, 1], 'cream'),
    ],
  }),
  medPanther: fourLegs('Panther', 0.7, {
    c: 'black',
    ears: 'round',
    x: () => [both('spot', 'ball', [6, 12, 0], 1.4, null, 'grey')],
  }),
  medDonkey: fourLegs('Donkey', 0.7, {
    c: 'grey',
    m: 'cream',
    ears: 'long',
    l: 'black',
    tuftC: 'black',
  }),
  medBison: fourLegs('Bison', 0.7, {
    c: 'brown',
    m: 'black',
    ears: 'round',
    l: 'black',
    tuftC: 'black',
    x: (y, z) => [
      [part('Hump', 'ball', [0, 16, -1], 5, null, 'caramel')],
      both('horn', 'cone', [3.4, y + 3.4, z - 0.6], 1.3, [5, y + 6.4, z - 1, 1], 'white'),
    ],
  }),
  medRabbit: upright('Rabbit', 0.7, {
    c: 'cream',
    m: 'white',
    ears: 'long',
    ec: 'babyPink',
    t: true,
    tc: 'white',
  }),
  medMonkey: upright('Monkey', 0.7, {
    c: 'brown',
    m: 'tan',
    ears: 'round',
    ec: 'tan',
    b: 'tan',
    f: 'tan',
  }),
  medKoala: upright('Koala', 0.7, {
    c: 'lightGrey',
    m: 'black',
    ears: 'wide',
    ec: 'white',
    b: 'white',
  }),
  medPanda: upright('Panda', 0.7, {
    c: 'white',
    ears: 'round',
    ec: 'black',
    a: 'black',
    f: 'black',
    x: () => [both('eye patch', 'ball', [2.7, 15.6, 4], 1.6, null, 'black')],
  }),
  medOwl: upright('Owl', 0.7, {
    c: 'brown',
    h: 'caramel',
    ears: 'point',
    b: 'cream',
    f: 'mustard',
    a: 'caramel',
    x: () => [[part('Beak', 'cone', [0, 14.6, 4.6], 1.4, [0, 14, 7, 1], 'mustard')]],
  }),
  medPenguin: upright('Penguin', 0.7, {
    c: 'black',
    ears: null,
    b: 'white',
    f: 'orange',
    x: () => [[part('Beak', 'cone', [0, 14.6, 4.6], 1.4, [0, 14, 7, 1], 'orange')]],
  }),
  medChicken: upright('Chicken', 0.7, {
    c: 'white',
    ears: null,
    f: 'orange',
    x: () => [
      [
        part('Beak', 'cone', [0, 14.6, 4.6], 1.4, [0, 14, 7, 1], 'orange'),
        part('Comb', 'egg', [0, 20, 1], 1.5, [0, 20, -1.6, 1.5], 'red'),
        part('Wattle', 'ball', [0, 12, 4.4], 1.5, null, 'red'),
      ],
    ],
  }),
  medDuck: upright('Duck', 0.7, {
    c: 'lemon',
    ears: null,
    f: 'orange',
    x: () => [[part('Bill', 'egg', [0, 14.4, 4.4], 2, [0, 14, 7.6, 1.8], 'orange')]],
  }),
  medFrog: upright('Frog', 0.7, {
    c: 'green',
    ears: null,
    b: 'mint',
    x: () => [both('eye bump', 'ball', [2.6, 19.6, 1], 2, null, 'white')],
  }),
  medHamster: upright('Hamster', 0.7, { c: 'caramel', m: 'cream', ears: 'round', b: 'cream' }),
  medRaccoon: upright('Raccoon', 0.7, {
    c: 'grey',
    m: 'white',
    ears: 'point',
    a: 'black',
    f: 'black',
    t: true,
    tc: 'black',
    x: () => [both('eye patch', 'ball', [2.2, 16.4, 3.4], 2.6, null, 'black')],
  }),
  medSloth: upright('Sloth', 0.7, {
    c: 'tan',
    m: 'cream',
    ears: null,
    a: 'brown',
    f: 'brown',
    x: () => [both('eye patch', 'ball', [2.2, 16.4, 3.4], 2.6, null, 'brown')],
  }),
  medSquirrel: upright('Squirrel', 0.7, {
    c: 'caramel',
    m: 'cream',
    ears: 'point',
    b: 'cream',
    x: () => [[part('Tail', 'egg', [0, 4, -5.6], 2.4, [0, 12, -12, 3], 'caramel')]],
  }),
  medMouse: upright('Mouse', 0.7, {
    c: 'lightGrey',
    ears: 'wide',
    ec: 'babyPink',
    m: 'white',
    x: () => [[part('Tail', 'cone', [0, 3, -5.6], 1.6, [0, 1, -14, 1], 'babyPink')]],
  }),
  medGirl: person('Girl', 0.75, { dress: 'lilac', hair: 'brown', shoes: 'red' }),
  medBoy: person('Boy', 0.75, { top: 'blue', legs: 'navy', hair: 'caramel' }),
  medPrincess: person('Princess', 0.75, {
    dress: 'babyPink',
    hair: 'lemon',
    shoes: 'rose',
    x: () => [crown('mustard')],
  }),
  medKnight: person('Knight', 0.75, {
    skin: 'lightGrey',
    top: 'grey',
    legs: 'grey',
    x: () => [capeOn('red')],
  }),
  medPirate: person('Pirate', 0.75, {
    top: 'red',
    legs: 'black',
    x: () => [flatHat('black'), buttonsOn('lemon')],
  }),
  medWitch: person('Witch', 0.75, {
    dress: 'black',
    skin: 'sage',
    hair: 'purple',
    x: () => [pointyHat('black')],
  }),
  medClown: person('Clown', 0.75, {
    top: 'lemon',
    legs: 'blue',
    skin: 'white',
    hair: 'orange',
    shoes: 'red',
    x: () => [buttonsOn('red')],
  }),
  medChef: person('Chef', 0.75, {
    top: 'white',
    legs: 'grey',
    x: () => [flatHat('white'), buttonsOn('black')],
  }),
  medFairy: person('Fairy', 0.75, {
    dress: 'mint',
    hair: 'coral',
    shoes: 'mint',
    // A fairy's wings are thinner and paler than an angel's.
    x: () => [wingsOn('white', 3.4)],
  }),
  medAngel: person('Angel', 0.75, {
    dress: 'white',
    hair: 'lemon',
    shoes: 'white',
    x: () => [wingsOn('white'), halo('mustard')],
  }),
  medSanta: person('Santa Claus', 0.75, {
    top: 'red',
    legs: 'red',
    x: () => [pointyHat('red', 7), beard('white'), beltOn('black')],
  }),
  medElf: person('Elf', 0.75, {
    top: 'green',
    legs: 'red',
    shoes: 'green',
    x: () => [pointyHat('green', 8)],
  }),
  medGnome: person('Garden gnome', 0.75, {
    top: 'blue',
    legs: 'brown',
    shoes: 'brown',
    x: () => [pointyHat('red', 9), beard('white')],
  }),
  medMummy: person('Mummy', 0.75, {
    skin: 'cream',
    top: 'cream',
    legs: 'cream',
    shoes: 'cream',
    x: () => [beltOn('lightGrey')],
  }),
  medGardener: person('Gardener', 0.75, {
    top: 'green',
    legs: 'blue',
    shoes: 'brown',
    x: () => [flatHat('tan')],
  }),
  medVampire: person('Vampire', 0.75, {
    skin: 'white',
    top: 'black',
    legs: 'black',
    hair: 'black',
    x: () => [capeOn('red')],
  }),
};

/** More big figures, in menu order. @type {Record<string, Figure>} */
export const MORE_BIG = {
  bigCow: fourLegs('Big cow', 1.3, {
    c: 'white',
    m: 'babyPink',
    ears: 'floppy',
    ec: 'black',
    l: 'black',
    tuftC: 'black',
    x: (y, z) => [
      both('patch', 'ball', [6, 11, 0], 2.6, null, 'black'),
      both('back patch', 'ball', [6, 10, -6], 2.2, null, 'black'),
      both('horn', 'cone', [2.4, y + 4, z - 0.6], 1.3, [3.4, y + 7, z - 1, 1], 'cream'),
    ],
  }),
  bull: fourLegs('Bull', 1.3, {
    c: 'brown',
    m: 'tan',
    ears: 'round',
    l: 'black',
    tuftC: 'black',
    x: (y, z) => [
      both('horn', 'cone', [3.4, y + 3.4, z - 0.6], 1.6, [7, y + 7, z - 1, 1], 'white'),
      [part('Hump', 'ball', [0, 16, -1], 4.6, null, 'brown')],
    ],
  }),
  pegasus: fourLegs('Pegasus', 1.3, {
    c: 'white',
    m: 'babyPink',
    neck: 6,
    l: 'sky',
    tuftC: 'sky',
    x: (y, z) => [
      [part('Mane', 'tube', [0, y + 4, z - 2.4], 1.6, [0, y - 6, z - 7, 1.6], 'sky')],
      outlinePair('wing', 'wing', [4.4, 14, -1.4], 7, [17, 24.6, -3.8], 'lilac', {
        worked: 'rows',
      }),
    ],
  }),
  griffin: fourLegs('Griffin', 1.3, {
    c: 'mustard',
    neck: 3,
    ears: 'point',
    l: 'caramel',
    tuftC: 'caramel',
    x: (y, z) => [
      [part('Beak', 'cone', [0, y - 0.6, z + 4], 2.2, [0, y - 2, z + 8, 1], 'orange')],
      outlinePair('wing', 'wing', [4.4, 14, -1.4], 7, [17, 24.6, -3.8], 'white', {
        worked: 'rows',
      }),
    ],
  }),
  mammoth: fourLegs('Mammoth', 1.3, {
    c: 'brown',
    ears: 'wide',
    tuftC: 'black',
    x: (y, z) => [
      [part('Trunk', 'cone', [0, y - 1.6, z + 3.4], 2.6, [0, y - 11, z + 8, 1.2], 'brown')],
      both('tusk', 'cone', [2.4, y - 3, z + 3.4], 1.6, [4, y - 8, z + 9, 1], 'cream'),
    ],
  }),
  triceratops: fourLegs('Triceratops', 1.3, {
    c: 'sage',
    m: 'forest',
    ears: null,
    tail: 'none',
    x: (y, z) => [
      [
        part('Frill', 'ball', [0, y + 3, z - 2.4], 5, null, 'forest'),
        part('Nose horn', 'cone', [0, y + 0.6, z + 5.6], 1.5, [0, y + 4, z + 7, 1], 'cream'),
        part('Tail', 'cone', [0, 10, -9], 4, [0, 5, -19, 1.2], 'sage'),
      ],
      both('horn', 'cone', [2.2, y + 3.4, z + 2.8], 1.5, [3, y + 7.4, z + 5, 1], 'cream'),
    ],
  }),
  stegosaurus: fourLegs('Stegosaurus', 1.3, {
    c: 'green',
    ears: null,
    tail: 'none',
    x: () => [
      [
        part('Plate front', 'cone', [0, 16, 3], 2.6, [0, 21, 2, 1], 'orange'),
        part('Plate middle', 'cone', [0, 15.6, -2], 2.8, [0, 21.6, -3, 1], 'orange'),
        part('Plate back', 'cone', [0, 15, -7], 2.6, [0, 20, -9, 1], 'orange'),
        part('Tail', 'cone', [0, 10, -9], 4, [0, 5, -19, 1.2], 'green'),
      ],
    ],
  }),
  brontosaurus: fourLegs('Long-neck dinosaur', 1.3, {
    c: 'mint',
    neck: 14,
    ears: null,
    tail: 'none',
    l: 'sage',
    x: () => [
      [part('Tail', 'cone', [0, 10, -9], 4, [0, 4, -22, 1.2], 'mint')],
      both('spot', 'ball', [6, 13, -2], 1.8, null, 'sage'),
    ],
  }),
  bigBear: upright('Grizzly bear', 1.3, { c: 'brown', m: 'tan', b: 'tan', f: 'tan' }),
  polarBear: upright('Polar bear', 1.3, {
    c: 'white',
    m: 'white',
    x: () => [
      [part('Nose', 'ball', [0, 15, 6.6], 1.2, null, 'black')],
      both('paw', 'ball', [4.2, 1.8, 8.8], 1.3, null, 'black'),
    ],
  }),
  gorilla: upright('Gorilla', 1.3, {
    c: 'black',
    m: 'grey',
    b: 'grey',
    ears: 'round',
    ec: 'grey',
    x: () => [both('fist', 'ball', [8.2, 4.6, 3.8], 2.2, null, 'grey', 'arm')],
  }),
  yeti: upright('Yeti', 1.3, {
    c: 'white',
    m: 'sky',
    a: 'lightGrey',
    f: 'lightGrey',
    x: () => [both('horn', 'cone', [3, 19, -0.4], 1.5, [5, 23, -1, 1], 'sky')],
  }),
  bigOwl: upright('Great owl', 1.3, {
    c: 'caramel',
    h: 'brown',
    ears: 'point',
    ec: 'brown',
    b: 'cream',
    f: 'mustard',
    x: () => [
      [part('Beak', 'cone', [0, 14.6, 4.6], 1.6, [0, 14, 7.4, 1], 'mustard')],
      both('eye ring', 'ball', [2, 15.8, 3.8], 1.9, null, 'white'),
    ],
  }),
  bigRabbit: upright('Big rabbit in a waistcoat', 1.3, {
    c: 'white',
    m: 'babyPink',
    ears: 'long',
    ec: 'babyPink',
    b: 'blue',
    t: true,
    tc: 'white',
  }),
  king: person('King', 1.2, {
    top: 'purple',
    legs: 'navy',
    hair: 'caramel',
    x: () => [crown('mustard'), capeOn('red'), beard('caramel'), buttonsOn('lemon', 8.6)],
  }),
  queen: person('Queen', 1.2, {
    dress: 'purple',
    hair: 'brown',
    shoes: 'mustard',
    x: () => [crown('mustard'), capeOn('red')],
  }),
  viking: person('Viking', 1.2, {
    top: 'brown',
    legs: 'grey',
    hair: 'orange',
    x: () => [
      beard('orange'),
      beltOn('black'),
      both('horn', 'cone', [3.6, 22, 0], 1.6, [6, 26, 0, 1], 'cream'),
    ],
  }),
  ninja: person('Ninja', 1.2, {
    skin: 'black',
    top: 'black',
    legs: 'black',
    x: () => [beltOn('red'), both('eye patch', 'ball', [2, 19.8, 4.1], 1.7, null, 'white')],
  }),
  superhero: person('Superhero', 1.2, {
    top: 'blue',
    legs: 'blue',
    shoes: 'red',
    hair: 'black',
    x: () => [capeOn('red'), beltOn('lemon'), buttonsOn('lemon')],
  }),
  ballerina: person('Ballerina', 1.2, {
    dress: 'babyPink',
    hair: 'caramel',
    shoes: 'rose',
    x: () => [
      [
        part('Skirt', 'tube', [0, 9, 0], 7.6, [0, 10, 0, 7.6], 'white'),
        part('Bun', 'ball', [0, 25, -1], 2, null, 'caramel'),
      ],
    ],
  }),
  fireman: person('Firefighter', 1.2, {
    top: 'navy',
    legs: 'navy',
    x: () => [flatHat('red'), beltOn('lemon')],
  }),
  bigWitch: person('Witch with a big hat', 1.2, {
    dress: 'purple',
    skin: 'mint',
    hair: 'orange',
    x: () => [
      [part('Hat brim', 'tube', [0, 21.6, 0], 4.8, [0, 22.2, 0, 4.8], 'black')],
      pointyHat('black', 13),
    ],
  }),
  bigSanta: person('Father Christmas', 1.2, {
    top: 'red',
    legs: 'red',
    hair: 'white',
    x: () => [pointyHat('red', 8), beard('white'), beltOn('black'), buttonsOn('mustard', 7.8)],
  }),
  scarecrow: person('Scarecrow', 1.2, {
    top: 'coral',
    legs: 'blue',
    shoes: 'brown',
    x: () => [flatHat('brown'), buttonsOn('lemon')],
  }),
  bigAngel: person('Guardian angel', 1.2, {
    dress: 'sky',
    hair: 'lemon',
    shoes: 'white',
    x: () => [wingsOn('white'), halo('mustard')],
  }),
};
