/**
 * Finds, for every example, the eye placing (see core/starter-eyes) at which all its stitch and
 * colour edits apply to their own part, and writes src/core/starter-eyes.js.
 * Usage: node tools/eye-placing.mjs
 * @module tools/eye-placing
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { figureVariant } from '../src/core/starter-animals.js';
import { EXAMPLES } from '../src/core/starters.js';
import { toPatternInput } from '../src/core/project.js';
import { generate } from '../src/core/pattern.js';

const LIFTS = [0, 0.08, -0.08, 0.16, -0.16, 0.24];
const file = new URL('../src/core/starter-eyes.js', import.meta.url);

/** Problems of a project's edits: not applied, or applied to another part. */
function problems(project) {
  const input = toPatternInput(project);
  const r = generate(input.balls, input.options, input.edits, input.colors);
  const own = (e, ballId) =>
    r.parts.find((p) => p.id === e.partId)?.balls?.some((b) => b.id === ballId);
  return [
    ...r.edits.filter((e, j) => !e.applied || !own(e, input.edits[j].ballId)),
    ...r.colorEdits.filter((e, j) => !e.applied || !own(e, input.colors.edits[j].ballId)),
  ].length;
}

const table = {};
const unsolved = [];
for (const key of EXAMPLES) {
  let n = 0;
  const deps = { newId: () => `i${n++}`, now: '2026-01-01T00:00:00.000Z' };
  if (['teddy', 'teddyBobbles', 'horse', 'standingHorse'].includes(key)) continue; // not figures
  const fit = [...LIFTS.map((lift) => ({ lift, bobbles: true })), { lift: 0, bobbles: false }].find(
    (placing) => problems(figureVariant(key, deps, placing)) === 0,
  );
  if (!fit) unsolved.push(key);
  else if (fit.lift || !fit.bobbles) table[key] = fit;
}
const text = readFileSync(file, 'utf8').replace(
  /export const EYE_PLACING = [\s\S]*$/,
  `export const EYE_PLACING = ${JSON.stringify(table, null, 2)};\n`,
);
writeFileSync(file, text);
console.log(`${Object.keys(table).length} examples need their own eye placing`);
if (unsolved.length) {
  console.log(`no clean placing (fix by hand): ${unsolved.join(', ')}`);
  process.exitCode = 1;
}
