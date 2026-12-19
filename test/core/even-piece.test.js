import test from 'node:test';
import assert from 'node:assert/strict';
import { rowsFor, tallFor, wholeRows } from '../../src/core/even-piece.js';
import { levelLoops } from '../../src/core/mesh/loops.js';
import { smoothField } from '../../src/core/mesh/smooth.js';
import { surfaceMesh } from '../../src/core/mesh/surface.js';
import { stitchPoints } from '../../src/core/geometry.js';
import { generate } from '../../src/core/pattern.js';

const tube = (id, x, y, dx, dy, r, extra = {}) => ({
  id,
  name: id,
  kind: 'tube',
  x,
  y,
  z: 0,
  r,
  end: { dx, dy, dz: 0, r },
  ...extra,
});
/** An L: up 14, then right 14. */
const ell = (r, corners) => [
  tube('leg', 0, 0, 0, 14, r, { corners }),
  tube('foot', 0, 14, 14, 0, r, { connectedTo: 'leg' }),
];
const piece = (corners, r = 3) => generate(ell(r, corners), {}, []).parts[0];

/** Links between neighbours in a round and to what a stitch is worked into, as share of even. */
function links(part) {
  const pts = stitchPoints(part);
  const all = [];
  let from = 0;
  for (const rd of part.rounds) {
    const n = rd.stitches.length;
    const open = rd.row && !rd.row.around;
    for (let i = 0; i < n; i++) {
      const a = pts[from + i];
      const dist = (q) => Math.hypot(a.x - q.x, a.y - q.y, a.z - q.z);
      if (n > 1 && !(open && i === n - 1)) all.push(dist(pts[from + ((i + 1) % n)]));
      for (const p of a.parents) {
        if (p >= 0) all.push(dist(pts[p]) / ({ hdc: 1.5, dc: 2, tr: 3 }[a.type] || 1));
      }
    }
    from += n;
  }
  return all.sort((x, y) => x - y);
}

test('the stitch that fills a gap', () => {
  assert.deepEqual([1, 1.5, 2, 3].map(tallFor), ['sc', 'hdc', 'dc', 'tr']);
  assert.deepEqual(rowsFor(0.9), { rows: 0, top: 'sc' });
  assert.deepEqual(rowsFor(1.5), { rows: 0, top: 'hdc' });
  assert.deepEqual(rowsFor(2), { rows: 1, top: 'sc' });
  assert.deepEqual(rowsFor(2.5), { rows: 1, top: 'hdc' });
});

test('a short row covers at least 3 stitches and has no holes of one', () => {
  assert.deepEqual(wholeRows([0, 0, 1, 0, 0, 0, 0, 0]), [0, 0, 1, 1, 1, 0, 0, 0]);
  assert.deepEqual(wholeRows([1, 0, 1, 1, 0, 0, 0, 0]), [1, 1, 1, 1, 0, 0, 0, 0]);
  assert.deepEqual(wholeRows([0, 0, 0, 0]), [0, 0, 0, 0]);
});

test('the smooth field has one line per level on an L', () => {
  const solids = ell(3);
  const mesh = surfaceMesh(solids, 0.4);
  const field = smoothField(mesh, { x: 0, y: -3, z: 0 }, { x: 17, y: 14, z: 0 });
  for (let level = 0.05; level < 1; level += 0.05) {
    assert.equal(levelLoops(mesh, field, level, solids).length, 1, `level ${level}`);
  }
});

test('straight parts of an L get plain rounds in both ways', () => {
  for (const way of ['rows', 'graded']) {
    const plain = piece(way).lines.filter((l) =>
      / sc in each st around|^sc in each st/.test(l.text),
    );
    assert.ok(
      plain.some((l) => l.to - l.from >= 3),
      way,
    );
  }
});

test('even rows and graded stitches keep the stitches of an L within the limits', () => {
  for (const r of [3, 5]) {
    for (const way of ['rows', 'graded']) {
      const part = piece(way, r);
      const all = links(part);
      const outside = all.filter((d) => d < 0.77 || d > 1.34).length / all.length;
      assert.ok(outside <= 0.03, `${way} r${r}: ${outside}`);
      assert.ok(all.at(-1) < 2.5, `${way} r${r}: longest ${all.at(-1)}`);
    }
  }
});

test('every round is worked into stitches that exist, and its stitches match its tokens', () => {
  for (const way of ['rows', 'graded']) {
    const part = piece(way);
    part.rounds.forEach((rd, k) => {
      const made = rd.tokens.reduce((n, t) => n + (t === 'inc' ? 2 : 1), 0);
      assert.equal(made, rd.count, `${way} Rnd ${k + 1}`);
      assert.equal(rd.stitches.length, rd.count);
      for (const st of rd.stitches) {
        st.parents.forEach((p, j) => {
          const from = st.parentRounds ? st.parentRounds[j] : k - 1;
          assert.ok(from < k && part.rounds[from].stitches[p], `${way} Rnd ${k + 1}`);
        });
      }
    });
  }
});

test('even rows and graded stitches name their corner in the pattern', () => {
  assert.ok(piece('rows').lines.some((l) => /short rows on the outside/.test(l.text)));
  assert.ok(piece('graded').lines.some((l) => /taller stitches/.test(l.text)));
  assert.ok(piece('rows').rounds.some((rd) => rd.row && !rd.row.around));
  assert.ok(piece('graded').rounds.every((rd) => !rd.row));
});

test('closing rounds stay plain', () => {
  const last = piece('graded').rounds.filter((rd) => rd.closing);
  assert.ok(last.length);
  for (const rd of last) assert.ok(rd.tokens.every((t) => t === 'sc' || t === 'dec'));
});
