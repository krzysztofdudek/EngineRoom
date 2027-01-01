import assert from 'node:assert/strict';
import test from 'node:test';
import { passes, passing } from '../../../sim/things/passing.ts';
import { ANVIL, name } from '../../../sim/worlds/two-computers.ts';
import type { Computer } from '../../../sim/things/receiving.ts';
import { NOTHING_KNOWN, readFacts, type Facts } from '../../../src/line/offers.ts';
import { heldOnMac, isHotOnMac, isShortOnMac, isSpentOnMac } from '../../../src/shared/domain/mac.ts';
import { usedBetween } from '../../../src/shared/domain/used.ts';
import { COMPUTES, loadOf, SCRIPT, two, typed } from '../../driver/two.ts';

test('on a Mac memory is held by what programs have made, and by no copy of a file', () => {
  const pages = { size: 16_384, internal: 1_000, purgeable: 0, wired: 0, compressor: 0 };
  const table: readonly (readonly [what: string, more: Partial<typeof pages>, held: number])[] = [
    ['what programs have made', {}, 1_000], ['without what may be taken back at once', { purgeable: 300 }, 700], ['with that of the system', { wired: 200 }, 1_200],
    ['with what holds pages that were pressed together', { compressor: 50 }, 1_050], ['never less than nothing', { purgeable: 2_000, wired: 10 }, 10],
  ];
  for (const [what, more, held] of table) assert.equal(heldOnMac({ ...pages, ...more }), held * 16_384, what);
});

test('a Mac is short of memory, or hot, as soon as its system says so, and not before', () => {
  assert.deepEqual([[1, 2, 4].map(isShortOnMac), [1, 2, 4].map(isSpentOnMac)], [[false, true, true], [false, false, true]]);
  const table: readonly (readonly [pressure: number, state: number | null, hot: boolean])[] = [
    [0, null, false], [1, null, false], [2, null, false], [2, 1, false], [2, 2, true], [2, 3, true], [3, null, true], [4, null, true],
  ];
  for (const [pressure, state, hot] of table) assert.equal(isHotOnMac(pressure, state), hot, `${pressure} ${state}`);
});

test('of what a computer uses, the jobs come off and systems inside it stay, and no part is more than the whole', () => {
  const from = { at: 1_000, busy: 500, ours: 0, inside: 100 };
  const table: readonly (readonly [what: string, more: Partial<{ at: number; busy: number; ours: number; inside: number | null }>, says: ReturnType<typeof usedBetween>])[] = [
    ['nothing runs', {}, { used: 0, outside: 0, inside: 0 }],
    ['work beside the queue', { busy: 6_500 }, { used: 6, outside: 6, inside: 0 }],
    ['a job too', { busy: 6_500, ours: 2_000 }, { used: 6, outside: 4, inside: 0 }],
    ['a system inside, which is work beside the queue here', { busy: 6_500, ours: 2_000, inside: 3_100 }, { used: 6, outside: 4, inside: 3 }],
    ['a system inside that was measured a moment later', { busy: 6_500, ours: 2_000, inside: 9_100 }, { used: 6, outside: 4, inside: 4 }],
    ['whoever counts the systems inside has begun anew', { busy: 6_500, inside: 0 }, { used: 6, outside: 6, inside: 0 }],
    ['nobody can tell of systems inside', { busy: 6_500, inside: null }, { used: 6, outside: 6, inside: null }],
    ['more than all processors can do', { busy: 90_000 }, { used: 12, outside: 12, inside: 0 }],
  ];
  for (const [what, more, says] of table) assert.deepEqual(usedBetween(from, { ...from, at: 2_000, ...more }, 12), says, what);
  assert.deepEqual(usedBetween(undefined, from, 12), { used: null, outside: null, inside: null });
  assert.deepEqual([usedBetween(from, from, 12), usedBetween(from, { ...from, at: 999, busy: 700 }, 12)], Array(2).fill({ used: null, outside: null, inside: null }), 'no time lies between the two');
  assert.equal(usedBetween({ ...from, inside: null }, { ...from, at: 2_000 }, 12).inside, null, 'it could not tell before');
});

/** Six processors of twelve work, four of them for systems inside this one. */
async function told(group: Facts['group'], inside: boolean, more: Partial<Computer> = {}) {
  let now = () => 0;
  let last: Facts | undefined;
  const { clock, heron, anvil } = await two({ anvil: {
    facts: { ...COMPUTES, system: 'macos', group }, tells: (facts) => { last = facts; },
    machine: () => ({ processors: 12, busy: now() * 6, memory_held: 9 * GB, inside: inside ? { busy: now() * 4, memory_held: 5 * GB } : null }), ...more,
  } });
  now = () => clock.now();
  await passes(clock, 60_000);
  assert.ok(last);
  const { outside_cores, inside_cores, used_cores, outside_memory_mb, inside_memory_mb, used_memory_mb, tools, cores } = last;
  assert.deepEqual(anvil.stopped, []);
  return { cores: [used_cores, outside_cores, inside_cores], memory: [used_memory_mb, outside_memory_mb, inside_memory_mb], load: await loadOf(clock, heron.command, ANVIL), takes: [tools, cores] };
}
const GB = 1_024 ** 3;
test('a Mac tells what all uses, and how much of it systems inside it do, whether it stands in a group or not', async () => {
  const all = { cores: [6, 6, 4], memory: [9_216, 9_216, 5_120], takes: [true, 8] };
  assert.deepEqual(await told({ name: name('the desk'), cores: 10, alone: ANVIL }, true), { ...all, load: 17 }, 'the status shows what each computer of a group does itself');
  assert.deepEqual(await told(null, true), { ...all, load: 50 });
});
test('a computer that cannot tell of systems inside it says so, and keeps what they use among the rest', async () => {
  assert.deepEqual(await told({ name: name('the desk'), cores: 10, alone: ANVIL }, false), { cores: [6, 6, null], memory: [9_216, 9_216, null], load: 50, takes: [true, 8] });
});
test('a computer that lacks what a worker needs says that, and that it has no cores', async () => {
  assert.deepEqual((await told(null, true, { lacks: () => true })).takes, [false, 0]);
  let looks = 0;
  assert.deepEqual((await told(null, true, { lacks: () => true, machine: () => { looks += 1; return looks > 1 ? 'could not ask' : {}; } })).takes, [false, 0], 'also when the system does not say how it is');
});
test('a computer of an earlier version, which knows nothing of all this, is understood', () => {
  const { tools: _, memory_spent: ______, inside_cores: __, inside_memory_mb: ___, used_cores: ____, used_memory_mb: _____, ...earlier } = NOTHING_KNOWN;
  assert.deepEqual(readFacts(earlier), NOTHING_KNOWN);
  assert.equal(readFacts({ ...earlier, inside_cores: 'many' }), undefined);
  const blind = { ...NOTHING_KNOWN, outside_cores: 11, blind: true } as const;
  assert.deepEqual([readFacts(blind), readFacts({ ...blind, blind: 'yes' })], [blind, undefined], 'and a later one says that its numbers are old');
});

