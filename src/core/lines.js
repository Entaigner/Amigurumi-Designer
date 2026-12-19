/**
 * Written pattern lines of a part: rounds (with runs of identical rounds merged) and notes.
 * @module core/lines
 */
import { STITCHES } from './stitches.js';
import { describeTokens, formatTokens } from './rounds.js';

/**
 * @typedef {import('./rounds.js').Round} Round
 * @typedef {{kind: 'round', label: string, text: string, from: number, to: number}
 *   | {kind: 'note', key: string, text: string, stuff?: boolean, app?: string, own?: boolean,
 *      id?: string}} Line `stuff`: the note says to stuff the part; `key`: which note it is, for
 *   the maker's own words (core/pattern-texts); `app`: the app's words when they are changed;
 *   `own`, `id`: a text the maker added
 */

const PLAIN_ROUND = / in each st around$/;
const INC_EVERY_STITCH = 'inc in each st around';

/**
 * Narrowest round between the first decrease and the last increase.
 * @param {Round[]} rounds
 * @returns {Round | null} null if the part never narrows and then widens again
 */
export function findNeck(rounds) {
  const c = rounds.map((r) => r.count);
  const firstDec = c.findIndex((n, i) => i > 0 && n < c[i - 1]);
  let lastInc = -1;
  for (let i = c.length - 1; i > 0; i--) {
    if (c[i] > c[i - 1]) {
      lastInc = i;
      break;
    }
  }
  if (firstDec < 0 || lastInc <= firstDec) return null;
  let neck = rounds[firstDec];
  for (let i = firstDec; i < lastInc; i++) if (rounds[i].count < neck.count) neck = rounds[i];
  return neck;
}

/**
 * Runs of tokens worked in the same yarn (a token's yarn is that of its first stitch).
 * @param {Round} rd
 * @returns {Array<{yarn: string, tokens: string[]}>}
 */
function yarnRuns(rd) {
  const yarnOfToken = [];
  for (const s of rd.stitches)
    if (yarnOfToken[s.token] === undefined) yarnOfToken[s.token] = s.yarn;
  const runs = [];
  rd.tokens.forEach((t, i) => {
    const last = runs[runs.length - 1];
    if (last && last.yarn === yarnOfToken[i]) last.tokens.push(t);
    else runs.push({ yarn: yarnOfToken[i], tokens: [t] });
  });
  return runs;
}

/**
 * Round instruction with its colour changes (wording provisional):
 * "Change to B. sc in each st around", "6 sc, change to B, 4 sc, change to A, 32 sc".
 * @param {Round} rd
 * @param {number} k 0-based round number
 * @param {string} before yarn of the stitch worked just before this round
 * @param {Map<string, string>} letters yarn id → letter
 */
function coloredText(part, rd, k, before, letters) {
  const runs = yarnRuns(rd);
  const change = (yarn) => `change to ${letters.get(yarn)}`;
  let text;
  if (runs.length === 1) text = plainText(part, rd, k);
  else {
    const counted = (run) =>
      k === 0 ? `${run.tokens.length} sc` : formatTokens(/** @type {any} */ (run.tokens));
    text = runs
      .map((run, i) => (i ? `${change(run.yarn)}, ${counted(run)}` : counted(run)))
      .join(', ');
    if (k === 0) text += FIRST_ROUND_PLACE[part.start || 'ring'](part);
    if (rd.row && !rd.row.around) text = rowText(rd, text);
  }
  if (rd.turnAfter) text += ', turn';
  return runs[0].yarn === before ? text : `Change to ${letters.get(runs[0].yarn)}. ${text}`;
}

/** Where round 1 is worked, after "N sc" (wording provisional, except the magic ring). */
const FIRST_ROUND_PLACE = {
  ring: () => ' in magic ring',
  chain: () => ' in the chain ring',
  rows: () => ' along the chain, turn',
  foundation: () => ' round both sides of the chain',
};

/**
 * A short row around its stitches (wording provisional): "sl st in next 2 sts, 10 sc, turn".
 * @param {Round} rd
 * @param {string} stitches
 */
