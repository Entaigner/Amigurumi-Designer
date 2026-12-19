import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { EXAMPLES, starterProject } from '../../src/core/starters.js';
import { camelKey, localizeExample, readPartName } from '../../src/ui/example-names.js';
import { flatten } from '../../src/ui/i18n/i18n.js';
import { MESSAGES } from '../../src/ui/strings.js';

const de = JSON.parse(readFileSync(new URL('../../src/ui/locales/de.json', import.meta.url)));
const english = flatten(MESSAGES);

test('a part name is read as side, noun and number', () => {
  assert.deepEqual(readPartName('Right arm'), { side: 'right', noun: 'arm', number: null });
  assert.deepEqual(readPartName('Left back leg'), { side: 'left', noun: 'back leg', number: null });
  assert.deepEqual(readPartName('Wing 3 right'), { side: 'right', noun: 'wing', number: '3' });
  assert.deepEqual(readPartName('Segment 2'), { side: null, noun: 'segment', number: '2' });
  assert.deepEqual(readPartName('Head'), { side: null, noun: 'head', number: null });
  assert.equal(camelKey('side back arm tip'), 'sideBackArmTip');
});

test('an example gets the title, yarn and part names of the book; unknown names stay', () => {
  const project = {
    meta: { title: 'Teddy bear' },
    yarns: [
      { id: 'a', name: 'Baby pink', color: '#f4b6c2' },
      { id: 'b', name: 'My own', color: '#000000' },
    ],
    shapes: [
      { id: '1', name: 'Right arm' },
      { id: '2', name: 'Head' },
      { id: '3', name: 'Segment 2' },
      { id: '4', name: 'Whatsit' },
    ],
  };
  const out = localizeExample(project, {
    title: 'Teddybär',
    yarnName: (n) => (n === 'Baby pink' ? 'Babyrosa' : null),
    partName: (n) => ({ arm: 'Arm', head: 'Kopf', segment: 'Glied' })[n] ?? null,
    sides: { right: 'rechts', left: 'links' },
  });
  assert.equal(out.meta.title, 'Teddybär');
  assert.deepEqual(
    out.yarns.map((y) => y.name),
    ['Babyrosa', 'My own'],
  );
  assert.deepEqual(
    out.shapes.map((s) => s.name),
    ['Arm rechts', 'Kopf', 'Glied 2', 'Whatsit'],
  );
});

test('every part and yarn name of every example has a German name', () => {
  const missing = new Set();
  let i = 0;
  for (const key of EXAMPLES) {
    const p = starterProject(key, { newId: () => `i${i++}`, now: '2026-11-12T00:00:00.000Z' });
    for (const s of p.shapes) {
      const k = `partNames.${camelKey(readPartName(s.name).noun)}`;
      if (!(k in de) || !(k in english)) missing.add(`${s.name} (${k})`);
    }
    for (const y of p.yarns) {
      const yk = Object.entries(MESSAGES.yarnColors).find(([, n]) => n === y.name)?.[0];
      if (!yk || !(`yarnColors.${yk}` in de)) missing.add(`yarn ${y.name}`);
    }
  }
  assert.deepEqual([...missing], []);
});

/** Texts that are the same in German (icons, US stitch names, words both languages use). */
const SAME_IN_BOTH = /\.icon$|^stitchLabels\.|^status\.zoom|^pdf\.points$/;

test('every English text has a German one', () => {
  const missing = Object.keys(english).filter((k) => !(k in de) && !SAME_IN_BOTH.test(k));
  assert.deepEqual(missing, []);
});
