import test from 'node:test';
import assert from 'node:assert/strict';
import { starterProject } from '../../src/core/starters.js';
import { toPatternInput } from '../../src/core/project.js';
import { generate } from '../../src/core/pattern.js';
import { stitchPoints } from '../../src/core/geometry.js';
import {
  bodyPoints,
  bodyVolume,
  buildCloth,
  defaultStuffing,
  insideShares,
  setFill,
  volumeOf,
  stepCloth,
  surfaceOf,
} from '../../src/core/cloth.js';

const pointsOf = (result) => new Map(result.parts.map((p) => [p.id, stitchPoints(p)]));
/** A cloth of these balls (or a starter), every piece stuffed firmly unless `options` say else. */
function clothOf(balls, options) {
  const result = Array.isArray(balls) ? generate(balls) : balls;
  const cloth = buildCloth(result.parts, pointsOf(result), { stuffing: () => 0.5, ...options });
  return { result, cloth };
}
function starter(key) {
  let n = 0;
  const p = starterProject(key, { newId: () => `id${n++}`, now: 'x' });
  const { balls, options, edits, colors } = toPatternInput(p);
  return generate(balls, options, edits, colors);
}
const run = (cloth, steps) => {
  for (let i = 0; i < steps; i++) stepCloth(cloth);
};
const centre = (pts) => {
  const s = pts.reduce((a, p) => ({ x: a.x + p.x, y: a.y + p.y, z: a.z + p.z }), {
    x: 0,
    y: 0,
    z: 0,
  });
  return { x: s.x / pts.length, y: s.y / pts.length, z: s.z / pts.length };
};
const top = (cloth) => {
  let y = -Infinity;
  for (let i = 1; i < cloth.pos.length; i += 3) y = Math.max(y, cloth.pos[i]);
  return y;
};
const BALL = [{ id: 'a', name: 'Ball', x: 0, y: 0, z: 0, r: 6 }];

test('unstuffed and without gravity, the designed toy stays as it is', () => {
  const { cloth } = clothOf(BALL);
  cloth.gravity = false;
  setFill(cloth, 'a', 0);
  const before = Float64Array.from(cloth.pos);
  run(cloth, 120);
  const moved = Math.max(...cloth.pos.map((v, i) => Math.abs(v - before[i])));
  assert.ok(moved < 0.05, `moved ${moved}`);
});

test('a stuffed ball stays round and reaches its volume', () => {
  const { cloth } = clothOf(BALL);
  cloth.gravity = false;
  const v0 = cloth.bodies[0].volume0;
  assert.ok(Math.abs(v0 - (4 / 3) * Math.PI * 6 ** 3) / v0 < 0.1, `designed volume ${v0}`);
  run(cloth, 300);
  const ratio = bodyVolume(cloth, 'a') / v0;
  assert.ok(Math.abs(ratio - volumeOf(0.5)) < 0.05 * volumeOf(0.5), `volume ×${ratio}`);
  const pts = bodyPoints(cloth, 'a');
  const c = centre(pts);
  const rs = pts.map((p) => Math.hypot(p.x - c.x, p.y - c.y, p.z - c.z));
  const mean = rs.reduce((a, r) => a + r, 0) / rs.length;
  const spread = Math.sqrt(rs.reduce((a, r) => a + (r - mean) ** 2, 0) / rs.length) / mean;
  assert.ok(spread < 0.05, `spread ${spread}`);
  assert.ok(Math.hypot(c.x, c.y, c.z) < 0.1, 'it does not drift away');
});

test('more stuffing, more volume: Lightly < Firmly < Very firmly', () => {
  assert.equal(volumeOf(0), 1, 'lightly: the designed volume');
  assert.equal(volumeOf(1), 1.25);
  const volumes = [0, 0.5, 1].map((firm) => {
    const { cloth } = clothOf(BALL, { stuffing: () => firm });
    cloth.gravity = false;
    run(cloth, 200);
    return bodyVolume(cloth, 'a');
  });
  assert.ok(volumes[0] < volumes[1] && volumes[1] < volumes[2], volumes.join(' < '));
});

