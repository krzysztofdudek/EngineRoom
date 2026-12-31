// A computer that has hardly any memory and hardly any disk left ends its largest job, whether anybody answers or not.
import assert from 'node:assert/strict';
import test from 'node:test';
import { inventedClock, type Clock } from '../../../sim/things/clock.ts';
import { passes, passing } from '../../../sim/things/passing.ts';
import { computerIn, type Computer } from '../../../sim/things/receiving.ts';
import { ANVIL } from '../../../sim/worlds/two-computers.ts';
import type { Mark } from '../../../src/shared/domain/texts.ts';
import type { Over } from '../../../src/talk/offers.ts';
import { COMPUTES, its, networkless, SCRIPT, two, typed } from '../../driver/two.ts';

const GB = 1_073_741_824;
const [SECOND, MINUTE] = [1_000, 60_000];
const ENDLESS = { ...SCRIPT, exit: 143, steps: Array.from({ length: 900 }, (_, nth) => [{ print: 'out', text: `line ${nth}\n` }, { rest: 1_000 }] as const).flat() };
/** Told to end, it goes on tidying up for a minute. */
const DEAF = { ...ENDLESS, tidies: MINUTE };
type There = ReturnType<typeof computerIn>;

/** The same clock as a computer has it that somebody sets: only what it says of the day moves, and nothing rings sooner or later. */
function settable(clock: Clock) {
  let ahead = 0;
  const own: Clock = { ...clock, now: () => clock.now() + ahead, ring: (at, what) => clock.ring(at - ahead, what), until: (at) => clock.until(at - ahead) };
  return { own, sets(ms: number) { ahead += ms; } };
}
/** A computer with 64 GB, of which others hold 10. Each run holds what `holds` says, in gigabytes, as long as it is there. */
function memoryOf(clock: Clock) {
  const world = { holds: (_run: Mark): { readonly memory: number } => ({ memory: 1 }), isMeasured: (_run: Mark) => true, disk: 35 as number | null, others: 10, answers: true, isSilent: () => false, there: undefined as There | undefined};
  const held = () => [...world.there?.groups.keys() ?? []].reduce((sum, run) => sum + world.holds(run).memory, 0);
  const room = () => {
    return { free: Math.max(0.5, 64 - world.others - held()), disk: world.disk };
  };
  const parts: Partial<Computer> = {
    machine: () => { if (!world.answers || world.isSilent()) return 'could not ask'; const { free, disk } = room(); return { memory: 64 * GB, memory_free: free * GB, memory_held: (64 - free) * GB, disk_free: disk === null ? null : disk * GB }; },
    uses: (_, run) => !world.isMeasured(run) ? 'could not ask' : [{ of: `worker ${run}`, processor: clock.now(), memory: world.holds(run).memory * GB, still: null }],
  };
  return { world, parts };
}
function alone(more: Partial<Computer> = {}, facts: Partial<Computer['facts']> = {}) {
  const clock = inventedClock();
  const { world, parts } = memoryOf(clock);
  const { own, sets } = settable(clock);
  const anvil = computerIn(networkless, own, ANVIL, { facts: { ...COMPUTES, areas: null, ...facts }, script: ENDLESS, alone: true, ...parts, ...more });
  world.there = anvil;
  return { clock, world, anvil, sets };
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
    real.world.holds = () => { began ??= all.clock.now(); return { memory: Math.min(grown(), 52) }; };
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
  world.disk = 20;
  world.answers = true;
  await passes(clock, 5 * SECOND);
  for (let nth = 0; nth < 10; nth += 1) { world.disk = 11; await passes(clock, 1_900); world.disk = 20; await passes(clock, 2_100); }
  goesOn('never two looks in a row');
  world.disk = 11;
  assert.notEqual(await within(clock, job.over, MINUTE), 'no answer');
});

const LONG = { ...ENDLESS, steps: Array.from({ length: 400 }, () => [{ print: 'out', text: 'goes on\n' }, { rest: 20_000 }] as const).flat() };
const longer = (mark: string) => { const its = typed(mark); return { ...its, found: { ...its.found, limits: { minutes: 120, quiet_minutes: null } } }; };
const REST = 30 * MINUTE;

test('it ends the one of several that holds the most in the memory, and then no other for half an hour, whatever the numbers do, also with a new receiver', async () => {
  for (const vanishes of [false, true]) {
    const { clock, world, anvil } = alone({ script: LONG }, { cores: 8 });
    const jobs = ['a1', 'a2', 'a3'].map((one) => anvil.types(longer(one)));
    for (const job of jobs) await begins(clock, job);
    const runs = [...anvil.groups.keys()];
    const gone = () => 3 - anvil.groups.size;
    // Each end gives something back for a moment, and then a program of the person has it.
    world.holds = (run) => ({ memory: [15, 26, 11][runs.indexOf(run)] ?? 0 });
    world.disk = 11;
    isEnded(await within(clock, (jobs[1] as typeof jobs[0] & {}).over, MINUTE), { held_mb: 26 * 1024 });
    const at = clock.now();
    await passes(clock, 5 * SECOND);
    world.others = 36;
    if (vanishes) anvil.receivers.at(-1)?.end();
    await passes(clock, REST - MINUTE);
    assert.equal(gone(), 1, `vanishes: ${vanishes}`);
    isEnded(await within(clock, (jobs[0] as typeof jobs[0] & {}).over, 2 * MINUTE), { held_mb: 15 * 1024 });
    assert.ok(clock.now() - at > REST - 20 * SECOND);
    assert.equal(gone(), 2);
  }
});

