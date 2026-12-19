// The cases of an earlier trial engine, now on the product engine.
import test from 'node:test';
import assert from 'node:assert/strict';
import { MESH_GRID, meshRounds } from '../../src/core/mesh/mesh-rounds.js';
import { alignRound } from '../../src/core/mesh/stitching.js';
import {
  surfaceMesh,
  unionDistance,
  unionField,
  unionNormal,
} from '../../src/core/mesh/surface.js';
import { distanceField } from '../../src/core/shape-geometry.js';

const O = { stitchWidth: 1, stitchHeight: 1, startCount: 6 };
const ball = (x, y, z, r) => ({ x, y, z, r });
const tube = ([x, y, z], [bx, by, bz], r) => ({
  x,
  y,
  z,
  r,
  end: { dx: bx - x, dy: by - y, dz: bz - z, r },
});
const S45 = Math.SQRT1_2 * 8;
const CASES = {
  control: [[ball(0, 0, 0, 6.5), ball(0, 10, 0, 5)], { x: 0, y: -6.5, z: 0 }],
  bend45: [
    [tube([0, 0, 0], [0, 8, 0], 3), tube([0, 8, 0], [S45, 8 + S45, 0], 3)],
    { x: 0, y: -3, z: 0 },
  ],
  knee: [[tube([0, 0, 0], [0, 12, 0], 3), ball(0, 6, 2.2, 1.8)], { x: 0, y: -3, z: 0 }],
  snout: [[ball(0, 0, 0, 5), ball(0, -1, 5, 2.5)], { x: 0, y: -5, z: 0 }],
  branch: [
    [
      tube([0, -8, 0], [0, 0, 0], 3),
      tube([0, 0, 0], [5, 6, 0], 2.5),
      tube([0, 0, 0], [-5, 6, 0], 2.5),
    ],
    { x: 0, y: -11, z: 0 },
  ],
};
const run = (key) => meshRounds(...CASES[key], O);
const counts = (r) => r.rounds.map((rd) => rd.count);
const near = (actual, expected, by, what) =>
  assert.ok(Math.abs(actual - expected) <= by, `${what}: ${actual}, expected ${expected} ± ${by}`);

test('two balls on top of each other agree with the trial engine (widest 41, neck 20)', () => {
  const c = counts(run('control'));
  assert.equal(c[0], 6);
  near(Math.max(...c), 41, 2, 'widest');
  const widest = c.indexOf(Math.max(...c));
  const neck = Math.min(...c.slice(widest, c.length - 6));
  near(neck, 20, 2, 'neck');
});

test('a bend: an even tube, then inc on the outside and dec on the inside', () => {
  const r = run('bend45');
  const c = counts(r);
  assert.ok(
    c.slice(5, 11).every((n) => n === 18 || n === 19),
    `straight part: ${c}`,
  );
  assert.ok(
    r.rounds.some((rd) => rd.tokens.includes('inc') && rd.tokens.includes('dec')),
    'a round with both',
  );
});

test('a knee: a gentle bulge; a snout is a bump', () => {
  const c = counts(run('knee'));
  const straight = c[6];
  assert.ok(Math.max(...c.slice(6, -3)) - straight <= 2, `bulge: ${c}`);
  const snout = run('snout');
  near(Math.max(...counts(snout)), 37, 2, 'widest');
});

test('a Y: grown rounds cover it', () => {
  const grown = run('branch');
  assert.ok(grown.rounds.length > 10);
});

test('every round works into all stitches of the round before and makes its count', () => {
  for (const key of ['control', 'bend45', 'knee', 'snout']) {
    const { rounds } = run(key);
    rounds.forEach((rd, i) => {
      assert.equal(rd.stitches.length, rd.count);
      if (i === 0) return;
      const before = rounds[i - 1].count;
      const used = rd.tokens.reduce((n, t) => n + (t === 'dec' ? 2 : 1), 0);
      assert.equal(used, before, `${key} Rnd ${rd.index} uses ${used} of ${before}`);
      assert.ok(rd.tokens.every((t) => ['sc', 'inc', 'dec'].includes(t)));
      for (const s of rd.stitches) assert.ok(s.parents.every((p) => p >= 0 && p < before));
    });
  }
});

test('the stitches lie on the surface', () => {
  const [solids] = CASES.bend45;
  const { rounds } = run('bend45');
  const loops = rounds.slice(0, -3); // the closing rounds are drawn shrunk
  for (const rd of loops)
    for (const s of rd.stitches)
      assert.ok(Math.abs(unionDistance(solids, s.pos)) < 0.3, `Rnd ${rd.index}`);
});

test('the same piece gives the same rounds, and the copy can be changed freely', () => {
  const a = run('knee');
  a.rounds[3].stitches[0].type = 'bobble';
  const b = run('knee');
  assert.equal(b.rounds[3].stitches[0].type, 'sc');
  assert.deepEqual(counts(a), counts(b));
});

