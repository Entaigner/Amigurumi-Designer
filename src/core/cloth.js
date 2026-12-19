/**
 * The crocheted toy as a soft fabric: every stitch is a point, held to its
 * neighbours in the round and to the stitches it is worked into; stuffing keeps each piece's
 * inside at a volume; sewn-on parts are held to their host; gravity puts the toy on a table.
 * Position-based dynamics (XPBD, small substeps). The designed shape is the shape at rest.
 * @module core/cloth
 */
import { endPoint, startPoint } from './geometry.js';

/**
 * @typedef {import('./parts.js').Part} Part
 * @typedef {import('./geometry.js').StitchPoint} StitchPoint
 * @typedef {import('./vector.js').Vec3} Vec3
 *
 * @typedef {object} Body one part
 * @property {string} partId
 * @property {number} from its first point in the cloth
 * @property {number} count its stitches (a centre and an end point may follow)
 * @property {Int32Array} tris triangles of its surface; -1 / -2 = the middle of its open start / end
 * @property {number[]} startRing points of round 1 (for an open start's middle)
 * @property {number[]} endRing points of the last round (for an open end's middle)
 * @property {number} volume0 designed volume
 * @property {number} stuffing how firmly it is stuffed (0…1)
 * @property {number|null} fill how far it is stuffed (0…1); null = not stuffed, soft
 * @property {Float64Array} share how much of its inside lies at each stitch ({@link insideShares})
 *
 * @typedef {object} Surface a part's surface in its own numbering (see {@link surfaceOf})
 * @property {Vec3[]} extras points after the stitches: the centre (magic ring), the end (closed)
 * @property {Int32Array} tris
 * @property {number[]} startRing
 * @property {number[]} endRing
 * @property {Int32Array} trisEnd per stitch: how many triangles are complete once it is made
 *
 * @typedef {object} Cloth
 * @property {Float64Array} pos x, y, z per point
 * @property {Float64Array} prev positions at the start of the substep
 * @property {Float64Array} vel
 * @property {Float64Array} inv inverse mass per point (0 = held still)
 * @property {{a: Int32Array, b: Int32Array, rest: Float64Array, compliance: Float64Array}} links
 * @property {Body[]} bodies
 * @property {number} floor height of the table
 * @property {boolean} gravity
 */

/** Target volume ÷ designed volume when stuffed this firmly (0 lightly … 1 very firmly). */
export const volumeOf = (firm) => 1 + 0.25 * firm;

/**
 * Weight of the stuffing in one unit of volume, one stitch of yarn weighing 1; firmer stuffing is
 * denser. Rough (a 6 cm ball holds about as much stuffing as yarn).
 */
const stuffingWeight = (firm) => STUFFING_WEIGHT * (0.5 + firm);

/** As firmly as the piece's stuffing marks say; null without marks (not stuffed, soft). */
export const defaultStuffing = (part) => (part.stuff?.at.length ? part.stuff.firm : null);

/** Softness of the links (XPBD compliance): along the fabric, against bending, seams. */
const STRETCH = 1e-7;
const BEND = 2e-5;
const SEAM = 1e-7;
/** Seams join stitches this close to the host (stitch units), at least this many pairs. */
const SEAM_REACH = 1.5;
const SEAM_MIN = 8;
/** Substeps per step, gravity (stitch units / s²), damping (per second), table friction (0…1). */
const SUBSTEPS = 8;
const GRAVITY = 15;
const DAMPING = 2;
const FRICTION = 0.6;
/** Weight of medium-firm stuffing per unit of volume (see {@link stuffingWeight}). */
const STUFFING_WEIGHT = 0.6;

/** Parts this part is held to: its host when it is sewn on. */
function hostsOf(part) {
  return part.attachment ? [part.attachment.hostId] : [];
}

/** Stitch index ranges [start, end) of each round, in order. */
function roundRanges(pts) {
  const out = [];
  pts.forEach((p, i) => {
    if (i && p.round === pts[i - 1].round) out[out.length - 1].e = i + 1;
    else out.push({ s: i, e: i + 1 });
  });
  return out;
}

/**
 * How a part's stitches hang together, in its own numbering: stitches 0…n−1, then the centre
 * (when it starts from a magic ring) and the end point (when it is closed).
 * @param {Part} part
 * @param {StitchPoint[]} pts
 */
