import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chooseTier } from '../../tools/deploy-tier.mjs';

const base = {
  sources: {
    'public/icons/icon.svg': 'a',
    'src/ui/locales/de.json': 'b',
    'src/core/starter-more.js': 'c',
    'src/core/pattern.js': 'd',
    'src/ui/app.js': 'e',
  },
  examples: { teddy: '1', lion: '2' },
};
const change = (sources = {}, examples = {}) => ({
  sources: { ...base.sources, ...sources },
  examples: { ...base.examples, ...examples },
});

test('without a record of the last release everything is checked', () => {
  assert.equal(chooseTier(null, base).tier, 'full');
});

test('nothing changed: nothing to release', () => {
  assert.equal(chooseTier(base, change()).tier, 'none');
});

test('icons and texts open no example', () => {
  const t = chooseTier(
    base,
    change({ 'public/icons/icon.svg': 'x', 'src/ui/locales/de.json': 'y' }),
  );
  assert.equal(t.tier, 'app');
  assert.deepEqual(t.keys, []);
});

test('changed example designs check those examples only', () => {
  const t = chooseTier(base, change({ 'src/core/starter-more.js': 'x' }, { lion: '9' }));
  assert.equal(t.tier, 'data');
  assert.deepEqual(t.keys, ['lion']);
});

test('starter data that changes no example needs no example opened', () => {
  assert.equal(chooseTier(base, change({ 'src/core/starter-more.js': 'x' })).tier, 'app');
});

test('code checks everything, also a new or removed file', () => {
  assert.equal(chooseTier(base, change({ 'src/core/pattern.js': 'x' })).tier, 'full');
  assert.equal(chooseTier(base, change({ 'src/ui/app.js': 'x' })).tier, 'full');
  assert.equal(chooseTier(base, change({ 'src/core/new.js': 'x' })).tier, 'full');
  const { 'src/ui/app.js': _gone, ...rest } = base.sources;
  assert.equal(chooseTier(base, { sources: rest, examples: base.examples }).tier, 'full');
});
