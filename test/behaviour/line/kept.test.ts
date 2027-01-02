// How a line lies on the disk, and what whoever holds it does when that goes wrong.
import assert from 'node:assert/strict';
import test from 'node:test';
import { keysFrom } from '../../../sim/ports/shared/chance.ts';
import { clockOf } from '../../../sim/ports/shared/clock.ts';
import { shelfForState } from '../../../sim/ports/shared/keeper.ts';
import { chanceOf } from '../../../sim/things/chance.ts';
import { inventedClock } from '../../../sim/things/clock.ts';
import { asked, called, facts, hand } from '../../../sim/things/queued.ts';
import { changed, read, type Row } from '../../../src/line/forms/state.ts';
import { readReason } from '../../../src/line/domain/reads.ts';
import type { Mark } from '../../../src/shared/domain/texts.ts';
import { BARS, DEFAULTS, hold, meanwhileOf, newLine, newQueue, type Happened, type Holding, type HoldsLine, type Line, type Reason, type Tell } from '../../../src/line/offers.ts';
import { stateOf } from '../../driver/saved.ts';

const of = (rows: Readonly<Record<string, unknown>>) => {
  const kind = (name: string) => Object.entries(rows).filter(([key]) => key.startsWith(`${name} `)).map(([, row]) => row);
  return read(rows.line, { jobs: kind('job'), computers: kind('computer'), known: kind('known') });
};
const nameOf = ({ kind, key }: Row) => key === null ? kind : `${kind} ${typeof key === 'string' ? key : JSON.stringify(key)}`;

test('that a line comes into a queue or leaves it is written, also when nothing else has changed', () => {
  const own = newLine(called('Heron'));
  const queue = newQueue;
  const led = { ...own, queue };
  const written = (before: Line, after: Line) => changed(before, after).puts.map(({ kind }) => kind);
  assert.deepEqual([written(own, led), written(led, own), written(led, { ...led, queue: { ...queue } })], [['line'], ['line'], []]);
});

test('the line of an older program is read whole, and written again the same, with what a job has got since', () => {
  const rows = stateOf(1);
  const found = of(rows);
  assert.ok(found && found !== 'newer');
  assert.equal(found.wrong, 0);
  assert.deepEqual(Object.fromEntries(changed(null, found.line).puts.map((row) => [nameOf(row), JSON.parse(JSON.stringify(row.holds))])), JSON.parse(JSON.stringify(rows), (_, value) => value?.asks ? { ...value, refused: null, asks: { ...value.asks, entry: null } } : value?.facts ? { ...value, facts: { ...value.facts, kept_memory: null, load: null } } : value?.how === 'did-not-run' ? { ...value, stays: null } : value));
  assert.deepEqual(changed(found.line, found.line), { puts: [], drops: [] });
});

test('a line in which nobody has said for how long a run stood still is read whole', () => {
  const rows = JSON.parse(JSON.stringify(stateOf(1), (key, value) => key === 'still_seconds' ? undefined : value));
  const found = of(rows);
  assert.ok(found && found !== 'newer' && found.wrong === 0);
  const runs = found.line.jobs.flatMap(({ run, before }) => run ? [run, ...before] : before);
  assert.deepEqual([...new Set(runs.flatMap(({ used }) => used ? [used.still_seconds] : []))], [null]);
});

test('a line in which nobody has said whether a job had company is read whole', () => {
  const found = of(JSON.parse(JSON.stringify(stateOf(1), (key, value) => key === 'had_company' ? undefined : value)));
  assert.ok(found && found !== 'newer' && found.wrong === 0);
  assert.deepEqual([...new Set(found.line.jobs.flatMap(({ over }) => over && 'had_company' in over ? [over.had_company] : []))], [null]);
});

