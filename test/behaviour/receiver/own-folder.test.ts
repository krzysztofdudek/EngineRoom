// A job in the person's own folder: only the command that typed it has that folder and its variables, so it starts the worker, which
// waits until the receiver has a place for the job.
import assert from 'node:assert/strict';
import test from 'node:test';
import { inventedClock } from '../../../sim/things/clock.ts';
import { lifeOf } from '../../../sim/things/life.ts';
import { passes, passing } from '../../../sim/things/passing.ts';
import { computerIn, type Computer } from '../../../sim/things/receiving.ts';
import { given, type Script } from '../../../sim/worlds/one-job.ts';
import { ANVIL, HANDED } from '../../../sim/worlds/two-computers.ts';
import { isCommandWord } from '../../../src/shared/domain/texts.ts';
import type { HandIn, Over, Refusal, Unsure } from '../../../src/talk/offers.ts';
import { COMPUTES, its, networkless, printedBy, SCRIPT, two, typed as typedJob } from '../../driver/two.ts';

const IN_FOLDER: Script = { ...SCRIPT, job: { ...SCRIPT.job, code: null, packages: null, prepare: null }, made: [] };
function typed(mark: string): HandIn {
  const { found, ...rest } = typedJob(mark);
  return { ...rest, typed: { ...rest.typed, no_job: true }, found: { ...found, runs: 'asked', job: { ...found.job, command: ['npm', 'test'].map((one) => given(isCommandWord, one)), prepare: null, keep: [], folder: HANDED.typed.folder } }, picture: null };
}
function alone(more: Partial<Computer> = {}) {
  const clock = inventedClock();
  return { clock, anvil: computerIn(networkless, clock, ANVIL, { facts: { ...COMPUTES, areas: null }, script: IN_FOLDER, alone: true, ...more }) };
}
/** Lets the time of that world go on until it is so. */
async function until(clock: ReturnType<typeof inventedClock>, is: () => boolean) { for (let nth = 0; !is(); nth += 1) { assert.ok(nth < 1_000, 'it never comes'); await passes(clock, 100); } }
type Really = ReturnType<typeof alone>['anvil'];
const howOf = (over: Over | Refusal | Unsure | 'no answer') => typeof over === 'object' && 'what' in over ? { how: over.how, exit: over.exit, why: over.why } : over;
const RAN = { how: 'ran', exit: 3, why: null };
/** It began once, in the worker of its command, and nothing is left. */
function once({ really, groups, stopped, taken }: Really, said = '') {
  const began = [...really].filter(([, one]) => one.began > 0);
  assert.deepEqual([began.length, began[0]?.[1].began, groups.size, stopped], [1, 1, 0, []], said);
  assert.ok(taken.includes(began[0]?.[0] as never), `${said}: the receiver has started it`);
}

test('its worker is started by its command, and by nobody else', async () => {
  const { clock, anvil } = alone();
  const job = anvil.types(typed('a1'));
  assert.deepEqual(howOf(await passing(clock, job.over)), RAN);
  once(anvil);
  assert.deepEqual([anvil.byCommand, anvil.holds, anvil.knocked], [['a1'], [], [['a1', 2]]]);
  assert.equal(job.text([...anvil.really.keys()][0] as never), printedBy({ ...IN_FOLDER, prepares: { ...IN_FOLDER.prepares, prints: '' } }));
});

test('a job that works on a copy gets no worker from its command', async () => {
  const { clock, anvil } = alone({ script: SCRIPT });
  assert.deepEqual(howOf(await passing(clock, anvil.types(typedJob('a1')).over)), RAN);
  assert.deepEqual([anvil.byCommand, anvil.taken, anvil.knocked, anvil.holds.length], [[], [], [], 1]);
});

