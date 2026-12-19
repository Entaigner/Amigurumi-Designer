import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clampFloat,
  defaultLayout,
  panelsIn,
  placePanel,
  readLayout,
  setPanel,
  SIZES,
  zoneAt,
} from '../../src/ui/dock.js';

const IDS = ['tools', 'parts', 'card', 'pattern', 'shapes'];

test('the first layout: tools and parts left, the card right, the shapes below, pattern closed', () => {
  const l = defaultLayout(IDS);
  assert.deepEqual(panelsIn(l, 'left'), ['tools', 'parts']);
  assert.deepEqual(panelsIn(l, 'right'), ['card']);
  assert.deepEqual(panelsIn(l, 'bottom'), ['shapes']);
  assert.equal(l.panels.pattern.open, false);
});

test('a stored layout is checked: broken values fall back, unknown panels go, missing ones come', () => {
  assert.deepEqual(readLayout(null, IDS), defaultLayout(IDS));
  assert.deepEqual(readLayout('nonsense', IDS), defaultLayout(IDS));
  const l = readLayout(
    {
      panels: {
        parts: { dock: 'right', order: 5, open: true, folded: true },
        card: { dock: 'moon', order: 'x', open: 'yes' },
        ghost: { dock: 'left' },
      },
      size: { left: 9999, right: 'wide', bottom: 100 },
    },
    IDS,
  );
  assert.equal(l.panels.parts.dock, 'right');
  assert.equal(l.panels.parts.folded, true);
  assert.equal(l.panels.card.dock, 'right');
  assert.equal(l.panels.card.open, true);
  assert.equal(l.panels.ghost, undefined);
  assert.ok(l.panels.shapes);
  assert.equal(l.size.left, SIZES.left.max);
  assert.equal(l.size.right, SIZES.right.first);
  assert.equal(l.size.bottom, 100);
});

test('a panel moved into a dock goes before the panel it was dropped on, or at the end', () => {
  let l = defaultLayout(IDS);
  l = placePanel(l, 'card', { dock: 'left', before: 'parts' });
  assert.deepEqual(panelsIn(l, 'left'), ['tools', 'card', 'parts']);
  assert.deepEqual(panelsIn(l, 'right'), []);
  l = placePanel(l, 'pattern', { dock: 'left' });
  assert.deepEqual(panelsIn(l, 'left'), ['tools', 'card', 'parts', 'pattern']);
  assert.equal(l.panels.pattern.open, true);
});

test('a panel can float, and folded or closed panels keep their place', () => {
  let l = placePanel(defaultLayout(IDS), 'tools', { float: { x: 40, y: 50 } });
  assert.equal(l.panels.tools.dock, 'float');
  assert.equal(l.panels.tools.x, 40);
  assert.deepEqual(panelsIn(l, 'left'), ['parts']);
  l = setPanel(l, 'parts', { open: false });
  assert.deepEqual(panelsIn(l, 'left'), []);
  assert.equal(setPanel(l, 'nope', { open: true }), l);
});

test('the edges of the work area are the drop zones of the docks', () => {
  const box = { left: 0, top: 50, right: 1000, bottom: 700 };
  assert.equal(zoneAt({ x: 20, y: 300 }, box), 'left');
  assert.equal(zoneAt({ x: 980, y: 300 }, box), 'right');
  assert.equal(zoneAt({ x: 500, y: 690 }, box), 'bottom');
  assert.equal(zoneAt({ x: 20, y: 690 }, box), 'bottom');
  assert.equal(zoneAt({ x: 500, y: 300 }, box), null);
  assert.equal(zoneAt({ x: 500, y: 10 }, box), null);
});

test('a floating panel stays inside the work area', () => {
  assert.deepEqual(clampFloat({ x: -50, y: 900, w: 300, h: 300 }, { w: 800, h: 600 }), {
    x: 0,
    y: 552,
    w: 300,
    h: 300,
  });
  assert.deepEqual(clampFloat({ x: 700, y: 10, w: 2000, h: 50 }, { w: 800, h: 600 }), {
    x: 0,
    y: 10,
    w: 800,
    h: 160,
  });
});
