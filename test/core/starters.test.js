import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_STARTER,
  EXAMPLE_GROUPS,
  EXAMPLES,
  STARTERS,
  starterProject,
} from '../../src/core/starters.js';
import { parseProject, toPatternInput } from '../../src/core/project.js';
import { generate } from '../../src/core/pattern.js';
import { partnerOf } from '../../src/core/pairs.js';

const NOW = '2026-10-27T12:00:00.000Z';
let n = 0;
const make = (key) => starterProject(key, { newId: () => `id${n++}`, now: NOW });

test('every starter is a valid project', () => {
  for (const key of STARTERS) {
    const p = make(key);
    const res = parseProject(JSON.parse(JSON.stringify(p)), NOW);
    assert.equal(res.ok, true, key);
    assert.deepEqual(res.project, p, key);
  }
});

test('the teddy has eight shapes', () => {
  assert.equal(make('teddy').shapes.length, 8);
});

test('both teddies have two black bobble eyes on the head', () => {
  for (const key of ['teddy', 'teddyBobbles']) {
    const p = make(key);
    const head = p.shapes.find((s) => s.name === 'Head');
    const black = p.colorEdits.filter((c) => c.yarn === 'black' && c.shapeId === head.id);
    assert.equal(black.length, 2, key);
    assert.ok(
      p.yarns.some((y) => y.id === 'black'),
      key,
    );
    for (const c of black) {
      assert.ok(
        p.edits.some(
          (e) => e.type === 'bobble' && e.shapeId === head.id && e.dir.join() === c.dir.join(),
        ),
        key,
      );
    }
    const { balls, options, edits } = toPatternInput(p);
    assert.ok(
      generate(balls, options, edits).edits.every((e) => e.applied),
      key,
    );
  }
});

test('the bobble teddy has six ear bobbles and two eyes, all applied', () => {
  const p = make('teddyBobbles');
  assert.equal(p.edits.length, 8);
  const { balls, options, edits } = toPatternInput(p);
  const result = generate(balls, options, edits);
  assert.ok(result.edits.every((e) => e.applied));
});

test('the horse: 13 parts in three yarns, three left/right pairs, a pattern without warnings', () => {
  const p = make('horse');
  assert.equal(p.shapes.length, 13);
  assert.equal(p.yarns.length, 3);
  const paired = p.shapes.filter((s) => partnerOf(p, s.id));
  assert.equal(paired.length, 6);
  const { balls, options, edits, colors } = toPatternInput(p);
  const result = generate(balls, options, edits, colors);
  assert.deepEqual(
    result.parts.flatMap((part) => part.warnings),
    [],
  );
  assert.equal(result.parts.flatMap((part) => part.balls).length, 13, 'every part is crocheted');
  assert.deepEqual(
    result.yarns.map((y) => y.name),
    ['Caramel', 'Cream', 'Brown'],
  );
});

test('the standing horse: one bent piece of body, neck and head; legs of two parts sewn on', () => {
  const p = make('standingHorse');
  assert.equal(p.shapes.length, 16);
  assert.equal(p.shapes.filter((s) => partnerOf(p, s.id)).length, 10);
  const { balls, options, edits, colors } = toPatternInput(p);
  const result = generate(balls, options, edits, colors);
  assert.deepEqual(
    result.parts.flatMap((part) => part.warnings),
    [],
  );
  assert.equal(result.parts.flatMap((part) => part.balls).length, 16, 'every part is crocheted');
  const main = result.parts[0];
  assert.equal(main.name, 'Body + Neck + Head', 'the main piece comes first');
  assert.equal(main.shape, 'mesh');
  const legs = result.parts.filter((part) => /leg/.test(part.name));
  assert.equal(legs.length, 4);
  for (const leg of legs) {
    assert.equal(leg.balls.length, 2, leg.name);
    assert.equal(leg.host, main.id, leg.name);
    assert.match(leg.attachment.text, /^Sew to Body \+ Neck \+ Head .*bottom/, leg.name);
  }
});

test('the default starter exists', () => {
  assert.ok(STARTERS.includes(DEFAULT_STARTER));
});

test('an unknown starter is a programming error', () => {
  assert.throws(() => make('noSuchFigure'), /Unknown starter/);
});

test('the teddy arms, legs and ears are right/left pairs', () => {
  const p = make('teddy');
  for (const part of ['arm', 'leg', 'ear']) {
    const right = p.shapes.find((s) => s.name === `Right ${part}`);
    assert.equal(partnerOf(p, right.id).name, `Left ${part}`);
  }
});

test('every example is in one group of the dialog', () => {
  assert.deepEqual(EXAMPLE_GROUPS.flatMap((g) => g.keys).sort(), [...EXAMPLES].sort());
  assert.ok(EXAMPLE_GROUPS.find((g) => g.group === 'bigFigures').keys.length >= 41);
  assert.ok(EXAMPLE_GROUPS.find((g) => g.group === 'mediumFigures').keys.length >= 50);
  assert.ok(EXAMPLE_GROUPS.find((g) => g.group === 'smallAnimals').keys.length >= 199);
});

test('every example makes a pattern with no warnings, every part crocheted', () => {
  for (const key of EXAMPLES) {
    const p = make(key);
    const { balls, options, edits, colors } = toPatternInput(p);
    const result = generate(balls, options, edits, colors);
    assert.deepEqual(
      result.parts.flatMap((part) => part.warnings),
      [],
      key,
    );
    assert.equal(result.parts.flatMap((part) => part.balls).length, p.shapes.length, key);
  }
});

test('a pair is mirrored: its parts sit on opposite sides at the same height', () => {
  for (const key of EXAMPLES) {
    const { shapes } = make(key);
    for (const s of shapes.filter((x) => x.name.startsWith('Left '))) {
      const right = shapes.find((x) => x.name === s.name.replace('Left ', 'Right '));
      assert.ok(right, `${key}: ${s.name}`);
      assert.deepEqual([s.x, s.y, s.z, s.r], [-right.x, right.y, right.z, right.r], s.name);
    }
  }
});

test('every bobble eye and colour patch of an example lands on a stitch of its own part', () => {
  for (const key of EXAMPLES) {
    const p = make(key);
    const input = toPatternInput(p);
    const r = generate(input.balls, input.options, input.edits, input.colors);
    const own = (e, ballId) =>
      r.parts.find((x) => x.id === e.partId)?.balls.some((b) => b.id === ballId);
    r.edits.forEach((e, j) => {
      assert.ok(
        e.applied && own(e, input.edits[j].ballId),
        `${key}: stitch edit ${j} ${e.reason ?? 'on another part'}`,
      );
    });
    r.colorEdits.forEach((e, j) => {
      assert.ok(
        e.applied && own(e, input.colors.edits[j].ballId),
        `${key}: colour edit ${j} ${e.reason ?? 'on another part'}`,
      );
    });
  }
});

test('making an example is quick (no pattern is built to make it)', () => {
  for (const key of EXAMPLES) {
    const t = performance.now();
    make(key);
    assert.ok(performance.now() - t < 100, key);
  }
});
