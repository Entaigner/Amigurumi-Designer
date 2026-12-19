import test from 'node:test';
import assert from 'node:assert/strict';
import {
  migrateViewState,
  safeStart,
  VIEW_KEYS,
  VIEW_STATE_VERSION,
} from '../../src/ui/safe-start.js';

function memory(init = {}) {
  const m = new Map(Object.entries(init));
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: (k) => m.delete(k),
    dump: () => Object.fromEntries(m),
  };
}
const PROJECT = 'amigurumi-designer/project';

test('view settings of another version are dropped, designs are kept', () => {
  const store = memory({ [VIEW_KEYS[0]]: '{"panels":{}}', [PROJECT]: '{"x":1}' });
  assert.equal(migrateViewState(store), true);
  assert.equal(store.getItem(VIEW_KEYS[0]), null);
  assert.equal(store.getItem(PROJECT), '{"x":1}');
  store.setItem(VIEW_KEYS[0], '{"panels":{}}');
  assert.equal(migrateViewState(store), false, 'same version: kept');
  assert.equal(store.getItem(VIEW_KEYS[0]), '{"panels":{}}');
  assert.equal(store.getItem('amigurumi-designer/view-version'), String(VIEW_STATE_VERSION));
});

test('a failed start puts the view settings aside and loads once more, then reports', () => {
  const store = memory({ [VIEW_KEYS[0]]: 'layout', [PROJECT]: 'design' });
  const session = memory();
  const calls = [];
  const env = {
    store,
    session,
    reload: () => calls.push('reload'),
    report: () => calls.push('report'),
  };
  const fail = () => {
    throw new Error('boom');
  };
  const quiet = console.error;
  console.error = () => {};
  try {
    safeStart(fail, env);
    assert.deepEqual(calls, ['reload']);
    assert.equal(store.getItem(VIEW_KEYS[0]), null);
    assert.equal(store.getItem(`${VIEW_KEYS[0]}/backup`), 'layout');
    assert.equal(store.getItem(PROJECT), 'design');
    safeStart(fail, env);
    assert.deepEqual(calls, ['reload', 'report'], 'no reload loop');
    safeStart(() => {}, env);
    safeStart(fail, env);
    assert.deepEqual(calls, ['reload', 'report', 'reload'], 'a good start resets the retry');
  } finally {
    console.error = quiet;
  }
});

test('every saved setting is kept under the one name amigurumi-designer/', async () => {
  const { readdir, readFile } = await import('node:fs/promises');
  const dir = new URL('../../src/', import.meta.url);
  const files = (await readdir(dir, { recursive: true })).filter((f) => f.endsWith('.js'));
  for (const f of files) {
    const text = await readFile(new URL(f.replaceAll('\\', '/'), dir), 'utf8');
    assert.ok(!text.includes('amigurumi-demos/'), f);
  }
  assert.ok(VIEW_KEYS.every((k) => k.startsWith('amigurumi-designer/')));
});
