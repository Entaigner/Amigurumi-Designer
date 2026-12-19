/**
 * Parts of a toy. A *piece* is the union of connected parts on one line (core/connections),
 * crocheted along it from its lower end. An *appendage* is a single part sewn onto the part it
 * goes onto, as its `join` says: crocheted from its outer tip and stopped where it would enter
 * that part (open edge; the default), or crocheted whole and sewn on stuffed.
 * @module core/parts
 */
import { TAU, framePoint, makeFrame } from './frame.js';
import { sampleProfile } from './profile.js';
import { buildRounds, countsFromProfile } from './rounds.js';
import { findNeck } from './lines.js';
import {
  alongLine,
  centreOf,
  ends,
  nearestOnAxis,
  onLine,
  overlap,
  radiusAlong,
  signedDistance,
} from './shape-geometry.js';
import { endPoint, startPoint } from './geometry.js';
import { unionDistance } from './mesh/surface.js';
import { add, length, normalize, scale, sub } from './vector.js';

/**
 * @typedef {import('./vector.js').Vec3} Vec3
 * @typedef {import('./frame.js').Frame} Frame
 * @typedef {import('./profile.js').Profile} Profile
 * @typedef {import('./rounds.js').Round} Round
 * @typedef {import('./lines.js').Line} Line
 * @typedef {import('./pattern.js').Ball} Ball
 * @typedef {import('./pattern.js').Options} Options
 *
 * @typedef {object} Attachment
 * @property {string} hostId
 * @property {string} hostName
 * @property {number} fromRound
 * @property {number} toRound
 * @property {string} side 'front' | 'front-right' | 'right side' | … (viewer's right = +x)
 * @property {number} edgeStitches stitches on the open edge
 * @property {string} text sewing instruction
 *
 * @typedef {'open'|'stuffed'} Join how a part is sewn on
 * @typedef {'ring'|'chain'} Start how round 1 is made (chain: a chain ring)
 * @typedef {'closed'|'open'} Finish how the part ends
 *
 * @typedef {object} Part
 * @property {string} id piece: ball ids joined with '+'; appendage: the ball id
 * @property {string} name piece: names joined with ' + '
 * @property {'piece'|'appendage'} kind
 * @property {boolean} closed false = open edge (sewn on)
 * @property {Start} start
 * @property {Finish} finish
 * @property {Join} [join] appendage or sewn-on piece: how it is joined
 * @property {{frame: Frame, t: number, r: number, count: number}|null} [contact] appendage: the
 *   last round before it would enter its piece (null when it touches none, or only just)
 * @property {Ball[]} balls
 * @property {import('./project.js').Stuffing|null} [stuff] where it is stuffed and how firmly
 *   (from its first part, worked out when automatic; set by core/pattern)
 * @property {boolean} [stuffAuto] its stuffing is automatic
 * @property {Frame} frame
 * @property {Profile} profile
 * @property {number} step arc length per round
 * @property {Round[]} rounds
 * @property {string[]} warnings
 * @property {Line[]} [lines]
 * @property {number} [totalStitches]
 * @property {string|null} [host] appendage or sewn-on piece: id of the host piece
 * @property {Attachment} [attachment] appendage or piece sewn onto a piece
 * @property {Seam} [seam] piece of several parts sewn onto another piece: where it is sewn on
 * @property {string} [startId] piece: the shape that holds where it starts (its first part)
 * @property {{id: string, end: 0|1, key: string, label: string, at: Vec3}[]} [starts] piece: the
 *   part ends it can start at (core/mesh-part `startPoints`; `key` as `startKey`, `label` in
 *   crochet words)
 * @property {string} [startKey] piece: the one of `starts` it starts at
 * @property {string|null} [startNote] piece: where it starts, when its two ends differ
 * @property {'mesh'} [shape] a bent piece (core/mesh-part): its rounds and stitches carry their
 *   own positions (`ring`, `centre`, `stitches[].pos/normal/tangent`); it has no frame, profile
 *   or step
 * @property {Vec3} [startAt] bent piece: the magic ring
 * @property {Vec3} [endAt] bent piece: where it is pulled shut
 * @property {Vec3} [startDir] bent piece: the direction its start faces
 * @property {string} [startOn] bent piece: id of the part its magic ring is on
 * @property {{kind: import('./spine.js').Corner, fromRound: number, toRound: number, from: string, to: string}[]} [corners] piece
 *   along a spine (core/spine): the rounds of each corner (a bend's rounds with taller stitches,
 *   or the short rows), and the names of the parts before and after it
 * @property {number[]} [jointSurface] piece along a spine: the fabric across its short-row
 *   corners as triangles (stitch numbers in crochet order, three per triangle), from the round
 *   before each corner to the round after it
 */