test('a job waits for a computer that lacks what a worker needs, says why, and runs there once somebody has brought that', async () => {
  let isMissing = true;
  const { clock, heron, anvil } = await two({ anvil: { lacks: () => isMissing } });
  await passes(clock, 5_000);
  const job = heron.types(typed('a1'));
  await passes(clock, 5_000);
  const waits = job.said.findLast((one) => one.what === 'waits');
  assert.ok(waits?.what === 'waits', JSON.stringify(job.said));
  assert.deepEqual([waits.reasons.find(({ on }) => on === ANVIL)?.why, anvil.holds], ['no-tools', []]);
  isMissing = false;
  await passes(clock, 60_000);
  const over = await Promise.race([job.over, Promise.resolve('not within the minute')]);
  assert.ok(typeof over === 'object' && 'what' in over && over.how === 'ran' && over.on === ANVIL, JSON.stringify(over));
});

test('a job for the graphics card goes where one is, one after the other, and to no computer without one', async () => {
  let [card, isDeaf]: [boolean | 'could not ask', boolean] = [false, false];
  const told: unknown[] = [];
  const { clock, heron, anvil } = await two({ script: { ...SCRIPT, steps: [{ rest: 40_000 }] }, anvil: { tells: ({ gpu, gpu_unsure }) => { if (isDeaf) told.push([gpu, gpu_unsure]); }, machine: () => isDeaf ? 'could not ask' : { gpu: card, memory_free: 28e9 } } });
  await passes(clock, 5_000);
  const types = (mark: string) => { const job = typed(mark); return heron.types({ ...job, typed: { ...job.typed, resource: 'gpu' } }); };
  const why = (job: ReturnType<typeof types>) => { const waits = job.said.findLast((one) => one.what === 'waits'); return waits?.what === 'waits' ? waits.reasons.find(({ on }) => on === ANVIL)?.why : undefined; };
  const none = await passing(clock, types('n1').over);
  assert.ok(typeof none === 'object' && 'what' in none, JSON.stringify(none));
  assert.deepEqual([none.how, none.reasons.find(({ on }) => on === ANVIL)?.why], ['did-not-run', 'gpu']);
  card = true;
  await passes(clock, 30_000);
  isDeaf = true;
  await passes(clock, 30_000);
  assert.ok(told.length > 0);
  assert.deepEqual(told, told.map(() => [true, false]), 'while the system does not answer, what it said last holds');
  [card, isDeaf] = ['could not ask', false];
  await passes(clock, 30_000);
  const [first, second] = [types('g1'), types('g2')];
  await passes(clock, 20_000);
  assert.deepEqual([first.states().at(-1), why(second)], ['begun', 'gpu-busy']);
  for (const job of [first, second]) { const over = await passing(clock, job.over); assert.ok(typeof over === 'object' && 'what' in over && over.how === 'ran' && over.on === ANVIL, JSON.stringify(over)); }
  assert.deepEqual(anvil.stopped, []);
});

test('a computer tells how short its memory is', async () => {
  let level = 1;
  const told: unknown[] = [];
  const { clock } = await two({ anvil: { machine: () => ({ memory_short: isShortOnMac(level), memory_spent: isSpentOnMac(level) }), tells: ({ memory_short, memory_spent }) => { told.push([memory_short, memory_spent]); } } });
  for (level of [1, 2, 4]) { await passes(clock, 60_000); assert.deepEqual(told.at(-1), [level >= 2, level >= 4]); }
});

test('two looks at the computer at the same moment give one answer, and what it uses stays known', async () => {
  let [now, isAway]: [() => number, boolean] = [() => 0, false];
  const used: (number | null)[] = [];
  // With the queue away a Docker that comes is told to the line here and has the queue asked at once, at the same moment.
  const { clock, anvil } = await two({ script: { ...SCRIPT, steps: [{ rest: 600_000 }] }, anvil: {
    ways: () => isAway ? 'nobody' : 'whole', machine: () => ({ busy: now() }), tells: (facts) => { used.push(facts.used_cores); }, docker: () => ({ answers: now() > 40_000, starts: true, after: 2_000 }),
  } });
  now = clock.now;
  void anvil.types(typed('a1'));
  await passes(clock, 8_000);
  isAway = true;
  await passes(clock, 160_000);
  assert.deepEqual([[...new Set(used.slice(used.indexOf(1)))], anvil.receivers.length], [[1], 1], JSON.stringify(used));
});
