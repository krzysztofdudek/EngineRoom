import assert from 'node:assert/strict';
import test from 'node:test';
import { inventedClock } from '../../../sim/things/clock.ts';
import { passes, passing } from '../../../sim/things/passing.ts';
import { computerIn } from '../../../sim/things/receiving.ts';
import { ANVIL, HANDED, name } from '../../../sim/worlds/two-computers.ts';
import { given } from '../../../sim/worlds/one-job.ts';
import { isContainerNumber } from '../../../src/shared/domain/texts.ts';
import type { Facts } from '../../../src/line/offers.ts';
import type { OwnJob, State } from '../../../src/talk/offers.ts';
import { COMPUTES, its, loadOf, networkless, printedBy, SCRIPT, two, typed as typedJob } from '../../driver/two.ts';

const LONG = { ...SCRIPT, steps: [{ rest: 90_000 }] };
const ofQueue = (said: readonly { readonly what: string }[]) => said.flatMap((one) => { if (one.what !== 'queue') return []; const { answers, why, system, runs_on } = one as Extract<State, { what: 'queue' }>; return [{ answers, why, system, runs_on }]; });
async function until(clock: Parameters<typeof passes>[0], is: () => boolean): Promise<void> {
  const last = clock.now() + 120_000;
  while (!is()) { assert.ok(clock.now() < last, 'it never came'); await passes(clock, 100); }
}
/** Without the ids of the run and of the session, which alone.test.ts follows. */
const ownOf = (status: object | string) => typeof status === 'object' && 'own' in status ? (status.own as readonly OwnJob[]).map(({ run: _, session: __, ...job }) => job) : status;

test('a computer tells the person there which of the jobs are their own, until they are over', async () => {
  const { clock, heron, anvil } = await two({ anvil: { facts: { ...COMPUTES, cores: 1 } } });
  const at = { whole: HANDED.typed.whole, folder: HANDED.typed.folder, title: HANDED.typed.title };
  const typed = heron.types(typedJob('a1'));
  await until(clock, () => typed.states().includes('begun'));
  const next = heron.types(typedJob('a2'));
  await until(clock, () => next.states().includes('waits'));
  assert.deepEqual([ownOf(await passing(clock, heron.command.status())), ownOf(await passing(clock, anvil.command.status()))], [[{ number: '1', state: 'runs', ...at }, { number: '2', state: 'waits', ...at }], []]);
  await passing(clock, Promise.all([typed.over, next.over]));
  assert.deepEqual(ownOf(await passing(clock, heron.command.status())), []);
});

test('a job stands with its folder before the queue has given it a number', async () => {
  let isSlow = false;
  const { clock, heron } = await two({ heron: { ways: () => isSlow ? { slow: 5_000 } : 'whole' } });
  isSlow = true;
  const typed = heron.types(typedJob('a1'));
  await until(clock, () => typed.said.length > 0);
  isSlow = false;
  assert.deepEqual(ownOf(await passing(clock, heron.command.status())), [{ number: null, state: null, whole: HANDED.typed.whole, folder: HANDED.typed.folder, title: HANDED.typed.title }]);
});
test('a job that may not run in the folder of the person is refused, and whoever asks later hears the same', async () => {
  const { clock, anvil } = await two();
  const job = typedJob('a1');
  const typed = anvil.types({ ...job, found: { ...job.found, runs: 'asked', job: { ...job.found.job, folder: HANDED.typed.folder } }, picture: null });
  assert.deepEqual(await passing(clock, typed.over), { refused: 'not-for-here' });
  assert.equal(typed.said[0]?.what, 'kept');
  anvil.receivers.at(-1)?.end();
  await passes(clock, 5_000);
  assert.deepEqual(await passing(clock, anvil.command.follow({ mark: job.mark }, null, () => {})), { refused: 'not-for-here' });
  assert.equal(anvil.really.size, 0);
});