/** A neck with this many stitches or fewer gets a warning. */
const THIN_NECK_STITCHES = 12;
/** The warning on an appendage that barely reaches its host. */
const JUST_TOUCHING = 'Only just touching: it will be sewn on at a single point.';
/** A point counts as inside a host ball when it is this far within its surface (stitch units). */
const INSIDE_MARGIN = 0.05;
/** Points sampled around a round to test whether it lies inside the host. */
const STOP_SAMPLES = 16;
/** Points sampled around the open edge to find the host rounds it covers. */
const ATTACHMENT_SAMPLES = 24;
/** Joins written by the pattern (anything else is worked as 'open'). */
const JOINS = Object.freeze(['open', 'stuffed']);
/** Sides as seen from the front, in 45° steps clockwise from the front (+z) towards +x. */
const SIDES = [
  'front',
  'front-right',
  'right side',
  'back-right',
  'back',
  'back-left',
  'left side',
  'front-left',
];
const DEGREES_PER_SIDE = 45;
/** A direction at least this steep (|y| of its unit vector) points up or down. */
export const UPRIGHT = 0.7;
/** Leaning at least this much (horizontal part of the unit vector) also names the side. */
const LEANING = 0.35;
const DOWN = { x: 0, y: -1, z: 0 };
const UP = { x: 0, y: 1, z: 0 };
const ORIGIN = { x: 0, y: 0, z: 0 };
/** Below this length a direction is treated as zero (stitch units). */
const EPSILON = 1e-6;

/** The vertical centre line of the toy. */
export const CENTRE_LINE = Object.freeze({ origin: ORIGIN, axis: UP });

function insideAny(p, balls, margin) {
  return balls.some((b) => signedDistance(p, b) < -margin);
}

/**
 * Cross-section radius of `ball` at position `t` along the axis of a piece's frame (the ball lies
 * on that axis).
 * @param {Ball} ball
 * @param {Frame} frame
 * @param {number} t
 * @returns {number}
 */
export const radiusOnLine = (ball, frame, t) => alongLine(ball, frame).radiusAt(t);

/**
 * One closed piece from overlapping parts on one line, crocheted along it.
 * @param {Ball[]} group sorted along the line
 * @param {Options} o
 * @param {import('./shape-geometry.js').Line} [line] the centre line unless given
 * @returns {Part}
 */
export function makeAxisPart(group, o, line = CENTRE_LINE) {
  const spans = group.map((b) => alongLine(b, line));
  const tMin = Math.min(...spans.map((s) => s.min));
  const tMax = Math.max(...spans.map((s) => s.max));
  const radiusAt = (t) => Math.max(0, ...spans.map((s) => s.radiusAt(t)));
  const profile = sampleProfile(tMin, tMax, radiusAt);
  const frame = makeFrame(line.origin, line.axis);
  const { rounds, step } = countsFromProfile(profile, o, true, null);
  /** @type {Part} */
  const part = {
    id: group.map((b) => b.id).join('+'),
    name: group.map((b) => b.name || 'Ball').join(' + '),
    kind: 'piece',
    closed: true,
    start: 'ring',
    finish: 'closed',
    balls: group,
    frame,
    profile,
    step,
    rounds,
    warnings: [],
  };
  buildRounds(part, o);
  if (group.length > 1) {
    const neck = findNeck(rounds);
    if (neck && neck.count <= THIN_NECK_STITCHES) {
      part.warnings.push(
        `The neck is very thin (${neck.count} sts). Let the parts overlap more, or make them separate pieces.`,
      );
    }
  }
  return part;
}

/**
 * A part joined to its host piece as `ball.join` says (`generate` always passes one; without a
 * host it is a closed part).
 * @param {Ball} ball
 * @param {Part | null} host
 * @param {Options} o
 * @returns {Part}
 */