function structureOf(part, pts) {
  const n = pts.length;
  /** @type {Vec3[]} */
  const extras = [];
  const centre = part.start === 'ring' ? n + extras.push(startPoint(part)) - 1 : -1;
  const end = part.closed ? n + extras.push(endPoint(part)) - 1 : -2;
  const rounds = roundRanges(pts).map((rd, k) => {
    const row = part.rounds[k] && part.rounds[k].row;
    // Short rows and the round after them hang on the corner's own fabric (jointSurface).
    const joined = !!row || part.rounds[k]?.stitches.some((st) => st.parentRounds);
    return { ...rd, open: !!row && !row.around, joined };
  });
  // A short row has no stitch after its last one.
  const next = (rd, i) => (i + 1 < rd.e ? i + 1 : rd.open ? i : rd.s);
  /** @param {number} i @returns {number[]} what stitch i is worked into */
  const parentsOf = (i) => (pts[i].parents[0] === -1 ? [centre] : pts[i].parents);
  return { n, extras, centre, end, rounds, next, parentsOf };
}

/**
 * How much of a part's inside lies at each stitch: the area a round encloses, shared among its
 * stitches; the shares add up to 1 (even when no round encloses anything).
 * @param {StitchPoint[]} pts
 * @param {{s: number, e: number}[]} rounds
 * @returns {Float64Array}
 */
export function insideShares(pts, rounds) {
  const share = new Float64Array(pts.length);
  for (const rd of rounds) {
    const ring = pts.slice(rd.s, rd.e);
    const c = ring.reduce((a, p) => [a[0] + p.x, a[1] + p.y, a[2] + p.z], [0, 0, 0]);
    const [cx, cy, cz] = c.map((v) => v / ring.length);
    const area = [0, 0, 0];
    ring.forEach((p, j) => {
      const q = ring[(j + 1) % ring.length];
      const [ax, ay, az, bx, by, bz] = [p.x - cx, p.y - cy, p.z - cz, q.x - cx, q.y - cy, q.z - cz];
      area[0] += ay * bz - az * by;
      area[1] += az * bx - ax * bz;
      area[2] += ax * by - ay * bx;
    });
    share.fill(Math.hypot(...area) / 2 / ring.length, rd.s, rd.e);
  }
  const sum = share.reduce((a, v) => a + v, 0);
  return sum > 0 ? share.map((v) => v / sum) : share.fill(1 / pts.length);
}

/** Range of a round as a list of indices. */
const range = (rd) => Array.from({ length: rd.e - rd.s }, (_, j) => rd.s + j);

/**
 * The surface of a part over its stitches, in its own numbering (see {@link structureOf}); -1 /
 * -2 stand for the middle of its open start / end. Facing outwards, ordered by the stitch that
 * completes each triangle.
 * @param {Part} part
 * @param {StitchPoint[]} pts
 * @returns {Surface}
 */
export function surfaceOf(part, pts) {
  const { n, extras, centre, end, rounds, next, parentsOf } = structureOf(part, pts);
  const tris = [];
  tris.push(...(part.jointSurface || []));
  for (const [k, rd] of rounds.entries()) {
    if (rd.joined) continue;
    for (let i = rd.s; i < rd.e; i++) {
      const nx = next(rd, i);
      const ps = parentsOf(i);
      // The band between this round and the one below (or the start).
      const below = k ? rounds[k - 1] : null;
      const pl = k ? ps[ps.length - 1] : centre;
      const pf = k ? parentsOf(nx)[0] : centre;
      // Same turn as the fan below: the quad a, a′, b′, b split into (a, a′, b′) and (b′, b, a).
      tris.push(nx, i, pl);
      // A decrease is worked into several stitches: the fabric under it.
      for (let q = 1; q < ps.length; q++) tris.push(ps[q - 1], ps[q], i);
      if (below) {
        let a = pl;
        for (let guard = below.e - below.s; a !== pf && guard > 0; guard--) {
          const an = next(below, a);
          tris.push(a, an, nx);
          a = an;
        }
      }
    }
  }
  const last = rounds[rounds.length - 1];
  for (let i = last.s; i < last.e; i++) tris.push(i, next(last, i), end);

  const startRing = range(rounds[0]);
  const endRing = range(last);
  const pos = Float64Array.from([...pts, ...extras].flatMap((p) => [p.x, p.y, p.z]));
  if (signedVolume(pos, tris, startRing, endRing) < 0) {
    // Rounds run the other way round: turn every triangle over.
    for (let t = 0; t < tris.length; t += 3)
      [tris[t + 1], tris[t + 2]] = [tris[t + 2], tris[t + 1]];
  }
  // The stitch that completes a triangle: the centre is there from the start, the end point
  // comes with the last stitch, the middle of an open edge needs nothing.
  const madeBy = (c) => (c === centre ? 0 : c === end ? n - 1 : Math.max(c, 0));
  const order = Array.from({ length: tris.length / 3 }, (_, t) => t);
  const need = order.map((t) =>
    Math.max(madeBy(tris[3 * t]), madeBy(tris[3 * t + 1]), madeBy(tris[3 * t + 2])),
  );
  order.sort((x, y) => need[x] - need[y] || x - y);
  const sorted = Int32Array.from(
    order.flatMap((t) => [tris[3 * t], tris[3 * t + 1], tris[3 * t + 2]]),
  );
  const trisEnd = new Int32Array(n);
  let t = 0;
  for (let i = 0; i < n; i++) {
    while (t < order.length && need[order[t]] <= i) t++;
    trisEnd[i] = t;
  }
  return { extras, tris: sorted, startRing, endRing, trisEnd };
}