test('a stuffed tube bulges in the middle', () => {
  const tube = [
    { id: 't', name: 'Tube', x: 0, y: 0, z: 0, r: 4, end: { dx: 0, dy: 14, dz: 0, r: 4 } },
  ];
  const { result, cloth } = clothOf(tube, { stuffing: () => 1 });
  cloth.gravity = false;
  const designed = pointsOf(result).get('t');
  const middle = Math.round(result.parts[0].rounds.length / 2);
  /** Mean distance of the middle round's stitches from its centre. */
  const radius = (pts) => {
    const ring = pts.filter((_, i) => designed[i].round === middle);
    const c = centre(ring);
    return ring.reduce((a, p) => a + Math.hypot(p.x - c.x, p.z - c.z), 0) / ring.length;
  };
  const before = radius(designed);
  run(cloth, 300);
  const after = radius(bodyPoints(cloth, 't'));
  assert.ok(after > before * 1.02, `radius ${before} → ${after}`);
});

test('sewn-on parts stay where they are sewn on', () => {
  const result = starter('teddy');
  const { cloth } = clothOf(result);
  cloth.gravity = false;
  const designed = pointsOf(result);
  run(cloth, 300);
  for (const part of result.parts.filter((p) => p.attachment)) {
    const host = part.attachment.hostId;
    const was = centre(designed.get(part.id));
    const wasHost = centre(designed.get(host));
    const now = centre(bodyPoints(cloth, part.id));
    const nowHost = centre(bodyPoints(cloth, host));
    const moved = Math.hypot(
      now.x - nowHost.x - (was.x - wasHost.x),
      now.y - nowHost.y - (was.y - wasHost.y),
      now.z - nowHost.z - (was.z - wasHost.z),
    );
    assert.ok(moved < 1.5, `${part.name} moved ${moved}`);
  }
});

/** Stands on the table: its top sinks less than 3 stitches. */
function stands(key) {
  const { cloth } = clothOf(starter(key));
  const before = top(cloth);
  run(cloth, 600);
  assert.ok(top(cloth) > before - 3, `${key}: top ${before} → ${top(cloth)}`);
}

// Weighed by yarn alone the horse's head tips it forward; the stuffing in its body holds it.
test('on the table: the standing horse stands', () => stands('standingHorse'));

test('on the table: the teddy stands, a big head put forward tips over', () => {
  stands('teddy');
  const { cloth } = clothOf([
    { id: 'b', name: 'Body', x: 0, y: 5, z: 0, r: 5 },
    { id: 'h', name: 'Head', x: 0, y: 11, z: 6, r: 6 },
  ]);
  const before = top(cloth);
  run(cloth, 600);
  assert.ok(top(cloth) < before - 3, `tipped: top ${before} → ${top(cloth)}`);
});

test('nothing on the table goes below it, and nothing runs away in 2000 steps', () => {
  const { cloth } = clothOf(starter('horse'));
  run(cloth, 2000);
  const pos = [...cloth.pos];
  assert.ok(pos.every(Number.isFinite));
  for (let i = 1; i < pos.length; i += 3) assert.ok(pos[i] > cloth.floor - 0.01);
  assert.ok(Math.max(...pos.map(Math.abs)) < 200);
});

test('a piece is stuffed as firmly as its marks say, else not; an empty ball slumps on the table', () => {
  assert.equal(defaultStuffing({ stuff: { at: [3], firm: 0.7 } }), 0.7);
  assert.equal(defaultStuffing({ stuff: null }), null);
  assert.equal(defaultStuffing({ stuff: { at: [], firm: 0.5 } }), null, 'not stuffed');
  const plainCloth = (balls) => {
    const result = generate(balls);
    return buildCloth(result.parts, pointsOf(result));
  };
  assert.equal(plainCloth(BALL).bodies[0].fill, null, 'not stuffed: soft');
  const STUFFED = [{ ...BALL[0], stuff: { at: [9], firm: 0.5 } }];
  assert.equal(plainCloth(STUFFED).bodies[0].fill, 1);
  assert.equal(plainCloth(STUFFED).bodies[0].stuffing, 0.5);
  const tops = [1, null].map((fill) => {
    const { cloth } = clothOf(BALL);
    setFill(cloth, 'a', fill);
    run(cloth, 600);
    return top(cloth);
  });
  assert.ok(tops[0] > 5.5, `stuffed: top at ${tops[0]}`);
  assert.ok(tops[1] < 3, `empty: top at ${tops[1]}`);
});

