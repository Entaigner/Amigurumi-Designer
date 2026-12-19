import assert from 'node:assert/strict';
import { test } from 'node:test';
import { pdfContent } from '../../src/core/pdf-content.js';
import { generate, patternText } from '../../src/core/pattern.js';
import { changePatternText } from '../../src/core/pattern-texts.js';
import { createProject, parseProject, toPatternInput } from '../../src/core/project.js';

const NOW = '2026-11-01T00:00:00.000Z';
const body = { id: 'a', name: 'Body', kind: 'ball', x: 0, y: 0, z: 0, r: 6 };
const arm = { id: 'b', name: 'Arm', kind: 'ball', x: 7, y: 0, z: 0, r: 2 };
const start = (shapes = [body]) => createProject({ shapes, now: NOW });
const made = (project) => {
  const { balls, options, edits, colors, texts } = toPatternInput(project);
  return generate(balls, options, edits, colors, texts);
};
const linesOf = (project, part = 0) => made(project).parts[part].lines;
const finish = (project) => linesOf(project).find((l) => l.key === 'finish');
const change = changePatternText;

test('every note says which note it is', () => {
  for (const l of linesOf(start())) if (l.kind === 'note') assert.ok(l.key, l.text);
  assert.ok(linesOf(start()).some((l) => l.key === 'stuff:0'));
});

test("a changed text replaces the app's, which is kept; empty brings it back", () => {
  const before = finish(start()).text;
  const own = change(start(), { type: 'change', shapeId: 'a', key: 'finish', text: 'Close it.' });
  assert.equal(finish(own).text, 'Close it.');
  assert.equal(finish(own).app, before);
  const back = change(own, { type: 'change', shapeId: 'a', key: 'finish', text: ' ' });
  assert.equal(finish(back).text, before);
  assert.ok(!('patternTexts' in back));
});

test('a changed text stays when the piece changes', () => {
  const own = change(start(), { type: 'change', shapeId: 'a', key: 'finish', text: 'Close it.' });
  const bigger = { ...own, shapes: [{ ...own.shapes[0], r: 9 }] };
  assert.equal(finish(bigger).text, 'Close it.');
});

test('a changed stuffing note still stuffs', () => {
  const own = change(start(), { type: 'change', shapeId: 'a', key: 'stuff:0', text: 'Fill it.' });
  assert.equal(linesOf(own).find((l) => l.key === 'stuff:0').stuff, true);
});

test('an added text goes where it was added', () => {
  const add = (p, after, afterKey, text) =>
    change(p, { type: 'add', shapeId: 'a', after, ...(afterKey ? { afterKey } : {}), text });
  let p = add(start(), 0, null, 'Top');
  p = add(p, 2, null, 'After two');
  p = add(p, 99, 'finish', 'Last');
  const lines = linesOf(p);
  assert.equal(lines[0].text, 'Top');
  assert.equal(lines[0].own, true);
  const two = lines.findIndex((l) => l.text === 'After two');
  assert.equal(lines[two - 1].to, 2);
  assert.equal(lines.at(-1).text, 'Last');
  assert.equal(lines.at(-2).key, 'finish');
});

test('an added text whose round is gone goes to the end of the piece', () => {
  const p = change(start(), { type: 'add', shapeId: 'a', after: 500, text: 'Tip' });
  assert.equal(linesOf(p).at(-1).text, 'Tip');
});

test('an added text can be changed and removed; an empty one is not added', () => {
  const p = change(start(), { type: 'add', shapeId: 'a', after: 1, text: 'Tip' });
  const { id } = p.patternTexts.added[0];
  const edited = change(p, { type: 'edit', id, text: 'Tip 2' });
  assert.ok(linesOf(edited).some((l) => l.text === 'Tip 2'));
  assert.ok(!('patternTexts' in change(p, { type: 'remove', id })));
  assert.ok(!('patternTexts' in change(p, { type: 'edit', id, text: '' })));
  const none = start();
  assert.equal(change(none, { type: 'add', shapeId: 'a', after: 1, text: ' ' }), none);
});

test('only the piece that holds the shape gets the text', () => {
  const p = change(start([body, arm]), { type: 'add', shapeId: 'b', after: 0, text: 'Arm tip' });
  const r = made(p);
  assert.ok(!r.parts[0].lines.some((l) => l.text === 'Arm tip'));
  assert.equal(r.parts[1].lines[0].text, 'Arm tip');
});

test('the sewing line can be changed; own words reach Copy text and the PDF', () => {
  let p = change(start([body, arm]), {
    type: 'change',
    shapeId: 'b',
    key: 'sew',
    text: 'Sew it on.',
  });
  p = change(p, { type: 'add', shapeId: 'a', after: 1, text: 'My tip' });
  const r = made(p);
  assert.equal(r.parts[1].attachment.text, 'Sew it on.');
  assert.ok(r.parts[1].attachment.app);
  const text = patternText(r);
  assert.ok(text.includes('Sew it on.') && text.includes('My tip'));
  const pdf = pdfContent(r, p, { author: '', shop: '', year: 2026 });
  assert.ok(pdf.assembly[0].includes('Sew it on.'));
  assert.ok(pdf.parts[0].lines.some((l) => l.text === 'My tip'));
});

test('files: own words load, broken ones are dropped, marks and overlong text are cleaned', () => {
  const data = change(start(), { type: 'add', shapeId: 'a', after: 1, text: 'Tip' });
  data.patternTexts.changed.push(
    { shapeId: 'a', key: 'finish', text: `${String.fromCharCode(0x2062)}${'x'.repeat(600)}` },
    { shapeId: 'a', key: 5, text: 'no' },
    { shapeId: 'a', key: 'yarn', text: '' },
  );
  data.patternTexts.added.push({ id: 'z', shapeId: 'a', after: 'x', text: 'no' });
  const res = parseProject(JSON.parse(JSON.stringify(data)), NOW);
  assert.equal(res.ok, true);
  const t = res.project.patternTexts;
  assert.equal(t.added.length, 1);
  assert.equal(t.changed.length, 1);
  assert.equal(t.changed[0].text, 'x'.repeat(500));
});

test('files: garbage in patternTexts is ignored', () => {
  for (const patternTexts of ['x', 3, null, { changed: 'x', added: 1 }]) {
    const res = parseProject({ ...start(), patternTexts }, NOW);
    assert.equal(res.ok, true);
    assert.ok(!('patternTexts' in res.project));
  }
});