/**
 * @param {Part[]} parts
 * @param {Map<string, StitchPoint[]>} points by part id
 * @param {{stuffing?: (part: Part) => number|null}} [options] how firmly each part is stuffed
 *   (0…1; null: not stuffed)
 * @returns {Cloth}
 */
export function buildCloth(parts, points, { stuffing = defaultStuffing } = {}) {
  const xyz = [];
  const la = [];
  const lb = [];
  const lc = [];
  const link = (a, b, compliance) => {
    if (a !== b) (la.push(a), lb.push(b), lc.push(compliance));
  };
  /** @type {Body[]} */
  const bodies = [];
  const offsets = new Map();

  for (const part of parts) {
    const pts = points.get(part.id) || [];
    if (!pts.length) continue;
    const from = xyz.length / 3;
    offsets.set(part.id, from);
    const { n, extras, end, rounds, next, parentsOf } = structureOf(part, pts);
    for (const p of [...pts, ...extras]) xyz.push(p.x, p.y, p.z);
    const at = (i) => (i < 0 ? i : from + i);
    for (const rd of rounds) {
      for (let i = rd.s; i < rd.e; i++) {
        const nx = next(rd, i);
        if (rd.e - rd.s > 2 || nx > i) link(at(i), at(nx), STRETCH);
        if (rd.e - rd.s > 3) link(at(i), at(next(rd, nx)), BEND);
        const ps = parentsOf(i);
        for (const p of ps) if (p >= 0) link(at(i), at(p), STRETCH);
        const gp = ps[0] >= 0 && ps[0] < n ? parentsOf(ps[0])[0] : -1;
        if (gp >= 0) link(at(i), at(gp), BEND);
      }
    }
    const last = rounds[rounds.length - 1];
    if (end >= 0) for (let i = last.s; i < last.e; i++) link(at(i), at(end), STRETCH);
    const surface = surfaceOf(part, pts);
    const firm = stuffing(part);
    bodies.push({
      partId: part.id,
      from,
      count: n,
      tris: surface.tris.map(at),
      startRing: surface.startRing.map(at),
      endRing: surface.endRing.map(at),
      volume0: 0,
      share: insideShares(pts, rounds),
      stuffing: firm ?? 0,
      fill: firm === null ? null : 1,
    });
  }

  // Seams: a part is held to its host where they touch.
  for (const part of parts) {
    const from = offsets.get(part.id);
    if (from === undefined) continue;
    const own = points.get(part.id);
    for (const hostId of hostsOf(part)) {
      const hostFrom = offsets.get(hostId);
      if (hostFrom === undefined) continue;
      const host = points.get(hostId);
      const pairs = own.map((p, i) => {
        let best = 0;
        let bestD = Infinity;
        host.forEach((q, j) => {
          const d = (p.x - q.x) ** 2 + (p.y - q.y) ** 2 + (p.z - q.z) ** 2;
          if (d < bestD) ((bestD = d), (best = j));
        });
        return { i, j: best, d: Math.sqrt(bestD) };
      });
      pairs.sort((x, y) => x.d - y.d);
      // A sewn edge and the round before it are held, even a little way off the host: no hinge.
      const least = Math.max(SEAM_MIN, 2 * (part.seam?.count ?? 0));
      pairs.forEach((pr, k) => {
        if (pr.d <= SEAM_REACH || k < least) link(from + pr.i, hostFrom + pr.j, SEAM);
      });
    }
  }

  const pos = Float64Array.from(xyz);
  const a = Int32Array.from(la);
  const b = Int32Array.from(lb);
  const rest = Float64Array.from(la, (_, k) => dist(pos, a[k], b[k]));
  const cloth = {
    pos,
    prev: Float64Array.from(pos),
    vel: new Float64Array(pos.length),
    inv: new Float64Array(pos.length / 3).fill(1),
    links: { a, b, rest, compliance: Float64Array.from(lc) },
    bodies,
    floor: Math.min(...[...points.values()].flat().map((p) => p.y)),
    gravity: true,
  };
  for (const body of bodies) {
    body.volume0 = volume(cloth, body);
    weigh(cloth, body);
  }
  return cloth;
}

