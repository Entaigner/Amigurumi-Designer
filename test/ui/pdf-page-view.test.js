import test from 'node:test';
import assert from 'node:assert/strict';
import { gearPlace, zoomAbout } from '../../src/ui/pdf-page-view.js';

test('zoomAbout keeps the point under the fingers still, between the whole page and 4×', () => {
  const whole = { zoom: 1, pan: { x: 0, y: 0 } };
  // Zooming 2× about a point 100 px right of the middle: the page's middle moves 100 px left.
  assert.deepEqual(zoomAbout(whole, 2, 100, 0), { zoom: 2, pan: { x: -100, y: 0 } });
  const near = zoomAbout(whole, 10, 0, 50);
  assert.deepEqual(near, { zoom: 4, pan: { x: 0, y: -150 } }, 'no closer than 4×');
  assert.deepEqual(zoomAbout(near, 0.1, 30, 30), whole, 'back to the whole page, in the middle');
});

test('gearPlace: above, else below, else inside; beside a narrow box', () => {
  assert.equal(gearPlace({ x: 10, y: 100, w: 100, h: 50 }, 3), 'above');
  assert.equal(gearPlace({ x: 10, y: 5, w: 100, h: 50 }, 3), 'below');
  assert.equal(gearPlace({ x: 10, y: 5, w: 100, h: 290 }, 3), 'inside');
  assert.equal(gearPlace({ x: 10, y: 100, w: 20, h: 50 }, 3), 'side');
});
