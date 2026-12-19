/**
 * See it made: plays the making of the toy over it. A caption says what is
 * being made in crochet words; the bar below plays, pauses, goes to a piece, changes the speed
 * and goes to the end. Pieces fill out at their stuffing lines; at the end the toy is put on the
 * table and settles (worked out a little every frame from the start, core/settling). The design
 * never changes here.
 * @module ui/making-player
 */
import {
  SPEEDS,
  frameAt,
  planMaking,
  positionOf,
  timeOf,
  timeOfRound,
  timesFor,
} from '../core/making.js';
import {
  FALL,
  FRAMES,
  IN_HAND,
  ON_TABLE,
  createSettling,
  framesReady,
  partShape,
  workSettling,
} from '../core/settling.js';
import { add, length, sub } from '../core/vector.js';
import { escapeHtml as esc } from './dom.js';
import { STRINGS } from './strings.js';

/**
 * @typedef {import('../core/parts.js').Part} Part
 * @typedef {import('../core/geometry.js').StitchPoint} StitchPoint
 * @typedef {import('../core/vector.js').Vec3} Vec3
 * @typedef {import('../core/making.js').Making} Making
 * @typedef {import('../core/making.js').MakingFrame} MakingFrame
 * @typedef {import('../core/making.js').Speed} Speed
 * @typedef {import('../core/settling.js').Settling} Settling
 */

/** Slider steps over the whole making. */
const SLIDER_STEPS = 1000;
/** ⏮ goes back to the start of the piece, or to the one before when it just started (seconds). */
const RESTART_WITHIN = 1;
/** Longest frame step (seconds): after a pause in drawing, the making doesn't jump ahead. */
const MAX_FRAME = 0.25;
/** Milliseconds per drawn frame spent working out the settling; more while the end waits. */
const WORK_MS = 6;
const WORK_MS_WAITING = 12;

/**
 * Points between two shapes.
 * @param {Vec3[]} a
 * @param {Vec3[]} b
 * @param {number} f 0 = a … 1 = b
 */
const mix = (a, b, f) =>
  a.map((p, i) => ({
    x: p.x + (b[i].x - p.x) * f,
    y: p.y + (b[i].y - p.y) * f,
    z: p.z + (b[i].z - p.z) * f,
  }));

/**
 * @param {HTMLElement} el the player's place on the toy
 * @param {{scene: import('./scene/scene.js').Scene, onClose: () => void,
 *   onLine: (partId: string|null, line: number) => void}} options
 */