test('of a refused code that only a newer version can name it is still known that it goes nowhere', () => {
  const refused = (code: unknown) => of(JSON.parse(JSON.stringify(stateOf(1)), (_, value) => value?.asks ? { ...value, refused: code } : value));
  for (const [code, read_as] of [['from-tomorrow', 'stays-home'], ['nothing-to-compare', 'nothing-to-compare'], [null, null], [undefined, null]] as const) {
    const found = refused(code);
    assert.ok(found && found !== 'newer' && found.wrong === 0);
    assert.deepEqual([...new Set(found.line.jobs.map((job) => job.refused))], [read_as]);
  }
});

test('a pause that 0.3.1 has kept ends as it did there, and one of today is kept with whom it was begun for', async () => {
  const rows = (of_group: boolean | undefined) => JSON.parse(JSON.stringify(stateOf(1), (key, value) => key === 'of_group' ? of_group : value));
  for (const [of_group, left] of [[undefined, 0], [false, 0], [true, 1]] as const) {
    const found = of(rows(of_group));
    assert.ok(found && found !== 'newer' && found.wrong === 0);
    const queue = hand(DEFAULTS, found.line);
    const its = () => queue.state.computers.find((one) => one.name === 'Heron')?.outs.length;
    assert.equal(its(), 1);
    queue.move({ what: 'in', of: called('Heron'), as: null, by: null });
    assert.equal(its(), left, `${of_group}`);
    queue.move({ what: 'in', of: called('Desk'), as: null, by: null });
    assert.equal(its(), 0);
  }
});

test('what others run beside a line, and for whom a job waits, are read whole from today and from 0.3.2', () => {
  const own = hand(DEFAULTS, newLine(called('Heron'), newQueue));
  own.move({ what: 'told', tells: [], beside: [{ run: 'r1' as Mark, cores: 2, gpu: true, alone: false, seconds: 60 }], changes: null, highest: null });
  const read = (left: readonly string[]) => {
    const found = of(JSON.parse(JSON.stringify(Object.fromEntries(changed(null, own.state).puts.map((row) => [nameOf(row), row.holds])), (key, value) => left.includes(key) ? undefined : value)));
    assert.ok(found && found !== 'newer' && found.wrong === 0);
    return found.line.queue?.beside.map(({ gpu, alone }) => [gpu, alone]);
  };
  assert.deepEqual([read([]), read(['gpu', 'alone'])], [[[true, false]], [[null, null]]]);
  const waits = { on: 'Anvil', why: 'group-waits' };
  assert.deepEqual([readReason(waits), readReason({ ...waits, head: 'Heron' })], [{ ...waits, head: null }, { ...waits, head: 'Heron' }]);
});