export function makeAppendagePart(ball, host, o) {
  const join = JOINS.includes(ball.join) ? ball.join : 'open';
  const hostBalls = host ? host.balls : [];
  const { centre, axis, radiusAt, t0, t1 } = appendageAxis(ball, hostBalls);
  const frame = makeFrame(centre, axis);
  const profile = sampleProfile(t0, t1, radiusAt);
  const stop = host
    ? (t, r) => {
        let inside = 0;
        for (let k = 0; k < STOP_SAMPLES; k++) {
          const p = framePoint(frame, t, r, (TAU * k) / STOP_SAMPLES);
          if (insideAny(p, hostBalls, INSIDE_MARGIN)) inside++;
        }
        return inside > STOP_SAMPLES / 2;
      }
    : null;
  const open = countsFromProfile(profile, o, !host, stop);
  const last = open.rounds[open.rounds.length - 1];
  const contact = host && open.cut ? { frame, t: last.t, r: last.r, count: last.count } : null;
  const base = {
    id: ball.id,
    name: ball.name || 'Appendage',
    kind: /** @type {const} */ ('appendage'),
    balls: [ball],
    profile,
    warnings: [],
    host: host ? host.id : null,
    join,
    contact,
  };
  /** @type {Part} */
  let part;
  if (contact && join === 'stuffed') {
    const whole = countsFromProfile(profile, o, true, null);
    part = { ...base, ...whole, closed: true, start: 'ring', finish: 'closed', frame };
  } else {
    const finish = open.cut ? 'open' : 'closed';
    part = { ...base, ...open, closed: !open.cut, start: 'ring', finish, frame };
  }
  delete part.cut;
  buildRounds(part, o);

  if (host && !open.cut) {
    part.warnings.push(JUST_TOUCHING);
  }
  if (host) attach(part, host);
  return part;
}

/**
 * The axis an appendage is crocheted along and its profile on it. A ball points at the host part
 * it overlaps most (at the nearest point of that part's axis); a shape with two ends is crocheted
 * along its own axis, from the end farther from the host (from end A when there is no host).
 * @param {Ball} ball
 * @param {Ball[]} hostBalls
 * @returns {{centre: Vec3, axis: Vec3, radiusAt: (t: number) => number, t0: number, t1: number}}
 */
function appendageAxis(ball, hostBalls) {
  const { a, b, ra, rb } = ends(ball);
  let best = null;
  for (const hb of hostBalls) if (!best || overlap(hb, ball) > overlap(best, ball)) best = hb;
  const d = length(sub(b, a));
  if (ball.end && d > EPSILON) {
    const flip = best && signedDistance(b, best) > signedDistance(a, best);
    const [from, to, rf, rt] = flip ? [b, a, rb, ra] : [a, b, ra, rb];
    return {
      centre: from,
      axis: normalize(sub(to, from)),
      radiusAt: (t) => radiusAlong(rf, rt, d, t),
      t0: Math.min(-rf, d - rt),
      t1: Math.max(rf, d + rt),
    };
  }
  let axis = DOWN;
  if (best) {
    const towards = sub(nearestOnAxis(best, a), a);
    if (length(towards) > EPSILON) axis = normalize(towards);
  }
  return { centre: a, axis, radiusAt: (t) => radiusAlong(ra, ra, 0, t), t0: -ra, t1: ra };
}

/**
 * @typedef {object} Seam
 * @property {Vec3[]} points the stitches of the round that is sewn on
 * @property {number} count its stitches
 * @property {Vec3} centre its middle
 */

/**
 * Sew a piece of several parts onto `host`: with an open edge its rounds end before
 * the first one that lies mostly inside the host; stuffed it stays closed and is sewn around the
 * round where they meet. A piece that starts at the host leaves out its first rounds
 * inside it instead and, with an open edge, starts with a chain ring there. Sets `host`, `join`,
 * `seam` and the attachment.
 * @param {Part} piece
 * @param {Part} host
 * @param {'open'|'stuffed'} join
 */
export function sewPiece(piece, host, join) {
  const inside = (rd) =>
    rd.stitches.filter((st) => insideAny(stitchPosition(piece, rd, st), host.balls, INSIDE_MARGIN))
      .length >
    rd.stitches.length / 2;
  const away = (p) => unionDistance(host.balls, p);
  const atStart = away(startPoint(piece)) < away(endPoint(piece));
  const outside = piece.rounds.findIndex((rd) => !inside(rd));
  const cut = atStart
    ? outside > 0
      ? fullStart(piece.rounds, outside)
      : -1
    : fullEnd(
        piece.rounds,
        piece.rounds.findIndex((rd, i) => i > 0 && inside(rd)),
      );
  piece.host = host.id;
  piece.join = join;
  if (cut < 0) {
    const away = (rd) =>
      Math.min(
        ...rd.stitches.map((st) => unionDistance(host.balls, stitchPosition(piece, rd, st))),
      );
    const nearest = piece.rounds.reduce((a, b) => (away(b) < away(a) ? b : a));
    piece.seam = seamOf(piece, nearest);
    piece.warnings.push('Only just touching: it will be sewn on at a single point.');
  } else if (atStart) {
    if (join === 'open') startWithChain(piece, cut);
    piece.seam = seamOf(piece, piece.rounds[join === 'open' ? 0 : cut]);
  } else {
    if (join === 'open') {
      keepRounds(piece, 0, cut);
      piece.finish = 'open';
      piece.closed = false;
    }
    piece.seam = seamOf(piece, piece.rounds[cut - 1]);
  }
  attach(piece, host);
}

