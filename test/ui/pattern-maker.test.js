import test from 'node:test';
import assert from 'node:assert/strict';
import { createPatternMaker } from '../../src/ui/pattern-maker.js';

/** A worker that answers when told to; it remembers what it was sent and whether it was stopped. */
function fakeWorkers() {
  const made = [];
  const createWorker = () => {
    const w = {
      sent: [],
      stopped: false,
      onmessage: null,
      onerror: null,
      onmessageerror: null,
      postMessage(m) {
        w.sent.push(m);
      },
      terminate() {
        w.stopped = true;
      },
      /** Answer the last job with a result named `name`. */
      reply(name) {
        const { id } = w.sent.at(-1);
        w.onmessage({ data: { id, result: { parts: [], name }, cache: [['k', name]] } });
      },
    };
    made.push(w);
    return w;
  };
  return { made, createWorker };
}
const input = (name) => ({ balls: [], options: { name }, edits: [] });
const here = (i) => ({ parts: [], name: `here:${i.options.name}` });

test('a design is made in the worker, which is started at once', async () => {
  const { made, createWorker } = fakeWorkers();
  const maker = createPatternMaker({ createWorker, generateHere: here });
  assert.equal(made.length, 1);
  const p = maker.make(input('bear'));
  assert.deepEqual(made[0].sent[0].input, input('bear'));
  made[0].reply('bear');
  assert.deepEqual(await p, { result: { parts: [], name: 'bear' }, cache: [['k', 'bear']] });
});

test('a newer request stops the busy worker; the older one gets null', async () => {
  const { made, createWorker } = fakeWorkers();
  const maker = createPatternMaker({ createWorker, generateHere: here });
  const first = maker.make(input('dino'));
  const second = maker.make(input('cat'));
  assert.equal(await first, null);
  assert.equal(made[0].stopped, true);
  assert.equal(made.length, 2, 'a fresh worker makes the newer one');
  made[1].reply('cat');
  assert.equal((await second).result.name, 'cat');
  // A late answer of a stopped worker changes nothing.
  made[0].onmessage({ data: { id: 1, result: { parts: [] }, cache: [] } });
});

test('a request after the last one was answered keeps the worker', async () => {
  const { made, createWorker } = fakeWorkers();
  const maker = createPatternMaker({ createWorker, generateHere: here });
  const a = maker.make(input('a'));
  made[0].reply('a');
  await a;
  const b = maker.make(input('b'));
  made[0].reply('b');
  assert.equal((await b).result.name, 'b');
  assert.equal(made.length, 1);
  assert.equal(made[0].stopped, false);
});

test('cancel answers null and starts a fresh worker; with nothing busy it does nothing', async () => {
  const { made, createWorker } = fakeWorkers();
  const maker = createPatternMaker({ createWorker, generateHere: here });
  maker.cancel();
  assert.equal(made.length, 1);
  const p = maker.make(input('owl'));
  maker.cancel();
  assert.equal(await p, null);
  assert.equal(made[0].stopped, true);
  assert.equal(made.length, 2);
});

test('a failing worker is reported; that request and later ones are made on the page', async () => {
  const { made, createWorker } = fakeWorkers();
  const errors = [];
  const maker = createPatternMaker({
    createWorker,
    generateHere: here,
    onError: (e) => errors.push(e),
    later: (fn) => fn(),
  });
  const p = maker.make(input('fox'));
  let prevented = false;
  made[0].onerror({ message: 'boom', preventDefault: () => (prevented = true) });
  assert.equal((await p).result.name, 'here:fox');
  assert.equal(errors.length, 1);
  assert.match(String(errors[0].message), /boom/);
  assert.ok(prevented);
  assert.equal(made[0].stopped, true);
  assert.deepEqual(await maker.make(input('elk')), { result: here(input('elk')), cache: [] });
  assert.equal(made.length, 1, 'no new worker after a failure');
});

test('no worker at all (old browser): made on the page after the card is drawn', async () => {
  const errors = [];
  const waiting = [];
  const maker = createPatternMaker({
    createWorker: () => {
      throw new Error('no workers');
    },
    generateHere: here,
    onError: (e) => errors.push(e),
    later: (fn) => waiting.push(fn),
  });
  assert.equal(errors.length, 1);
  const first = maker.make(input('a'));
  const second = maker.make(input('b'));
  assert.equal(await first, null);
  assert.equal(waiting.length, 2);
  for (const fn of waiting) fn();
  assert.equal((await second).result.name, 'here:b');
});

test('a message that can not be sent falls back to the page; a page error rejects', async () => {
  const errors = [];
  const maker = createPatternMaker({
    createWorker: () => ({
      postMessage() {
        throw new Error('DataCloneError');
      },
      terminate() {},
    }),
    generateHere: (i) => {
      if (i.options.name === 'bad') throw new Error('no pattern');
      return here(i);
    },
    onError: (e) => errors.push(e),
    later: (fn) => fn(),
  });
  assert.equal((await maker.make(input('ok'))).result.name, 'here:ok');
  assert.equal(errors.length, 1);
  await assert.rejects(maker.make(input('bad')), /no pattern/);
});