test('which project goes first is kept, and a line in which nobody has said it or whose word cannot be read is read whole', () => {
  const queue = hand();
  queue.move({ what: 'project-first', project: called('brook/a'), until: null, ends: false, by: null, typed_on: called('Kettle'), lies_here: false });
  const [line] = changed(null, queue.state).puts.filter(({ kind }) => kind === 'line');
  const held = JSON.parse(JSON.stringify(line?.holds));
  const firstOf = (first: unknown) => { const found = of({ line: { ...held, first } }); assert.ok(found && found !== 'newer' && found.wrong === 0); return found.line.first; };
  assert.deepEqual([firstOf(held.first), firstOf({ ...held.first, later: 1 }), firstOf(undefined), firstOf({ project: 3 })], [queue.state.first, queue.state.first, null, null]);
});
test('which project keeps off a computer is kept, and a word that cannot be read is left out alone', () => {
  const queue = hand();
  queue.begins(); queue.says('Anvil'); queue.says('Gable');
  for (const name of ['Anvil', 'Gable']) queue.move({ what: 'avoid', of: called(name), project: called('brook/a'), until: 2_000_000_000, because: called('films'), anyway: true, by: null, typed_on: called('Kettle'), lies_here: false });
  const [line] = changed(null, queue.state).puts.filter(({ kind }) => kind === 'line');
  const held = JSON.parse(JSON.stringify(line?.holds));
  const avoidsOf = (avoids: unknown) => { const found = of({ line: { ...held, avoids } }); assert.ok(found && found !== 'newer' && found.wrong === 0); return found.line.avoids; };
  assert.deepEqual([avoidsOf(held.avoids), avoidsOf([{ of: 'Anvil' }, { ...held.avoids[1], later: 1 }]), avoidsOf(undefined)], [queue.state.avoids, queue.state.avoids.slice(1), []]);
  assert.ok(!('avoids' in (changed(null, hand().state).puts.find(({ kind }) => kind === 'line')?.holds ?? {})), 'without a word nothing is written');
});
test('a row that is wrong is left out, and the others stay', () => {
  const rows = stateOf(1);
  const jobs = Object.keys(rows).filter((name) => name.startsWith('job '));
  for (const [name, row] of Object.entries(rows)) for (const field of Object.keys(row as object)) {
    if (name === 'line' || field === 'form') continue;
    const found = of({ ...rows, [name]: { ...row as object, [field]: { something: 'else' } } });
    assert.ok(found && found !== 'newer' && found.wrong === 1, `${name}, ${field}`);
    assert.equal(found.line.jobs.length, jobs.length - Number(name.startsWith('job ')));
  }
  assert.equal(of({ ...rows, line: { ...rows.line as object, form: 2 } }), 'newer');
  assert.equal(of({ ...rows, line: { ...rows.line as object, count: 'many' } }), undefined);
  assert.ok(of({ ...rows, line: { ...rows.line as object, more: 1 } }) !== undefined, 'a field that nobody knows is passed over');
});

/** All that 0.2.0 knows. It lays a job aside in whose reasons another one stands. */
const OF_0_2_0 = [
  'system', 'lacks', 'chip', 'memory', 'gpu', 'may-not-go', 'no-jobs', 'lost-twice', 'not-prepared', 'takes-no-others', 'out', 'silent', 'docker', 'old-version', 'on-battery', 'hot', 'short-disk', 'group-waits', 'cores', 'one-at-a-time',
  'gpu-busy', 'short-memory', 'enough-of-others', 'enough-copies', 'only-landings', 'others-can', 'needs-quiet', 'kept-for-another', 'busy-beside', 'looks-for-program', 'code-on-its-way', 'with-its-pair', 'not-heard-yet',
];
test('a job that ended without a run is kept so that 0.2.0 can read it, and every reason comes back in its order', () => {
  const queue = hand();
  queue.begins(); queue.says('Heron', { cores: 0 }); queue.says('Anvil');
  queue.hands('a'); queue.starts('a'); queue.ends('a', { how: 'not-prepared', exit: 1 }); queue.says('Anvil');
  const [job] = queue.state.jobs;
  assert.ok(job?.over?.how === 'did-not-run', JSON.stringify(job?.over));
  const [first, last] = [{ on: called('Heron'), why: 'no-jobs' }, { on: called('Anvil'), why: 'not-prepared' }] as const;
  const later = [...BARS.never, ...BARS.away, ...BARS.busy].filter((why) => !OF_0_2_0.includes(why)).map((why) => ({ on: called('Gable'), why, ...why === 'only-own-jobs' && { free_mb: 12_000 }, ...why === 'kept-off' && { project: 'brook/a', until: 1, because: 'films' } }) as Reason);
  assert.ok(later.length > 1);
  for (const reasons of [[first, last], [first, ...later, last]]) {
    const line: typeof queue.state = { ...queue.state, jobs: [{ ...job, over: { ...job.over, reasons } }] };
    const rows = JSON.parse(JSON.stringify(Object.fromEntries(changed(null, line).puts.map((row) => [nameOf(row), row.holds]))));
    assert.deepEqual(rows['job a'].over.reasons, [first, last]);
    const found = of(rows);
    assert.ok(found && found !== 'newer' && found.wrong === 0);
    assert.deepEqual(found.line.jobs, line.jobs);
  }
});

