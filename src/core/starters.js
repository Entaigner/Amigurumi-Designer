/**
 * Built-in starter designs.
 * @module core/starters
 */
import { connectCentreLine } from './connections.js';
import { createProject, DEFAULT_YARN } from './project.js';
import { ALL_BIG, ALL_SMALL, figureProject, MEDIUM_FIGURES } from './starter-animals.js';
import { normalize } from './vector.js';

/**
 * @typedef {import('./project.js').Project} Project
 * @typedef {string} StarterKey one of `STARTERS`
 */

/** Starter keys in menu order; labels live in the UI strings. @type {readonly StarterKey[]} */
export const STARTERS = Object.freeze([
  'empty',
  'teddy',
  'teddyBobbles',
  'horse',
  'standingHorse',
  ...Object.keys(ALL_SMALL),
  ...Object.keys(MEDIUM_FIGURES),
  ...Object.keys(ALL_BIG),
]);

/** The finished designs shown as examples (the rest of `STARTERS` is the empty design). */
export const EXAMPLES = Object.freeze(STARTERS.filter((key) => key !== 'empty'));

/** The examples as the New design dialog groups them; each `group` names its heading. */
export const EXAMPLE_GROUPS = Object.freeze([
  { group: 'bigFigures', keys: Object.keys(ALL_BIG) },
  {
    group: 'mediumFigures',
    keys: ['teddy', 'teddyBobbles', 'horse', 'standingHorse', ...Object.keys(MEDIUM_FIGURES)],
  },
  { group: 'smallAnimals', keys: Object.keys(ALL_SMALL) },
]);

/** Starter used on first launch. @type {StarterKey} */
export const DEFAULT_STARTER = 'teddyBobbles';

/** [name, x, y, r] of the teddy's balls (stitch units; "Right" = +x, the viewer's right). */
const TEDDY = [
  ['Body', 0, 0, 7],
  ['Head', 0, 10.5, 5.5],
  ['Right arm', 7, 2, 2.5],
  ['Left arm', -7, 2, 2.5],
  ['Right leg', 4, -6, 3],
  ['Left leg', -4, -6, 3],
  ['Right ear', 4, 15, 2],
  ['Left ear', -4, 15, 2],
];

/** The horse's yarns (colours of the named palette); the first is the main yarn. */
const HORSE_YARNS = [
  { id: 'coat', name: 'Caramel', color: '#b07a45' },
  { id: 'muzzle', name: 'Cream', color: '#f3ead3' },
  { id: 'mane', name: 'Brown', color: '#6e4a32' },
];

/** [name, x, y, z, r, yarn] of a sitting pony's balls; the mane is small balls down the head. */
const HORSE = [
  ['Body', 0, 0, 0, 6.5, 'coat'],
  ['Head', 0, 10, 0, 5, 'coat'],
  ['Muzzle', 0, 8, 5.5, 3.2, 'muzzle'],
  ['Right ear', 2.5, 14.5, -0.5, 2, 'coat'],
  ['Left ear', -2.5, 14.5, -0.5, 2, 'coat'],
  ['Right front leg', 3, -5, 3, 2.5, 'coat'],
  ['Left front leg', -3, -5, 3, 2.5, 'coat'],
  ['Right back leg', 5, -4, -1.5, 3, 'coat'],
  ['Left back leg', -5, -4, -1.5, 3, 'coat'],
  ['Mane top', 0, 13.5, -3, 1.8, 'mane'],
  ['Mane middle', 0, 11.5, -4.5, 1.8, 'mane'],
  ['Mane bottom', 0, 9, -5, 1.6, 'mane'],
  ['Tail', 0, -2, -7, 2, 'mane'],
];

/**
 * [name, kind, start [x, y, z], r, end [x, y, z, r] or null, yarn, connected to] of the standing
 * horse's shapes: a level body with the neck rising from its front and the head (one bent piece),
 * four legs of an upper leg and a hoof (sewn on), and small parts sewn on.
 */
