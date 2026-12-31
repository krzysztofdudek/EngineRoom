// What the line makes of a job that its computer has ended as a last resort.
import assert from 'node:assert/strict';
import test from 'node:test';
import { called, hand, setting } from '../../../sim/things/queued.ts';
import { readOver, readResult } from '../../../src/line/offers.ts';
import type { CommandWord, Mark } from '../../../src/shared/domain/texts.ts';
import { standsOf } from '../../../src/telling/domain/line.ts';

const ITS = { memory_free_mb: 2_210, disk_free_mb: 11_400, held_mb: 20_000 };
const END = { how: 'full-disk', exit: 143, last_resort: ITS } as const;
const USED = { core_seconds: 900, memory_mb: 19_000 };
function queueOf(facts: object = {}) {
  const queue = hand();
  queue.begins('Anvil', 'Heron');
  queue.says('Heron', { cores: 0, memory_mb: 8_192, memory_free_mb: 6_000 });
  queue.says('Anvil', { memory_mb: 65_536, memory_free_mb: 60_000, ...facts });
  return queue;
}

test('it is told once, does not run again, and another job that waits for the same run hears the same', () => {
  const queue = queueOf();
  const same = { exactly: 'x' as Mark };
  queue.hands('a', same);
  queue.starts('a');
  queue.hands('b', same);
  assert.equal(queue.job('b').with, 'a');
  const { run } = queue.runOf('a');
  queue.pass(60);
  const over = queue.move({ what: 'over', computer: called('Anvil'), run, end: END, used: { ...USED, still_seconds: null } });
  const notes = over.tells.flatMap((tell) => tell.tell === 'last-resort' ? [tell.change] : []);
  assert.deepEqual(notes, [{ ...ITS, group: 'Anvil', at: queue.job('a').run?.ended_at }]);
  for (const mark of ['a', 'b']) assert.partialDeepStrictEqual(queue.job(mark).over, END, mark);
  const gone = queue.move({ what: 'gone', computer: called('Anvil'), run });
  queue.says('Anvil', { memory_mb: 65_536, memory_free_mb: 60_000 });
  assert.deepEqual([gone.tells.filter(({ tell }) => tell === 'last-resort' || tell === 'given'), queue.on('a'), queue.job('a').before], [[], 'Anvil', []]);
});

const FREE = { memory_mb: 49_152, memory_free_mb: 28_000, outside_memory_mb: 20_480 };
test('the next one of the same words waits for a third of the memory of that computer at most, also with a larger one in the line that may not run it', () => {
  for (const [held_mb, learned] of [[48_000, 16_384], [9_000, 9_000]] as const) {
    const queue = queueOf(FREE);
    const here = { may_go: ['Anvil', 'Heron'], entry: 'npm *' as CommandWord };
    queue.says('Heron', { cores: 0, memory_mb: 131_072, memory_free_mb: 100_000 });
    queue.hands('a', here);
    queue.starts('a');
    queue.pass(60);
    queue.ends('a', { ...END, last_resort: { ...ITS, held_mb } }, USED);
    assert.deepEqual(queue.state.known.map(({ command, memory_mb, seconds, red_seconds, cores }) => [command, memory_mb, seconds, red_seconds, cores]), [['npm test', [learned], [], [], []]], 'nothing under its entry, and neither its time nor its cores');
    queue.says('Anvil', { ...FREE, memory_free_mb: learned - 1_000, outside_memory_mb: 49_152 - learned + 1_000 });
    queue.hands('b', here);
    assert.deepEqual([queue.on('b'), queue.job('b').waited.at(-1)?.why], [null, 'no-free-memory']);
    queue.says('Anvil', FREE);
    queue.pass(300);
    queue.says('Anvil', FREE);
    assert.equal(queue.on('b'), 'Anvil');
  }
});

test('what earlier runs of the same words held gives way to it, so the next one can start', () => {
  const queue = queueOf(FREE);
  const here = { may_go: ['Anvil'] };
  for (const mark of ['o1', 'o2']) {
    queue.hands(mark, here);
    queue.starts(mark);
    queue.pass(60);
    queue.ends(mark, { how: 'ran', exit: 0 }, { ...USED, memory_mb: 22_000 });
    queue.says('Anvil', FREE);
  }
  queue.hands('a', here);
  queue.starts('a');
  queue.pass(60);
  queue.ends('a', { ...END, last_resort: { ...ITS, held_mb: 48_000 } }, USED);
  const smaller = { ...FREE, memory_free_mb: 22_000, outside_memory_mb: 27_152 };
  queue.says('Anvil', smaller);
  queue.hands('b', here);
  queue.pass(300);
  queue.says('Anvil', smaller);
  assert.deepEqual([queue.state.known.find(({ command }) => command === 'npm test')?.memory_mb, queue.on('b')], [[16_384], 'Anvil']);
});

test('a computer hears its two lines with each run, its own where it has some', () => {
  for (const [settings, lines] of [[setting({}), [3, 15]], [setting({ some: new Map([[called('Anvil'), { lastMemoryGb: 0 }]]) }, { lastDiskGb: 25 }), [0, 25]]] as const) {
    const queue = hand(settings);
    queue.begins('Anvil');
    queue.says('Anvil');
    queue.hands('a', { typed_on: 'Anvil' });
    assert.deepEqual(queue.stands('Anvil').flatMap((tell) => tell.tell === 'start' ? [[tell.last_memory_gb, tell.last_disk_gb]] : []), [lines]);
  }
});

test('an end is read without what was left too, and one that says it wrongly is none', () => {
  const plain = { how: 'full-disk', exit: 143 };
  assert.deepEqual([readResult(plain), readResult(END), readResult({ ...plain, last_resort: { held_mb: 'much' } })], [plain, END, undefined]);
  const over = { ...plain, on: 'Anvil', run: 'r1', of: null, from_memory: false, missing: null, had_company: null, still_seconds: null };
  assert.deepEqual([readOver(over), readOver({ ...over, last_resort: ITS })], [over, { ...over, last_resort: ITS }]);
});

test('the status says it for a day', () => {
  const queue = queueOf();
  queue.hands('a');
  queue.starts('a');
  queue.ends('a', END, USED);
  const { ended_at = null } = queue.job('a').run ?? {};
  const said = (hours: number) => standsOf(queue.state, [], { now: (ended_at ?? 0) + hours * 3_600_000, awake: queue.state.awake, key: '0' as never }, setting({})).groups.find(({ name }) => name === 'Anvil')?.lastResort;
  assert.deepEqual([said(23), said(25)], [{ of: 'Anvil', at: ended_at, ...ITS }, null]);
});