/** A flat circle of radius r at height y, as a round's line. */
function circle(r, y, samples = 96) {
  const pts = Array.from({ length: samples }, (_, i) => {
    const a = (2 * Math.PI * i) / samples;
    return { x: r * Math.cos(a), y, z: r * Math.sin(a) };
  });
  const side = 2 * r * Math.sin(Math.PI / samples);
  const cum = Array.from({ length: samples + 1 }, (_, i) => i * side);
  return { pts, cum, len: samples * side, centre: { x: 0, y, z: 0 } };
}
const onCircle = (r, n) =>
  Array.from({ length: n }, (_, i) => {
    const a = (2 * Math.PI * i) / n;
    return { x: r * Math.cos(a), y: 0, z: r * Math.sin(a) };
  });
const used = (t) => t.reduce((n, x) => n + (x === 'dec' ? 2 : 1), 0);
const made = (t) => t.reduce((n, x) => n + (x === 'inc' ? 2 : 1), 0);

test('alignRound: each stitch goes into the ones it lies over; an even round is worked evenly', () => {
  // 6 → 12 doubles: inc in each. 12 → 18: an inc in every other stitch. Same size: all sc.
  assert.deepEqual(alignRound(onCircle(1, 6), circle(2, 1), 12).tokens, Array(6).fill('inc'));
  const grow = alignRound(onCircle(2, 12), circle(3, 1), 18).tokens;
  assert.equal(grow.filter((t) => t === 'inc').length, 6);
  assert.ok(
    grow.every((t, i) => t !== 'inc' || grow[(i + 1) % 12] !== 'inc'),
    grow.join(','),
  );
  assert.deepEqual(alignRound(onCircle(3, 18), circle(3, 1), 18).tokens, Array(18).fill('sc'));
  // Shrinking on one side only: the decreases are on that side, every stitch is used.
  const lopsided = onCircle(3, 18).map((p) => (p.x > 0 ? { ...p, x: p.x * 1.6 } : p));
  const t = alignRound(lopsided, circle(3, 1), 16).tokens;
  assert.equal(used(t), 18);
  assert.equal(made(t), 16);
});

test('speed: a bend in well under half a second (Node)', () => {
  const [solids, start] = CASES.bend45;
  const moved = solids.map((s) => ({ ...s, x: s.x + 0.01 })); // not cached
  const t = performance.now();
  meshRounds(moved, { ...start, x: start.x + 0.01 }, O);
  const ms = performance.now() - t;
  assert.ok(ms < 400, `${ms.toFixed(0)} ms`);
});

test('the surface is closed: every edge belongs to two triangles (no holes where the grid is skipped)', () => {
  for (const key of ['bend45', 'snout', 'branch']) {
    const { tris } = surfaceMesh(CASES[key][0], MESH_GRID);
    const edges = new Map();
    for (const t of tris)
      for (let e = 0; e < 3; e++) {
        const [a, b] = [t[e], t[(e + 1) % 3]].sort((x, y) => x - y);
        edges.set(`${a},${b}`, (edges.get(`${a},${b}`) || 0) + 1);
      }
    assert.ok(
      [...edges.values()].every((n) => n === 2),
      key,
    );
  }
});

test('rough (while dragging): close to the full rounds', () => {
  for (const key of ['control', 'bend45', 'knee', 'snout']) {
    const full = counts(run(key));
    const rough = meshRounds(...CASES[key], { ...O, rough: true });
    near(rough.rounds.length, full.length, 2, `${key} rounds`);
    near(Math.max(...counts(rough)), Math.max(...full), 3, `${key} widest`);
  }
});

test('unionField, which skips far shapes, equals the plain minimum over every shape', () => {
  for (const solids of Object.values(CASES).map(([s]) => s)) {
    const fields = solids.map(distanceField);
    const f = unionField(solids);
    for (let i = 0; i < 2000; i++) {
      const [x, y, z] = [Math.sin(i) * 15, Math.cos(i * 1.7) * 15, Math.sin(i * 0.3) * 15];
      assert.equal(f(x, y, z), Math.min(...fields.map((g) => g(x, y, z))));
    }
  }
});

test('unionNormal is the union gradient, at seams between shapes too', () => {
  const e = 1e-5;
  for (const solids of Object.values(CASES).map(([s]) => s)) {
    const f = unionField(solids);
    for (let i = 0; i < 300; i++) {
      const p = { x: Math.sin(i) * 12, y: Math.cos(i * 1.7) * 12 + 2, z: Math.sin(i * 0.3) * 12 };
      const g = {
        x: f(p.x + e, p.y, p.z) - f(p.x - e, p.y, p.z),
        y: f(p.x, p.y + e, p.z) - f(p.x, p.y - e, p.z),
        z: f(p.x, p.y, p.z + e) - f(p.x, p.y, p.z - e),
      };
      const l = Math.hypot(g.x, g.y, g.z);
      if (l < 1.9 * e) continue; // on a seam itself the gradient isn't defined
      const n = unionNormal(solids, p);
      for (const k of ['x', 'y', 'z']) near(n[k], g[k] / l, 1e-3, k);
    }
  }
  // Exactly between two equal balls the numerical normal is used: it mixes both.
  const pair = [ball(-3, 0, 0, 4), ball(3, 0, 0, 4)];
  const n = unionNormal(pair, { x: 0, y: 5, z: 0 });
  near(n.x, 0, 1e-6, 'x');
  near(n.y, 1, 1e-6, 'y');
});
