/**
 * Meshes for one part in each view style:
 *   plush     — soft surface + a coloured dot per stitch
 *   yarn      — one yarn shape per stitch (GPU instanced) on a dark backing
 *   structure — yarn path per round + a leg from every stitch into its parent(s)
 * @module ui/scene/part-views
 */
import * as THREE from 'three';
import { surfaceOf } from '../../core/cloth.js';
import { endPoint, ringPoints, startPoint } from '../../core/geometry.js';
import { STITCHES } from '../../core/stitches.js';
import { stitchStyle } from '../stitch-style.js';
import { yarnGeometry, yarnShapeKey } from './yarn-templates.js';

/**
 * @typedef {import('../../core/parts.js').Part} Part
 * @typedef {import('../../core/geometry.js').StitchPoint} StitchPoint
 * @typedef {import('../../core/vector.js').Vec3} Vec3
 * @typedef {import('./scene.js').SceneState} SceneState
 * @typedef {object} BuildContext
 * @property {SceneState} state
 * @property {THREE.Group} group meshes are added here
 * @property {THREE.Object3D[]} pickables meshes whose instances are stitches (`userData.lookup`)
 * @property {THREE.Object3D[]} surfaces part surfaces (picking falls back to the nearest stitch)
 * @property {((n: number) => void)|null} reveal set by builders that can show only the first n
 *   stitches in crochet order (See it made); others always show the whole part
 * @property {((at: Vec3[]|null) => void)|null} deform set by builders that can follow the fabric
 *   (See it made): the part's stitches, then its centre and end points, are now `at`; null = as
 *   designed
 */

/** Segments around a part surface. */
const SURFACE_SEGMENTS = 32;
/** Surface radius factors: plush surface just inside the dots, backing inside the yarn. */
const PLUSH_SURFACE_FACTOR = 0.93;
const BACKING_FACTOR = 0.86;
/** See it made: the backing over the stitches lies this far inside them (stitch units). */
const BACKING_DEPTH = 0.5;
/** How much colours fade towards white (0…1); with stitch-type colours the yarn steps back. */
const PLUSH_FADE = 0.12;
const TYPES_FADE = 0.6;
const DIM_FADE = 0.6;
const STRUCTURE_FADE = 0.2;
const STRUCTURE_FADE_HIGHLIGHT = 0.75;
/** Darkening of the backing behind yarn and of plush dots (0…1). */
const BACKING_DARKEN = 0.25;
const DOT_DARKEN = 0.15;
/** Colour of a stitch without a yarn (never expected once colours are passed). */
const NO_YARN = '#d8d8d8';
/** Dots of highlighted rounds grow by this factor in 'shapes' mode. */
const HIGHLIGHT_GROW = 1.4;
/** Narrowest stitch drawn in the yarn view (stitch units). */
const MIN_STITCH_WIDTH = 0.4;
/** Structure view: yarn path and leg radius (stitch units), legs of bumpy stitches are thicker. */
/** Stitches farther apart than this (stitch units) are not joined by the yarn's line. */
const PATH_BREAK = 2.5;
const PATH_RADIUS = 0.08;
const PATH_SEGMENTS_PER_STITCH = 3;
const PATH_RADIAL_SEGMENTS = 5;
const BUMPY_LEG_FACTOR = 3;

const WHITE = new THREE.Color('#ffffff');
const BLACK = new THREE.Color('#000000');
const dotGeometry = new THREE.SphereGeometry(1, 10, 8);
const legGeometry = new THREE.CylinderGeometry(0.06, 0.06, 1, 5, 1, true);

/** Geometries shared by all meshes; never disposed. */
export const SHARED_GEOMETRIES = new Set([dotGeometry, legGeometry]);

const vec = (p) => new THREE.Vector3(p.x, p.y, p.z);
const lookupOf = (partId, s) => ({ partId, round: s.round, index: s.index });
const yarnColor = (state, id) => new THREE.Color(state.yarnColors.get(id) || NO_YARN);

/** The yarn most stitches of a round are crocheted in. */
function mainYarnOf(round) {
  const counts = new Map();
  for (const s of round.stitches) counts.set(s.yarn, (counts.get(s.yarn) || 0) + 1);
  let best = null;
  for (const [yarn, n] of counts) if (best === null || n > counts.get(best)) best = yarn;
  return best;
}

/**
 * Surface colour of every round: its main yarn, faded or darkened.
 * @param {SceneState} state
 * @param {Part} part
 * @param {(c: THREE.Color) => THREE.Color} adjust
 * @returns {THREE.Color[]}
 */