/** A line in the hand of one program after another, on an invented disk. */
function place() {
  const [world, shelf, chance] = [inventedClock(), shelfForState(), keysFrom(chanceOf(11))];
  const heard: Tell[] = [];
  return {
    shelf, heard,
    async opens(its: Partial<Pick<HoldsLine, 'of' | 'queue'>> = {}) {
      const held = await hold({ keeper: shelf.keeper, clock: clockOf(world), chance, settings: () => DEFAULTS, of: called('Anvil'), queue: null, ...its, expects: [its.of ?? called('Anvil')], tells: (tells) => { heard.push(...tells); } });
      assert.ok(typeof held !== 'string', String(held));
      return held;
    },
    passes(ms: number) { world.ring(world.now() + ms, () => {}); world.next(); },
  };
}
const says = (highest = 0): Happened => ({ what: 'said', computer: called('Anvil'), facts: facts(), there: [], open: null, highest, knows: [], changes: null, had: null });
const hands = (mark: string): Happened => ({ what: 'handed-in', asks: asked(mark, { typed_on: 'Anvil' }), code_here: true });
const run = (line: Holding) => line.state.jobs[0]?.run;

test('a move is on the disk before anybody hears of it, and the next holder goes on from there', async () => {
  const at = place();
  const line = await at.opens();
  assert.deepEqual((await line.move(says())).tells.map(({ tell }) => tell), ['memory'], 'what is free, for the record');
  at.heard.length = 0;
  const { tells } = await line.move(hands('a'), { puts: new Map([['passage a', 'far']]) });
  assert.deepEqual(tells.map(({ tell }) => tell), ['start', 'given']);
  assert.deepEqual(at.heard, tells);
  at.shelf.vanishes();
  const next = await at.opens();
  assert.deepEqual([next.state.jobs.length, next.state.holder, next.beside.get('passage a'), next.was], [1, 2, 'far', 'there']);
  assert.equal(run(next)?.run, run(line)?.run);
  assert.deepEqual(await line.move(hands('b')), { refused: 'another-holder', tells: [] });
  assert.equal(next.state.listens !== null, true);
  assert.deepEqual(next.standing(called('Anvil')).map(({ tell }) => tell), ['given'], 'nobody begins what may not fit any more');
  await next.move(says());
  assert.deepEqual(next.standing(called('Anvil')).map(({ tell }) => tell), ['start', 'note', 'given'], 'it had begun nothing, so it gets a new place');
});

test('on a full disk nothing happens, and later it does', async () => {
  const at = place();
  const line = await at.opens();
  await line.move(says());
  at.heard.length = 0;
  at.shelf.isFull(true);
  assert.deepEqual(await line.move(hands('a')), { refused: 'no-room', tells: [] });
  assert.deepEqual([line.state.jobs.length, at.heard.length], [0, 0]);
  at.passes(5_000);
  assert.equal((await line.move(says())).refused, null, 'a word that changes nothing on the disk needs no room');
  at.shelf.isFull(false);
  assert.equal((await line.move(hands('a'))).refused, null);
  assert.equal(run(line)?.on, 'Anvil');
});

test('the time of a line stands still while its holder sleeps, and goes on after a restart', async () => {
  const at = place();
  const line = await at.opens();
  await line.move(says());
  const from = line.state.awake;
  at.passes(3_600_000);
  await line.move({ what: 'time' });
  assert.equal(line.state.awake - from, 15_000);
  for (let nth = 0; nth < 20; nth += 1) { at.passes(5_000); await line.move({ what: 'time' }); }
  await line.close();
  at.passes(3_600_000);
  const next = await at.opens();
  const gap = line.state.awake - next.state.awake;
  assert.ok(gap >= 0 && gap < 60_000, `${gap}`);
});