test('a clock that somebody sets brings no second end and holds none up for longer', async () => {
  for (const [ms, vanishes] of [[60 * MINUTE, false], [-60 * MINUTE, false], [-60 * MINUTE, true]] as const) {
    const { clock, world, anvil, sets } = alone({ script: LONG }, { cores: 8 });
    const jobs = ['a1', 'a2'].map((one) => anvil.types(longer(one)));
    for (const job of jobs) await begins(clock, job);
    [world.holds, world.disk, world.others] = [() => ({ memory: 26 }), 11, 10];
    while (anvil.groups.size === 2) await passes(clock, 100);
    world.others = 36;
    await passes(clock, MINUTE);
    sets(ms);
    if (vanishes) anvil.receivers.at(-1)?.end();
    await passes(clock, 28 * MINUTE);
    assert.equal(anvil.groups.size, 1, `${ms}, vanishes: ${vanishes}`);
    await passes(clock, 4 * MINUTE);
    assert.equal(anvil.groups.size, 0, `${ms}, vanishes: ${vanishes}`);
  }
});

test('an end that found no room on the disk is written down as soon as there is some, also when no job is left', async () => {
  const { clock, world, anvil } = alone({ script: LONG });
  const first = anvil.types(longer('a1'));
  await begins(clock, first);
  anvil.state.lacksRoomFor('last-resort');
  [world.holds, world.disk] = [() => ({ memory: 52 }), 11];
  isEnded(await within(clock, first.over, MINUTE), { held_mb: 52 * 1024 });
  await passes(clock, MINUTE);
  assert.equal(anvil.state.rows.has('last-resort'), false);
  anvil.state.lacksRoomFor(null);
  await passes(clock, 5 * SECOND);
  anvil.receivers.at(-1)?.end();
  await passes(clock, 5 * SECOND);
  world.disk = 35;
  const second = anvil.types(longer('a2'));
  await begins(clock, second);
  world.disk = 11;
  await passes(clock, 20 * MINUTE);
  assert.deepEqual([second.states().at(-1), anvil.groups.size], ['begun', 1]);
});

test('what a job held longer ago than a minute is not known, and then it is not ended', async () => {
  const { clock, world, anvil } = alone({ script: LONG });
  const job = anvil.types(longer('a1'));
  await begins(clock, job);
  world.holds = () => ({ memory: 30 });
  await passes(clock, 5 * SECOND);
  world.isMeasured = () => false;
  await passes(clock, 65 * SECOND);
  [world.others, world.disk] = [33, 11];
  await passes(clock, 5 * MINUTE);
  assert.deepEqual([job.states().at(-1), anvil.groups.size], ['begun', 1]);
  world.isMeasured = () => true;
  await passes(clock, 5 * SECOND);
  world.disk = 35;
  await passes(clock, 5 * SECOND);
  // A computer that is short may well take most of a minute for its answer.
  world.isMeasured = () => false;
  await passes(clock, 40 * SECOND);
  world.disk = 11;
  isEnded(await within(clock, job.over, 30 * SECOND), { held_mb: 30 * 1024 });
});

test('a computer that says nothing at every second look is helped all the same', async () => {
  const { clock, world, anvil } = alone();
  const job = anvil.types(typed('a1'));
  await begins(clock, job);
  [world.holds, world.disk] = [() => ({ memory: 52 }), 11];
  world.isSilent = () => Math.floor(clock.now() / (2 * SECOND)) % 2 === 0;
  isEnded(await within(clock, job.over, 20 * SECOND), { held_mb: 52 * 1024 });
});

test('whoever cancels it meanwhile gives it no more time, and the record still says why it was ended', async () => {
  const { clock, world, anvil } = alone({ script: DEAF });
  const job = anvil.types(typed('a1'));
  await begins(clock, job);
  await passes(clock, 5 * SECOND);
  [world.holds, world.disk] = [() => ({ memory: 52 }), 11];
  await passes(clock, 7 * SECOND);
  const since = clock.now();
  assert.equal(await passing(clock, anvil.command.order({ do: 'cancel', which: { mark: typed('a1').mark } })), 'done');
  while (anvil.groups.size > 0) await passes(clock, 100);
  assert.ok(clock.now() - since <= 12 * SECOND, `it took ${clock.now() - since}`);
  await passes(clock, 5 * SECOND);
  assert.deepEqual(anvil.record.resorts.map(({ held_mb }) => held_mb), [52 * 1024]);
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

test('a full computer ends its largest job as a last resort at the same numbers as any other', async () => {
  for (const [free, disk, ends] of [[2, 14, true], [2, 16, false], [4, 14, false]] as const) for (const is of ['shared', 'full'] as const) {
    const { clock, world, anvil } = alone();
    assert.equal(await passing(clock, anvil.command.order({ do: 'mode', of: ANVIL, is, until: null })), 'done');
    const job = anvil.types(typed('a1'));
    await begins(clock, job);
    world.holds = () => ({ memory: 64 - world.others - free });
    world.disk = disk;
    const over = await within(clock, job.over, 30 * SECOND);
    if (ends) isEnded(over, {}, is); else assert.equal(over, 'no answer', `${is}: ${free} GB of memory and ${disk} GB of the disk are free`);
  }
});