/** Give each stitch of a body the weight of the stuffing (as far as it is stuffed) inside it. */
function weigh(cloth, body) {
  const stuffed = body.fill === null ? 0 : stuffingWeight(body.stuffing) * body.fill * body.volume0;
  for (let k = 0; k < body.count; k++) {
    cloth.inv[body.from + k] = 1 / (1 + Math.max(0, stuffed) * body.share[k]);
  }
}

function dist(pos, i, j) {
  return Math.hypot(
    pos[3 * i] - pos[3 * j],
    pos[3 * i + 1] - pos[3 * j + 1],
    pos[3 * i + 2] - pos[3 * j + 2],
  );
}

/** Middle of a ring of points (for the middle of an open edge). */
function middle(pos, ring) {
  const m = [0, 0, 0];
  for (const i of ring) for (let c = 0; c < 3; c++) m[c] += pos[3 * i + c];
  return m.map((v) => v / ring.length);
}

/** The positions of the three corners of each triangle, the middles of open edges filled in. */
function corner(pos, i, mids) {
  if (i >= 0) return [pos[3 * i], pos[3 * i + 1], pos[3 * i + 2]];
  return mids[-i - 1];
}

/**
 * Volume inside a surface (negative when its triangles face inwards).
 * @param {Float64Array} pos
 * @param {ArrayLike<number>} t triangles; -1 / -2 = the middle of startRing / endRing
 * @param {number[]} startRing
 * @param {number[]} endRing
 */
function signedVolume(pos, t, startRing, endRing) {
  const mids = [middle(pos, startRing), middle(pos, endRing)];
  let v = 0;
  for (let k = 0; k < t.length; k += 3) {
    const p = corner(pos, t[k], mids);
    const q = corner(pos, t[k + 1], mids);
    const r = corner(pos, t[k + 2], mids);
    v +=
      p[0] * (q[1] * r[2] - q[2] * r[1]) +
      p[1] * (q[2] * r[0] - q[0] * r[2]) +
      p[2] * (q[0] * r[1] - q[1] * r[0]);
  }
  return v / 6;
}

const volume = (cloth, body) => signedVolume(cloth.pos, body.tris, body.startRing, body.endRing);

/** Keep a body's inside at its stuffed volume (one XPBD volume constraint, stiff). */
function holdVolume(cloth, body) {
  if (body.fill === null) return;
  const { pos, inv } = cloth;
  const target = body.volume0 * (1 + body.fill * (volumeOf(body.stuffing) - 1));
  const c = volume(cloth, body) - target;
  const mids = [middle(pos, body.startRing), middle(pos, body.endRing)];
  /** @type {Map<number, number[]>} gradient per point */
  const grad = new Map();
  const addGrad = (i, g0, g1, g2) => {
    if (i < 0) {
      // The middle of an open edge is the average of its ring: each ring stitch takes a share.
      const ring = i === -1 ? body.startRing : body.endRing;
      for (const j of ring) addGrad(j, g0 / ring.length, g1 / ring.length, g2 / ring.length);
      return;
    }
    const g = grad.get(i) || [0, 0, 0];
    g[0] += g0 / 6;
    g[1] += g1 / 6;
    g[2] += g2 / 6;
    grad.set(i, g);
  };
  const t = body.tris;
  for (let k = 0; k < t.length; k += 3) {
    const [i, j, l] = [t[k], t[k + 1], t[k + 2]];
    const p = corner(pos, i, mids);
    const q = corner(pos, j, mids);
    const r = corner(pos, l, mids);
    addGrad(i, q[1] * r[2] - q[2] * r[1], q[2] * r[0] - q[0] * r[2], q[0] * r[1] - q[1] * r[0]);
    addGrad(j, r[1] * p[2] - r[2] * p[1], r[2] * p[0] - r[0] * p[2], r[0] * p[1] - r[1] * p[0]);
    addGrad(l, p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]);
  }
  let denom = 0;
  for (const [i, g] of grad) denom += inv[i] * (g[0] ** 2 + g[1] ** 2 + g[2] ** 2);
  if (denom < 1e-12) return;
  const s = -c / denom;
  for (const [i, g] of grad) {
    const w = inv[i] * s;
    pos[3 * i] += w * g[0];
    pos[3 * i + 1] += w * g[1];
    pos[3 * i + 2] += w * g[2];
  }
}

