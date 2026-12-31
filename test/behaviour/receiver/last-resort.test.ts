// A computer that has hardly any memory and hardly any disk left ends its largest job, whether anybody answers or not.
import assert from 'node:assert/strict';
import test from 'node:test';
import { inventedClock, type Clock } from '../../../sim/things/clock.ts';
import { passes } from '../../../sim/things/passing.ts';
import { computerIn, type Computer } from '../../../sim/things/receiving.ts';
import { ANVIL } from '../../../sim/worlds/two-computers.ts';
import type { Mark } from '../../../src/shared/domain/texts.ts';
import type { Over } from '../../../src/talk/offers.ts';
import { COMPUTES, its, networkless, SCRIPT, two, typed } from '../../driver/two.ts';

const GB = 1_073_741_824;
const [SECOND, MINUTE] = [1_000, 60_000];
const ENDLESS = { ...SCRIPT, exit: 143, steps: Array.from({ length: 900 }, (_, nth) => [{ print: 'out', text: `line ${nth}\n` }, { rest: 1_000 }] as const).flat() };
const DEAF = { ...ENDLESS, obeys: false };
type There = ReturnType<typeof computerIn>;

/** A computer with 64 GB, of which others hold 10. Each run holds what `holds` says, in gigabytes, as long as it is there. */
function memoryOf(clock: Clock) {
  const world = { holds: (_run: Mark): { readonly memory: number; readonly swapped?: number } => ({ memory: 1 }), disk: 35 as number | null, answers: true, there: undefined as There | undefined};
  const held = () => [...world.there?.groups.keys() ?? []].reduce((sum, run) => sum + world.holds(run).memory, 0);
  const room = () => {
    return { free: Math.max(0.5, 54 - held()), disk: world.disk };
  };
  const parts: Partial<Computer> = {
    machine: () => { if (!world.answers) return 'could not ask'; const { free, disk } = room(); return { memory: 64 * GB, memory_free: free * GB, memory_held: (64 - free) * GB, disk_free: disk === null ? null : disk * GB }; },
    uses: (_, run) => { const { memory, swapped = 0 } = world.holds(run); return [{ of: `worker ${run}`, processor: clock.now(), memory: memory * GB, swapped: swapped * GB, still: null }]; },
  };
  return { world, parts };
}
function alone(more: Partial<Computer> = {}, facts: Partial<Computer['facts']> = {}) {
  const clock = inventedClock();
  const { world, parts } = memoryOf(clock);
  const anvil = computerIn(networkless, clock, ANVIL, { facts: { ...COMPUTES, areas: null, ...facts }, script: ENDLESS, alone: true, ...parts, ...more });
  world.there = anvil;
  return { clock, world, anvil };
}
/** What a command hears within that time. */
async function within<T>(clock: Clock, over: Promise<T>, ms: number): Promise<T | 'no answer'> {
  let said: { readonly is: T } | undefined;
  void over.then((is) => { said = { is }; });
  for (const last = clock.now() + ms; !said && clock.now() < last;) await passes(clock, 100);
  return said ? said.is : 'no answer';
}
function isEnded(over: unknown, last: Partial<NonNullable<Over['last_resort']>>, said = ''): asserts over is Over {
  assert.ok(typeof over === 'object' && over !== null && 'how' in over, `${said}: ${JSON.stringify(over)}`);
  assert.partialDeepStrictEqual(over, { how: 'full-disk', on: ANVIL, last_resort: last }, said);
}
const begins = async (clock: Clock, job: { states(): readonly string[] }) => { while (!job.states().includes('begun')) await passes(clock, 100); };