test('a word that changes nothing for long is not written', async () => {
  const at = place();
  const line = await at.opens();
  await line.move(says());
  const lies = at.shelf.rows;
  at.passes(1_000);
  await line.move({ what: 'said', computer: called('Anvil'), facts: facts({ load_percent: 40, memory_free_mb: 9_000, blind: true }), there: [], open: null, highest: 0, knows: [], changes: null, had: null });
  assert.equal(at.shelf.rows, lies);
  await line.move(says(7));
  assert.notEqual(at.shelf.rows, lies);
});

test('what a computer has, that it is out, and that a job is forgotten are on the disk with the move that says so', async () => {
  const at = place();
  const line = await at.opens();
  const row = (name: string) => JSON.parse(at.shelf.rows.get(name) ?? 'null') as { readonly facts: object; readonly outs: readonly object[] } | null;
  const said = says() as Extract<Happened, { what: 'said' }>;
  await line.move(said);
  await line.move({ ...said, facts: facts({ cores: 3, programs: [{ name: called('pandoc'), version: called('3.1') }] }) });
  assert.partialDeepStrictEqual(row('computer Anvil')?.facts, { cores: 3, programs: [{ name: 'pandoc', version: '3.1' }] });
  await line.move({ ...said, facts: facts({ cores: 3, programs: [{ name: called('pandoc'), version: called('3.2') }] }) });
  assert.partialDeepStrictEqual(row('computer Anvil')?.facts, { programs: [{ name: 'pandoc', version: '3.2' }] });
  await line.move(hands('a'));
  await line.move({ what: 'cancel', mark: 'a' as Mark, by: null });
  await line.move({ what: 'over', computer: called('Anvil'), run: run(line)?.run as Mark, end: { how: 'withdrawn' }, used: null });
  await line.move({ what: 'gone', computer: called('Anvil'), run: run(line)?.run as Mark });
  await line.move({ what: 'out', of: called('Anvil'), out: { until: null, as: null, because: called('the lid is closed soon') }, by: null });
  assert.partialDeepStrictEqual(row('computer Anvil')?.outs, [{ because: 'the lid is closed soon' }]);
  assert.notEqual(row('job a'), null);
  at.passes(2 * 86_400_000);
  await line.move({ what: 'time' });
  assert.deepEqual([line.state.jobs.length, row('job a')], [0, null]);
});

test('a program that has ended its pause is remembered over a restart, and what an older version kept knows of none', async () => {
  const at = place();
  const out = { what: 'out', of: called('Anvil'), out: { until: null, as: called('Notes'), because: null }, by: null } as const;
  const outs = ({ state }: { readonly state: Line }) => state.computers.map((one) => one.outs.length);
  const line = await at.opens();
  await line.move(says());
  await line.move({ what: 'in', of: called('Anvil'), as: called('Notes'), by: null });
  const { ended, ...older } = JSON.parse(at.shelf.rows.get('computer Anvil') ?? '{}');
  assert.equal(ended.length, 1);
  await line.close();
  const next = await at.opens();
  await next.move(out);
  assert.deepEqual(outs(next), [0]);
  await next.close();
  at.shelf.puts(new Map([...at.shelf.rows, ['computer Anvil', JSON.stringify(older)]]));
  const last = await at.opens();
  await last.move(out);
  assert.deepEqual([last.wrong, outs(last)], [0, [1]]);
});

test('rows that cannot be read are kept aside, and never written over', async () => {
  const at = place();
  const line = await at.opens();
  await line.move(says());
  await line.move(hands('a'));
  await line.move(hands('b'));
  await line.close();
  at.shelf.puts(new Map([...at.shelf.rows, ['job a', '{"half":'], ['job b', '{}']]));
  const next = await at.opens();
  assert.deepEqual([next.wrong, next.state.jobs.length, at.shelf.rows.get('aside job a'), at.shelf.rows.has('job a')], [2, 0, '{"half":', false]);
  await next.close();
  at.shelf.puts(new Map([...at.shelf.rows, ['line', '7']]));
  const last = await at.opens();
  assert.deepEqual([last.was, at.shelf.rows.get('aside line'), at.shelf.rows.get('aside job a')], ['damaged', '7', '{"half":']);
});