function holdLinks(cloth, h2) {
  const { pos, inv } = cloth;
  const { a, b, rest, compliance } = cloth.links;
  for (let k = 0; k < a.length; k++) {
    const i = 3 * a[k];
    const j = 3 * b[k];
    const w = inv[a[k]] + inv[b[k]];
    if (!w) continue;
    const dx = pos[i] - pos[j];
    const dy = pos[i + 1] - pos[j + 1];
    const dz = pos[i + 2] - pos[j + 2];
    const d = Math.hypot(dx, dy, dz);
    if (d < 1e-9) continue;
    const s = -(d - rest[k]) / (d * (w + compliance[k] / h2));
    const wi = s * inv[a[k]];
    const wj = s * inv[b[k]];
    pos[i] += wi * dx;
    pos[i + 1] += wi * dy;
    pos[i + 2] += wi * dz;
    pos[j] -= wj * dx;
    pos[j + 1] -= wj * dy;
    pos[j + 2] -= wj * dz;
  }
}

/**
 * Centre and angular momentum of the moving points, each by its weight.
 * @param {Cloth} cloth
 * @param {Float64Array} at positions
 * @param {(c: number) => number} velocity velocity component c (0…3n)
 */
function turning(cloth, at, velocity) {
  const { inv } = cloth;
  const c = [0, 0, 0];
  let m = 0;
  for (let i = 0; i < inv.length; i++) {
    if (!inv[i]) continue;
    m += 1 / inv[i];
    for (let k = 0; k < 3; k++) c[k] += at[3 * i + k] / inv[i];
  }
  if (!m) return { c, L: [0, 0, 0] };
  for (let k = 0; k < 3; k++) c[k] /= m;
  const L = [0, 0, 0];
  for (let i = 0; i < inv.length; i++) {
    if (!inv[i]) continue;
    const [x, y, z] = [at[3 * i] - c[0], at[3 * i + 1] - c[1], at[3 * i + 2] - c[2]];
    const w = 1 / inv[i];
    const [vx, vy, vz] = [velocity(3 * i), velocity(3 * i + 1), velocity(3 * i + 2)];
    L[0] += w * (y * vz - z * vy);
    L[1] += w * (z * vx - x * vz);
    L[2] += w * (x * vy - y * vx);
  }
  return { c, L };
}

/** a × x = b for a symmetric 3×3 matrix a (row-major), null when it can't be solved. */
function solve3(a, b) {
  const [p, q, r, , s, t, , , u] = a;
  const det = p * (s * u - t * t) - q * (q * u - t * r) + r * (q * t - s * r);
  if (Math.abs(det) < 1e-12) return null;
  const inv = [
    s * u - t * t,
    r * t - q * u,
    q * t - r * s,
    p * u - r * r,
    q * r - p * t,
    p * s - q * q,
  ];
  const [i0, i1, i2, i3, i4, i5] = inv;
  return [
    (i0 * b[0] + i1 * b[1] + i2 * b[2]) / det,
    (i1 * b[0] + i3 * b[1] + i4 * b[2]) / det,
    (i2 * b[0] + i4 * b[1] + i5 * b[2]) / det,
  ];
}

/**
 * The fabric's own pulls can't turn the toy, but solving them one after the other along the
 * spiral of the rounds does a little each substep. Turn the moving points back by that much.
 * @param {Cloth} cloth
 * @param {number[]} L0 angular momentum before the pulls were solved
 * @param {number} h substep (seconds)
 */