test('the fabric does not set the toy turning on its own', () => {
  const { cloth } = clothOf(starter('teddy'));
  cloth.gravity = false;
  run(cloth, 120);
  // Each stitch by its weight (yarn and the stuffing inside it), about the middle of the weight.
  const { inv, pos, vel } = cloth;
  let [m, cx, cz] = [0, 0, 0];
  for (let i = 0; i < inv.length; i++) {
    m += 1 / inv[i];
    cx += pos[3 * i] / inv[i];
    cz += pos[3 * i + 2] / inv[i];
  }
  [cx, cz] = [cx / m, cz / m];
  let spin = 0;
  for (let i = 0; i < inv.length; i++) {
    const [x, z] = [pos[3 * i] - cx, pos[3 * i + 2] - cz];
    spin += (x * vel[3 * i + 2] - z * vel[3 * i]) / inv[i];
  }
  assert.ok(Math.abs(spin) < 10, `turning ${spin}`);
});

test('surfaceOf: closed, built up stitch by stitch, open edges only through their middles', () => {
  const result = starter('teddy');
  const points = pointsOf(result);
  for (const part of result.parts) {
    const pts = points.get(part.id);
    const { tris, trisEnd, extras } = surfaceOf(part, pts);
    const edges = new Map();
    for (let k = 0; k < tris.length; k += 3)
      for (let m = 0; m < 3; m++) {
        const key = `${tris[k + m]},${tris[k + ((m + 1) % 3)]}`;
        edges.set(key, (edges.get(key) || 0) + 1);
      }
    for (const [key, n] of edges) {
      const [a, b] = key.split(',');
      assert.equal(n, 1, `${part.name}: edge ${key} twice`);
      assert.equal(edges.get(`${b},${a}`), 1, `${part.name}: edge ${key} has no other side`);
    }
    assert.equal(extras.length, (part.start === 'ring') + !!part.closed);
    assert.equal(trisEnd.length, pts.length);
    assert.equal(trisEnd.at(-1), tris.length / 3);
    const end = pts.length + extras.length - 1;
    for (let i = 0; i < pts.length; i++) {
      if (i) assert.ok(trisEnd[i] >= trisEnd[i - 1]);
      for (let k = 0; k < 3 * trisEnd[i]; k++) {
        const c = tris[k];
        const made =
          c < pts.length ? c <= i : c !== end || part.closed !== true || i === pts.length - 1;
        assert.ok(made || c < 0, `${part.name}: stitch ${i} shows corner ${c}`);
      }
    }
  }
});

test('the stuffing weighs: most where a piece is widest, as far as it is stuffed', () => {
  const result = generate(BALL);
  const pts = stitchPoints(result.parts[0]);
  const rounds = [];
  pts.forEach((p, i) => {
    if (!i || p.round !== pts[i - 1].round) rounds.push({ s: i, e: i + 1 });
    else rounds[rounds.length - 1].e = i + 1;
  });
  const share = insideShares(pts, rounds);
  assert.ok(Math.abs(share.reduce((a, v) => a + v, 0) - 1) < 1e-9, 'the shares add up to 1');
  const middle = rounds[Math.floor(rounds.length / 2)];
  const roundShare = (rd) => share.slice(rd.s, rd.e).reduce((a, v) => a + v, 0);
  assert.ok(roundShare(middle) > 5 * roundShare(rounds[0]), 'the middle round holds the most');

  const { cloth } = clothOf(BALL);
  const body = cloth.bodies[0];
  const weight = (k) => 1 / cloth.inv[body.from + k];
  assert.ok(weight(middle.s) > weight(0) && weight(0) > 1, 'stuffed: heavier than yarn alone');
  setFill(cloth, body.partId, null);
  assert.equal(weight(middle.s), 1, 'not stuffed: yarn alone');
});
