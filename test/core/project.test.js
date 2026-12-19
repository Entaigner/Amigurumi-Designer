import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_SETTINGS,
  DEFAULT_TITLE,
  DEFAULT_YARN,
  RADIUS_RANGE,
  SETTING_RANGE,
  STRIPE_RANGE,
  YARN_MAX,
  createProject,
  parseProject,
  serializeProject,
  toPatternInput,
  withAssets,
  withoutAssets,
} from '../../src/core/project.js';
import { generate } from '../../src/core/pattern.js';
import { createDoc } from '../../src/core/pdf-doc.js';

const NOW = '2026-10-27T12:00:00.000Z';
const ball = (over = {}) => ({
  id: 'a',
  name: 'Body',
  kind: 'ball',
  x: 0,
  y: 0,
  z: 0,
  r: 6,
  ...over,
});
const v2 = (over = {}) => ({
  ...createProject({ shapes: [ball()], now: NOW }),
  ...over,
});
const parsed = (data) => {
  const res = parseProject(data, NOW);
  assert.equal(res.ok, true, `expected ok, got ${res.error}`);
  return res.project;
};

test('createProject has format, version, meta, default settings', () => {
  const p = createProject({ now: NOW });
  assert.equal(p.format, 'amigurumi-project');
  assert.equal(p.version, 8);
  assert.deepEqual(p.meta, { title: DEFAULT_TITLE, created: NOW, modified: NOW });
  assert.deepEqual(p.settings, DEFAULT_SETTINGS);
  assert.deepEqual(p.shapes, []);
  assert.deepEqual(p.edits, []);
});

test('a serialized project parses back to the same project', () => {
  const p = v2({ edits: [{ shapeId: 'a', dir: [0, 1, 0], type: 'bobble' }] });
  assert.deepEqual(parsed(JSON.parse(serializeProject(p))), p);
});

test('a v1 file is migrated', () => {
  const res = parseProject(
    {
      version: 1,
      balls: [{ id: 'b1', name: 'Head', x: 0, y: 10, z: 0, r: 5 }],
      edits: [{ ballId: 'b1', dir: { x: 0, y: 1, z: 0 }, type: 'popcorn' }],
    },
    NOW,
  );
  assert.equal(res.ok, true);
  assert.equal(res.migrated, true);
  assert.deepEqual(res.project.shapes, [
    { id: 'b1', name: 'Head', kind: 'ball', x: 0, y: 10, z: 0, r: 5, stuff: { at: [], firm: 0.5 } },
  ]);
  assert.deepEqual(res.project.edits, [{ shapeId: 'b1', dir: [0, 1, 0], type: 'popcorn' }]);
  assert.equal(res.project.meta.title, DEFAULT_TITLE);
  assert.equal(res.project.meta.created, NOW);
});

test('a newer file version is refused', () => {
  assert.deepEqual(parseProject(v2({ version: 9 }), NOW), { ok: false, error: 'too-new' });
});

test('things that are not projects are refused', () => {
  for (const data of [
    null,
    42,
    'x',
    [],
    {},
    { format: 'other', shapes: [] },
    { format: 'amigurumi-project' },
  ]) {
    assert.deepEqual(
      parseProject(data, NOW),
      { ok: false, error: 'not-a-project' },
      JSON.stringify(data),
    );
  }
});

test('a project without any valid shape is refused as empty', () => {
  const res = parseProject(v2({ shapes: [{ kind: 'ball', x: 'a', y: 0, r: 3 }] }), NOW);
  assert.deepEqual(res, { ok: false, error: 'empty' });
});

test('radius is clamped to the allowed range', () => {
  const p = parsed(v2({ shapes: [ball({ id: 'a', r: 0.2 }), ball({ id: 'b', r: 99 })] }));
  assert.deepEqual(
    p.shapes.map((s) => s.r),
    [RADIUS_RANGE.min, RADIUS_RANGE.max],
  );
});

test('a missing z defaults to 0', () => {
  const p = parsed(v2({ shapes: [ball({ z: undefined })] }));
  assert.equal(p.shapes[0].z, 0);
});

test('long names and ids are cut, missing ones filled in', () => {
  const p = parsed(
    v2({
      shapes: [ball({ id: 'i'.repeat(99), name: 'n'.repeat(99) }), ball({ id: 5, name: null })],
    }),
  );
  assert.equal(p.shapes[0].id.length, 40);
  assert.equal(p.shapes[0].name.length, 40);
  assert.equal(p.shapes[1].id, 'shape-1');
  assert.equal(p.shapes[1].name, 'Ball');
});