function roundColors(state, part, adjust) {
  return part.rounds.map((rd) =>
    tint(state, adjust(yarnColor(state, mainYarnOf(rd))), part.id, rd.index),
  );
}

function isHighlighted(state, partId, round) {
  const h = state.highlight;
  return !!h && h.partId === partId && round >= h.from && round <= h.to;
}

/** Fade colours of rounds outside the highlight. */
function tint(state, color, partId, round) {
  if (state.highlight && !isHighlighted(state, partId, round)) color.lerp(WHITE, DIM_FADE);
  return color;
}

/**
 * Surface of revolution through the rounds of a part, coloured round by round.
 * @param {Part} part
 * @param {number} factor radius scale
 * @param {THREE.Color[]} colors one per round
 * @returns {THREE.BufferGeometry}
 */
function revolve(part, factor, colors) {
  const K = SURFACE_SEGMENTS;
  const pos = [];
  const col = [];
  const idx = [];
  const p0 = startPoint(part);
  pos.push(p0.x, p0.y, p0.z);
  col.push(...colors[0].toArray());
  const whole = drawnRounds(part);
  whole.forEach((i) => {
    for (const p of ringPoints(part, part.rounds[i], K, factor).slice(0, K)) {
      pos.push(p.x, p.y, p.z);
      col.push(...colors[i].toArray());
    }
  });
  const ringStart = (i) => 1 + i * K;
  for (let k = 0; k < K; k++) idx.push(0, ringStart(0) + ((k + 1) % K), ringStart(0) + k);
  for (let i = 0; i < whole.length - 1; i++) {
    for (let k = 0; k < K; k++) {
      const a = ringStart(i) + k;
      const b = ringStart(i) + ((k + 1) % K);
      const c = ringStart(i + 1) + k;
      const d = ringStart(i + 1) + ((k + 1) % K);
      idx.push(a, b, c, b, d, c);
    }
  }
  if (part.closed) {
    const pe = endPoint(part);
    const pole = pos.length / 3;
    pos.push(pe.x, pe.y, pe.z);
    col.push(...colors[colors.length - 1].toArray());
    const s = ringStart(whole.length - 1);
    for (let k = 0; k < K; k++) idx.push(pole, s + k, s + ((k + 1) % K));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/**
 * Per stitch: top point, base point (what it is worked into), width, along and out directions.
 * @param {Part} part
 * @param {StitchPoint[]} pts
 * @param {{at: Vec3[], normals: ArrayLike<number>}|null} [now] where the stitches are now (See it
 *   made: stitches, then the centre and end points) and the surface's normals there; else as
 *   designed
 */
function stitchFrames(part, pts, now = null) {
  const tops = (now ? now.at.slice(0, pts.length) : pts).map(vec);
  const byRound = new Map();
  pts.forEach((s, i) => {
    if (!byRound.has(s.round)) byRound.set(s.round, []);
    byRound.get(s.round).push(i);
  });
  let start = vec(startPoint(part));
  if (now) {
    // The start moves with the fabric: the centre point of a magic ring, else round 1 on average.
    const first = byRound.get(pts[0].round);
    const moved = first
      .reduce((a, i) => a.add(tops[i]).sub(vec(pts[i])), new THREE.Vector3())
      .divideScalar(first.length);
    start = part.start === 'ring' ? vec(now.at[pts.length]) : start.add(moved);
  }
  return pts.map((s, i) => {
    const ring = byRound.get(s.round);
    const j = ring.indexOf(i);
    const n = ring.length;
    // A short row ends at its first and last stitch: those have one neighbour.
    const row = part.rounds[s.round - 1]?.row;
    const open = !!row && !row.around;
    const lo = open ? Math.max(j - 1, 0) : (j - 1 + n) % n;
    const hi = open ? Math.min(j + 1, n - 1) : (j + 1) % n;
    const before = tops[ring[lo]];
    const after = tops[ring[hi]];
    const span = open ? Math.max(1, hi - lo) : 2;
    const width = Math.max(MIN_STITCH_WIDTH, before.distanceTo(after) / span);
    const parentPts = s.parents.map((pi) => (pi === -1 ? start : tops[pi]));
    const base = parentPts
      .reduce((a, p) => a.add(p), new THREE.Vector3())
      .multiplyScalar(1 / parentPts.length);
    let tangent = vec(s.tangent);
    let normal = vec(s.normal);
    if (now) {
      const along = after.clone().sub(before);
      if (along.lengthSq() > 1e-12) tangent = along.normalize();
      const ns = now.normals;
      normal = new THREE.Vector3(ns[3 * i], ns[3 * i + 1], ns[3 * i + 2]);
    }
    return { s, top: tops[i], base, width, parentPts, tangent, normal };
  });
}

function addSurface(ctx, part, geometry, material) {
  const surface = new THREE.Mesh(geometry, material);
  surface.userData.partId = part.id;
  ctx.surfaces.push(surface);
  ctx.group.add(surface);
}

/** @returns {THREE.BufferGeometry} */
function backing(ctx, part) {
  const colors = roundColors(ctx.state, part, (c) => c.lerp(BLACK, BACKING_DARKEN));
  const geometry = revolve(part, BACKING_FACTOR, colors);
  addSurface(
    ctx,
    part,
    geometry,
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide }),
  );
  return geometry;
}