test('a command hears once that the queue is silent and why its job waits, and once that it answers again', async () => {
  const silent = { answers: false, why: 'here', system: null, runs_on: null } as const;
  const again = { answers: true, why: null, system: null, runs_on: null };
  const desk = { group: { name: name('the desk'), cores: 1, alone: ANVIL } };
  const small = { ...COMPUTES, cores: 1 };
  for (const [heron, anvil, says] of [
    [small, small, silent], [{ ...small, system: 'macos' }, small, { ...silent, why: 'cannot-here', system: 'linux' }], [{ ...small, ...desk }, { ...small, ...desk }, { ...silent, why: 'group', runs_on: ANVIL }],
  ] as const) {
    const { clock, place, queue, ...both } = await two({ script: LONG, heron: { facts: heron }, anvil: { facts: anvil } });
    const typed = [1, 2, 3].map((nth) => { const job = typedJob(`a${nth}`); return both.heron.types({ ...job, found: { ...job.found, system: 'linux' } }); });
    await until(clock, () => typed.filter((one) => one.states().includes('begun')).length > 0);
    await queue.close();
    await until(clock, () => ofQueue(typed[2]?.said ?? []).length > 0);
    await place.begin();
    await passes(clock, 60_000);
    assert.deepEqual(ofQueue(typed[2]?.said ?? []), [says, again]);
  }
});

test('a command hears after 10 seconds that nothing can come from its job, and when it can again, and no byte is missing', async () => {
  const steps = Array.from({ length: 12 }, (_, nth) => [{ print: 'out', text: `${nth}\n` }, { rest: 5_000 }] as const).flat();
  const script = { ...SCRIPT, steps };
  // Either nobody opens any more, or somebody does and never answers, which nobody knows before 30 seconds are over.
  for (const [how, gone, soonest, latest] of [['nobody', 8_000, null, null], ['nobody', 25_000, 10_000, 16_500], ['never', 45_000, 28_000, 36_500]] as const) {
    let isAway = false;
    const { clock, heron } = await two({ script, heron: { ways: () => isAway ? how : 'whole' } });
    const typed = heron.types(typedJob('a1'));
    const ofOutput = () => typed.said.flatMap((one) => one.what === 'output' ? [one.comes] : []);
    await until(clock, () => typed.states().includes('begun'));
    const since = clock.now();
    isAway = true;
    if (soonest !== null) { await until(clock, () => ofOutput().length > 0); const took = clock.now() - since; assert.ok(took >= soonest && took <= latest, `${how} ${took}`); }
    await passes(clock, gone - (clock.now() - since));
    isAway = false;
    await passing(clock, typed.over);
    assert.deepEqual(ofOutput(), soonest === null ? [] : [false, true], how);
    const begun = typed.said.find((one) => one.what === 'begun');
    assert.equal(begun && typed.text(begun.run), printedBy(script));
  }
});
test('a queue that does not let a computer in is silent, and the person there hears what has to be mended', async () => {
  const { clock, place, anvil } = await two({ script: LONG });
  place.unlists(ANVIL);
  await passes(clock, 120_000);
  const typed = anvil.types(typedJob('a1'));
  await until(clock, () => ofQueue(typed.said).length > 0);
  const troubles = () => typed.said.flatMap((one) => one.what === 'queue' ? [one.trouble] : []);
  const inStatus = async () => { const status = await passing(clock, anvil.command.status()); return typeof status === 'object' && 'trouble' in status ? status.trouble : status; };
  assert.deepEqual([troubles(), await inStatus()], [['key-refused'], 'key-refused']);
  place.lists(ANVIL);
  await until(clock, () => ofQueue(typed.said).length > 1);
  assert.deepEqual([troubles(), await inStatus()], [['key-refused', null], null]);
});

test('a job for which the disk has no room is refused, also by a receiver that finds no room to begin, and runs once there is some', async () => {
  for (const early of [true, false]) {
    const { clock, anvil } = await two();
    if (early) { anvil.state.isFull(true); anvil.receivers.at(-1)?.end(); await passes(clock, 3_000); } else { await passes(clock, 1_000); anvil.state.isFull(true); }
    assert.deepEqual(await passing(clock, anvil.types(typedJob('a1')).over), { refused: 'no-room' }, `${early}`);
    anvil.state.isFull(false);
    await passes(clock, 6_000);
    const over = await passing(clock, anvil.types(typedJob('a1')).over);
    assert.ok(typeof over === 'object' && 'what' in over && over.how === 'ran', JSON.stringify(over));
    assert.deepEqual(anvil.stopped, []);
  }
});

