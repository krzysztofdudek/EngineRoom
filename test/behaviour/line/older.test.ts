// A queue that begins from an older state than its computers have heard, or from none, asks them what has ended there before it gives anything out.
import assert from 'node:assert/strict';
import test from 'node:test';
import { asked, called, hand } from '../../../sim/things/queued.ts';
import { DEFAULTS, newLine, newQueue, rememberedOf, step, type Line } from '../../../src/line/offers.ts';
import type { Mark } from '../../../src/shared/domain/texts.ts';

type Queue = ReturnType<typeof hand>;
const [LAPTOP, SMALL, FULL] = [{ cores: 0 }, { cores: 2 }, { disk_free_mb: 0 }];
const its = (queue: Queue, computer: string) => queue.stands(computer).map(({ tell }) => tell);
const startsOn = (queue: Queue, computer: string) => queue.stands(computer).flatMap((tell) => tell.tell === 'start' ? [tell.run] : []);

/** Heron has typed `a`, and Anvil has run it and told the end. `copy` is the state from before. */
function evening(copies: (queue: Queue) => boolean = ({ state }) => state.jobs.length === 1) {
  const queue = hand();
  queue.begins(); queue.says('Heron', LAPTOP); queue.says('Anvil', FULL);
  const states: Line[] = [];
  const keeps = () => { if (copies(queue)) states.push(queue.state); };
  queue.hands('a'); keeps();
  queue.says('Anvil'); keeps();
  queue.starts('a'); keeps();
  const { run } = queue.runOf('a');
  queue.ends('a', { how: 'ran', exit: 3 });
  const [copy] = states;
  assert.ok(copy);
  return { copy, last: queue.state, run, changes: queue.state.changes, had: [{ mark: 'a' as Mark, run }] };
}
const again = (state: Line) => { const queue = hand(DEFAULTS, state); queue.begins(); return queue; };

test('a job that ended after the copy was made is not given out again: its computer is asked for the end that it has', () => {
  const { copy, run, changes, had } = evening();
  const queue = again(copy);
  queue.says('Heron', LAPTOP, [], { open: ['a'], changes });
  queue.says('Anvil', {}, [], { changes });
  assert.deepEqual([its(queue, 'Anvil'), queue.on('a')], [['what-ended'], null], 'it gives nothing out before Anvil has answered');
  queue.says('Heron', LAPTOP, [], { open: ['a'], changes, had: [] });
  queue.says('Anvil', {}, [], { changes, had });
  assert.deepEqual([startsOn(queue, 'Anvil'), queue.state.listens], [[run], null]);
  assert.ok(!its(queue, 'Anvil').includes('what-ended'), 'nobody asks twice');
  queue.ends('a', { how: 'ran', exit: 3 });
  const { over } = queue.job('a');
  assert.deepEqual([over && 'run' in over && [over.run, over.exit], queue.job('a').before], [[run, 3], []]);
  assert.deepEqual(queue.state.known, [], 'nobody knows how long it took, so nobody learns that');
});

test('a queue that begins from its own last state asks nobody, and gives out as soon as all have spoken', () => {
  const queue = hand();
  queue.begins(); queue.says('Heron', LAPTOP); queue.says('Anvil', FULL); queue.hands('a');
  const { changes } = queue.state;
  const next = again(queue.state);
  next.says('Heron', LAPTOP, [], { changes });
  next.says('Anvil', {}, [], { changes });
  assert.deepEqual([its(next, 'Heron').includes('what-ended'), next.on('a'), next.state.listens], [false, 'Anvil', null]);
});

test('one that says nothing of it, because it is off or too old, is waited for one minute in all', () => {
  const { copy, run, changes, had } = evening();
  for (const more of [{ changes }, { changes: null }]) {
    const queue = again(copy);
    queue.says('Heron', LAPTOP, [], { changes, had: [] });
    if (more.changes === null) { queue.says('Anvil', {}, [], more); assert.equal(queue.on('a'), 'Anvil', 'an earlier version knows nothing of it'); continue; }
    for (let nth = 0; nth < 5; nth += 1) { queue.pass(11); queue.says('Anvil', {}, [], more); assert.equal(queue.on('a'), null); }
    queue.pass(6); queue.says('Anvil', {}, [], more);
    assert.ok(queue.on('a') === 'Anvil' && queue.runOf('a').run !== run);
    queue.says('Anvil', {}, [queue.there('a')], { changes, had });
    assert.notEqual(queue.runOf('a').run, run, 'what has begun meanwhile goes on');
  }
});