const STANDING_HORSE = [
  ['Body', 'egg', [0, 9, -5], 5, [0, 9, 4, 5.2], 'coat'],
  ['Neck', 'tube', [0, 10.5, 6], 3, [0, 15, 8.5, 2.6], 'coat', 'Body'],
  ['Head', 'egg', [0, 17, 8], 3.4, [0, 15.5, 12.5, 2.4], 'coat', 'Neck'],
  ['Muzzle', 'ball', [0, 15.2, 13.2], 2.2, null, 'muzzle'],
  ['Right ear', 'cone', [1.7, 18.6, 8], 1.7, [2.2, 21.8, 7.4, 1], 'coat'],
  ['Left ear', 'cone', [-1.7, 18.6, 8], 1.7, [-2.2, 21.8, 7.4, 1], 'coat'],
  ['Mane', 'tube', [0, 19.6, 7.4], 1.2, [0, 14.6, 5.2, 1.2], 'mane'],
  ['Tail', 'tube', [0, 10, -9.6], 1.4, [0, 4, -12, 1], 'mane'],
  ['Right front leg', 'tube', [3, 6.5, 3.5], 2.1, [3, 3.2, 4.1, 1.9], 'coat'],
  ['Right front hoof', 'tube', [3, 3.2, 4.1], 1.9, [3, 0.6, 3.5, 2.2], 'mane', 'Right front leg'],
  ['Right back leg', 'tube', [3, 6.5, -3.5], 2.1, [3, 3.2, -4.3, 1.9], 'coat'],
  ['Right back hoof', 'tube', [3, 3.2, -4.3], 1.9, [3, 0.6, -3.5, 2.2], 'mane', 'Right back leg'],
  ['Left front leg', 'tube', [-3, 6.5, 3.5], 2.1, [-3, 3.2, 4.1, 1.9], 'coat'],
  ['Left front hoof', 'tube', [-3, 3.2, 4.1], 1.9, [-3, 0.6, 3.5, 2.2], 'mane', 'Left front leg'],
  ['Left back leg', 'tube', [-3, 6.5, -3.5], 2.1, [-3, 3.2, -4.3, 1.9], 'coat'],
  ['Left back hoof', 'tube', [-3, 3.2, -4.3], 1.9, [-3, 0.6, -3.5, 2.2], 'mane', 'Left back leg'],
];

/** Offsets of the three bobbles of each "ear" cluster on the head. */
const EAR_BOBBLES = [
  [0, 0],
  [0.12, -0.1],
  [-0.12, -0.1],
];
/** Direction (before offsets, x mirrored per side) of an ear cluster on the head. */
const EAR_DIRECTION = { x: 0.55, y: 0.8, z: 0.15 };

function teddyShapes(newId, withEars) {
  return connected(
    TEDDY.filter(([name]) => withEars || !/ear/i.test(name)).map(([name, x, y, r]) => ({
      id: newId(),
      name,
      kind: 'ball',
      x,
      y,
      z: 0,
      r,
    })),
  );
}

function horseShapes(newId) {
  return connected(
    HORSE.map(([name, x, y, z, r, yarn]) => ({
      id: newId(),
      name,
      kind: 'ball',
      x,
      y,
      z,
      r,
      // The main yarn needs no mark.
      ...(yarn === HORSE_YARNS[0].id ? {} : { yarn }),
    })),
  );
}

/** b to a, rounded (the end of a shape is kept as offsets). */
const apart = (a, b) => Math.round((a - b) * 100) / 100;