test('duplicate shape ids are made unique', () => {
  const p = parsed(v2({ shapes: [ball(), ball(), ball()] }));
  assert.deepEqual(
    p.shapes.map((s) => s.id),
    ['a', 'a-1', 'a-2'],
  );
});

test('shapes of unknown kind are dropped', () => {
  const p = parsed(v2({ shapes: [ball(), ball({ id: 'c', kind: 'pyramid' })] }));
  assert.deepEqual(
    p.shapes.map((s) => s.id),
    ['a'],
  );
});

test('invalid edits are dropped', () => {
  const good = { shapeId: 'a', dir: [1, 0, 0], type: 'hdc' };
  const p = parsed(
    v2({
      edits: [
        good,
        { shapeId: 'a', type: 'hdc' },
        { shapeId: 'a', dir: [0, 0, 0], type: 'hdc' },
        { shapeId: 'a', dir: [1, 0], type: 'hdc' },
        { shapeId: 'a', dir: [1, 0, 'x'], type: 'hdc' },
        { shapeId: 'a', dir: [1, 0, 0], type: 'inc' },
        { shapeId: 7, dir: [1, 0, 0], type: 'hdc' },
        null,
      ],
    }),
  );
  assert.deepEqual(p.edits, [good]);
});

test('edits on unknown shapes are kept (reported later by the pattern)', () => {
  const p = parsed(v2({ edits: [{ shapeId: 'gone', dir: [1, 0, 0], type: 'dc' }] }));
  assert.equal(p.edits.length, 1);
});

test('unknown top-level and settings keys are kept', () => {
  const p = parsed(
    v2({ colours: [{ id: 'c1' }], settings: { stitchWidth: 1, stitchHeight: 1, hook: '3 mm' } }),
  );
  assert.deepEqual(p.colours, [{ id: 'c1' }]);
  assert.equal(p.settings.hook, '3 mm');
});

test('the PDF pages and their pictures are kept with the design; unused or bad pictures dropped', () => {
  let n = 0;
  const doc = createDoc('classic', { newId: () => `e${n++}` });
  const toy = doc.pages[0].elements.find((e) => e.kind === 'toy');
  toy.asset = 'pic';
  const png = 'data:image/png;base64,iVBORw0KGgo=';
  const p = parsed(
    v2({
      pdf: doc,
      assets: {
        pic: png,
        spare: png,
        bad: 'data:text/html;base64,PGI+',
        huge: `${png}${'A'.repeat(600_000)}`,
      },
    }),
  );
  assert.deepEqual(p.pdf, doc);
  assert.deepEqual(p.assets, { pic: png });
  assert.deepEqual(parsed(JSON.parse(serializeProject(p))), p);
  const noAssets = parsed(v2({ pdf: doc }));
  assert.equal(noAssets.pdf.pages[0].elements.find((e) => e.kind === 'toy').asset, null);
  assert.ok(!('assets' in noAssets), 'no pictures: no key');
  const broken = parsed(v2({ pdf: { pages: 'many' }, assets: { pic: png } }));
  assert.ok(
    !('pdf' in broken) && !('assets' in broken),
    'a broken PDF is dropped with its pictures',
  );
});

test('a __proto__ key in a file does not pollute objects', () => {
  const data = JSON.parse(
    '{"format":"amigurumi-project","version":2,"shapes":[{"id":"a","kind":"ball","x":0,"y":0,"r":5}],"__proto__":{"polluted":true},"settings":{"__proto__":{"polluted":true}}}',
  );
  const p = parsed(data);
  assert.equal({}.polluted, undefined);
  assert.equal(p.polluted, undefined);
  assert.equal(p.settings.polluted, undefined);
  assert.equal(Object.hasOwn(p, '__proto__'), false);
});

test('settings are clamped and defaulted', () => {
  const p = parsed(v2({ settings: { stitchWidth: 10, stitchHeight: 'x' } }));
  assert.equal(p.settings.stitchWidth, SETTING_RANGE.max);
  assert.equal(p.settings.stitchHeight, DEFAULT_SETTINGS.stitchHeight);
});

test('bad metadata falls back to defaults', () => {
  const p = parsed(v2({ meta: { title: '  ', created: 5, modified: 'x'.repeat(99) } }));
  assert.deepEqual(p.meta, { title: DEFAULT_TITLE, created: NOW, modified: NOW });
});