test('a queue that has nothing left finds the end for a job that is handed in again, however late', () => {
  const { run, changes, had } = evening();
  const queue = hand();
  queue.begins('Heron', 'Anvil');
  queue.says('Heron', LAPTOP, [], { open: ['a'], changes }); queue.says('Heron', LAPTOP, [], { open: ['a'], changes, had: [] });
  queue.says('Anvil', {}, [], { changes }); queue.says('Anvil', {}, [], { changes, had });
  queue.pass(3600);
  queue.says('Heron', LAPTOP); queue.says('Anvil');
  queue.hands('a', {}, false);
  assert.deepEqual([queue.runOf('a').run, startsOn(queue, 'Anvil')], [run, [run]], 'not even its code is missing');
  queue.pass(24 * 3600);
  queue.says('Anvil', {}, [], { had: [{ mark: 'b' as Mark, run: 'r1' as Mark }] });
  queue.pass(24 * 3600);
  queue.says('Heron', LAPTOP); queue.says('Anvil');
  queue.hands('b');
  assert.notEqual(queue.job('b').run?.run, 'r1', 'after a day nothing of it is left there either');
});

test('a run that the copy has given out and nobody had heard of counts too', () => {
  const { copy, run, changes, had } = evening(({ state }) => state.jobs[0]?.run?.heard === false);
  const queue = again(copy);
  queue.says('Heron', LAPTOP, [], { changes, had: [] });
  queue.says('Anvil', {}, [], { changes });
  queue.says('Anvil', {}, [], { changes, had });
  assert.deepEqual([startsOn(queue, 'Anvil'), queue.job('a').before], [[run], []]);
});

test('a computer that does not have the run after all gets the job as a new one, once', () => {
  const { copy, run, changes, had } = evening();
  const queue = again(copy);
  queue.says('Heron', LAPTOP, [], { changes, had: [] });
  queue.says('Anvil', {}, [], { changes }); queue.says('Anvil', FULL, [], { changes, had });
  for (let nth = 0; nth < 8; nth += 1) { queue.pass(10); queue.says('Anvil', FULL); }
  assert.equal(queue.on('a'), null, 'nobody asks for it again');
  queue.says('Anvil');
  assert.deepEqual([queue.on('a'), queue.runOf('a').run === run, queue.job('a').before.map((one) => [one.run, one.end?.how])], ['Anvil', false, [[run, 'not-taken']]]);
});

test('a job of which the end is asked for keeps no other from its cores, and none takes its place', () => {
  const { copy, run, changes, had } = evening();
  const queue = again(copy);
  queue.hands('b', { typed_on: 'Anvil', command: 'npm run docs' }); queue.hands('c', { typed_on: 'Anvil', command: 'npm run waves' });
  queue.says('Heron', LAPTOP, [], { changes, had: [] });
  const there = [{ run: 'r8' as Mark, mark: 'c' as Mark, begun: true, cores: 2, alone: false, gpu: false, most_seconds: 900, core_seconds: null, memory_mb: null }];
  queue.says('Anvil', SMALL, there, { changes, had });
  assert.deepEqual([queue.runOf('a').run, queue.on('c'), queue.on('b')], [run, 'Anvil', null]);
  queue.says('Anvil', { cores: 4 }, there);
  assert.equal(queue.on('b'), 'Anvil');
});

test('a computer repeats what it has heard of the queue until that has its answer, and names what ended only when it is asked', () => {
  const name = called('Anvil');
  const had = [{ mark: 'a' as Mark, run: 'r1' as Mark }];
  let line = newLine(name, newQueue);
  const hears = (changes: number | null, highest: number | null, isAsked = false) => {
    line = step(line, { what: 'told', beside: [], changes, highest, tells: isAsked ? [{ tell: 'what-ended', to: name }] : [] }, { now: 0, awake: 0, key: '' }, DEFAULTS).state;
    return rememberedOf(line, () => had);
  };
  assert.deepEqual(rememberedOf(line, () => had), { changes: null, highest: 0, had: null });
  assert.deepEqual(hears(812, 412), { changes: 812, highest: 412, had: null });
  assert.deepEqual(hears(300, 90, true), { changes: 812, highest: 90, had });
  assert.deepEqual(hears(301, 91), { changes: 301, highest: 91, had: null });
  assert.deepEqual(hears(null, null), { changes: null, highest: 0, had: null }, 'an earlier version says neither');
});

test('the numbers of a queue that has nothing left go on above those that its computers have heard', () => {
  const queue = hand();
  queue.begins(); queue.says('Heron');
  for (const mark of ['a', 'b', 'c']) queue.hands(mark, { command: `npm run ${mark}` });
  const own = hand(DEFAULTS, newLine(called('Heron'), newQueue));
  own.begins('Heron');
  const hears = (from: Queue) => own.move({ what: 'told', tells: from.stands('Heron'), beside: [], changes: from.state.changes, highest: from.state.count });
  hears(queue);
  const next = hand();
  next.begins('Heron');
  next.says('Heron', {}, [], rememberedOf(own.state, () => []));
  next.move({ what: 'handed-in', asks: asked('d'), code_here: true });
  assert.equal(next.job('d').number, '4');
});

test('a computer that gave numbers by itself before it joined says them too', () => {
  const alone = hand(DEFAULTS, newLine(called('Heron'), null));
  alone.begins(); alone.says('Heron', LAPTOP);
  for (const mark of ['a', 'b']) alone.hands(mark, { command: `npm run ${mark}` });
  const { highest } = rememberedOf({ ...alone.state, queue: newQueue }, () => []);
  assert.equal(highest, 2);
});