/**
 * See it made: a backing over the stitches themselves (the fabric's surface, core/cloth), so it
 * can follow them when the fabric moves. Open edges stay open.
 * @param {BuildContext} ctx
 * @param {Part} part
 * @param {StitchPoint[]} pts
 */
function stitchBacking(ctx, part, pts) {
  const { extras, tris, trisEnd } = surfaceOf(part, pts);
  const index = [];
  /** Per stitch: how many indices draw the fabric made up to it. */
  const shownUpTo = new Int32Array(pts.length);
  let t = 0;
  pts.forEach((_, i) => {
    for (; t < trisEnd[i]; t++) {
      const tri = [tris[3 * t], tris[3 * t + 1], tris[3 * t + 2]];
      if (tri.every((c) => c >= 0)) index.push(...tri);
    }
    shownUpTo[i] = index.length;
  });
  const colors = roundColors(ctx.state, part, (c) => c.lerp(BLACK, BACKING_DARKEN));
  const colorOf = new Map(part.rounds.map((rd, k) => [rd.index, colors[k]]));
  const vertexColors = [
    ...pts.map((s) => colorOf.get(s.round)),
    ...extras.map((_, k) => (part.start === 'ring' && k === 0 ? colors[0] : colors.at(-1))),
  ];
  const count = pts.length + extras.length;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(3 * count), 3));
  geometry.setAttribute(
    'color',
    new THREE.Float32BufferAttribute(
      vertexColors.flatMap((c) => c.toArray()),
      3,
    ),
  );
  geometry.setIndex(index);
  const positions = geometry.attributes.position;
  /** The surface's normals through the stitches (before it is pushed in). */
  let normals = new Float32Array(3 * count);
  /** @param {Vec3[]} at */
  const place = (at) => {
    at.forEach((p, i) => positions.setXYZ(i, p.x, p.y, p.z));
    geometry.computeVertexNormals();
    normals = Float32Array.from(geometry.attributes.normal.array);
    at.forEach((p, i) =>
      positions.setXYZ(
        i,
        p.x - normals[3 * i] * BACKING_DEPTH,
        p.y - normals[3 * i + 1] * BACKING_DEPTH,
        p.z - normals[3 * i + 2] * BACKING_DEPTH,
      ),
    );
    positions.needsUpdate = true;
  };
  place([...pts, ...extras]);
  const surface = new THREE.Mesh(
    geometry,
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide }),
  );
  surface.userData.partId = part.id;
  // It moves (it may fall over): never left out as off screen.
  surface.frustumCulled = false;
  ctx.surfaces.push(surface);
  ctx.group.add(surface);
  return {
    extras,
    place,
    normals: () => normals,
    /** @param {number} n stitches made */
    reveal: (n) => geometry.setDrawRange(0, n > 0 ? shownUpTo[Math.min(n, pts.length) - 1] : 0),
  };
}

/**
 * Put each stitch's yarn shape on its frame.
 * @param {Array<{mesh: THREE.InstancedMesh, order: number[]}>} meshes
 * @param {ReturnType<typeof stitchFrames>} frames
 */
function placeStitches(meshes, frames) {
  const m = new THREE.Matrix4();
  const X = new THREE.Vector3();
  const Y = new THREE.Vector3();
  for (const { mesh, order } of meshes) {
    order.forEach((fi, i) => {
      const f = frames[fi];
      X.copy(f.tangent).multiplyScalar(f.width);
      Y.copy(f.top).sub(f.base);
      m.makeBasis(X, Y, f.normal).setPosition(f.base);
      mesh.setMatrixAt(i, m);
    });
    mesh.instanceMatrix.needsUpdate = true;
  }
}

