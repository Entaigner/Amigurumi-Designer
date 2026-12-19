/**
 * Bringing older shapes up to date. Version 3 → 4: In version 4 the order of the shapes says
 * what is sewn onto what (each item onto the touching item above it), and parts are only sewn on
 * or crocheted in one piece. Version 3 chose hosts by size and overlap and had two more ways of
 * joining; the order is fixed so each part still comes after what it was sewn onto.
 * Version 4 → 5: "start at the other end" becomes the part end the piece starts at.
 * @module core/migrate
 */
import { DEFAULTS, generate } from './pattern.js';
import { connectedGroups, onCentreLine } from './connections.js';
import { boundingRadius, overlap } from './shape-geometry.js';

/**
 * @typedef {import('./project.js').Shape} Shape
 * @typedef {import('./pattern.js').Options} Options
 */

/** Ways of joining that version 4 no longer has; they become an open edge. */
const OLD_JOINS = Object.freeze(['together', 'fromBody']);

/**
 * The shapes in an order where every item (a group or a single part) comes after the item it
 * was sewn onto by the version 3 rules; otherwise as before, the parts of a group together.
 * @param {Shape[]} shapes valid version 3 shapes
 * @param {Pick<Options, 'axisSnap'>} [o]
 * @returns {Shape[]}
 */
export function hierarchyOrder(shapes, o = DEFAULTS) {
  const hosts = oldHosts(shapes, o);
  const place = new Map(shapes.map((s, i) => [s.id, i]));
  const items = connectedGroups(
    shapes.map((s) => (s.join === 'piece' ? { ...s, connectedTo: s.with } : s)),
  ).sort((a, b) => place.get(a[0].id) - place.get(b[0].id));
  const placed = new Set();
  const order = [];
  while (items.length) {
    const ready = items.findIndex((g) => !hosts.has(g[0].id) || placed.has(hosts.get(g[0].id)));
    // Old hosts form a tree; should one ever not, the rest keep their order.
    const [group] = items.splice(ready < 0 ? 0 : ready, 1);
    for (const s of group) placed.add(s.id);
    order.push(...group);
  }
  const byId = new Map(shapes.map((s) => [s.id, s]));
  return order.map((s) => byId.get(s.id));
}

/**
 * What each item was sewn onto by the version 3 rules (core/pattern before version 4), from the
 * shapes alone: connected parts are a piece; a single part is a piece of its own unless it
 * touches a piece at least as big (parts on the centre line first, the biggest first); a piece
 * of several parts is sewn onto the bigger piece it overlaps most; every other single part onto
 * the piece it overlaps most. Sizes are compared by the parts' surfaces, not by stitches, so a
 * close call may come out the other way.
 * @param {Shape[]} shapes
 * @param {Pick<Options, 'axisSnap'>} o
 * @returns {Map<string, string>} first shape id of an item → a shape id of its host
 */
/** How big a part counts as when choosing what is sewn onto what: a flat part is thin. */
const bulk = (b) =>
  b.outline && (b.section === 'flat1' || b.section === 'flat2') ? FLAT_BULK : boundingRadius(b);
/** The size a flat part counts as (stitch units). */
const FLAT_BULK = 1;

function oldHosts(shapes, o) {
  const groups = connectedGroups(
    shapes.map((s) => (s.join === 'piece' ? { ...s, connectedTo: s.with } : s)),
  );
  const size = (g) => g.reduce((n, b) => n + bulk(b) ** 2, 0);
  const pieces = groups.filter((g) => g.length > 1);
  const singles = groups.filter((g) => g.length === 1).map((g) => g[0]);
  const bySize = (a, b) => bulk(b) - bulk(a);
  const loose = [];
  for (const b of [
    ...singles.filter((s) => onCentreLine(s, o)).sort(bySize),
    ...singles.filter((s) => !onCentreLine(s, o)).sort(bySize),
  ]) {
    const touched = pieces.filter((g) => g.some((hb) => overlap(hb, b) > 0));
    if (touched.some((g) => size(g) >= size([b]))) loose.push(b);
    else pieces.push([b]);
  }
  /** The ball of `among` that overlaps one of `item` most, or null when none touches. */
  const best = (item, among) => {
    let found = null;
    let depth = 0;
    for (const g of among) {
      for (const hb of g) {
        for (const b of item) {
          if (overlap(hb, b) > depth) [found, depth] = [hb, overlap(hb, b)];
        }
      }
    }
    return found;
  };
  const hosts = new Map();
  const sewn = new Set();
  const sorted = [...pieces].sort((a, b) => size(b) - size(a));
  sorted.forEach((g, i) => {
    if (g.length < 2) return;
    const host = best(
      g,
      sorted.slice(0, i).filter((q) => !sewn.has(q)),
    );
    if (!host) return;
    hosts.set(g[0].id, host.id);
    sewn.add(g);
  });
  for (const b of loose) hosts.set(b.id, best([b], pieces).id);
  // Keyed by the first shape of each item as connectedGroups lists it.
  return new Map(
    groups.flatMap((g) => {
      const host = g.map((s) => hosts.get(s.id)).find(Boolean);
      return host ? [[g[0].id, host]] : [];
    }),
  );
}

/**
 * Crocheted together and worked from the body become an open edge (no `join` key).
 * @param {Shape[]} shapes
 * @returns {Shape[]}
 */
export function dropOldJoins(shapes) {
  return shapes.map((s) => {
    if (!OLD_JOINS.includes(s.join)) return s;
    const { join: _old, ...rest } = s;
    return rest;
  });
}

/**
 * A piece that started at its other end (`startOther`, version 4) starts at the part end farthest
 * from where it starts now (`startFrom`); for a straight piece or a chain that is its other end.
 * @param {Shape[]} shapes valid shapes, `startOther` still on them
 * @param {Options} [o]
 * @returns {Shape[]} without `startOther`
 */
export function fromStartOther(shapes, o = DEFAULTS) {
  if (!shapes.some((s) => s.startOther)) return shapes;
  const plain = shapes.map(({ startOther: _old, ...s }) => s);
  const balls = plain.map((s) =>
    s.join === 'piece' && s.with ? { ...s, connectedTo: s.with } : s,
  );
  const { parts } = generate(balls, o, []);
  return plain.map((s, i) => {
    const part = shapes[i].startOther && parts.find((p) => p.startId === s.id);
    if (!part?.starts || part.starts.length < 2) return s;
    const from = part.starts.find((p) => p.key === part.startKey).at;
    const far = part.starts.reduce((p, q) => (distance(q.at, from) > distance(p.at, from) ? q : p));
    return { ...s, startFrom: { id: far.id, end: far.end } };
  });
}

const distance = (p, q) => Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z);
