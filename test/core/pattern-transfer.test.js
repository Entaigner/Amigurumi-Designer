import test from 'node:test';
import assert from 'node:assert/strict';
import { EXAMPLES, starterProject } from '../../src/core/starters.js';
import { toPatternInput } from '../../src/core/project.js';
import { generate } from '../../src/core/pattern.js';
import { packResult, unpackResult } from '../../src/core/pattern-transfer.js';
import { profileFromPoints, sampleProfile } from '../../src/core/profile.js';
import { addMeshCache, meshCacheEntries } from '../../src/core/mesh/mesh-rounds.js';
import { answer } from '../../src/ui/pattern-worker.js';

const NOW = '2026-12-15T12:00:00.000Z';
let n = 0;
const inputOf = (key) => {
  const p = starterProject(key, { newId: () => `t${n++}`, now: NOW });
  const { options, ...rest } = toPatternInput(p);
  return { ...rest, options: { ...options, rough: false } };
};
const make = ({ balls, options, edits, colors, texts }) =>
  generate(balls, options, edits, colors, texts);
/** What the page gets from the worker: the answer as a message carries it. */
const received = (input) => {
  const a = structuredClone(answer({ id: 1, input }));
  return { ...a, result: unpackResult(a.result) };
};

test('profileFromPoints gives the profile sampleProfile made', () => {
  const p = sampleProfile(-2, 3, (t) => Math.sqrt(Math.max(0, 9 - t * t)));
  const q = profileFromPoints(structuredClone(p.pts));
  assert.equal(q.length, p.length);
  for (const s of [-1, 0, 0.37, p.length / 2, p.length - 0.01, p.length + 1]) {
    assert.deepEqual(q.at(s), p.at(s));
    assert.deepEqual(q.normalAt(s), p.normalAt(s));
  }
  assert.equal(q.nearestS(1, 2), p.nearestS(1, 2));
});

test('every example: the pattern from the worker is the one made on the page', () => {
  for (const key of EXAMPLES) {
    const input = inputOf(key);
    const here = make(input);
    const { result } = received(input);
    // Same data (profiles compared by their samples) and the same pattern text.
    assert.deepStrictEqual(packResult(result), packResult(here), key);
    for (const [i, part] of result.parts.entries()) {
      if (!part.profile) continue;
      const s = part.profile.length / 3;
      assert.deepEqual(part.profile.at(s), here.parts[i].profile.at(s), key);
    }
  }
});

test('pieces made in the worker, kept by the page, give the same pattern', () => {
  const input = inputOf('brontosaurus');
  const { result, cache } = received(input);
  assert.ok(cache.length > 0, 'the worker sends the pieces it made');
  addMeshCache(cache);
  const keys = meshCacheEntries().map(([k]) => k);
  for (const [k] of cache) assert.ok(keys.includes(k));
  assert.deepStrictEqual(packResult(make(input)), packResult(result));
});

test('addMeshCache keeps at most eight results, the newest', () => {
  const fake = (i) => [`k${i}`, { rounds: [], endAt: null }];
  addMeshCache(Array.from({ length: 10 }, (_, i) => fake(i)));
  assert.deepEqual(
    meshCacheEntries().map(([k]) => k),
    ['k2', 'k3', 'k4', 'k5', 'k6', 'k7', 'k8', 'k9'],
  );
  addMeshCache([fake(4)]);
  assert.equal(meshCacheEntries().at(-1)[0], 'k4', 'a result added again is the newest');
});