/** Its connections are given: connecting the centre line would take in the mane and tail too. */
function standingHorseShapes(newId) {
  const shapes = STANDING_HORSE.map(([name, kind, [x, y, z], r, end, yarn]) => ({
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
    ...(yarn === HORSE_YARNS[0].id ? {} : { yarn }),
  }));
  const idOf = (name) => shapes.find((s) => s.name === name).id;
  return linkPairs(
    shapes.map((s, i) => {
      const to = STANDING_HORSE[i][6];
      return to ? { ...s, join: 'piece', with: idOf(to) } : s;
    }),
  );
}

/** Starters come with their centre line connected (Body + Head) and their pairs linked. */
const connected = (shapes) => connectCentreLine(linkPairs(shapes));

/** "Right …" / "Left …" shapes are linked as pairs; the pair value is the right shape's id. */
function linkPairs(shapes) {
  return shapes.map((s) => {
    const right = shapes.find((o) => o.name === s.name.replace(/^Left /, 'Right '));
    return /^(Right|Left) /.test(s.name) ? { ...s, pair: right.id } : s;
  });
}

/** Black safety eyes, a little below the middle of the face (the mini bear's place). */
const TEDDY_EYE = { x: 0.44, y: 0.06, z: 0.9 };
const TEDDY_YARNS = [{ ...DEFAULT_YARN }, { id: 'black', name: 'Black', color: '#2a2a2a' }];

/** The teddy's eyes: a bobble on the head for each, worked in black. */
function teddyEyes(head) {
  const dirs = [1, -1].map((side) => {
    const d = normalize({ ...TEDDY_EYE, x: side * TEDDY_EYE.x });
    return [d.x, d.y, d.z].map((v) => Math.round(v * 1000) / 1000 + 0);
  });
  return {
    edits: dirs.map((dir) => ({ shapeId: head.id, dir, type: 'bobble' })),
    colorEdits: dirs.map((dir) => ({ shapeId: head.id, dir, yarn: 'black', whole: false })),
  };
}

/** A teddy project: its shapes, the eyes, and any more bobbles on the head. */
function teddyProject(title, shapes, now, moreEdits = () => []) {
  const head = shapes.find((s) => s.name === 'Head');
  const { edits, colorEdits } = teddyEyes(head);
  return createProject({
    title,
    shapes,
    edits: [...moreEdits(head), ...edits],
    colorEdits,
    yarns: TEDDY_YARNS.map((y) => ({ ...y })),
    now,
  });
}

/** Teddy without ear balls; each ear is a cluster of three bobbles on the head. */
function teddyBobbleEdits(head) {
  const edits = [];
  for (const side of [1, -1]) {
    for (const [dx, dy] of EAR_BOBBLES) {
      const d = normalize({
        x: side * (EAR_DIRECTION.x + dx),
        y: EAR_DIRECTION.y + dy,
        z: EAR_DIRECTION.z,
      });
      edits.push({ shapeId: head.id, dir: [d.x, d.y, d.z], type: 'bobble' });
    }
  }
  return edits;
}

/**
 * A fresh project from a starter design.
 * @param {StarterKey} key
 * @param {{newId: () => string, now: string}} options
 * @returns {Project}
 */
export function starterProject(key, { newId, now }) {
  switch (key) {
    case 'teddy':
      return teddyProject('Teddy bear', teddyShapes(newId, true), now);
    case 'teddyBobbles':
      return teddyProject(
        'Teddy with bobble ears',
        teddyShapes(newId, false),
        now,
        teddyBobbleEdits,
      );
    case 'horse':
      return createProject({
        title: 'Horse',
        shapes: horseShapes(newId),
        yarns: HORSE_YARNS.map((y) => ({ ...y })),
        now,
      });
    case 'standingHorse':
      return createProject({
        title: 'Standing horse',
        shapes: standingHorseShapes(newId),
        yarns: HORSE_YARNS.map((y) => ({ ...y })),
        now,
      });
    case 'empty':
      return createProject({ now });
    default: {
      const figure = figureProject(key, { newId, now });
      if (!figure) throw new Error(`Unknown starter: ${key}`);
      return figure;
    }
  }
}
