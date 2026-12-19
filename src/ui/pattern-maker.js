/**
 * Makes the pattern of a whole design in the pattern worker, so the page keeps
 * running while a big example is worked out. Only the newest request counts: a newer one, or
 * cancel(), stops a worker that is still busy (it starts afresh) and answers the older request
 * with null. When the worker can't run, the error is reported and every request is made on the
 * page from then on, as before the worker existed.
 * @module ui/pattern-maker
 */
import { unpackResult } from '../core/pattern-transfer.js';

/** @typedef {import('./pattern-worker.js').PatternInput} PatternInput */
/**
 * @typedef {object} Made
 * @property {import('../core/pattern.js').Result} result
 * @property {[string, import('../core/mesh/mesh-rounds.js').MeshResult][]} cache pieces the worker
 *   made ([] when made on the page)
 */
/**
 * @typedef {object} WorkerLike the part of a Worker used here
 * @property {(message: unknown) => void} postMessage
 * @property {() => void} terminate
 * @property {((e: {data: any}) => void)|null} onmessage
 * @property {((e: any) => void)|null} onerror
 * @property {((e: any) => void)|null} onmessageerror
 */

/**
 * Run `fn` once the page has drawn what changed (the loading card) by default.
 * @param {() => void} fn
 */
const afterPaint = (fn) => requestAnimationFrame(() => setTimeout(fn, 0));

/**
 * @param {object} h
 * @param {() => WorkerLike} h.createWorker
 * @param {(input: PatternInput) => import('../core/pattern.js').Result} h.generateHere the same
 *   pattern on the page
 * @param {(error: unknown) => void} [h.onError]
 * @param {(fn: () => void) => void} [h.later] when a request made on the page runs
 * @returns {{make: (input: PatternInput) => Promise<Made|null>, cancel: () => void}}
 */
export function createPatternMaker({
  createWorker,
  generateHere,
  onError = console.error,
  later = afterPaint,
}) {
  /** @type {WorkerLike|null} */
  let worker = null;
  let broken = false;
  let lastId = 0;
  /** The request being made, if any. */
  let job =
    /** @type {{id: number, input: PatternInput, resolve: (m: Made|null) => void, reject: (e: unknown) => void}|null} */ (
      null
    );

  /** @param {{id: number, input: PatternInput, resolve: Function, reject: Function}} j */
  function makeHere(j) {
    try {
      j.resolve({ result: generateHere(j.input), cache: [] });
    } catch (err) {
      j.reject(err);
    }
  }

  function fail(err) {
    onError(err);
    broken = true;
    worker?.terminate();
    worker = null;
    const j = job;
    job = null;
    if (j) makeHere(j);
  }

  function start() {
    try {
      worker = createWorker();
    } catch (err) {
      fail(err);
      return;
    }
    worker.onmessage = (e) => {
      const answer = e.data;
      if (!job || answer.id !== job.id) return;
      const { resolve } = job;
      job = null;
      resolve({ result: unpackResult(answer.result), cache: answer.cache });
    };
    worker.onerror = (e) => {
      e?.preventDefault?.();
      fail(e?.error ?? new Error(`The pattern worker failed: ${e?.message ?? 'no message'}`));
    };
    worker.onmessageerror = () => fail(new Error('The pattern worker sent a broken message'));
  }

  /** Answer the request being made with null; a busy worker is replaced by a fresh one. */
  function cancel() {
    if (!job) return;
    job.resolve(null);
    job = null;
    if (broken) return;
    worker?.terminate();
    start();
  }

  start();
  return {
    cancel,
    make(input) {
      cancel();
      lastId += 1;
      const id = lastId;
      return new Promise((resolve, reject) => {
        job = { id, input, resolve, reject };
        if (!broken) {
          try {
            worker.postMessage({ id, input });
          } catch (err) {
            fail(err);
          }
          return;
        }
        later(() => {
          if (job?.id !== id) return;
          const j = job;
          job = null;
          makeHere(j);
        });
      });
    },
  };
}