test('a job goes to a computer that has its programs, new enough, and hears of each what it lacks when none has them', async () => {
  const needs = (mark: string, program: string, least: string | null) => { const job = typedJob(mark); return { ...job, found: { ...job.found, needs: { ...job.found.needs, programs: [{ name: name(program), least: least === null ? null : name(least) }] } } }; };
  const programs = new Map([['node', '24.1.0']]);
  const { clock, heron, anvil } = await two({ heron: { facts: COMPUTES, programs: new Map([['node', '20.9.0']]) }, anvil: { facts: COMPUTES, programs } });
  const over = await passing(clock, heron.types(needs('a1', 'node', '24')).over);
  assert.ok(typeof over === 'object' && 'what' in over && over.how === 'ran' && over.on === ANVIL, JSON.stringify(over));
  const none = await passing(clock, heron.types(needs('a2', 'pandoc', null)).over);
  assert.ok(typeof none === 'object' && 'what' in none && none.how === 'did-not-run', JSON.stringify(none));
  assert.deepEqual(none.reasons.map(({ on, why }) => [on, why]).sort(), [['Anvil', 'lacks'], ['Heron', 'lacks']]);
  programs.set('pandoc', '3.1');
  await passes(clock, 11 * 60_000);
  const later = await passing(clock, heron.types(needs('a3', 'pandoc', '3')).over);
  assert.ok(typeof later === 'object' && 'what' in later && later.how === 'ran' && later.on === ANVIL, JSON.stringify(later));
  assert.equal(anvil.stopped.length, 0);
  const app = '/Applications/Tide Table.app';
  const nowhere = await passing(clock, heron.types(needs('a4', app, null)).over);
  assert.ok(typeof nowhere === 'object' && 'what' in nowhere && nowhere.how === 'did-not-run', JSON.stringify(nowhere));
  assert.deepEqual(nowhere.reasons.map((one) => one.why === 'lacks' && [one.program, one.least, one.has]), [[app, null, null], [app, null, null]]);
  programs.set(app, 'a folder');
  await passes(clock, 11 * 60_000);
  const there = await passing(clock, heron.types(needs('a5', app, null)).over);
  assert.ok(typeof there === 'object' && 'what' in there && there.how === 'ran' && there.on === ANVIL, JSON.stringify(there));
});

test('a job waits while something else fills the computer, and begins once that has stopped', async () => {
  let [isFull, busy, last, now] = [true, 0, 0, () => 0];
  const machine = () => { const at = now(); if (isFull) busy += (at - last) * 8; last = at; return { busy }; };
  const { clock, heron, anvil } = await two({ anvil: { facts: COMPUTES, machine } });
  last = clock.now();
  now = () => clock.now();
  await passes(clock, 60_000);
  const typed = heron.types(typedJob('a1'));
  await passes(clock, 3 * 60_000);
  assert.ok(!typed.states().includes('begun'), JSON.stringify(typed.states()));
  isFull = false;
  await passes(clock, 20 * 60_000);
  const over = await passing(clock, typed.over);
  assert.ok(typeof over === 'object' && 'what' in over && over.how === 'ran' && over.on === ANVIL, JSON.stringify(over));
  assert.deepEqual(anvil.stopped, []);
});

test('a job is held to the cores that it was given, and what it used, in its containers too, goes back with its end and is no work beside it', async () => {
  const [BOX, GB] = [given(isContainerNumber, 'c1'.repeat(32)), 1_024 * 1_048_576];
  let [begun, now] = [0, () => 0];
  const since = () => begun ? now() - begun : 0;
  // Forty seconds of getting ready, then one processor all the time. A container takes another one and 2 GB for twenty seconds, and is gone a moment later.
  const box = () => ({ of: BOX, processor: Math.min(20_000, Math.max(0, since() - 20_000)), memory: 2 * GB, still: null });
  const worker = () => ({ of: 'worker', processor: 40_000 + since(), memory: GB, still: null });
  const said: (readonly [since: number, facts: Facts])[] = [];
  const uses = (containers: readonly string[]) => [worker(), ...containers.includes(BOX) && since() < 45_000 ? [box()] : []];
  const { clock, place, heron, anvil } = await two({ script: { ...SCRIPT, steps: [{ container: BOX }, { rest: 60_000 }] }, anvil: { facts: COMPUTES, uses, machine: () => ({ busy: worker().processor + box().processor, memory_held: 3 * GB }), tells: (facts) => { said.push([since(), facts]); } } });
  now = () => clock.now();
  const typed = heron.types(typedJob('a1'));
  await until(clock, () => { const is = [...anvil.really.values()].some((one) => one.began > 0); if (is) begun = clock.now(); return is; });
  const beside: (number | null)[] = [];
  for (let looks = 0; looks < 55; looks += 1) { await passes(clock, 1_000); beside.push(await loadOf(clock, heron.command, 'Anvil')); }
  assert.ok(beside.every((percent) => percent !== null && percent <= 4), JSON.stringify(beside));
  const whileBoth = said.filter(([at]) => at > 30_000 && at < 45_000).map(([, { used_cores, outside_cores, used_memory_mb, outside_memory_mb }]) => [used_cores, outside_cores, used_memory_mb, outside_memory_mb]);
  assert.ok(whileBoth.length > 0);
  assert.deepEqual(whileBoth, whileBoth.map(() => [2, 0, 3_072, 0]), 'all of it is told as used, so a Mac around it counts nothing of it again');
  await passing(clock, typed.over);
  await passes(clock, 30_000);
  const [job] = its(place);
  assert.deepEqual(anvil.holds, [[job?.run?.run, job?.run?.cores]]);
  const used = job?.run?.used;
  assert.ok(used && used.core_seconds >= 77 && used.core_seconds <= 82, `it used 80 seconds of processors: ${JSON.stringify(used)}`);
  assert.equal(used.memory_mb, 3_072);
});