/**
 * Leave out the first `skip` rounds; the piece starts with a chain ring, worked in sc as Rnd 1.
 * @param {Part} piece
 * @param {number} skip
 */
function startWithChain(piece, skip) {
  keepRounds(piece, skip, piece.rounds.length);
  const first = piece.rounds[0];
  first.tokens = first.tokens.map(() => 'sc');
  first.stitches = first.stitches.map(({ parentRounds: _, ...st }) => ({
    ...st,
    type: 'sc',
    base: 'sc',
    parents: [],
  }));
  piece.start = 'chain';
}

/** A round worked all the way round (not a short row): an edge can be sewn on along it. */
const isFull = (rd) => !rd.row || rd.row.around;

/**
 * Where to cut off the rounds after an open edge: `cut` (the first round inside the host), moved
 * so the edge (the round before) is a full round, never a short row.
 * @param {Round[]} rounds
 * @param {number} cut -1 = no cut
 * @returns {number}
 */
function fullEnd(rounds, cut) {
  if (cut <= 0 || isFull(rounds[cut - 1])) return cut;
  const later = rounds.findIndex((rd, i) => i >= cut && isFull(rd));
  if (later >= 0) return later + 1;
  return rounds.findLastIndex((rd, i) => i < cut && isFull(rd)) + 1;
}

/**
 * The first round of a piece started at its host: `cut`, moved to a full round.
 * @param {Round[]} rounds
 * @param {number} cut
 * @returns {number}
 */
function fullStart(rounds, cut) {
  if (isFull(rounds[cut])) return cut;
  const later = rounds.findIndex((rd, i) => i > cut && isFull(rd));
  return later >= 0 ? later : rounds.findLastIndex((rd, i) => i < cut && isFull(rd));
}

/**
 * Keep rounds `from` to `to` (not included) of a piece; what refers to rounds and stitches keeps
 * in step: round numbers, the rounds stitches are worked into (none before `from`), the corner's
 * fabric (`jointSurface`, stitch numbers counted from the first round kept) and `corners`.
 * @param {Part} piece
 * @param {number} from
 * @param {number} to
 */
function keepRounds(piece, from, to) {
  const sizes = piece.rounds.map((rd) => rd.stitches.length);
  const before = sizes.slice(0, from).reduce((a, b) => a + b, 0);
  const kept = sizes.slice(from, to).reduce((a, b) => a + b, 0);
  piece.rounds = piece.rounds.slice(from, to).map((rd, i) => {
    const moved = { ...rd, index: i + 1 };
    if (from && rd.stitches.some((st) => st.parentRounds)) {
      moved.stitches = rd.stitches.map((st) => {
        if (!st.parentRounds) return st;
        const keep = st.parentRounds.map((r) => r >= from);
        return {
          ...st,
          parents: st.parents.filter((_, j) => keep[j]),
          parentRounds: st.parentRounds.filter((_, j) => keep[j]).map((r) => r - from),
        };
      });
    }
    return moved;
  });
  if (piece.jointSurface) {
    const tris = [];
    for (let k = 0; k < piece.jointSurface.length; k += 3) {
      const t = piece.jointSurface.slice(k, k + 3).map((n) => n - before);
      if (t.every((n) => n >= 0 && n < kept)) tris.push(...t);
    }
    piece.jointSurface = tris;
  }
  // A corner partly cut off keeps the rounds left of it (short rows are never cut: fullEnd).
  if (piece.corners) {
    const last = piece.rounds.length;
    piece.corners = piece.corners
      .map((c) => ({
        ...c,
        fromRound: Math.max(1, c.fromRound - from),
        toRound: Math.min(last, c.toRound - from),
      }))
      .filter((c) => c.fromRound <= c.toRound);
  }
}

/** Where a stitch of `part` is (bent pieces carry it, the others lie on their frame). */
function stitchPosition(part, rd, st) {
  return st.pos || framePoint(part.frame, rd.t, rd.r, st.angle);
}

/** @returns {Seam} */
function seamOf(part, rd) {
  const points = rd.stitches.map((st) => stitchPosition(part, rd, st));
  const sum = points.reduce((s, p) => ({ x: s.x + p.x, y: s.y + p.y, z: s.z + p.z }), {
    x: 0,
    y: 0,
    z: 0,
  });
  const n = points.length;
  return { points, count: rd.count, centre: { x: sum.x / n, y: sum.y / n, z: sum.z / n } };
}

