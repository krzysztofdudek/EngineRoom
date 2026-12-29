// `--here`: a command in the person's own folder. It is for what has just failed as a job, and for what cannot be one.
import assert from 'node:assert/strict';
import test from 'node:test';
import { called, hand } from '../../../sim/things/queued.ts';
import { DEFAULTS, newLine, newQueue } from '../../../src/line/offers.ts';

type Some = NonNullable<Parameters<ReturnType<typeof hand>['hands']>[1]>;
function queueOf() {
  const queue = hand();
  queue.begins('Heron', 'Anvil');
  queue.says('Heron'); queue.says('Anvil');
  return queue;
}
let nth = 0;
/** What becomes of a command in the person's folder. */
function asksHere(line: ReturnType<typeof hand>, some: Some = {}) {
  const mark = `h${nth += 1}`;
  line.hands(mark, { runs: 'asked', may_go: 'home', ...some });
  const how = line.job(mark).over?.how ?? 'accepted';
  line.move({ what: 'cancel', mark: mark as never, by: null });
  return how;
}

test('what was red as a job may run in the folder for a day, wherever it ran and whoever typed it', () => {
  const queue = queueOf();
  assert.equal(asksHere(queue), 'not-for-here');
  queue.hands('a', { typed_on: 'Anvil', agent: 'a1' as never }); queue.starts('a');
  assert.equal(asksHere(queue), 'not-for-here', 'nobody knows yet how it ends');
  queue.ends('a', { how: 'ran', exit: 1 });
  assert.equal(asksHere(queue, { agent: 'a2' as never }), 'accepted');
  assert.equal(asksHere(queue, { project: 'brook/harbour' }), 'not-for-here');
  assert.equal(asksHere(queue, { command: 'npm run docs' }), 'not-for-here');
  queue.pass(86_401);
  assert.equal(asksHere(queue), 'not-for-here');
});

test('a part of it may too, when the same agent has typed both', () => {
  const queue = queueOf();
  const command = 'node --test test/tides.test.js test/boats.test.js';
  queue.hands('a', { command, agent: 'a1' as never }); queue.starts('a'); queue.ends('a', { how: 'hung', exit: 124 });
  const [mine, other] = [{ agent: 'a1' as never }, { agent: 'a2' as never }];
  assert.equal(asksHere(queue, { command: 'node --test test/boats.test.js', ...mine }), 'accepted');
  assert.equal(asksHere(queue, { command: `${command} --only`, ...mine }), 'accepted');
  assert.equal(asksHere(queue, { command: 'node --test test/boats.test.js', ...other }), 'not-for-here');
  assert.equal(asksHere(queue, { command: 'node --test test/other.test.js', ...mine }), 'not-for-here');
  assert.equal(asksHere(queue, { command: 'node --test test/boats.test.js' }), 'accepted', 'where nobody knows the agent the computer counts');
  assert.equal(asksHere(queue, { command: 'node --test test/boats.test.js', typed_on: 'Anvil' }), 'not-for-here');
});

test('only a red job opens the folder, or one that found no way to run', () => {
  const queue = queueOf();
  const after = (command: string, some: Some, end: Parameters<typeof queue.ends>[1]) => { queue.hands(command, { command, ...some }); queue.starts(command); queue.ends(command, end); return asksHere(queue, { command }); };
  assert.equal(after('green', {}, { how: 'ran', exit: 0 }), 'not-for-here');
  assert.equal(after('found', { gap: 3 }, { how: 'ran', exit: 3 }), 'not-for-here');
  assert.equal(after('red in the folder', { runs: 'asked', no_job: true }, { how: 'ran', exit: 1 }), 'not-for-here');
  queue.hands('mac', { command: 'swift test', system: 'macos' });
  assert.equal(queue.job('mac').over?.how, 'did-not-run');
  assert.equal(asksHere(queue, { command: 'swift test' }), 'accepted');
});

test('what cannot be a job is not asked for more', () => {
  const queue = queueOf();
  assert.equal(asksHere(queue, { no_job: true }), 'accepted');
  assert.equal(asksHere(queue, { runs: 'card' }), 'accepted');
});

test('a line that cannot know says yes', () => {
  const queue = queueOf();
  assert.equal(asksHere(queue, { project: null }), 'accepted', 'the queue may not see its name');
  queue.begins('Heron', 'Anvil');
  assert.equal(asksHere(queue), 'accepted', 'it does not know yet what ran without it');

  const own = hand(DEFAULTS, newLine(called('Heron'), newQueue));
  own.begins('Heron'); own.says('Heron');
  assert.equal(asksHere(own), 'accepted', 'the queue decides');
  assert.equal(asksHere(own, { seen_outside: 'counts' }), 'not-for-here', 'that may not see it, so the computer does');
  own.move({ what: 'silent' });
  assert.equal(asksHere(own, { seen_outside: 'counts' }), 'accepted', 'it cannot know what went red elsewhere');
});