/**
 * Indices of {@link revolve} that draw the rounds finished so far: the fan to round 1, a band per
 * further round, and the closing pole once every round is made.
 * @param {Part} part
 * @param {number} finished rounds
 */
function revolvedCount(part, finished) {
  const K = SURFACE_SEGMENTS;
  const done = countBelow(drawnRounds(part), finished);
  if (!done) return 0;
  const pole = part.closed && finished >= part.rounds.length ? 3 * K : 0;
  return 3 * K + 6 * K * (done - 1) + pole;
}

/** A round all the way round (not a short row going there and back). */
const isWhole = (rd) => !rd.row || rd.row.around;

/**
 * Indices of the rounds the backing runs through. On a piece worked in the round, whole rounds
 * only: a short row's line goes there and back over part of the piece, so a band to it would cut
 * through the inside (the rounds either side of short rows hold them). A piece worked in rows
 * (no whole round after its first): all its rows.
 * @param {Part} part
 * @returns {number[]}
 */
export function drawnRounds(part) {
  const all = part.rounds.map((_, i) => i);
  // The first row of a piece in rows is its foundation chain: it says nothing about the piece.
  const inTheRound = part.rounds.slice(1).some(isWhole);
  return inTheRound ? all.filter((i) => isWhole(part.rounds[i])) : all;
}

/** How many of the sorted numbers are below n. */
function countBelow(sorted, n) {
  let lo = 0;
  let hi = sorted.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (sorted[mid] < n) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/** Colour of one stitch: its yarn, or its stitch type while the stitch tools are in use. */
function stitchColor(state, s) {
  return state.colorMode === 'types'
    ? new THREE.Color(stitchStyle(s.type).color)
    : yarnColor(state, s.yarn);
}

/**
 * @param {Part} part
 * @param {StitchPoint[]} pts
 * @param {BuildContext} ctx
 */
function buildPlush(part, pts, ctx) {
  const { state } = ctx;
  const fade = state.colorMode === 'types' ? TYPES_FADE : PLUSH_FADE;
  addSurface(
    ctx,
    part,
    revolve(
      part,
      PLUSH_SURFACE_FACTOR,
      roundColors(state, part, (c) => c.lerp(WHITE, fade)),
    ),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide }),
  );

  const mesh = new THREE.InstancedMesh(
    dotGeometry,
    new THREE.MeshStandardMaterial({ roughness: 0.7 }),
    pts.length,
  );
  const m = new THREE.Matrix4();
  const t = new THREE.Vector3();
  const u = new THREE.Vector3();
  const n = new THREE.Vector3();
  pts.forEach((s, k) => {
    const st = stitchStyle(s.type);
    const grow =
      isHighlighted(state, part.id, s.round) && state.mode === 'shapes' ? HIGHLIGHT_GROW : 1;
    n.copy(vec(s.normal));
    t.copy(vec(s.tangent));
    u.crossVectors(n, t).normalize();
    m.makeBasis(
      t.clone().multiplyScalar(st.size[0] * grow),
      u.clone().multiplyScalar(st.size[1] * grow),
      n.clone().multiplyScalar(st.size[2] * grow),
    );
    m.setPosition(s.x + n.x * st.lift, s.y + n.y * st.lift, s.z + n.z * st.lift);
    mesh.setMatrixAt(k, m);
    const color = stitchColor(state, s);
    if (state.colorMode !== 'types') color.lerp(BLACK, DOT_DARKEN);
    mesh.setColorAt(k, tint(state, color, part.id, s.round));
  });
  mesh.userData.lookup = pts.map((s) => lookupOf(part.id, s));
  ctx.group.add(mesh);
  ctx.pickables.push(mesh);
}

/**
 * @param {Part} part
 * @param {StitchPoint[]} pts
 * @param {BuildContext} ctx
 */