test('toPatternInput maps shapes, settings and edits in order', () => {
  const p = v2({
    shapes: [ball(), ball({ id: 'b', x: 7, r: 2 })],
    edits: [
      { shapeId: 'b', dir: [1, 0, 0], type: 'dc' },
      { shapeId: 'a', dir: [0, 1, 0], type: 'bobble' },
    ],
  });
  const input = toPatternInput(p);
  assert.deepEqual(input.balls[1], {
    id: 'b',
    name: 'Body',
    x: 7,
    y: 0,
    z: 0,
    r: 2,
    stuff: 'auto',
  });
  assert.deepEqual(input.options, { stitchWidth: 1, stitchHeight: 1 });
  assert.deepEqual(input.edits, [
    { ballId: 'b', dir: { x: 1, y: 0, z: 0 }, type: 'dc' },
    { ballId: 'a', dir: { x: 0, y: 1, z: 0 }, type: 'bobble' },
  ]);
});

const CREAM = { id: 'cream', name: 'Cream', color: '#F3EAD3' };

test('a new project has the default main yarn and no colour edits', () => {
  const p = createProject({ now: NOW });
  assert.deepEqual(p.yarns, [DEFAULT_YARN]);
  assert.deepEqual(p.colorEdits, []);
});

test('files without yarns get the default main yarn (v1 and v2)', () => {
  const { yarns, colorEdits, ...old } = v2();
  assert.ok(yarns && colorEdits);
  assert.deepEqual(parsed(old).yarns, [DEFAULT_YARN]);
  assert.deepEqual(parsed({ balls: [{ id: 'a', x: 0, y: 0, z: 0, r: 5 }] }).yarns, [DEFAULT_YARN]);
});

test('yarns are validated: colour, name, unique ids, at most YARN_MAX', () => {
  const p = parsed(
    v2({
      yarns: [
        CREAM,
        { id: 'cream', name: '', color: '#000000' },
        { id: 'bad', name: 'Bad', color: 'red' },
        null,
        ...Array.from({ length: 40 }, (_, i) => ({ id: `y${i}`, name: 'Y', color: '#123456' })),
      ],
    }),
  );
  assert.equal(p.yarns.length, YARN_MAX);
  assert.deepEqual(p.yarns[0], { id: 'cream', name: 'Cream', color: '#f3ead3' });
  assert.notEqual(p.yarns[1].id, 'cream');
  assert.equal(p.yarns[1].name, 'Yarn');
  assert.ok(!p.yarns.some((y) => y.id === 'bad'));
});

test('shape yarn and stripes must name a known yarn and a valid interval', () => {
  const p = parsed(
    v2({
      yarns: [DEFAULT_YARN, CREAM],
      shapes: [
        ball({ yarn: 'cream', stripes: { yarn: 'yarn-a', every: 2 } }),
        ball({ id: 'b', yarn: 'nope', stripes: { yarn: 'cream', every: STRIPE_RANGE.max + 1 } }),
        ball({ id: 'c', stripes: { yarn: 'nope', every: 1 } }),
      ],
    }),
  );
  assert.equal(p.shapes[0].yarn, 'cream');
  assert.deepEqual(p.shapes[0].stripes, { yarn: 'yarn-a', every: 2 });
  for (const s of p.shapes.slice(1)) assert.ok(!('yarn' in s) && !('stripes' in s));
});

test('colour edits need a direction and a known yarn', () => {
  const p = parsed(
    v2({
      yarns: [DEFAULT_YARN, CREAM],
      colorEdits: [
        { shapeId: 'a', dir: [0, 0, 1], yarn: 'cream', whole: true },
        { shapeId: 'a', dir: [0, 0, 1], yarn: 'cream', whole: 'yes' },
        { shapeId: 'a', dir: [0, 0, 0], yarn: 'cream' },
        { shapeId: 'a', dir: [0, 0, 1], yarn: 'nope' },
        { dir: [0, 0, 1], yarn: 'cream' },
      ],
    }),
  );
  assert.deepEqual(p.colorEdits, [
    { shapeId: 'a', dir: [0, 0, 1], yarn: 'cream', whole: true },
    { shapeId: 'a', dir: [0, 0, 1], yarn: 'cream', whole: false },
  ]);
});