/**
 * Write where an appendage or sewn-on piece meets its host: the sewing instruction.
 * @param {Part} part appendage
 * @param {Part} host
 */
export function attach(part, host) {
  if (part.seam) {
    const { points, count, centre } = part.seam;
    part.attachment = describeAttachment(
      points,
      count,
      host,
      centre,
      part.start === 'chain' ? 'open' : part.finish,
    );
    return;
  }
  const centre = centreOf(part.balls[0]);
  if (!part.contact) {
    // Only just touching: sewn on at its last round.
    const last = part.rounds[part.rounds.length - 1];
    const ring = ringSamples({ frame: part.frame, ...last });
    part.attachment = describeAttachment(ring, last.count, host, centre, 'open');
    return;
  }
  const ring = ringSamples(part.contact);
  part.attachment = describeAttachment(ring, part.contact.count, host, centre, part.finish);
}

/** Points around a ring of a part on its frame. */
function ringSamples(ring) {
  return Array.from({ length: ATTACHMENT_SAMPLES }, (_, k) =>
    framePoint(ring.frame, ring.t, ring.r, (TAU * k) / ATTACHMENT_SAMPLES),
  );
}

/** Wording of the instruction (provisional) by how the part is joined. */
const ATTACH_TEXT = {
  open: (where, n) => `Sew to ${where}. Open edge: ${n} sts.`,
  closed: (where) => `Sew to ${where}, all around where it touches.`,
};

/**
 * Where on the host the ring of a part that is sewn on lies.
 * @param {Vec3[]} points around the ring
 * @param {number} count stitches of the ring
 * @param {Part} host
 * @param {Vec3} c the middle of the part, for the side it sits on
 * @param {'open'|'closed'} wording
 * @returns {Attachment}
 */
function describeAttachment(points, count, host, c, wording) {
  let minRound = Infinity;
  let maxRound = -Infinity;
  for (const p of points) {
    const index = hostRound(host, p);
    minRound = Math.min(minRound, index);
    maxRound = Math.max(maxRound, index);
  }
  const side = sideOn(host, c, minRound, maxRound);
  const range =
    minRound === maxRound ? `at Rnd ${minRound}` : `between Rnd ${minRound} and Rnd ${maxRound}`;
  return {
    hostId: host.id,
    hostName: host.name,
    fromRound: minRound,
    toRound: maxRound,
    side,
    edgeStitches: count,
    text: ATTACH_TEXT[wording](`${host.name} ${range}, ${side}`, count),
  };
}

/**
 * Where on the host a part sits, seen from the middle of the host rounds it is sewn to: "front",
 * "back-right", …, or "top" / "bottom" (with the side it leans to); "over the end" when it covers
 * the host's first or last round.
 * @param {Part} host
 * @param {Vec3} c the middle of the part
 * @param {number} from first host round it covers
 * @param {number} to last host round it covers
 * @returns {string}
 */
function sideOn(host, c, from, to) {
  const ends = [host.rounds[0].index, host.rounds[host.rounds.length - 1].index];
  if (ends.includes(from) || ends.includes(to)) return 'over the end';
  const covered = host.rounds.filter((rd) => rd.index >= from && rd.index <= to);
  const middles = covered.map((rd) => rd.centre || framePoint(host.frame, rd.t, 0, 0));
  const middle = scale(
    middles.reduce((m, p) => add(m, p), { x: 0, y: 0, z: 0 }),
    1 / middles.length,
  );
  const d = sub(c, middle);
  const away = length(d);
  const degrees = (Math.atan2(d.x, d.z) * 180) / Math.PI; // 0 = front (+z), 90 = right (+x)
  const sideIndex = Math.round(degrees / DEGREES_PER_SIDE) % SIDES.length;
  const flat = SIDES[(sideIndex + SIDES.length) % SIDES.length];
  if (Math.abs(d.y) < UPRIGHT * away) return flat;
  const end = d.y < 0 ? 'bottom' : 'top';
  return Math.hypot(d.x, d.z) >= LEANING * away ? `${end}, ${flat}` : end;
}

/** Number of the host round nearest to the point `p` on it. */
function hostRound(host, p) {
  let away;
  if (host.shape === 'mesh') {
    away = (rd) => Math.min(...rd.stitches.map((s) => length(sub(s.pos, p))));
  } else {
    const at = onLine(host.frame, p);
    const s = host.profile.nearestS(at.t, at.r);
    away = (rd) => Math.abs(rd.s - s);
  }
  let best = host.rounds[0];
  for (const rd of host.rounds) if (away(rd) < away(best)) best = rd;
  return best.index;
}