function buildYarn(part, pts, ctx) {
  const { state } = ctx;
  const making = state.mode === 'making';
  const fabric = making ? stitchBacking(ctx, part, pts) : null;
  const surface = making ? null : backing(ctx, part);
  const frames = stitchFrames(part, pts);
  const buckets = new Map();
  frames.forEach((f, i) => {
    const key = yarnShapeKey(f.s.type);
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push({ ...f, i });
  });
  /** Index in pts where each round ends. */
  const roundEnds = [];
  pts.forEach((s, i) => {
    if (s.round !== pts[i + 1]?.round) roundEnds.push(i + 1);
  });
  /** @type {Array<{mesh: THREE.InstancedMesh, order: number[]}>} */
  const meshes = [];
  for (const [key, list] of buckets) {
    const mesh = new THREE.InstancedMesh(
      yarnGeometry(key, state.quality),
      new THREE.MeshStandardMaterial({ roughness: 0.85 }),
      list.length,
    );
    mesh.userData.cachedGeometry = true;
    mesh.frustumCulled = !making;
    list.forEach((f, i) =>
      mesh.setColorAt(i, tint(state, stitchColor(state, f.s), part.id, f.s.round)),
    );
    mesh.userData.lookup = list.map((f) => lookupOf(part.id, f.s));
    ctx.group.add(mesh);
    ctx.pickables.push(mesh);
    meshes.push({ mesh, order: list.map((f) => f.i) });
  }
  placeStitches(meshes, frames);
  ctx.reveal = (n) => {
    if (fabric) fabric.reveal(n);
    else surface.setDrawRange(0, revolvedCount(part, countBelow(roundEnds, n + 1)));
    for (const { mesh, order } of meshes) mesh.count = countBelow(order, n);
  };
  if (!fabric) return;
  const designed = [...pts, ...fabric.extras];
  ctx.deform = (at) => {
    fabric.place(at || designed);
    placeStitches(meshes, at ? stitchFrames(part, pts, { at, normals: fabric.normals() }) : frames);
  };
}

/**
 * The designed shape of a part, to show see-through over the finished toy (See it made).
 * @param {Part} part
 * @returns {THREE.BufferGeometry}
 */
export const designOutline = (part) =>
  revolve(
    part,
    1,
    part.rounds.map(() => WHITE),
  );

/**
 * @param {Part} part
 * @param {StitchPoint[]} pts
 * @param {BuildContext} ctx
 */
function buildStructure(part, pts, ctx) {
  const { state } = ctx;
  backing(ctx, part);
  const frames = stitchFrames(part, pts);
  const fade = state.highlight ? STRUCTURE_FADE_HIGHLIGHT : STRUCTURE_FADE;
  const pathMaterial = new THREE.MeshStandardMaterial({
    color: yarnColor(state, mainYarnOf(part.rounds[0])).lerp(WHITE, fade),
    roughness: 0.8,
  });
  // Where the next stitch is far from the last (a short row starts after slip stitches along the
  // round before), the yarn's line stops there and goes on at the next stitch instead of cutting
  // straight through the piece.
  const runs = [[]];
  frames.forEach((f, i) => {
    if (i && f.top.distanceTo(frames[i - 1].top) > PATH_BREAK) runs.push([]);
    runs.at(-1).push(f.top);
  });
  for (const run of runs.filter((r) => r.length > 1)) {
    ctx.group.add(
      new THREE.Mesh(
        new THREE.TubeGeometry(
          new THREE.CatmullRomCurve3(run),
          run.length * PATH_SEGMENTS_PER_STITCH,
          PATH_RADIUS,
          PATH_RADIAL_SEGMENTS,
          false,
        ),
        pathMaterial,
      ),
    );
  }

  const legs = [];
  for (const f of frames) for (const p of f.parentPts) legs.push({ f, from: p });
  const mesh = new THREE.InstancedMesh(
    legGeometry,
    new THREE.MeshStandardMaterial({ roughness: 0.7 }),
    legs.length,
  );
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const d = new THREE.Vector3();
  const mid = new THREE.Vector3();
  const size = new THREE.Vector3();
  legs.forEach((leg, i) => {
    d.copy(leg.f.top).sub(leg.from);
    const len = d.length();
    q.setFromUnitVectors(up, d.normalize());
    mid.copy(leg.f.top).add(leg.from).multiplyScalar(0.5);
    const thick = STITCHES[leg.f.s.type].bumpy ? BUMPY_LEG_FACTOR : 1;
    mesh.setMatrixAt(i, m.compose(mid, q, size.set(thick, len, thick)));
    mesh.setColorAt(
      i,
      tint(state, new THREE.Color(stitchStyle(leg.f.s.type).color), part.id, leg.f.s.round),
    );
  });
  mesh.userData.lookup = legs.map((leg) => lookupOf(part.id, leg.f.s));
  ctx.group.add(mesh);
  ctx.pickables.push(mesh);
}

/** View style → builder. */
export const BUILDERS = { plush: buildPlush, yarn: buildYarn, structure: buildStructure };
