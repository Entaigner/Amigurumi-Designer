import test from 'node:test';
import assert from 'node:assert/strict';
import { outlineField, parseOutline, STARTING_OUTLINES } from '../../src/core/outline.js';
import { outlineLayers, rowTokens } from '../../src/core/outline-part.js';
import { generate } from '../../src/core/pattern.js';
import { createProject, parseProject, toPatternInput } from '../../src/core/project.js';

const NOW = '2026-11-02T00:00:00.000Z';
const O = { stitchWidth: 1, stitchHeight: 1 };
/** A part standing up from (0, 0, 0), `h` long, `r` at its widest. */
const part = (start, h, r, more = {}) => ({
  id: 'p',
  name: 'Wing',
  kind: start,
  x: 0,
  y: 0,
  z: 0,
  r,
  end: { dx: 0, dy: h, dz: 0, r },
  outline: structuredClone(STARTING_OUTLINES[start].outline),
  section: STARTING_OUTLINES[start].section,
  ...more,
});

test('parseOutline keeps a good outline and refuses broken ones', () => {
  const egg = STARTING_OUTLINES.egg.outline;
  assert.deepEqual(parseOutline(egg), egg);
  assert.equal(parseOutline({ right: [{ y: 0, x: 0 }] }), null, 'one point');
  assert.equal(
    parseOutline({
      right: [
        { y: 0.5, x: 1 },
        { y: 0.2, x: 1 },
      ],
    }),
    null,
    'goes down',
  );
  assert.equal(
    parseOutline({
      right: [
        { y: 0, x: 'a' },
        { y: 1, x: 0 },
      ],
    }),
    null,
  );
  const clamped = parseOutline({
    right: [
      { y: -1, x: 9 },
      { y: 2, x: 0 },
    ],
  });
  assert.deepEqual(clamped.right, [
    { y: 0, x: 1.5 },
    { y: 1, x: 0 },
  ]);
});

test('an outline part has its surface where its outline is', () => {
  const ball = part('tube', 10, 3);
  const field = outlineField(ball);
  assert.ok(Math.abs(field(3, 5, 0)) < 0.05, 'on the side');
  assert.ok(field(0, 5, 0) < 0, 'inside');
  assert.ok(field(5, 5, 0) > 1.5, 'outside');
  const wing = part('rectangle', 10, 5, { section: 'flat1' });
  const flat = outlineField(wing);
  assert.ok(flat(0, 5, 1) > 0.5 && flat(0, 5, 0) < 0, 'thin: a step to the front is outside');
});

test('rows of a flat outline part are shaped at their ends, never more than double or half', () => {
  assert.deepEqual(rowTokens(6, 1, 1), ['inc', 'sc', 'sc', 'sc', 'sc', 'inc']);
  assert.deepEqual(rowTokens(4, -2, -2), ['dec', 'dec']);
  const layers = outlineLayers(part('wing', 17, 8, { worked: 'rows' }), O);
  assert.equal(layers.length, 17);
  for (let k = 1; k < layers.length; k++) {
    assert.ok(layers[k].count <= 2 * layers[k - 1].count);
    assert.ok(layers[k].count >= Math.ceil(layers[k - 1].count / 2));
  }
});

test('a flat wing in rows makes a written pattern in rows, sewn on, not stuffed', () => {
  const body = { id: 'b', name: 'Body', kind: 'ball', x: 0, y: 0, z: -4, r: 6 };
  const wing = { ...part('wing', 12, 6, { worked: 'rows' }), x: 2, y: 2, z: -4 };
  const project = createProject({ shapes: [body, wing], now: NOW });
  const { balls, options, edits, colors } = toPatternInput(project);
  const result = generate(balls, options, edits, colors);
  const w = result.parts.find((p) => p.id === 'p');
  const texts = w.lines.map((l) => (l.label ? `${l.label}: ${l.text}` : l.text));
  assert.match(texts[0], /^Ch \d+\.$/);
  assert.match(texts[1], /^Row 1: sc in 2nd ch from hook and in each ch across, turn \(\d+\)$/);
  assert.ok(
    texts.some((t) => /^Row 2: ch 1, .*, turn \(\d+\)$/.test(t)),
    texts.join('\n'),
  );
  assert.ok(texts.at(-1).startsWith('Ch 1, sc evenly around the edge'));
  assert.equal(w.stuff.at.length, 0, 'not stuffed');
  assert.ok(w.attachment, 'sewn onto the body');
  assert.ok(w.rounds.every((rd) => rd.stitches.every((st) => Number.isFinite(st.pos.x))));
});

test('a round outline part in rounds starts in a magic ring and closes', () => {
  const project = createProject({ shapes: [part('egg', 12, 5)], now: NOW });
  const { balls, options, edits, colors } = toPatternInput(project);
  const [egg] = generate(balls, options, edits, colors).parts;
  assert.equal(egg.lines.find((l) => l.label === 'Rnd 1').text, '6 sc in magic ring (6)');
  assert.ok(egg.closed);
  assert.deepEqual(egg.warnings, []);
});

test('an outline part is saved and read back', () => {
  const shapes = [part('wing', 12, 6, { worked: 'rows', spin: 30, curve: 0.4 })];
  const project = createProject({ shapes, now: NOW });
  const back = parseProject(JSON.parse(JSON.stringify(project)), NOW);
  assert.equal(back.ok, true);
  const [w] = back.project.shapes;
  assert.deepEqual(w.outline, shapes[0].outline);
  assert.equal(w.section, 'flat1');
  assert.equal(w.worked, 'rows');
  assert.equal(w.spin, 30);
  assert.equal(w.curve, 0.4);
});
