import test from 'node:test';
import assert from 'node:assert/strict';
import { createProject } from '../../src/core/project.js';
import {
  MY_SHAPES_MAX,
  mergeMyShapes,
  myShapesFile,
  myShapesFileName,
  readMyShapesFile,
} from '../../src/ui/my-shapes-store.js';

const NOW = '2026-11-12T12:00:00.000Z';
const item = (id, title = id) => ({
  id,
  name: title,
  project: createProject({
    title,
    shapes: [{ id: 's', name: 'Head', kind: 'ball', x: 0, y: 0, z: 0, r: 5 }],
    now: NOW,
  }),
});

test('a My shapes file is read back as the same saved items', () => {
  const list = [item('a', 'Bear head'), item('b', 'Ear')];
  const data = JSON.parse(JSON.stringify(myShapesFile(list)));
  const back = readMyShapesFile(data, NOW);
  assert.deepEqual(
    back.map((s) => [s.id, s.name, s.project.shapes.length]),
    [
      ['a', 'Bear head', 1],
      ['b', 'Ear', 1],
    ],
  );
});

test('a file that is not a My shapes file is refused', () => {
  assert.equal(readMyShapesFile(null, NOW), null);
  assert.equal(readMyShapesFile([], NOW), null);
  assert.equal(readMyShapesFile(item('a').project, NOW), null);
  assert.equal(readMyShapesFile({ format: 'other', shapes: [] }, NOW), null);
});

test('items in a file that are not valid designs are left out', () => {
  const data = myShapesFile([item('a')]);
  data.shapes.push({ id: 'bad', project: { nope: true } }, { id: 7, project: item('c').project });
  data.shapes.push({ id: 'empty', project: { ...item('d').project, shapes: [] } });
  assert.deepEqual(
    readMyShapesFile(data, NOW).map((s) => s.id),
    ['a'],
  );
});

test('adding from a file skips the ones already there and stops when full', () => {
  const merged = mergeMyShapes([item('a')], [item('a'), item('b')]);
  assert.deepEqual(
    merged.list.map((s) => s.id),
    ['a', 'b'],
  );
  assert.deepEqual([merged.added, merged.same, merged.noRoom], [1, 1, 0]);

  const full = Array.from({ length: MY_SHAPES_MAX - 1 }, (_, i) => item(`f${i}`));
  const tight = mergeMyShapes(full, [item('x'), item('y'), item('f0')]);
  assert.equal(tight.list.length, MY_SHAPES_MAX);
  assert.deepEqual([tight.added, tight.same, tight.noRoom], [1, 1, 1]);
  assert.equal(tight.list.at(-1).id, 'x');
});

test('the file is named after the day', () => {
  assert.equal(myShapesFileName(NOW), 'my-shapes-2026-11-12.json');
});