test('a run that cannot be written down does not start, and starts once there is room', async () => {
  const { clock, heron, anvil } = await two();
  await passes(clock, 1_000);
  anvil.state.isFull(true);
  const typed = heron.types(typedJob('a1'));
  await passes(clock, 60_000);
  assert.deepEqual([anvil.holds, typed.states().includes('begun')], [[], false]);
  anvil.state.isFull(false);
  const over = await passing(clock, typed.over);
  assert.ok(typeof over === 'object' && 'what' in over && over.how === 'ran', JSON.stringify(over));
  assert.equal(anvil.holds.length, 1);
});

test('the place of a run that ended just before the queue was silent is free for what is typed there', async () => {
  const small = { ...COMPUTES, cores: 1 };
  const { clock, place, queue, heron, anvil } = await two({ anvil: { facts: small } });
  const first = heron.types(typedJob('a1'));
  await until(clock, () => first.states().includes('begun'));
  await queue.close();
  await passes(clock, 25_000);
  assert.deepEqual([anvil.groups.size, its(place)[0]?.over], [0, null], 'it is over, and the queue does not know it');
  const second = anvil.types(typedJob('a2'));
  const over = await passing(clock, second.over);
  assert.ok(typeof over === 'object' && 'what' in over && over.how === 'ran', JSON.stringify(over));
  await place.begin();
  await passing(clock, first.over);
});

test('what the queue has lost of a result before it heard of the end comes up again', async () => {
  let isUp = () => false;
  let isAway = true;
  const { clock, place, queue, heron, anvil } = await two({ anvil: { ways: () => isAway && isUp() ? 'nobody' : 'whole' } });
  isUp = () => [...anvil.state.rows].some(([name, text]) => name.includes('taken/') && JSON.parse(text).up);
  const typed = heron.types(typedJob('a1'));
  await until(clock, isUp);
  await queue.close();
  assert.equal(its(place)[0]?.over, null);
  for (const one of place.shelf.names()) await place.shelf.drop(one);
  isAway = false;
  await place.begin();
  const over = await passing(clock, typed.over);
  assert.ok(typeof over === 'object' && 'what' in over && over.files !== null && 'count' in over.files && over.files.count === 2, JSON.stringify(over));
  const [did] = [...anvil.really];
  assert.deepEqual([did?.[1].began, anvil.really.size], [1, 1]);
  assert.equal(typed.text(did?.[0] as never), printedBy(SCRIPT));
});

test('a job that ended just before the queue was silent has its result, and is not taken for lost', async () => {
  const { clock, place, queue, anvil } = await two();
  const typed = anvil.types(typedJob('a1'));
  await until(clock, () => typed.states().includes('begun'));
  await queue.close();
  await passes(clock, 60_000);
  assert.deepEqual([typed.states(), anvil.groups.size], [['given', 'begun', 'queue'], 0]);
  await place.begin();
  const over = await passing(clock, typed.over);
  assert.ok(typeof over === 'object' && 'what' in over && over.how === 'ran', JSON.stringify(over));
});