test('a command that is cut at any step takes nothing from its job, also while that waits', async () => {
  const whole = lifeOf('command');
  const first = alone({ facts: { ...COMPUTES, cores: 1, areas: null } });
  await passing(first.clock, first.anvil.types(typed('a1'), whole).over);
  assert.ok(whole.steps() > 10);
  for (let step = 1; step <= whole.steps(); step += 1) {
    const { clock, anvil } = alone({ facts: { ...COMPUTES, cores: 1, areas: null } });
    const before = anvil.types(typed('a0'));
    await until(clock, () => before.states().includes('begun'));
    void anvil.types(typed('a1'), lifeOf('command', step));
    assert.deepEqual(howOf(await passing(clock, before.over)), RAN);
    const over = howOf(await passing(clock, anvil.command.follow({ mark: typed('a1').mark }, null, () => {})));
    if (typeof over === 'object' && 'refused' in over) { assert.equal(over.refused, 'unknown-job', `cut at ${step}`); continue; }
    // Between the answer that the job is kept and the start of its worker the command has one step.
    if (typeof over === 'object' && 'why' in over && over.why === 'lost-twice') { assert.equal(anvil.byCommand.length, 1, `cut at ${step}`); continue; }
    assert.deepEqual(over, RAN, `cut at ${step}`);
    assert.equal([...anvil.really.values()].filter(({ began }) => began === 1).length, 2, `cut at ${step}`);
  }
});

test('its receiver may vanish at any step: the job runs once, and never without what the command had', async () => {
  const whole = alone();
  await passing(whole.clock, whole.anvil.types(typed('a1')).over);
  const steps = whole.anvil.receivers[0]?.moments() ?? [];
  assert.ok(steps.length > 40, `only ${steps.length} steps`);
  for (const step of steps) {
    const { clock, anvil } = alone({ vanishes: [step] });
    const job = anvil.types(typed('a1'));
    assert.deepEqual(howOf(await passing(clock, job.over)), RAN, `vanishes at ${step}`);
    once(anvil, `vanishes at ${step}`);
  }
});

test('when its worker is gone it ends without a result, and does not run without its variables', async () => {
  const { clock, anvil } = alone({ worksFor: 1 });
  const over = await passing(clock, anvil.types(typed('a1')).over);
  assert.deepEqual(howOf(over), { how: 'did-not-run', exit: null, why: 'lost-twice' });
  assert.equal((over as Over).no_worker, 'gone', 'and it says what is known');
  assert.deepEqual([[...anvil.really.values()].some(({ began }) => began > 0), anvil.holds, anvil.groups.size], [false, [], 0]);
  assert.ok(clock.now() < 65_000, `it held its place for ${clock.now()} ms`);
});

test('a worker that is there and takes long to open its door is waited for, and its job is never lost', async () => {
  const { clock, anvil } = alone({ hangsAfter: 100_000 });
  assert.deepEqual(howOf(await passing(clock, anvil.types(typed('a1')).over)), RAN);
  assert.ok(clock.now() >= 100_000);
  once(anvil);
});

test('whether a slow worker is waited for hangs on whether the system shows it before its door', async () => {
  const { clock, anvil } = alone({ hangsAfter: 100_000, seenAfter: 100_000 });
  const over = await passing(clock, anvil.types(typed('a1')).over);
  assert.deepEqual([howOf(over), (over as Over).no_worker], [{ how: 'did-not-run', exit: null, why: 'lost-twice' }, 'gone']);
  const seen = alone({ hangsAfter: 100_000, seenAfter: 20_000 });
  assert.deepEqual(howOf(await passing(seen.clock, seen.anvil.types(typed('a1')).over)), RAN);
  once(seen.anvil);
});