test('a line goes on with its jobs when its computer joins a queue, and when it leaves it', async () => {
  const at = place();
  const alone = await at.opens();
  await alone.move(says());
  await alone.move(hands('a'));
  const name = run(alone)?.run as Mark;
  await alone.move({ what: 'begun', computer: called('Anvil'), run: name });
  await alone.move({ what: 'handed-in', asks: asked('b', { typed_on: 'Anvil', command: 'other', alone: true }), code_here: true });
  await alone.close();

  const there = [{ run: name, mark: 'a' as never, begun: true, cores: 2, alone: false, gpu: false, most_seconds: 900, core_seconds: null, memory_mb: null }];
  const own = await at.opens({ of: called('Anvil'), queue: newQueue });
  assert.notEqual(run(own)?.begun_at ?? null, null, 'what became of a job after it was handed in is kept too');
  assert.deepEqual([own.state.of, own.state.jobs.map(({ number }) => number), own.wrong], ['Anvil', ['Anvil-1', 'Anvil-2'], 0]);
  await own.move({ ...says(), there } as Happened);
  assert.deepEqual(meanwhileOf(own.state).map(({ run: one }) => one.run), [name], 'the queue hears what runs already');
  await own.move({ what: 'told', tells: [], beside: [], changes: null, highest: null });
  assert.ok(own.standing(called('Anvil')).some((tell) => tell.tell === 'hand-in' && tell.mark === 'b'), 'and gets what waits');
  await own.close();

  const again = await at.opens();
  await again.move({ ...says(), there } as Happened);
  await again.move({ what: 'over', computer: called('Anvil'), run: name, end: { how: 'ran', exit: 0 }, used: null });
  await again.move({ what: 'gone', computer: called('Anvil'), run: name });
  assert.deepEqual([again.state.queue, again.state.jobs.map(({ over, run: one }) => over?.how ?? one?.on)], [null, ['ran', 'Anvil']]);
});

test('a computer that is called something else goes on with its jobs, alone and in a queue that it joins under the new name', async () => {
  for (const queue of [null, newQueue]) {
    const at = place();
    const old = await at.opens();
    await old.move(says());
    await old.move({ what: 'handed-in', asks: asked('z', { typed_on: 'Anvil', command: 'older' }), code_here: true });
    const ended = run(old)?.run as Mark;
    await old.move({ what: 'over', computer: called('Anvil'), run: ended, end: { how: 'ran', exit: 0 }, used: null });
    await old.move({ what: 'gone', computer: called('Anvil'), run: ended });
    await old.move({ what: 'handed-in', asks: asked('a', { typed_on: 'Anvil', may_go: ['Anvil', 'Kettle'] }), code_here: true });
    const runs = old.state.jobs[1]?.run?.run as Mark;
    await old.move({ what: 'begun', computer: called('Anvil'), run: runs });
    await old.move({ what: 'handed-in', asks: asked('b', { typed_on: 'Anvil', command: 'other', alone: true }), code_here: true });
    await old.close();

    const heron = called('Heron');
    const next = await at.opens({ of: heron, queue });
    assert.ok(!JSON.stringify([next.state.jobs, next.state.computers, next.state.expects]).includes('Anvil"'), 'nothing is left of the old name');
    assert.deepEqual([next.state.of, next.state.computers.map(({ name }) => name), next.state.jobs[1]?.asks.may_go], [queue && heron, [heron], { computers: ['Heron', 'Kettle'], rented: true }]);
    const there = [{ run: runs, mark: 'a' as never, begun: true, cores: 2, alone: false, gpu: false, most_seconds: 900, core_seconds: null, memory_mb: null }];
    await next.move({ ...says(), computer: heron, there } as Happened);
    at.passes(600_000);
    await next.move({ ...says(), computer: heron, there } as Happened);
    assert.deepEqual([next.state.jobs[1]?.run?.run, next.state.jobs[1]?.before], [runs, []], 'the run still counts');
    await next.move({ what: 'over', computer: heron, run: runs, end: { how: 'ran', exit: 0 }, used: null });
    assert.ok(next.standing(heron).some((tell) => tell.tell === 'over' && tell.mark === 'a'), 'its command hears the end');
    await next.move({ what: 'gone', computer: heron, run: runs });
    assert.ok(next.standing(heron).some((tell) => tell.tell === (queue ? 'hand-in' : 'start') && tell.mark === 'b'), 'and what waited goes on');
  }
});