function keepTurning(cloth, L0, h) {
  const { pos, prev, inv } = cloth;
  const { c, L } = turning(cloth, pos, (k) => (pos[k] - prev[k]) / h);
  const I = [0, 0, 0, 0, 0, 0, 0, 0, 0];
  for (let i = 0; i < inv.length; i++) {
    if (!inv[i]) continue;
    const [x, y, z] = [pos[3 * i] - c[0], pos[3 * i + 1] - c[1], pos[3 * i + 2] - c[2]];
    const m = 1 / inv[i];
    I[0] += m * (y * y + z * z);
    I[4] += m * (x * x + z * z);
    I[8] += m * (x * x + y * y);
    I[1] -= m * x * y;
    I[2] -= m * x * z;
    I[5] -= m * y * z;
  }
  [I[3], I[6], I[7]] = [I[1], I[2], I[5]];
  const w = solve3(I, [L0[0] - L[0], L0[1] - L[1], L0[2] - L[2]]);
  if (!w) return;
  for (let i = 0; i < inv.length; i++) {
    if (!inv[i]) continue;
    const [x, y, z] = [pos[3 * i] - c[0], pos[3 * i + 1] - c[1], pos[3 * i + 2] - c[2]];
    pos[3 * i] += h * (w[1] * z - w[2] * y);
    pos[3 * i + 1] += h * (w[2] * x - w[0] * z);
    pos[3 * i + 2] += h * (w[0] * y - w[1] * x);
  }
}

/**
 * Move the fabric on by one step.
 * @param {Cloth} cloth
 * @param {number} [dt] seconds
 */
export function stepCloth(cloth, dt = 1 / 60) {
  const h = dt / SUBSTEPS;
  const { pos, prev, vel, inv } = cloth;
  const n = inv.length;
  const keep = Math.max(0, 1 - DAMPING * h);
  for (let sub = 0; sub < SUBSTEPS; sub++) {
    for (let i = 0; i < n; i++) {
      if (!inv[i]) continue;
      if (cloth.gravity) vel[3 * i + 1] -= GRAVITY * h;
      for (let c = 0; c < 3; c++) {
        prev[3 * i + c] = pos[3 * i + c];
        pos[3 * i + c] += vel[3 * i + c] * h;
      }
    }
    const { L } = turning(cloth, prev, (k) => vel[k]);
    holdLinks(cloth, h * h);
    for (const body of cloth.bodies) holdVolume(cloth, body);
    keepTurning(cloth, L, h);
    for (let i = 0; i < n; i++) {
      if (cloth.gravity && pos[3 * i + 1] < cloth.floor) {
        pos[3 * i + 1] = cloth.floor;
        // Friction: on the table it slides less.
        pos[3 * i] = prev[3 * i] + (pos[3 * i] - prev[3 * i]) * (1 - FRICTION);
        pos[3 * i + 2] = prev[3 * i + 2] + (pos[3 * i + 2] - prev[3 * i + 2]) * (1 - FRICTION);
      }
      for (let c = 0; c < 3; c++) vel[3 * i + c] = ((pos[3 * i + c] - prev[3 * i + c]) / h) * keep;
    }
  }
}

const bodyOf = (cloth, partId) => cloth.bodies.find((b) => b.partId === partId) || null;

/**
 * @param {Cloth} cloth
 * @param {string} partId
 * @returns {number} the volume inside the part now (0 for a part not in the cloth)
 */
export function bodyVolume(cloth, partId) {
  const body = bodyOf(cloth, partId);
  return body ? volume(cloth, body) : 0;
}

/**
 * @param {Cloth} cloth
 * @param {string} partId
 * @returns {Vec3[]} where the part's stitches are now, in crochet order
 */
export function bodyPoints(cloth, partId) {
  const body = bodyOf(cloth, partId);
  if (!body) return [];
  const p = cloth.pos;
  return Array.from({ length: body.count }, (_, k) => {
    const i = 3 * (body.from + k);
    return { x: p[i], y: p[i + 1], z: p[i + 2] };
  });
}

/**
 * How far a part is stuffed: 0…1, or null for not stuffed (soft, it can sag).
 * @param {Cloth} cloth
 * @param {string} partId
 * @param {number|null} fill
 */
export function setFill(cloth, partId, fill) {
  const body = bodyOf(cloth, partId);
  if (!body) return;
  body.fill = fill;
  weigh(cloth, body);
}
