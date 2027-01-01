// A job whose code does not get to a computer: that computer is barred for it, and what lies at the queue itself counts against nobody.
import assert from 'node:assert/strict';
import test from 'node:test';
import { hand } from '../../../sim/things/queued.ts';
import { readNoResult, type NoResult } from '../../../src/line/offers.ts';

const LOST = { how: 'no-code' } as const, FULL = { how: 'no-code', at_queue: 'full' } as const, GONE = { how: 'no-code', at_queue: 'gone' } as const, NO_ROOM = { how: 'no-room' } as const;

/** Invented computers, each with room for one job. */
function yard(...names: readonly string[]) {
  const queue = hand();
  const says = () => { for (const name of names) queue.says(name, { cores: 2, disk_free_mb: 400_000 }, queue.state.jobs.flatMap(({ asks, run }) => run?.on === name && run.heard && !run.gone ? [queue.there(asks.mark)] : [])); };
  queue.begins(...names);
  says();
  return Object.assign(queue, {
    /** Its place is gone after five seconds, and whoever typed it brings its code again when that is asked for. */
    fails(mark: string, end: NoResult) {
      queue.pass(5); queue.ends(mark, end);
      const { code_here, over, asks } = queue.job(mark);
      if (!code_here && !over) queue.move({ what: 'code-here', mark: asks.mark });
    },
    waits(seconds: number) { for (let nth = 0; nth < seconds; nth += 5) { queue.pass(5); says(); queue.move({ what: 'time' }); } },
  });
}
const TAKES = { measured: { cores: 2, memory_mb: null, seconds: 600 } };
const whyOn = (queue: ReturnType<typeof yard>, mark: string, name: string) => queue.stands('Heron').flatMap((tell) => tell.tell === 'waits' && tell.mark === mark ? tell.reasons : []).find(({ on }) => on === name)?.why;

test('a computer to which the code of a job did not get twice is barred for it, and the job goes to the next one', () => {
  for (const end of [LOST, NO_ROOM]) {
    const queue = yard('Anvil', 'Gable');
    queue.hands('a', TAKES);
    const were: (string | null)[] = [];
    for (let nth = 0; nth < 4; nth += 1) { were.push(queue.on('a')); if (nth < 3) { queue.fails('a', end); queue.waits(5); } }
    assert.deepEqual(were.toSorted(), ['Anvil', 'Anvil', 'Gable', 'Gable']);
    queue.starts('a'); queue.ends('a');
    assert.equal(queue.job('a').over?.how, 'ran');
  }
});

test('beside computers that are barred for it a job waits for the one that is busy, however often it was started', () => {
  for (const end of [LOST, NO_ROOM]) {
    const queue = yard('Anvil', 'Gable', 'Kettle', 'Skiff');
    queue.hands('long', { ...TAKES, may_go: ['Skiff'] }); queue.starts('long');
    queue.hands('a', TAKES);
    for (let nth = 0; nth < 6; nth += 1) { assert.notEqual(queue.on('a'), 'Skiff'); queue.fails('a', end); queue.waits(5); }
    assert.deepEqual([queue.on('a'), queue.job('a').over, whyOn(queue, 'a', 'Anvil'), whyOn(queue, 'a', 'Skiff')], [null, null, 'lost-twice', 'cores']);
    queue.ends('long');
    assert.equal(queue.on('a'), 'Skiff');
  }
});

test('a job ends with the reason when no computer is left to which its code can get, and not before', () => {
  for (const end of [LOST, NO_ROOM]) {
    const queue = yard('Anvil', 'Gable');
    queue.hands('a', TAKES);
    for (let nth = 0; nth < 4; nth += 1) { assert.equal(queue.job('a').over, null); queue.fails('a', end); queue.waits(5); }
    const { over } = queue.job('a');
    assert.deepEqual(over?.how === 'did-not-run' && [over.because, over.in_vain], ['lost-twice', { how: end.how, times: 4 }]);
  }
});

test('a job that was lost for two reasons ends without the one of some of its runs', () => {
  const queue = yard('Anvil');
  queue.hands('a', TAKES);
  queue.fails('a', LOST); queue.waits(5); queue.fails('a', { how: 'lost' }); queue.waits(5);
  const { over } = queue.job('a');
  assert.deepEqual(over?.how === 'did-not-run' && [over.because, over.in_vain], ['lost-twice', undefined]);
});

test('what lies at the queue counts against no job and no computer, and each pause is longer than the one before', () => {
  for (const [end, longer] of [[FULL, [5, 10, 20, 40, 80, 160, 300, 300, 300]], [GONE, [0, 5, 10, 20, 40, 80, 160, 300, 300]]] as const) {
    const queue = yard('Anvil');
    queue.hands('a', TAKES);
    const pauses: number[] = [];
    for (let nth = 0; nth < 9; nth += 1) {
      queue.fails('a', end);
      let seconds = 0;
      for (; !queue.on('a') && seconds < 900; seconds += 5) queue.waits(5);
      pauses.push(seconds);
    }
    assert.deepEqual(pauses, longer);
    assert.equal(queue.job('a').over, null);
    queue.starts('a'); queue.ends('a');
    assert.equal(queue.job('a').over?.how, 'ran');
  }
});

test('while the disk of the queue is full the job says so, keeps its place, and another one goes on', () => {
  const queue = yard('Anvil');
  queue.hands('a', TAKES); queue.waits(5); queue.hands('b', TAKES);
  for (let nth = 0; nth < 4; nth += 1) { queue.fails(queue.on('a') ? 'a' : 'b', FULL); while (!queue.on('a') && !queue.on('b')) queue.waits(5); }
  const waiting = queue.on('a') ? 'b' : 'a';
  assert.ok(queue.job('a').since < queue.job('b').since);
  assert.equal(queue.job(waiting).over, null);
  const alone = yard('Anvil');
  alone.hands('a', TAKES); alone.fails('a', FULL);
  assert.equal(whyOn(alone, 'a', 'Anvil'), 'queue-full');
  alone.hands('own', { ...TAKES, typed_on: 'Anvil' });
  assert.equal(alone.on('own'), 'Anvil');
});

test('the computer where the job was typed has its code, so it takes the job while the queue cannot give it', () => {
  const queue = yard('Anvil', 'Heron');
  queue.hands('own', { ...TAKES, may_go: ['Heron'] }); queue.starts('own');
  queue.hands('a', TAKES);
  assert.equal(queue.on('a'), 'Anvil');
  for (let nth = 0; nth < 4; nth += 1) { queue.fails('a', FULL); if (nth < 3) queue.waits(60); }
  assert.equal(queue.on('a'), null);
  queue.ends('own');
  assert.equal(queue.on('a'), 'Heron');
});

test('that the queue itself was the cause stays with the state', () => {
  for (const end of [FULL, GONE, LOST]) assert.deepEqual(readNoResult(JSON.parse(JSON.stringify(end))), end);
});
