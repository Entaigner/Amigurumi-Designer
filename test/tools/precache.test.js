import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { buildServiceWorker, computeVersion } from '../../tools/vite-plugin-precache.js';

const template = await readFile(new URL('../../src/sw.js', import.meta.url), 'utf8');

test('buildServiceWorker replaces both placeholders', () => {
  const out = buildServiceWorker(template, ['assets/a.js', 'index.html'], 'abc123');
  assert.ok(!out.includes('__VERSION__'));
  assert.ok(!out.includes('__PRECACHE__'));
  assert.match(out, /const VERSION = "abc123";/);
  assert.match(out, /const PRECACHE = \["assets\/a\.js","index\.html"\];/);
});

test('built service worker parses as JavaScript', () => {
  const out = buildServiceWorker(template, ['x.js'], 'v1');
  assert.doesNotThrow(() => new Function(out));
});

test('buildServiceWorker throws when a placeholder is missing', () => {
  assert.throws(() => buildServiceWorker('const V = __VERSION__;', [], 'v'), /__PRECACHE__/);
  assert.throws(() => buildServiceWorker('const P = __PRECACHE__;', [], 'v'), /__VERSION__/);
});

test('computeVersion is deterministic and order-independent', () => {
  const a = { name: 'a.js', content: 'one' };
  const b = { name: 'b.js', content: 'two' };
  assert.equal(computeVersion([a, b]), computeVersion([b, a]));
  assert.match(computeVersion([a]), /^[0-9a-f]{12}$/);
});

test('computeVersion changes when content or names change', () => {
  const base = computeVersion([{ name: 'a.js', content: 'one' }]);
  assert.notEqual(computeVersion([{ name: 'a.js', content: 'two' }]), base);
  assert.notEqual(computeVersion([{ name: 'b.js', content: 'one' }]), base);
});
