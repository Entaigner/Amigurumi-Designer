import assert from 'node:assert/strict';
import { test } from 'node:test';
import { generate } from '../../src/core/pattern.js';
import { stitchPoints } from '../../src/core/geometry.js';
import { countFit } from '../../src/core/stitch-limits.js';
import { unionDistance } from '../../src/core/mesh/surface.js';
import { HEIGHT } from '../../src/core/stitches.js';

const tube = (name, x, y, dx, dy, extra = {}) => ({
  id: name,
  name,
  x,
  y,
  z: 0,
  r: 1,
  end: { dx, dy, dz: 0, r: 1 },
  ...extra,
});
const arch = (corners) => [
  tube('a', 4, 9, 0, 4, { corners }),
  tube('b', 4.086, 13.086, 2.828, 2.828, { connectedTo: 'a' }),
  tube('c', 9.914, 13.086, -2.828, 2.828, { connectedTo: 'b' }),
  tube('d', 10, 9, 0, 4, { connectedTo: 'c' }),
];
function ratios(part) {
  const pts = stitchPoints(part);
  const out = [];
  let s = 0;
  for (const rd of part.rounds) {
    const n = rd.stitches.length;
    for (let i = 0; i < n; i++) {
      if (!(rd.row && !rd.row.around && i === n - 1)) {
        const [a, b] = [pts[s + i], pts[s + ((i + 1) % n)]];
        out.push(Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z));
      }
      for (const p of pts[s + i].parents) {
        if (p < 0) continue;
        const [a, b] = [pts[s + i], pts[p]];
        // An inc or dec also reaches half a stitch sideways.
        const up = HEIGHT[a.type] || 1;
        const even = a.type === 'inc' || a.type === 'dec' ? Math.hypot(up, 0.5) : up;
        out.push(Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) / even);
      }
    }
    s += n;
  }
  return out;
}

for (const corners of ['rows', 'bump']) {
  test(`stitches keep within the limits on the arch: ${corners}`, () => {
    const [p] = generate(arch(corners)).parts;
    const r = ratios(p).sort((x, y) => x - y);
    assert.ok(r[0] > 0.8 * 0.95 && r.at(-1) < 1.3 * 1.05, `${r[0]} … ${r.at(-1)}`);
  });
}

test('stitches stay on the drawn shape, whatever the limits; stitch counts follow from the shape', () => {
  for (const corners of ['rows', 'bump']) {
    for (const limits of [
      {},
      { stitchMin: 0.55, stitchMax: 1.6 },
      { stitchMin: 0.95, stitchMax: 1.05 },
    ]) {
      const balls = arch(corners);
      const [p] = generate(balls, limits).parts;
      const off = Math.max(
        ...p.rounds.flatMap((r) => r.stitches.map((st) => Math.abs(unionDistance(balls, st.pos)))),
      );
      assert.ok(off < 0.1, `${corners} ${JSON.stringify(limits)}: ${off}`);
    }
  }
  const counts = generate(arch('rows')).parts[0].rounds.map((r) => r.stitches.length);
  assert.ok(Math.max(...counts) > 6, counts.join(','));
});

test('tighter limits warn', () => {
  const tight = generate(arch('bump'), { stitchMin: 0.95, stitchMax: 1.05 }).parts[0];
  assert.ok(
    tight.warnings.some((w) => /past your limits/.test(w)),
    tight.warnings.join('\n'),
  );
});

test('a round neither too far apart nor too close: another count when 6s do not fit', () => {
  const o = { stitchWidth: 1, stitchHeight: 1, snap: 6, startCount: 6 };
  assert.equal(countFit(6, 1, o), 6);
  assert.equal(countFit(6, 1.4, o), 9);
});
