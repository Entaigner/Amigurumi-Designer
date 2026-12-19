/**
 * Rounds of a piece of any shape, in one of two ways: grown like crochet, each round on the one
 * before (`grow.js`, the default), or from a smooth field (`smooth.js`). Either
 * way the stitches are placed and worked by `stitching.js`.
 * @module core/mesh/mesh-rounds
 */
import { growRounds } from './grow.js';
import { smoothField, smoothRounds } from './smooth.js';
import { surfaceMesh } from './surface.js';
import { walkingDistance } from './walk.js';

/**
 * @typedef {import('../vector.js').Vec3} Vec3
 * @typedef {import('../shape-geometry.js').Solid} Solid
 * @typedef {import('./stitching.js').MeshRound} MeshRound
 *
 * @typedef {{rounds: MeshRound[], endAt: Vec3|null}} MeshResult `endAt`: the point farthest
 *   from the start
 * @typedef {'grown'|'smooth'} RoundsWay
 */

/** Grid spacing of the surface, in stitch heights (bench 2026-10-29). */
export const MESH_GRID = 0.4;
/** Grid spacing while a part is dragged (`Options.rough`): about 4× faster. */
const MESH_GRID_ROUGH = 0.8;
/** Results kept for unchanged pieces. */
const CACHE_SIZE = 8;

/** @type {Map<string, MeshResult>} */
const cache = new Map();

/**
 * @param {Solid[]} solids the parts of the piece
 * @param {Vec3} start where the magic ring is, on the surface
 * @param {Pick<import('../pattern.js').Options, 'stitchWidth'|'stitchHeight'|'startCount'|'rough'>
 *   & {rounds?: RoundsWay}} o `rounds`: how the rounds are made (none = grown)
 * @returns {MeshResult} a fresh copy (callers may change stitches)
 */
export function meshRounds(solids, start, o) {
  const key = JSON.stringify([
    solids.map((s) => [s.x, s.y, s.z, s.r, s.end || null]),
    start,
    o.stitchWidth,
    o.stitchHeight,
    o.startCount,
    !!o.rough,
    o.rounds || 'grown',
  ]);
  let result = cache.get(key);
  if (!result) {
    result = compute(solids, start, o);
    if (cache.size >= CACHE_SIZE) cache.delete(cache.keys().next().value);
  } else cache.delete(key);
  cache.set(key, result);
  return copy(result);
}

/**
 * The kept results, oldest first, to hand to another thread's cache (the pattern
 * worker makes an example, the page then changes it without making every piece again).
 * @returns {[string, MeshResult][]}
 */
export function meshCacheEntries() {
  return [...cache];
}

/**
 * Keep results made elsewhere ({@link meshCacheEntries}), as if they had just been made here.
 * @param {[string, MeshResult][]} entries
 */
export function addMeshCache(entries) {
  for (const [key, result] of entries) {
    cache.delete(key);
    if (cache.size >= CACHE_SIZE) cache.delete(cache.keys().next().value);
    cache.set(key, result);
  }
}

/** @param {MeshResult} r */
function copy(r) {
  return {
    ...r,
    rounds: r.rounds.map((rd) => ({
      ...rd,
      tokens: [...rd.tokens],
      stitches: rd.stitches.map((s) => ({ ...s, parents: [...s.parents] })),
    })),
  };
}

/** @returns {MeshResult} */
function compute(solids, start, o) {
  const mesh = surfaceMesh(solids, (o.rough ? MESH_GRID_ROUGH : MESH_GRID) * o.stitchHeight);
  const d = walkingDistance(mesh, start);
  let far = 0;
  for (let i = 0; i < d.length; i++) if (d[i] < Infinity && d[i] > d[far]) far = i;
  const endAt = mesh.verts[far] || null;
  if (o.rounds === 'smooth') {
    if (!endAt) return { rounds: [], endAt };
    const rounds = smoothRounds(mesh, smoothField(mesh, start, endAt), solids, o);
    return { rounds, endAt };
  }
  const rounds = endAt ? growRounds(solids, start, o) : [];
  return { rounds, endAt };
}