function rowText(rd, stitches) {
  const { travel, turn } = rd.row;
  const slip = travel === 1 ? 'sl st in next st, ' : travel ? `sl st in next ${travel} sts, ` : '';
  return `${slip}${stitches}${turn ? ', turn' : ''}`;
}

function plainText(part, rd, k) {
  if (part.worked === 'rows') {
    if (k === 0) return 'sc in 2nd ch from hook and in each ch across, turn';
    return `ch 1, ${formatTokens(rd.tokens)}, turn`;
  }
  if (part.start === 'foundation' && k === 0)
    return 'sc in 2nd ch from hook and in each ch across, then along the other side of the chain';
  if (rd.row && !rd.row.around) return rowText(rd, formatTokens(rd.tokens));
  if (k > 0) return describeTokens(rd.tokens);
  if (part.start === 'chain') return 'sc in each ch around';
  return `${rd.count} sc${FIRST_ROUND_PLACE[part.start || 'ring']()}`;
}

/** The note before a corner's rounds, by how it is worked (wording provisional). */
const CORNER_NOTE = {
  tall: (to) => `Corner towards ${to}: work the taller stitches on the outside of the corner.`,
  bump: (to) => `Corner towards ${to}: increase on the outside of the corner, then decrease back.`,
  rows: (to) =>
    `Corner towards ${to}: work short rows on the outside of the corner. Ch 1 when you turn.`,
};

/**
 * Whether a round may be written together with the identical rounds after it: plain rounds, and
 * the rounds of a bend (same stitches round by round).
 */
function mergeable(part, rd) {
  if (PLAIN_ROUND.test(rd.text)) return rd.text !== INC_EVERY_STITCH;
  return (part.corners || []).some(
    (c) => c.kind === 'tall' && c.fromRound <= rd.index && rd.index <= c.toRound,
  );
}

/** @returns {Line} */
const note = (key, text, stuff = false) =>
  stuff ? { kind: 'note', key, text, stuff } : { kind: 'note', key, text };

/** How firmly a piece is stuffed unless the user says otherwise (0 lightly … 1 very firmly). */
export const DEFAULT_FIRM = 0.5;
/** Automatic stuffing goes in while the opening still has this many stitches. */
const AUTO_STUFF_STITCHES = 18;

/**
 * Where a piece is stuffed automatically (provisional): a piece with an open
 * edge after its last round; one that closes after the last round with at least 18 stitches
 * (a smaller piece: as many as its widest round), so the closing rounds go over the stuffing.
 * @param {{rounds: {index: number, count: number}[], closed: boolean}} part
 * @returns {import('./project.js').Stuffing}
 */
export function autoStuffing(part) {
  const rounds = part.rounds;
  // A flat part isn't stuffed.
  if (part.flat) return { at: [], firm: DEFAULT_FIRM };
  if (!rounds.length) return { at: [], firm: DEFAULT_FIRM };
  const wide = Math.min(AUTO_STUFF_STITCHES, Math.max(...rounds.map((rd) => rd.count)));
  const last = part.closed ? rounds.findLast((rd) => rd.count >= wide) : rounds.at(-1);
  return { at: [last.index], firm: DEFAULT_FIRM };
}

/**
 * How firmly, in words (wording provisional): lightly below 1/3, very firmly from 2/3.
 * @param {number} firm 0…1
 * @returns {'lightly'|'firmly'|'very firmly'}
 */
export function stuffWord(firm) {
  if (firm < 1 / 3) return 'lightly';
  return firm < 2 / 3 ? 'firmly' : 'very firmly';
}

/**
 * How a part ends (wording provisional, except 'closed' and 'open').
 * @returns {Line[]}
 */
function finishNotes(part, rounds) {
  const last = rounds[rounds.length - 1].count;
  return {
    closed: [
      note(
        'finish',
        `Fasten off. Weave the tail through the front loops of the last ${last} sts and pull tight.`,
      ),
    ],
    open: [
      note(
        'finish',
        part.worked === 'rows'
          ? 'Ch 1, sc evenly around the edge. Fasten off, leaving a long tail for sewing.'
          : 'Fasten off, leaving a long tail for sewing.',
      ),
    ],
    flat: [
      note(
        'finish',
        `Flatten the last round. Sc through both layers across (${Math.ceil(last / 2)}). Fasten off, leaving a long tail for sewing.`,
      ),
    ],
  }[part.finish || (part.closed ? 'closed' : 'open')];
}