test('only its own name changes, not that of a computer that ran a job for it, and a queue renames nobody', async () => {
  const at = place();
  const inQueue = await at.opens({ queue: newQueue });
  await inQueue.move(says());
  await inQueue.move(hands('a'));
  const over = { how: 'ran', exit: 0, on: called('Kettle'), run: 'r1' as Mark, of: null, from_memory: false, missing: null, had_company: null, still_seconds: null } as const;
  await inQueue.move({ what: 'told', changes: null, highest: null, beside: [], tells: [{ tell: 'over', to: called('Anvil'), mark: 'a' as Mark, number: called('7'), over, minutes: 15, quiet_minutes: 5 }] });
  await inQueue.close();
  const next = await at.opens({ of: called('Heron') });
  assert.deepEqual(next.state.jobs.map(({ asks, over: end }) => [asks.typed_on, end && 'on' in end && end.on]), [['Heron', 'Kettle']]);
  await next.close();
  const queue = await at.opens({ of: null });
  assert.deepEqual([queue.state.of, queue.state.jobs.map(({ asks }) => asks.typed_on), queue.state.computers.map(({ name }) => name)], [null, ['Heron'], ['Heron']]);
});

test('that the brake for memory holds a computer, since when, and that it has let go outlast a new start of the queue', async () => {
  const at = place();
  let line = await at.opens();
  const low = { what: 'said', computer: called('Anvil'), facts: facts({ memory_free_mb: 900 }), there: [], open: null, highest: 0, knows: [], changes: null, had: null } as const;
  const goes = async (minutes: number) => { for (let nth = 0; nth < minutes * 6; nth += 1) { at.passes(10_000); await line.move(low); } };
  const shown = () => line.state.shortages.map(({ held, spent }) => [held !== null, spent]);
  const anew = async () => { await line.close(); line = await at.opens(); };
  await line.move(low);
  const since = line.state.shortages[0]?.held?.since;
  await goes(20);
  await anew();
  assert.deepEqual([shown(), line.state.shortages[0]?.held?.since], [[[true, false]], since], 'before anybody has spoken');
  await goes(8);
  assert.deepEqual(shown(), [[true, false]]);
  await goes(3);
  assert.deepEqual(shown(), [[false, true]], 'after half an hour in all');
  await anew();
  await goes(40);
  assert.deepEqual(shown(), [[false, true]], 'and it does not hold anew');
  // An older version writes a row without it, and that is one of which nobody knows.
  const { lacks_memory, ...older } = JSON.parse(at.shelf.rows.get('line') ?? '{}') as { readonly lacks_memory?: unknown };
  assert.ok(lacks_memory);
  assert.deepEqual(read(older, { jobs: [], computers: [], known: [] }), { ...read({ ...older, lacks_memory: [] }, { jobs: [], computers: [], known: [] }) as object });
  assert.notEqual(read({ ...older, lacks_memory: 'broken' }, { jobs: [], computers: [], known: [] }), undefined);
});
