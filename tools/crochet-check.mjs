/**
 * Can every example be crocheted as designed? Builds each example's pattern (as a click on it
 * does) and checks the stitches: none on top of each other, no part crowded, no stitch worked into
 * one far away, no gap along a round or row, no fabric cutting through the inside, and every bobble
 * eye in its own colour. Exits with 1 when any example fails (used by the deploy gate).
 * With --known, problems listed there (word for word, by example) are reported but don't fail:
 * defects known and not fixed yet. Any other problem, or a known one that changed, fails.
 * Usage: node tools/crochet-check.mjs [--json <file>] [--known <file>] [key,key,…]
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { surfaceOf } from '../src/core/cloth.js';
import { stitchPoints } from '../src/core/geometry.js';
import { crowdedStitches } from '../src/core/mesh/crowding.js';
import { generate } from '../src/core/pattern.js';
import { toPatternInput } from '../src/core/project.js';
import { signedDistance } from '../src/core/shape-geometry.js';
import { EXAMPLES, starterProject } from '../src/core/starters.js';

/** Stitches closer than this (stitch units) that aren't neighbours lie on top of each other. */
const ON_TOP = 0.3;
/** A part with this share of crowded stitches (core/mesh/crowding) fails. */
const CROWDED_SHARE = 0.05;
/** A stitch farther than this from the next along its round or row (stitch units). */
const TOO_FAR = 2.5;
/**
 * A stitch farther than this from what it is worked into: a strand through the piece. (A decrease
 * at the edge of a row on a narrowing flat part leans up to about 3.)
 */
const PARENT_FAR = 3;
/** A fabric triangle with a side this long spans the inside. */
const FABRIC_SIDE = 3;
/**
 * A long side whose middle lies no deeper than this lies on the surface: a straight line between
 * two stitches of a curved surface sags in a little (3 stitches on a radius of 5: 0.2).
 */
const CHORD_SAG = 0.5;
/** A fabric triangle whose middle lies this deep inside the parts cuts through the inside. */
const FABRIC_DEPTH = 1;

const args = process.argv.slice(2);
const jsonAt = args.indexOf('--json');
const jsonFile = jsonAt >= 0 ? args.splice(jsonAt, 2)[1] : null;
const knownAt = args.indexOf('--known');
const knownFile = knownAt >= 0 ? args.splice(knownAt, 2)[1] : null;
/** @type {Record<string, string[]>} */
const known = knownFile ? JSON.parse(readFileSync(knownFile, 'utf8')) : {};
const keys = args[0] ? args[0].split(',') : EXAMPLES;

const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

/** Pairs of stitches on top of each other (not next to each other in a round or worked into). */
function onTop(pts) {
  const cell = new Map();
  const at = (v) => Math.floor(v / ON_TOP);
  const key = (x, y, z) => `${x},${y},${z}`;
  pts.forEach((p, i) => {
    const k = key(at(p.x), at(p.y), at(p.z));
    if (!cell.has(k)) cell.set(k, []);
    cell.get(k).push(i);
  });
  const linked = (i, j) =>
    pts[i].parents.includes(j) ||
    pts[j].parents.includes(i) ||
    (pts[i].round === pts[j].round && Math.abs(pts[i].index - pts[j].index) <= 1);
  let n = 0;
  pts.forEach((p, i) => {
    for (let a = -1; a <= 1; a++)
      for (let b = -1; b <= 1; b++)
        for (let c = -1; c <= 1; c++)
          for (const j of cell.get(key(at(p.x) + a, at(p.y) + b, at(p.z) + c)) ?? [])
            if (j > i && !linked(i, j) && dist(p, pts[j]) < ON_TOP) n++;
  });
  return n;
}

function checkPart(part) {
  const pts = stitchPoints(part);
  if (!pts.length || !part.rounds[0].stitches[0].pos) return [];
  const problems = [];
  const total = pts.length;
  const crowded = crowdedStitches(part);
  if (crowded >= CROWDED_SHARE * total) problems.push(`${crowded} of ${total} stitches crowded`);
  const stacked = onTop(pts);
  if (stacked) problems.push(`${stacked} pairs of stitches on top of each other`);
  let far = 0;
  pts.forEach((p) => p.parents.forEach((q) => q >= 0 && dist(p, pts[q]) > PARENT_FAR && far++));
  if (far) problems.push(`${far} stitches worked into one more than ${PARENT_FAR} away`);
  let gaps = 0;
  // A part worked in rows starts with a row on its foundation chain (that row has no `row`).
  const flat = part.rounds[1]?.row && !part.rounds[1].row.around;
  part.rounds.forEach((rd, k) => {
    const st = rd.stitches;
    const open = (rd.row && !rd.row.around) || (k === 0 && flat);
    for (let j = 0; j < st.length - (open ? 1 : 0); j++) {
      if (st.length > 2 && dist(st[j].pos, st[(j + 1) % st.length].pos) > TOO_FAR) gaps++;
    }
  });
  if (gaps) problems.push(`${gaps} gaps along a round or row`);
  const balls = part.balls || [];
  const depth = (p) => Math.min(...balls.map((b) => signedDistance(p, b)));
  const { tris } = surfaceOf(part, pts);
  let long = 0;
  let deep = 0;
  for (let t = 0; t + 2 < tris.length; t += 3) {
    const v = [tris[t], tris[t + 1], tris[t + 2]].map((i) => pts[i]);
    if (v.some((x) => !x)) continue;
    const sides = [0, 1, 2].map((e) => [v[e], v[(e + 1) % 3]]);
    const across = sides.filter(([a, b]) => dist(a, b) > FABRIC_SIDE);
    if (across.length) {
      // A long side through the inside, not one lying on the surface (as at a short row's end).
      const mid = ([a, b]) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: (a.z + b.z) / 2 });
      if (!balls.length || across.some((e) => depth(mid(e)) < -CHORD_SAG)) long++;
    } else if (balls.length) {
      const mid = {
        x: (v[0].x + v[1].x + v[2].x) / 3,
        y: (v[0].y + v[1].y + v[2].y) / 3,
        z: (v[0].z + v[1].z + v[2].z) / 3,
      };
      if (depth(mid) < -FABRIC_DEPTH) deep++;
    }
  }
  if (long) problems.push(`${long} fabric triangles spanning the inside`);
  if (deep) problems.push(`${deep} fabric triangles deep inside`);
  return problems.map((p) => `${part.name}: ${p}`);
}