test('the free memory that a computer says at each look comes to the queue, and what the brake for memory does into the record of whoever decides', async () => {
  const machine = () => ({ memory: 64 * 1024 ** 3, memory_free: 4 * 1024 ** 3 });
  const { clock, place, heron, anvil } = await two({ anvil: { machine } });
  await passes(clock, 60_000);
  const holds = ({ lacks }: typeof place.record) => lacks.flatMap((one) => one.does === 'hold' ? [[one.group, one.free_mb]] : []);
  assert.deepEqual([holds(place.record), holds(anvil.record)], [[['Anvil', 4_096]], []], 'once, and only where it is decided');
  const said = await passing(clock, heron.command.status());
  assert.ok(typeof said === 'object' && 'form' in said);
  const { groups } = JSON.parse(new TextDecoder().decode(said.form)) as { readonly groups: readonly { readonly name: string; readonly memory_brake?: { readonly free_mb: number } }[] };
  assert.equal(groups.find(({ name }) => name === 'Anvil')?.memory_brake?.free_mb, 4_096);

  const later = inventedClock();
  const lone = computerIn(networkless, later, ANVIL, { facts: { ...COMPUTES, areas: null }, script: LONG, alone: true, machine });
  const typed = lone.types(typedJob('a1'));
  await passes(later, 60_000);
  assert.deepEqual([holds(lone.record), typed.states().includes('begun')], [[['Anvil', 4_096]], false], 'also on a computer alone, where no job starts meanwhile');
});

test('the load that a computer says at each look comes to the queue, and what the brake would do into the record of whoever decides', async () => {
  const machine = () => ({ processors: 10, load: 41 });
  const { clock, place, heron, anvil } = await two({ anvil: { machine } });
  await passes(clock, 120_000);
  const wanted = [{ what: 'brake', group: 'Anvil', load: 41, processors: 10 }];
  const noted = ({ brakes }: typeof place.record) => brakes.map(({ what, group, load, processors }) => ({ what, group, load, processors }));
  assert.deepEqual([noted(place.record), noted(anvil.record)], [wanted, []], 'once, and only where it is decided');
  const said = await passing(clock, heron.command.status());
  assert.ok(typeof said === 'object' && 'form' in said);
  const { groups } = JSON.parse(new TextDecoder().decode(said.form)) as { readonly groups: readonly { readonly name: string; readonly brake?: { readonly load: number; readonly cores: number | null } }[] };
  assert.partialDeepStrictEqual(groups.find(({ name }) => name === 'Anvil')?.brake, { load: 41, cores: null });

  const later = inventedClock();
  const lone = computerIn(networkless, later, ANVIL, { facts: { ...COMPUTES, areas: null }, script: LONG, alone: true, machine });
  const typed = lone.types(typedJob('a1'));
  await until(later, () => typed.states().includes('begun'));
  await passes(later, 80_000);
  assert.deepEqual(noted(lone.record), wanted);
});

test('while the system does not say how a computer is, it says its last numbers with the word that they are old, also of a single run, and then measures again', async () => {
  let [begun, isDeaf, isMute, now] = [0, false, false, () => 0];
  const since = () => begun ? now() - begun : 0;
  let last: unknown;
  const { clock, heron, anvil } = await two({ script: { ...SCRIPT, steps: [{ rest: 300_000 }] }, anvil: {
    facts: COMPUTES, uses: () => isMute ? 'could not ask' : [{ of: 'worker', processor: 2 * since(), memory: 2 ** 30, still: null }], machine: () => isDeaf ? 'could not ask' : { busy: 5 * since(), memory_held: 3 * 2 ** 30 },
    tells: ({ load_percent, outside_cores, used_cores, blind }, there) => { last = [load_percent !== null, outside_cores, used_cores, blind, there.map((one) => [one.core_seconds !== null, one.blind])]; },
  } });
  now = () => clock.now();
  const typed = heron.types(typedJob('a1'));
  await until(clock, () => { const is = [...anvil.really.values()].some((one) => one.began > 0); if (is) begun = clock.now(); return is; });
  const says = async (seconds = 40) => { await passes(clock, seconds * 1_000); return last; };
  const seen = [true, 3, 5, undefined, [[true, undefined]]];
  assert.deepEqual(await says(), seen);
  isDeaf = true;
  assert.deepEqual([await says(), await says()], Array(2).fill([true, 3, 5, true, [[true, true]]]));
  isDeaf = false;
  assert.deepEqual(await says(), seen);
  isMute = true;
  assert.deepEqual((await says() as unknown[]).slice(3), [undefined, [[true, true]]], 'a run that the system does not show');
  isMute = false;
  assert.deepEqual(await says(), seen);
  await passing(clock, typed.over);
});