export function createMakingPlayer(el, { scene, onClose, onLine }) {
  const t = STRINGS.making;
  el.innerHTML = `<div class="making-caption" aria-live="polite">
      <p><b class="making-title"></b><span class="making-line"></span></p>
      <button type="button" data-act="compare" aria-pressed="false" hidden>${esc(t.compare)}</button>
      <button type="button" data-act="close">${esc(t.close)}</button></div>
    <div class="making-bar">
      <div class="making-track"><input type="range" min="0" max="${SLIDER_STEPS}" step="1" value="0" aria-label="${esc(t.where)}"><div class="making-marks" aria-hidden="true"></div></div>
      <div class="making-buttons">
        <button type="button" data-act="previous" aria-label="${esc(t.previous)}" title="${esc(t.previous)}">⏮</button>
        <button type="button" data-act="play" class="primary"></button>
        <button type="button" data-act="next" aria-label="${esc(t.next)}" title="${esc(t.next)}">⏭</button>
        <button type="button" data-act="speed"></button>
        <button type="button" data-act="end">${esc(t.toEnd)}</button>
      </div></div>`;
  const $ = (sel) => /** @type {HTMLElement} */ (el.querySelector(sel));
  const slider = /** @type {HTMLInputElement} */ ($('input'));
  const compareButton = $('[data-act=compare]');

  /** @type {Part[]} */
  let parts = [];
  /** @type {Map<string, StitchPoint[]>} */
  let points = new Map();
  /** @type {Making|null} */
  let making = null;
  /** @type {Settling|null} */
  let settling = null;
  /** @type {Speed} */
  let speed = 'normal';
  let time = 0;
  let playing = false;
  let last = 0;
  let frame = 0;
  let workFrame = 0;
  let lineKey = '';
  let comparing = false;
  /** Shapes already worked out, by part: as designed and stuffed in the hand (frames 0, IN_HAND). */
  let designed = new Map();
  let stuffed = new Map();

  const stitches = () => [...points.values()].reduce((n, pts) => n + pts.length, 0);
  const plan = () => planMaking(parts, points, timesFor(speed, stitches()));
  const settled = () => !!settling && framesReady(settling) >= FRAMES;
  const settleStep = () => making.steps.findLast((s) => s.kind === 'settle') || null;
  const finished = () => !!making && time >= making.length && settled();

  /** The latest moment that can be shown: the settling only as far as it is worked out. */
  function shownUpTo() {
    const step = settleStep();
    if (!step || settled()) return making.length;
    const ready = Math.max(0, framesReady(settling) - 1 - IN_HAND) / ON_TABLE;
    return step.start + ready * step.length;
  }
  const waiting = () => !!making && time > shownUpTo();

  /** @returns {{title: string, line: string, partId: string|null, index: number}} */
  function caption() {
    const none = { partId: null, index: -1 };
    if (finished()) {
      return { title: t.done, line: t.guess, ...none };
    }
    const step = making.steps[positionOf(making, time).step];
    if (!step) return { title: t.finished, line: '', ...none };
    if (step.kind === 'settle')
      return { title: waiting() ? t.waiting : t.settling, line: '', ...none };
    const part = parts.find((p) => p.id === step.partId);
    const l = part.lines?.[step.line];
    const title =
      step.kind === 'round'
        ? t.round({ name: part.name, n: step.round })
        : step.kind === 'sew'
          ? t.sewing({ name: part.name })
          : part.name;
    const line = step.kind === 'round' ? (l ? `${l.label}: ${l.text}` : '') : step.text;
    return { title, line, partId: part.id, index: step.line };
  }

  /** @returns {Vec3[]|null} a part stuffed in the hand, null while not worked out */
  function stuffedShape(id) {
    if (!stuffed.has(id) && framesReady(settling) > IN_HAND)
      stuffed.set(id, partShape(settling, id, IN_HAND));
    return stuffed.get(id) ?? null;
  }

  /**
   * The shape of every part now: as designed (null), filling out, stuffed, or settling.
   * @param {MakingFrame} fr
   * @returns {Map<string, Vec3[]|null>}
   */
  function shapesAt(fr) {
    const shapes = new Map();
    if (fr.settle !== null) {
      const k = Math.min(IN_HAND + Math.round(fr.settle * ON_TABLE), framesReady(settling) - 1);
      if (k >= IN_HAND) {
        for (const p of parts) shapes.set(p.id, partShape(settling, p.id, k));
        return shapes;
      }
    }
    for (const p of parts) {
      const f = fr.fills.get(p.id) ?? 0;
      const full = f > 0 ? stuffedShape(p.id) : null;
      if (!full) shapes.set(p.id, null);
      else if (f >= 1) shapes.set(p.id, full);
      else {
        if (!designed.has(p.id)) designed.set(p.id, partShape(settling, p.id, 0));
        shapes.set(p.id, mix(designed.get(p.id), full, f));
      }
    }
    return shapes;
  }

  function setComparing(on) {
    if (comparing === on) return;
    comparing = on;
    compareButton.setAttribute('aria-pressed', String(on));
    scene.showDesign(on, settling?.drop ?? 0);
  }

  function draw() {
    if (!making) return;
    const fr = frameAt(making, Math.min(time, shownUpTo()));
    scene.showMaking({ ...fr, shapes: shapesAt(fr) });
    slider.value = String(making.length ? Math.round((time / making.length) * SLIDER_STEPS) : 0);
    const c = caption();
    $('.making-title').textContent = c.title;
    $('.making-line').textContent = c.line;
    compareButton.hidden = !finished();
    if (!finished()) setComparing(false);
    const play = $('[data-act=play]');
    play.textContent = playing ? t.pause : finished() ? t.again : t.play;
    $('[data-act=speed]').textContent = t.speed[speed];
    const key = `${c.partId}:${c.index}`;
    if (key !== lineKey) {
      lineKey = key;
      onLine(c.partId, c.index);
    }
  }

  function tick(now) {
    const dt = Math.min(MAX_FRAME, (now - last) / 1000);
    last = now;
    time = Math.min(making.length, time + dt);
    if (finished()) playing = false;
    draw();
    if (playing) frame = requestAnimationFrame(tick);
  }

  /** Work out the settling a little each frame until it is done; the end waits for it. */
  function work() {
    if (!settling) return;
    const until = performance.now() + (waiting() ? WORK_MS_WAITING : WORK_MS);
    let done = false;
    while (!done && performance.now() < until) done = workSettling(settling, 1);
    // While playing, the next frame shows it; while paused at the waiting end, show it now.
    if (!playing && (done || waiting())) draw();
    if (!done) workFrame = requestAnimationFrame(work);
  }

  function setPlaying(on) {
    cancelAnimationFrame(frame);
    playing = on && !!making && making.length > 0;
    if (playing && finished()) time = 0;
    if (playing) {
      last = performance.now();
      frame = requestAnimationFrame(tick);
    }
    draw();
  }

  function seek(seconds) {
    time = Math.min(Math.max(0, seconds), making.length);
    draw();
  }

  /** Start times of the pieces, then of the sewing (when anything is sewn on) and the settling. */
  function marks() {
    const starts = making.parts.map((p) => p.start);
    const sewing = making.steps.find((s) => s.kind === 'sew');
    if (sewing) starts.push(sewing.start);
    const settle = settleStep();
    if (settle) starts.push(settle.start);
    return starts;
  }

  function previous() {
    const starts = marks();
    let i = starts.length - 1;
    while (i > 0 && starts[i] > time) i--;
    if (time - starts[i] < RESTART_WITHIN && i > 0) i--;
    seek(starts[i] ?? 0);
  }

  function next() {
    const later = marks().find((s) => s > time);
    seek(later ?? making.length);
  }

  function changeSpeed() {
    const pos = positionOf(making, time);
    const done = time >= making.length;
    speed = SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length];
    making = plan();
    time = done ? making.length : timeOf(making, pos);
    renderMarks();
    draw();
  }

  function renderMarks() {
    $('.making-marks').innerHTML = making.parts
      .map((p) => {
        const at = making.length ? (p.start / making.length) * 100 : 0;
        return `<span style="left:${at.toFixed(2)}%" title="${esc(p.name)}"></span>`;
      })
      .join('');
  }

  /** Show every part, the sewn-on ones where they are made too. */
  function fitAll() {
    const balls = [];
    for (const [id, pts] of points) {
      if (!pts.length) continue;
      const sum = pts.reduce((s, p) => add(s, p), { x: 0, y: 0, z: 0 });
      const c = { x: sum.x / pts.length, y: sum.y / pts.length, z: sum.z / pts.length };
      const r = Math.max(...pts.map((p) => length(sub(p, c))));
      balls.push({ ...c, r });
      balls.push({ ...c, y: c.y - FALL, r }); // where it lands when it is put down
      const away = making.away.get(id);
      if (away) balls.push({ ...add(c, away), r });
    }
    scene.fit(balls);
  }

  el.addEventListener('click', (e) => {
    const act = /** @type {HTMLElement} */ (e.target).closest('[data-act]')?.dataset.act;
    if (!act || !making) return;
    if (act === 'close') return close();
    if (act === 'compare') return setComparing(!comparing);
    if (act === 'play') return setPlaying(!playing);
    if (act === 'previous') return previous();
    if (act === 'next') return next();
    if (act === 'speed') return changeSpeed();
    if (act === 'end') {
      setPlaying(false);
      seek(making.length);
    }
  });
  slider.addEventListener('input', () => {
    if (making) seek((Number(slider.value) / SLIDER_STEPS) * making.length);
  });

  function close() {
    if (!making) return;
    cancelAnimationFrame(frame);
    cancelAnimationFrame(workFrame);
    playing = false;
    setComparing(false);
    making = null;
    settling = null;
    el.hidden = true;
    scene.showMaking(null);
    lineKey = '';
    onLine(null, -1);
    onClose();
  }

  return {
    /**
     * Start playing the making of these parts (already drawn on the toy for making).
     * @param {{parts: Part[], points: Map<string, StitchPoint[]>,
     *   start?: {partId: string, round: number}|null}} what
     */
    open({ parts: p, points: pts, start = null }) {
      parts = p;
      points = pts;
      making = plan();
      settling = createSettling(parts, points);
      designed = new Map();
      stuffed = new Map();
      comparing = false;
      lineKey = '';
      el.hidden = false;
      renderMarks();
      fitAll();
      cancelAnimationFrame(workFrame);
      workFrame = requestAnimationFrame(work);
      const at = start && timeOfRound(making, start.partId, start.round);
      time = at ?? 0;
      const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (still && at === null) time = making.length;
      setPlaying(!still);
    },
    close,
    toggle: () => setPlaying(!playing),
    /** Show the current moment again (after the toy was drawn anew, which shows the design). */
    redraw() {
      if (comparing) scene.showDesign(true, settling?.drop ?? 0);
      draw();
    },
    /**
     * Go to where a round is made (a pattern line was tapped).
     * @param {string} partId
     * @param {number} round
     */
    seekRound(partId, round) {
      const at = making && timeOfRound(making, partId, round);
      if (at !== null && at !== undefined) seek(at);
    },
  };
}