test('a job that takes nearly all of the memory within five minutes, and the disk with it, is ended within half a minute, by the computer alone', async () => {
  const { clock, place, heron, anvil } = await (async () => {
    const start = memoryOf({ now: () => 0 } as Clock);
    let real: ReturnType<typeof memoryOf> | undefined;
    const parts: Partial<Computer> = { machine: () => real?.parts.machine?.() ?? start.parts.machine?.() ?? {}, uses: (containers, run) => real?.parts.uses?.(containers, run) ?? [] };
    const all = await two({ script: ENDLESS, anvil: parts });
    real = memoryOf(all.clock);
    real.world.there = all.anvil;
    let began: number | null = null;
    // It grows by ten gigabytes in a minute, and what no longer fits goes to the disk.
    const grown = () => began === null ? 0 : (all.clock.now() - began) / MINUTE * 10.4;
    real.world.holds = () => { began ??= all.clock.now(); return { memory: Math.min(grown(), 52), swapped: Math.max(0, grown() - 40) }; };
    Object.defineProperty(real.world, 'disk', { get: () => 35 - Math.max(0, grown() - 25) });
    return { ...all, ...real };
  })();
  const job = heron.types(typed('j1'));
  await begins(clock, job);
  const over = await within(clock, job.over, 10 * MINUTE);
  isEnded(over, {});
  const { memory_free_mb = 0, disk_free_mb = 0, held_mb = 0 } = over.last_resort ?? {};
  assert.ok(memory_free_mb < 3 * 1024 && disk_free_mb < 15 * 1024 && held_mb > 45 * 1024, JSON.stringify(over.last_resort));
  assert.equal(anvil.groups.size, 0, 'nothing of it is left');
  assert.deepEqual(its(place).map((one) => [one.over.how, one.before.length]), [['full-disk', 0]], 'and it does not begin again');
  assert.deepEqual(place.record.resorts.map(({ group, held_mb: held }) => [group, held]), [['Anvil', held_mb]], 'who keeps the record writes it down once');
  const known = [...place.state.rows].filter(([name]) => name.startsWith('known')).map(([, text]) => text).join('');
  assert.ok(known === '' || known.includes('memory_mb'), known);
});

test('from the moment at which both are short it takes a few seconds until its programs are asked, and ten more until the system ends them', async () => {
  for (const [script, most] of [[ENDLESS, 16], [DEAF, 18]] as const) {
    const { clock, world, anvil } = alone({ script });
    const job = anvil.types(typed('a1'));
    await begins(clock, job);
    await passes(clock, 30 * SECOND);
    [world.holds, world.disk] = [() => ({ memory: 52 }), 11];
    const since = clock.now();
    isEnded(await within(clock, job.over, MINUTE), { memory_free_mb: 2 * 1024, disk_free_mb: 11 * 1024, held_mb: 52 * 1024 });
    assert.ok(clock.now() - since <= most * SECOND, `it took ${clock.now() - since}`);
    assert.equal(anvil.groups.size, 0);
  }
});

test('one sign alone, one look alone and a number that is not known end nothing', async () => {
  const { clock, world, anvil } = alone();
  const job = anvil.types(typed('a1'));
  await begins(clock, job);
  const goesOn = (said: string) => assert.deepEqual([job.states().at(-1), anvil.groups.size], ['begun', 1], said);
  world.holds = () => ({ memory: 52 });
  for (const [disk, said] of [[15, 'the memory alone'], [null, 'nobody knows the disk']] as const) { world.disk = disk; await passes(clock, MINUTE); goesOn(said); }
  [world.holds, world.disk] = [() => ({ memory: 51 }), 11];
  await passes(clock, MINUTE);
  goesOn('the disk alone');
  [world.holds, world.answers] = [() => ({ memory: 52 }), false];
  await passes(clock, MINUTE);
  goesOn('the system says nothing');
  world.answers = true;
  world.disk = 20;
  await passes(clock, 5 * SECOND);
  for (let nth = 0; nth < 10; nth += 1) { world.disk = 11; await passes(clock, 1_900); world.disk = 20; await passes(clock, 2_100); }
  goesOn('never two looks in a row');
  world.disk = 11;
  assert.notEqual(await within(clock, job.over, MINUTE), 'no answer');
});

