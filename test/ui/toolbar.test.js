import test from 'node:test';
import assert from 'node:assert/strict';
import { STRINGS } from '../../src/ui/strings.js';
import { STITCH_TOOLS, TOOLS } from '../../src/ui/toolbar.js';

test('every tool has its own id and key', () => {
  assert.equal(new Set(TOOLS.map((t) => t.id)).size, TOOLS.length);
  assert.equal(new Set(TOOLS.map((t) => t.key)).size, TOOLS.length);
  for (const t of TOOLS) assert.match(t.key, /^[a-z]$/);
});

test('every tool has an icon, a word, a hint and a help line', () => {
  for (const { id } of TOOLS) {
    const t = STRINGS.tools[id];
    assert.ok(t && t.icon && t.label, id);
    assert.ok(typeof t.hint === 'string' || typeof t.hint === 'function', id);
    assert.ok(STRINGS.help.articles[id].text, id);
  }
});

test('stitch tools are tools', () => {
  for (const id of STITCH_TOOLS)
    assert.ok(
      TOOLS.some((t) => t.id === id),
      id,
    );
});