for (const [minutes, most] of [[30, 5], [3, 1.5]] as const) test(`one that is there and never opens keeps the place of a job of ${minutes} minutes for ${most} at most, each of two times, and the job says so`, async () => {
  const { clock, anvil } = alone({ hangsAfter: 24 * 3_600_000, facts: { ...COMPUTES, cores: 1, areas: null } });
  const job = typed('a1');
  const first = anvil.types({ ...job, found: { ...job.found, limits: { minutes, quiet_minutes: null } } });
  const over = await passing(clock, first.over);
  assert.deepEqual([howOf(over), (over as Over).no_worker], [{ how: 'did-not-run', exit: null, why: 'lost-twice' }, 'silent']);
  assert.ok(clock.now() > most * 60_000 && clock.now() < 2 * most * 60_000 + 15_000, `it held its place for ${clock.now()} ms`);
  await passes(clock, 5_000);
  assert.deepEqual([anvil.groups.size, [...anvil.really.values()].some(({ began }) => began > 0)], [0, false], 'and then its worker is ended');
});

test('a worker that opens only after the place was free once still gets its job', async () => {
  const { clock, anvil } = alone({ hangsAfter: 7 * 60_000, suffers: 'disturbed' });
  assert.deepEqual(howOf(await passing(clock, anvil.types(typed('a1')).over)), RAN);
  once(anvil);
});

test('its worker may be ended at any step: the job begins once or not at all, and its place comes free', async () => {
  const hows = new Set<string>();
  for (let step = 1; step <= 40; step += 1) {
    const { clock, anvil } = alone({ worksFor: step });
    const over = howOf(await passing(clock, anvil.types(typed('a1')).over)) as typeof RAN;
    hows.add(over.how);
    const began = [...anvil.really.values()].reduce((sum, one) => sum + one.began, 0);
    assert.ok(over.how === 'ran' ? began === 1 : began <= 1, `ended at ${step}: began ${began} times`);
    assert.equal(anvil.groups.size, 0, `ended at ${step}`);
    if (over.how !== 'ran') assert.ok(clock.now() < 65_000, `ended at ${step}: ${clock.now()} ms`);
  }
  assert.deepEqual([...hows], ['did-not-run', 'ran']);
});

test('its programs are seen like those of any other job: one that is frozen past its limit goes on, and what it used counts', async () => {
  const [from, until] = [500, 11 * 60_000];
  const { clock, place, anvil } = await two({ script: { ...IN_FOLDER, steps: [{ rest: 60_000 }, ...IN_FOLDER.steps] }, anvil: { frozen: { from, until }, uses: () => [{ of: 'worker', processor: 2_000, memory: 3 * 2 ** 30, still: null }] } });
  const job = typed('a1');
  const over = await passing(clock, anvil.types({ ...job, found: { ...job.found, limits: { minutes: 3, quiet_minutes: null } } }).over);
  assert.deepEqual(howOf(over), RAN);
  assert.ok(clock.now() >= until);
  once(anvil);
  assert.equal(its(place)[0]?.run.used?.memory_mb, 3_072);
});

test('a job that no worker can read ends too, whenever its receiver vanishes', async () => {
  const { found, ...rest } = typed('a1');
  const wrong = { ...rest, found: { ...found, job: { ...found.job, command: typedJob('a1').found.job.command } } };
  for (const vanishes of Array.from({ length: 40 }, (_, nth) => nth + 1)) {
    const { clock, anvil } = alone({ vanishes: [vanishes] });
    const { over } = anvil.types(wrong);
    let isOver = false;
    void over.then(() => { isOver = true; });
    for (let nth = 0; nth < 400 && !isOver; nth += 1) await passes(clock, 1_000);
    assert.ok(isOver, `vanishes at ${vanishes}: ${anvil.journal.join(' | ')}`);
  }
});

test('one that is withdrawn while it waits leaves no worker behind, also when that comes only later', async () => {
  const { clock, anvil } = alone({ facts: { ...COMPUTES, cores: 1, areas: null } });
  const before = anvil.types(typed('a0'));
  await until(clock, () => before.states().includes('begun'));
  const job = anvil.types(typed('a1'));
  await until(clock, () => anvil.groups.has('a1' as never));
  assert.equal(await passing(clock, anvil.command.order({ do: 'cancel', which: { mark: typed('a1').mark } })), 'done');
  assert.equal((howOf(await passing(clock, job.over)) as { how: string }).how, 'withdrawn');
  await passes(clock, 1);
  assert.deepEqual([anvil.groups.has('a1' as never), anvil.groups.has('a0' as never)], [false, true], 'and the worker of the other goes on');
  anvil.startsWorker('a1' as never);
  await until(clock, () => !anvil.groups.has('a1' as never));
  assert.deepEqual(howOf(await passing(clock, before.over)), RAN);
});