test('it ends the largest of several, counting what lies on the disk for want of memory, and no other one until there was room again', async () => {
  const { clock, world, anvil } = alone({}, { cores: 8 });
  const jobs = ['a1', 'a2', 'a3'].map((one) => anvil.types(typed(one)));
  for (const job of jobs) await begins(clock, job);
  const runs = [...anvil.groups.keys()];
  assert.equal(runs.length, 3);
  // The second one holds less in the memory, and more in all.
  const sizes = new Map(runs.map((run, nth) => [run, [{ memory: 25 }, { memory: 18, swapped: 20 }, { memory: 9 }][nth] ?? { memory: 0 }]));
  // What the first one gives back another program takes at once.
  world.holds = (run) => sizes.get(run) ?? { memory: 0 };
  world.disk = 11;
  const [first, second, third] = jobs as [typeof jobs[0] & {}, typeof jobs[0] & {}, typeof jobs[0] & {}];
  isEnded(await within(clock, second.over, MINUTE), { held_mb: 38 * 1024 });
  assert.equal(anvil.groups.size, 2);
  await passes(clock, 5 * SECOND);
  sizes.set(runs[0] as Mark, { memory: 43 });
  isEnded(await within(clock, first.over, MINUTE), { held_mb: 43 * 1024 }, 'the memory had been above its line meanwhile');
  await passes(clock, MINUTE);
  assert.equal(third.states().at(-1), 'begun', 'the smallest one goes on');
});

test('after one nothing more is ended while neither the memory nor the disk has been above its line, also by a new receiver', async () => {
  for (const vanish of [false, true]) {
    const { clock, world, anvil } = alone();
    const jobs = ['a1', 'a2'].map((one) => anvil.types(typed(one)));
    for (const job of jobs) await begins(clock, job);
    const runs = [...anvil.groups.keys()];
    const gone = () => !anvil.groups.has(runs[0] as Mark);
    // Whatever the first one gives back is taken at once.
    world.holds = (run) => ({ memory: run === runs[0] ? 32 : gone() ? 52 : 20 });
    world.disk = 11;
    assert.notEqual(await within(clock, (jobs[0] as typeof jobs[0] & {}).over, MINUTE), 'no answer');
    if (vanish) anvil.receivers.at(-1)?.end();
    await passes(clock, MINUTE);
    assert.ok(anvil.groups.has(runs[1] as Mark), `vanishes: ${vanish}`);
    world.disk = 20;
    await passes(clock, 5 * SECOND);
    world.disk = 11;
    await passes(clock, 30 * SECOND);
    assert.equal(anvil.groups.size, 0, 'the disk had room meanwhile');
  }
});

test('when no job holds a good part of the memory none is ended', async () => {
  const { clock, world, anvil } = alone({ machine: () => ({ memory: 64 * GB, memory_free: GB, memory_held: 63 * GB, disk_free: 5 * GB }) });
  const job = anvil.types(typed('a1'));
  await begins(clock, job);
  world.holds = () => ({ memory: 6 });
  await passes(clock, MINUTE);
  assert.equal(anvil.groups.size, 1);
  world.holds = () => ({ memory: 6.5 });
  isEnded(await within(clock, job.over, MINUTE), { held_mb: 6.5 * 1024 });
});

test('it ends in the same way and with the same words when the receiver vanishes at any step of it', async () => {
  const run = async (vanishes: readonly number[]) => {
    const { clock, world, anvil } = alone({ vanishes });
    const job = anvil.types(typed('a1'));
    await begins(clock, job);
    await passes(clock, 5 * SECOND);
    [world.holds, world.disk] = [() => ({ memory: 52 }), 11];
    const from = anvil.receivers[0]?.steps() ?? 0;
    const over = await within(clock, job.over, 2 * MINUTE);
    isEnded(over, { held_mb: 52 * 1024 }, `vanishes at ${vanishes}`);
    assert.equal(anvil.groups.size, 0, `vanishes at ${vanishes}`);
    return [from, anvil.receivers[0]?.steps() ?? 0] as const;
  };
  const [from, to] = await run([]);
  for (let step = from; step <= to; step += 3) await run([step]);
});
