/**
 * How crowded a piece's stitches are: where the growing edge meets itself, stitches of different
 * rounds lie on top of each other, though each is well spaced along its own round.
 * @module core/mesh/crowding
 */

/** A stitch this close (stitch units) to one it isn't next to is crowded. */
const CROWDED_AT = 0.62;
/** Stitches either way along its own round that a stitch may be this close to. */
const OWN_NEIGHBOURS = 2;
/** Every bit of the surface has a stitch this near (stitch units), or a branch was left out. */
const COVER_REACH = 2.5;

/**
 * @param {{rounds: {stitches: {pos: import('../vector.js').Vec3}[]}[]}} part
 * @returns {number} its crowded stitches
 */
export function crowdedStitches(part) {
  const cell = new Map();
  const keyOf = (a, b, c) => `${a},${b},${c}`;
  const at = (v) => Math.floor(v / CROWDED_AT);
  const all = part.rounds.flatMap((rd, k) =>
    rd.stitches.map((st, i) => ({ p: st.pos, k, i, n: rd.stitches.length })),
  );
  for (const s of all) {
    const key = keyOf(at(s.p.x), at(s.p.y), at(s.p.z));
    if (!cell.has(key)) cell.set(key, []);
    cell.get(key).push(s);
  }
  const near = (a, b) => {
    if (a === b) return false;
    if (a.k === b.k) {
      const apart = Math.abs(a.i - b.i);
      if (Math.min(apart, a.n - apart) <= OWN_NEIGHBOURS) return false;
    }
    return Math.hypot(a.p.x - b.p.x, a.p.y - b.p.y, a.p.z - b.p.z) < CROWDED_AT;
  };
  let crowded = 0;
  for (const s of all) {
    const [x, y, z] = [at(s.p.x), at(s.p.y), at(s.p.z)];
    search: for (let a = -1; a <= 1; a++)
      for (let b = -1; b <= 1; b++)
        for (let c = -1; c <= 1; c++)
          for (const o of cell.get(keyOf(x + a, y + b, z + c)) ?? [])
            if (near(s, o)) {
              crowded++;
              break search;
            }
  }
  return crowded;
}

/**
 * Whether some of the surface has no stitch near: a branch the rounds passed by.
 * @param {import('./surface.js').Mesh} mesh
 * @param {{rounds: {stitches: {pos: import('../vector.js').Vec3}[]}[]}} part
 * @returns {boolean}
 */
export function leavesOut(mesh, part) {
  const cell = (v) => Math.floor(v / COVER_REACH);
  const key = (x, y, z) => `${x},${y},${z}`;
  const stitches = new Map();
  for (const rd of part.rounds)
    for (const { pos: p } of rd.stitches) {
      const k = key(cell(p.x), cell(p.y), cell(p.z));
      if (!stitches.has(k)) stitches.set(k, []);
      stitches.get(k).push(p);
    }
  const covered = (v) => {
    const [x, y, z] = [cell(v.x), cell(v.y), cell(v.z)];
    for (let a = -1; a <= 1; a++)
      for (let b = -1; b <= 1; b++)
        for (let c = -1; c <= 1; c++)
          for (const p of stitches.get(key(x + a, y + b, z + c)) ?? [])
            if (Math.hypot(p.x - v.x, p.y - v.y, p.z - v.z) < COVER_REACH) return true;
    return false;
  };
  return !mesh.verts.every(covered);
}