/** Bobble eyes whose stitch isn't in the eye's colour. */
function eyeProblems(project, result) {
  const out = [];
  project.edits.forEach((ed, j) => {
    if (ed.type !== 'bobble') return;
    const c = project.colorEdits.findIndex(
      (e) => e.shapeId === ed.shapeId && Math.hypot(...e.dir.map((v, n) => v - ed.dir[n])) < 0.01,
    );
    if (c < 0) return;
    const at = result.edits[j];
    if (!at.applied) return void out.push(`bobble eye ${j + 1} not placed`);
    const part = result.parts.find((p) => p.id === at.partId);
    const yarn = part.rounds[at.round - 1].stitches[at.index].yarn;
    if (yarn !== project.colorEdits[c].yarn)
      out.push(`bobble eye ${j + 1} is ${yarn}, not ${project.colorEdits[c].yarn}`);
  });
  return out;
}

/** A stitch this close to a surface (stitch units) lies on it, not inside. */
const ON_SURFACE = 0.25;

/**
 * Rounds of a sewn-on part worked inside what it is sewn onto: more than half their stitches lie
 * inside it (the rule the pattern uses to cut an open edge, parts.js sewPiece). The round it is
 * sewn on along may cross the surface; any other round inside is worked where no one can see it.
 */
function hidden(result) {
  const out = [];
  for (const part of result.parts) {
    const host = result.parts.find((q) => q.id === part.attachment?.hostId);
    const solid = (host?.balls || []).filter((b) => !b.outline);
    if (!solid.length) continue;
    const inside = [];
    let deepest = 0;
    // The open edge it is sewn on by: its last round, or its first when it starts from a chain.
    // A flat part in rows is sewn on along the row nearest the host (its seam).
    const same = (a, b) => a && b && Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) < 1e-9;
    const seam = part.rounds.findIndex(
      (rd) =>
        rd.stitches.length === part.seam?.points.length &&
        same(rd.stitches[0].pos, part.seam.points[0]),
    );
    const edge = new Set([
      ...(part.finish === 'open' ? [part.rounds.length - 1] : []),
      ...(part.start === 'chain' ? [0] : []),
      ...(seam >= 0 ? [seam] : []),
    ]);
    part.rounds.forEach((rd, i) => {
      if (edge.has(i)) return;
      const ds = stitchPoints({ ...part, rounds: [rd] }).map((p) =>
        Math.min(...solid.map((b) => signedDistance(p, b))),
      );
      if (ds.filter((d) => d < -ON_SURFACE).length * 2 <= ds.length) return;
      inside.push(i + 1);
      deepest = Math.min(deepest, ...ds);
    });
    if (inside.length)
      out.push(
        `${part.name}: rounds ${inside.join(',')} worked inside ${host.name} (up to ${(-deepest).toFixed(1)} deep)`,
      );
  }
  return out;
}

const rows = [];
for (const key of keys) {
  let n = 0;
  const project = starterProject(key, { newId: () => `s${n++}`, now: '2026-01-01T00:00:00Z' });
  const input = toPatternInput(project);
  const t = performance.now();
  const result = generate(input.balls, input.options, input.edits, input.colors, input.texts);
  const ms = Math.round(performance.now() - t);
  const problems = [
    ...result.parts.flatMap(checkPart),
    ...hidden(result),
    ...eyeProblems(project, result),
  ];
  const accepted = problems.filter((p) => known[key]?.includes(p));
  const fresh = problems.filter((p) => !accepted.includes(p));
  rows.push({ key, ms, problems, known: accepted });
  if (fresh.length) console.log(`FAIL ${key}: ${fresh.join('; ')}`);
  if (accepted.length) console.log(`known ${key}: ${accepted.join('; ')}`);
}
if (jsonFile) writeFileSync(jsonFile, JSON.stringify(rows, null, 1));
const failed = rows.filter((r) => r.problems.length > r.known.length);
const withKnown = rows.filter((r) => r.known.length).length;
console.log(
  `crochet check: ${rows.length - failed.length} of ${rows.length} examples pass` +
    (withKnown ? ` (${withKnown} with known defects only)` : '') +
    `; slowest ${Math.max(...rows.map((r) => r.ms))} ms`,
);
process.exit(failed.length ? 1 : 0);
