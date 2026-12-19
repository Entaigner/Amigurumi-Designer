import test from 'node:test';
import assert from 'node:assert/strict';
import { createId } from '../../src/core/ids.js';
import { ID_MAX } from '../../src/core/project.js';

test('ids are unique, prefixed and fit the id length limit', () => {
  const ids = Array.from({ length: 1000 }, () => createId());
  assert.equal(new Set(ids).size, ids.length);
  for (const id of ids) {
    assert.match(id, /^s-[0-9a-z]+-[0-9a-z]+-[0-9a-z]{4}$/);
    assert.ok(id.length <= ID_MAX);
  }
});
