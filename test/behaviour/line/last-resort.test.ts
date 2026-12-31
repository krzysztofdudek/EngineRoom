// What the line makes of a job that its computer has ended as a last resort.
import assert from 'node:assert/strict';
import test from 'node:test';
import { called, hand, setting } from '../../../sim/things/queued.ts';
import { readOver, readResult } from '../../../src/line/offers.ts';
import type { Mark } from '../../../src/shared/domain/texts.ts';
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

test('what it held is learned, and neither its time nor its cores, so that the next one waits for as much', () => {
  const queue = queueOf();
  queue.hands('a');
  queue.starts('a');
  queue.pass(60);
  queue.ends('a', END, USED);
  assert.deepEqual(queue.state.known.map(({ command, memory_mb, seconds, red_seconds, cores }) => [command, memory_mb, seconds, red_seconds, cores]), [['npm test', [20_000], [], [], []]]);
  queue.says('Anvil', { memory_mb: 65_536, memory_free_mb: 15_000, outside_memory_mb: 50_000 });
  queue.hands('b');
  assert.deepEqual([queue.on('b'), queue.job('b').waited.at(-1)?.why], [null, 'no-free-memory']);
  queue.says('Anvil', { memory_mb: 65_536, memory_free_mb: 60_000, outside_memory_mb: 5_000 });
  queue.pass(300);
  queue.says('Anvil', { memory_mb: 65_536, memory_free_mb: 60_000, outside_memory_mb: 5_000 });
  assert.equal(queue.on('b'), 'Anvil');
});

test('it is learned as no more than a computer here can ever give, or the next one would wait for good', () => {
  const queue = queueOf({ memory_mb: 16_384, memory_free_mb: 14_000 });
  queue.hands('a');
  queue.starts('a');
  queue.ends('a', END, USED);
  const [held = 0] = queue.state.known[0]?.memory_mb ?? [];
  assert.ok(held > 8_000 && held <= 16_384 - 2_048, `${held}`);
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