test('toPatternInput passes yarns, part colours and colour edits', () => {
  const p = v2({
    yarns: [DEFAULT_YARN, CREAM],
    shapes: [ball({ yarn: 'cream', stripes: { yarn: 'yarn-a', every: 1 } })],
    colorEdits: [{ shapeId: 'a', dir: [1, 0, 0], yarn: 'cream', whole: false }],
  });
  const input = toPatternInput(p);
  assert.equal(input.balls[0].yarn, 'cream');
  assert.deepEqual(input.balls[0].stripes, { yarn: 'yarn-a', every: 1 });
  assert.deepEqual(input.colors, {
    yarns: [
      { id: 'yarn-a', name: 'Baby pink' },
      { id: 'cream', name: 'Cream' },
    ],
    edits: [{ ballId: 'a', dir: { x: 1, y: 0, z: 0 }, yarn: 'cream', whole: false }],
  });
});

test('shape join is open, stuffed or piece; the old ways are dropped from v4 files', () => {
  const p = parsed(
    v2({
      shapes: [
        ball(),
        ball({ id: 'l', name: 'Left leg', x: -3, y: -7, r: 3, join: 'together' }),
        ball({ id: 'f', name: 'Foot', x: 3, y: -7, r: 3, join: 'fromBody' }),
        ball({ id: 'e', name: 'Ear', x: 4, y: 6, r: 2, join: 'glued' }),
        ball({ id: 's', name: 'Snout', x: 0, y: 2, z: 5, r: 2, join: 'stuffed' }),
      ],
    }),
  );
  assert.deepEqual(
    p.shapes.map((s) => s.join),
    [undefined, undefined, undefined, undefined, 'stuffed'],
  );
  const { balls } = toPatternInput(p);
  assert.equal(balls[4].join, 'stuffed');
  assert.ok(balls.every((b) => !('joinWith' in b)));
});

test('a group corner is a known way, kept and passed on; ways that are gone open with short rows', () => {
  const p = parsed(
    v2({
      shapes: [
        ball({ corners: 'tall' }),
        ball({ id: 'b', corners: 'rows' }),
        ball({ id: 'c', corners: 'mitre' }),
        ball({ id: 'd', corners: 'bend' }),
        ball({ id: 'e', corners: 'heel' }),
        ball({ id: 'f', corners: 'shaped' }),
      ],
    }),
  );
  assert.deepEqual(
    p.shapes.map((s) => s.corners),
    ['rows', 'rows', undefined, 'rows', 'rows', 'rows'],
  );
  assert.deepEqual(
    toPatternInput(p).balls.map((b) => b.corners),
    ['rows', 'rows', undefined, 'rows', 'rows', 'rows'],
  );
  assert.deepEqual(parsed(JSON.parse(serializeProject(p))), p);
});

test('stuffing marks: whole rounds from 1, sorted, at most 12; how firmly 0…1; kept and passed on', () => {
  const p = parsed(
    v2({
      shapes: [
        ball({ stuff: { at: [9, 3, 3, 2.5, 0, -1, 1000, 'x'], firm: 2 } }),
        ball({ id: 'b', stuff: { at: [4] } }),
        ball({ id: 'c', stuff: { at: [], firm: 0.5 } }),
        ball({ id: 'd', stuff: { at: Array.from({ length: 20 }, (_, i) => i + 1), firm: -1 } }),
        ball({ id: 'e', stuff: 'firmly' }),
      ],
    }),
  );
  assert.deepEqual(
    p.shapes.map((s) => s.stuff),
    [
      { at: [3, 9], firm: 1 },
      { at: [4], firm: 0.5 },
      { at: [], firm: 0.5 },
      { at: Array.from({ length: 12 }, (_, i) => i + 1), firm: 0 },
      undefined,
    ],
  );
  assert.deepEqual(toPatternInput(p).balls[0].stuff, { at: [3, 9], firm: 1 });
  assert.deepEqual(toPatternInput(p).balls[2].stuff, { at: [], firm: 0.5 }, 'not stuffed');
  assert.equal(toPatternInput(p).balls[4].stuff, 'auto', 'no marks: automatic');
  assert.deepEqual(parsed(JSON.parse(serializeProject(p))), p);
});