/**
 * Fill `round.text` for every round, `part.lines` and `part.totalStitches`.
 * @param {import('./parts.js').Part} part
 * @param {import('./colors.js').UsedYarn[] | null} [yarns] the design's yarns when it uses more
 *   than one: the lines then say where the colour changes
 */
export function buildLines(part, yarns = null) {
  const rounds = part.rounds;
  const letters = yarns && new Map(yarns.map((y) => [y.id, y.letter]));
  const startYarn = letters && rounds[0].stitches[0].yarn;
  let before = startYarn;
  rounds.forEach((rd, k) => {
    if (!letters) {
      rd.text = plainText(part, rd, k);
      return;
    }
    rd.text = coloredText(part, rd, k, before, letters);
    before = rd.stitches[rd.stitches.length - 1].yarn;
  });

  // Merge runs of identical even rounds: "Rnd 7–10: sc in each st around (36)"; a run ends at a
  // round the piece is stuffed after.
  const stuffAt = new Set((part.stuff?.at || []).map((n) => Math.min(n, rounds.at(-1).index)));
  const lines = [];
  for (let i = 0; i < rounds.length;) {
    let j = i;
    if (i > 0 && mergeable(part, rounds[i])) {
      while (
        j + 1 < rounds.length &&
        !stuffAt.has(rounds[j].index) &&
        rounds[j + 1].text === rounds[i].text &&
        rounds[j + 1].count === rounds[i].count
      ) {
        j++;
      }
    }
    const word = part.worked === 'rows' ? 'Row' : 'Rnd';
    const label =
      i === j ? `${word} ${rounds[i].index}` : `${word} ${rounds[i].index}–${rounds[j].index}`;
    lines.push({
      kind: 'round',
      label,
      text: `${rounds[i].text} (${rounds[i].count})`,
      from: rounds[i].index,
      to: rounds[j].index,
    });
    i = j + 1;
  }

  const bumpy = rounds.some((rd) => rd.tokens.some((t) => STITCHES[t].bumpy));
  if (bumpy) {
    lines.unshift(
      note(
        'bumpy',
        'Bobbles, popcorns and puffs pop out on the side facing away from you — push each one through to the outside.',
      ),
    );
  }

  if (part.start === 'chain') {
    lines.unshift(note('chain', `Ch ${rounds[0].count}, join with a sl st to form a ring.`));
  }
  if (part.start === 'rows') {
    const two = part.twoPieces
      ? ' Make 2 pieces the same and sew them together around the edge.'
      : '';
    lines.unshift(note('chain', `Ch ${rounds[0].count + 1}.${two}`));
  }
  if (part.start === 'foundation') {
    lines.unshift(note('chain', `Ch ${rounds[0].count / 2 + 1}.`));
  }
  if (part.flat && part.worked !== 'rows')
    lines.unshift(note('flat', 'Do not stuff. Keep it flat.'));
  if (letters) {
    const y = yarns.find((x) => x.id === startYarn);
    lines.unshift(note('yarn', `Start with ${y.letter} (${y.name}).`));
  }
  if (part.startNote) lines.unshift(note('start', part.startNote));

  for (const [k, corner] of (part.corners || []).entries()) {
    const li = lines.findIndex((l) => l.kind === 'round' && l.from === corner.fromRound);
    if (li >= 0) lines.splice(li, 0, note(`corner:${k}`, CORNER_NOTE[corner.kind](corner.to)));
  }

  // The user's stuffing marks, each after the line that ends with its round.
  const marks = [...stuffAt].sort((a, b) => a - b);
  for (const [k, n] of [...marks.entries()].reverse()) {
    const li = lines.findIndex((l) => l.kind === 'round' && l.to === n);
    if (li >= 0)
      lines.splice(li + 1, 0, note(`stuff:${k}`, `Stuff ${stuffWord(part.stuff.firm)}.`, true));
  }
  lines.push(...finishNotes(part, rounds));
  part.lines = lines;
  part.totalStitches = rounds.reduce((a, r) => a + r.count, 0);
}