test('in a queue it runs where it was typed, and in the same way', async () => {
  const { clock, anvil, heron } = await two({ script: IN_FOLDER });
  const over = await passing(clock, anvil.types(typed('a1')).over);
  assert.deepEqual(howOf(over), RAN);
  once(anvil);
  assert.equal(heron.really.size, 0);
});

test('in a queue it may run for as long as any other job, although nobody but the queue decides about it', async () => {
  let works = () => 0;
  // It works all the time, or it would be ended as hanging.
  const { clock, anvil } = await two({ script: { ...IN_FOLDER, steps: [{ rest: 600_000 }, ...IN_FOLDER.steps] }, anvil: { uses: () => [{ of: 'worker', processor: works(), memory: 1_000_000, still: null }] } });
  works = () => clock.now();
  assert.deepEqual(howOf(await passing(clock, anvil.types(typed('a1')).over)), RAN);
  assert.ok(clock.now() >= 600_000);
  once(anvil);
});

test('in a queue it ends as well when its worker is gone', async () => {
  const { clock, anvil } = await two({ script: IN_FOLDER, anvil: { worksFor: 1 } });
  const { over } = anvil.types(typed('a1'));
  let came: unknown;
  void over.then((it) => { came = howOf(it); });
  for (let nth = 0; nth < 120 && !came; nth += 1) await passes(clock, 1_000);
  assert.deepEqual([came, anvil.taken, anvil.holds], [{ how: 'did-not-run', exit: null, why: 'lost-twice' }, [], []]);
});

test('a computer that gets another name runs the job that is under way and the one that waits, each once', async () => {
  const file = (some: object) => JSON.stringify({ form: 1, cores: 1, ...some });
  for (const next of [file({ name: 'Heron' }), file({ name: 'Heron', server: { address: 'kettle.example.com:4600' } })]) {
    let now = file({});
    const { clock, anvil } = alone({ facts: COMPUTES, lies: () => now });
    const [job, waits] = [anvil.types(typed('a1')), anvil.types(typed('a2'))];
    await until(clock, () => job.states().includes('begun') && anvil.byCommand.length === 2);
    assert.deepEqual(anvil.knocked.map(([mark]) => mark), ['a1'], 'the other one waits for its place');
    now = next;
    anvil.receivers.at(-1)?.end();
    assert.deepEqual([howOf(await passing(clock, job.over)), howOf(await passing(clock, waits.over))], [RAN, RAN], next);
    await passes(clock, 60_000);
    assert.deepEqual([[...anvil.really.values()].map(({ began }) => began), anvil.groups.size, anvil.byCommand], [[1, 1], 0, ['a1', 'a2']], next);
  }
});

test('a job that wants quiet is told to measure time, on a copy here and elsewhere and in the person\'s own folder, and no other one is', async () => {
  const wants = (job: HandIn, quiet: boolean): HandIn => ({ ...job, typed: { ...job.typed, alone: quiet } });
  for (const quiet of [true, false]) {
    const away = await two();
    await passing(away.clock, away.heron.types(wants(typedJob('j1'), quiet)).over);
    const [there, here] = [alone({ script: SCRIPT }), alone()];
    await passing(there.clock, there.anvil.types(wants(typedJob('j1'), quiet)).over);
    await passing(here.clock, here.anvil.types(wants(typed('j1'), quiet)).over);
    for (const [nth, { really }] of [away.anvil, there.anvil, here.anvil].entries()) assert.deepEqual([...really.values()].map(({ job }) => job?.measures ?? false), [quiet], String(nth));
  }
});