test('version 3 files: the old ways become open, each part comes after what it is sewn onto', () => {
  const res = parseProject(
    {
      ...v2(),
      version: 3,
      shapes: [
        ball({ id: 'arm', name: 'Arm', x: 7, r: 3, join: 'fromBody' }),
        ball({ id: 'l', name: 'Left leg', x: -3, y: -7, r: 3, pair: 'legs', join: 'together' }),
        ball(),
        ball({ id: 'h', name: 'Head', y: 10, r: 5, join: 'piece', with: 'a' }),
        ball({ id: 'r', name: 'Right leg', x: 3, y: -7, r: 3, pair: 'legs', join: 'together' }),
        ball({ id: 'k', name: 'Ear', x: 4, y: 14, r: 2, join: 'stuffed', with: 'h' }),
      ],
    },
    NOW,
  );
  assert.equal(res.migrated, true);
  assert.equal(res.project.version, 8);
  const { shapes } = res.project;
  assert.deepEqual(
    shapes.map((s) => s.id),
    ['a', 'h', 'arm', 'l', 'r', 'k'],
  );
  assert.deepEqual(
    shapes.map((s) => s.join),
    [undefined, 'piece', undefined, undefined, undefined, 'stuffed'],
  );
  assert.ok(!('with' in shapes[5]));
  assert.equal(shapes[3].pair, 'legs', 'pairs stay');
});

test('older files are connected where the centre line used to merge', () => {
  const shapes = [ball(), ball({ id: 'h', name: 'Head', y: 10, r: 5 }), ball({ id: 'arm', x: 7 })];
  for (const old of [
    { ...v2({ shapes }), version: 2 },
    { version: 1, balls: shapes },
  ]) {
    const res = parseProject(old, NOW);
    assert.equal(res.migrated, true);
    const [body, head, arm] = res.project.shapes;
    assert.equal(body.join, undefined);
    assert.deepEqual([head.join, head.with], ['piece', 'a']);
    assert.equal(arm.join, undefined);
    assert.equal(res.project.version, 8);
  }
  const current = parseProject(v2({ shapes }), NOW);
  assert.equal(current.migrated, false);
  assert.equal(current.project.shapes[1].join, undefined, 'version 4 files are not merged');
});

test('connections must name another shape and must not go round in a circle', () => {
  const p = parsed(
    v2({
      shapes: [
        ball(),
        ball({ id: 'h', y: 10, join: 'piece', with: 'a' }),
        ball({ id: 'x', join: 'piece', with: 'gone' }),
        ball({ id: 'y', join: 'piece', with: 'y' }),
        ball({ id: 'k', join: 'stuffed', with: 'h' }),
        ball({ id: 'c1', join: 'piece', with: 'c2' }),
        ball({ id: 'c2', join: 'piece', with: 'c1' }),
      ],
    }),
  );
  const [a, h, x, y, k, c1, c2] = p.shapes;
  assert.ok(!('join' in a) && !('with' in a));
  assert.deepEqual([h.join, h.with], ['piece', 'a']);
  assert.ok(!('join' in x) && !('with' in x), 'unknown shape');
  assert.ok(!('join' in y) && !('with' in y), 'itself');
  assert.deepEqual([k.join, k.with], ['stuffed', undefined], 'only a group keeps `with`');
  assert.deepEqual([c1.join, c1.with], ['piece', 'c2']);
  assert.ok(!('join' in c2) && !('with' in c2), 'the circle is cut at the later shape');
});

test('toPatternInput passes a connection only for parts joined in one piece', () => {
  const p = parsed(
    v2({
      shapes: [
        ball(),
        ball({ id: 'h', y: 10, join: 'piece', with: 'a' }),
        ball({ id: 'k', join: 'stuffed', with: 'a' }),
      ],
    }),
  );
  const [, head, other] = toPatternInput(p).balls;
  assert.equal(head.connectedTo, 'a');
  assert.ok(!('connectedTo' in other));
});

test('where a piece starts: kept and passed on when it names a part end', () => {
  const bad = [{ id: 'a', end: 2 }, { id: '', end: 0 }, 'a', { end: 1 }];
  const p = parsed(
    v2({
      shapes: [
        ball({ startFrom: { id: 'a', end: 1, extra: true } }),
        ...bad.map((startFrom, i) => ball({ id: `b${i}`, startFrom })),
        ball({ id: 'c', startOther: true }),
      ],
    }),
  );
  assert.deepEqual(p.shapes[0].startFrom, { id: 'a', end: 1 });
  for (const s of p.shapes.slice(1)) assert.ok(!('startFrom' in s) && !('startOther' in s), s.id);
  const [a, b] = toPatternInput(p).balls;
  assert.deepEqual(a.startFrom, { id: 'a', end: 1 });
  assert.ok(!('startFrom' in b));
});

test('version 4 files: start at the other end becomes the end it starts at', () => {
  const end = { dx: 0, dy: 8, dz: 0, r: 2 };
  const cone = ball({ kind: 'cone', r: 5, end, startOther: true });
  const p = parsed(v2({ version: 4, shapes: [cone, ball({ id: 'b', x: 20 })] }));
  assert.deepEqual(p.shapes[0].startFrom, { id: 'a', end: 1 });
  assert.ok(!('startOther' in p.shapes[0]));
  assert.ok(!('startFrom' in p.shapes[1]));
  const { balls } = toPatternInput(p);
  assert.equal(generate(balls).parts[0].lines[0].text, 'Start at the narrow end.');
});

test('shapes with two ends: kind and end are checked, kept and passed on', () => {
  const end = { dx: 0, dy: 10, dz: 0, r: 3 };
  const p = parsed(
    v2({
      shapes: [
        ball({ id: 't', kind: 'tube', end }),
        ball({ id: 'big', kind: 'cone', end: { dx: 100, dy: 0, dz: 0, r: 99 } }),
        ball({ id: 'bad', kind: 'egg', end: { dx: 1, dy: 'x', dz: 0, r: 2 } }),
        ball({ id: 'dot', kind: 'egg', end: { dx: 0, dy: 0.01, dz: 0, r: 2 } }),
      ],
    }),
  );
  const byId = Object.fromEntries(p.shapes.map((s) => [s.id, s]));
  assert.deepEqual([byId.t.kind, byId.t.end], ['tube', end]);
  assert.deepEqual(byId.big.end, { dx: 60, dy: 0, dz: 0, r: RADIUS_RANGE.max });
  assert.equal(byId.bad.end, undefined);
  assert.equal(byId.dot.end, undefined);
  const input = toPatternInput(p);
  assert.deepEqual(input.balls.find((b) => b.id === 't').end, end);
  assert.equal(input.balls.find((b) => b.id === 'bad').end, undefined);
});

test('withoutAssets / withAssets: undo steps without pictures, put back from the pool', () => {
  let n = 0;
  const doc = createDoc('classic', { newId: () => `d${n++}` });
  doc.pages[0].elements.find((e) => e.kind === 'toy').asset = 'pic';
  const p = { ...createProject({ now: NOW }), pdf: doc, assets: { pic: 'P' } };
  const bare = withoutAssets(p);
  assert.ok(!('assets' in bare) && bare.pdf === doc);
  const pool = new Map([
    ['pic', 'P'],
    ['old', 'O'],
  ]);
  assert.deepEqual(withAssets(bare, pool).assets, { pic: 'P' }, 'only what the pages use');
  assert.ok(!('assets' in withAssets(withoutAssets({ ...p, pdf: undefined }), pool)));
  assert.ok(!('assets' in withAssets(bare, new Map())), 'not in the pool: left out');
});

test('automatic stuffing: new files keep it; older files keep their pieces not stuffed', () => {
  const now = parsed(v2({ shapes: [ball()] }));
  assert.ok(!('stuff' in now.shapes[0]), 'a version 6 piece without marks stays automatic');
  const old = parseProject(
    v2({ version: 5, shapes: [ball(), ball({ id: 'b', stuff: { at: [4], firm: 1 } })] }),
    NOW,
  );
  assert.equal(old.migrated, true);
  assert.deepEqual(
    old.project.shapes.map((s) => s.stuff),
    [
      { at: [], firm: 0.5 },
      { at: [4], firm: 1 },
    ],
  );
});

test('marks of the translating setup do not stay in names', () => {
  const marked = '\u2063\u200c\u200b\u2064Tube\u2062 1';
  const data = v2();
  data.shapes[0].name = marked;
  assert.equal(parsed(data).shapes[0].name, 'Tube 1');
});

test('the limits on stitch size are kept in the settings, within their range', () => {
  const data = v2();
  data.settings = { ...data.settings, stitchMin: 0.1, stitchMax: 1.5 };
  const project = parsed(data);
  assert.equal(project.settings.stitchMin, 0.4);
  assert.equal(project.settings.stitchMax, 1.5);
  assert.equal(toPatternInput(project).options.stitchMax, 1.5);
});

test('a made-up name mark is kept only when it is true', () => {
  const p = parsed(
    v2({ shapes: [ball({ id: 'a', madeName: true }), ball({ id: 'b', madeName: 'yes' })] }),
  );
  assert.equal(p.shapes[0].madeName, true);
  assert.ok(!('madeName' in p.shapes[1]));
});
