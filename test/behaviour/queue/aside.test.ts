// A job that makes the queue itself fail is set aside, and nobody else notices. Each fault here comes from outside the code (`faulty`).
import assert from 'node:assert/strict';
import test from 'node:test';
import type { Name } from '../../../src/shared/domain/texts.ts';
import type { Run } from '../../../src/line/offers.ts';
import { asksOf, type HandIn, type ToComputer } from '../../../src/talk/offers.ts';
import { ANVIL, HERON, KETTLE, mark, name } from '../../../sim/worlds/two-computers.ts';
import { SERVICE_KEY } from '../../../sim/things/queue.ts';
import { desk } from '../../driver/desk.ts';
import { faulty, SECRET } from '../../driver/faulty.ts';
import { run as runOf } from '../../driver/lines.ts';
import { FACTS, job, LAPTOP } from '../../driver/way.ts';

type Waits = Extract<ToComputer, { tell: 'waits' }>;
const GABLE = name('Gable');
const LIFE = ['life', 'step', 'starts', 'shares', 'view', 'ways', 'bars', 'tell', 'room', 'follow'].map((file) => `line/domain/${file}.ts`);
const [BARS, VIEW, STATUS] = ['line/domain/bars.ts', 'line/domain/view.ts', 'telling/domain/line.ts'];
const own = (called: string, typed: Partial<HandIn['typed']> = {}, more: Partial<HandIn['found']> = {}) => job(called, { project: name(`brook/${called}`), same: mark(called), ...more }, typed);
/** Of the jobs the one called `bad` brings the fault, once `fault.in` says where. The queue is kept on Kettle. */
async function place(more: Parameters<typeof desk>[0] = {}) {
  const fault = faulty();
  fault.only.add('bad');
  const queue = await desk({ self: KETTLE, hands: fault.hands, ...more });
  return {
    queue, fault,
    waits: async (called: string, of: Name = HERON) => (await queue.tells(of)).find((tell): tell is Waits => tell.tell === 'waits' && tell.mark === called),
    cancels: (called: string, of: Name = HERON) => queue.asks.order(of, { do: 'cancel', which: { mark: mark(called) } }),
    faults: async () => ((await queue.status(KETTLE)).faults ?? []).map(({ at, job: of, does }) => [at?.replace(/:\d+$/, ':'), of, does]),
    logged: () => queue.place.logged.filter((one): one is { readonly fault: { readonly does: string } } => 'fault' in one).map((one) => one.fault.does),
  };
}
const marks = (all: readonly { readonly mark: string }[]) => all.map((one) => one.mark).toSorted();

test('a job with which the queue cannot reckon gets no place, its command and the status say so, and all others go on', async () => {
  for (const at of [BARS, VIEW, 'line/domain/ways.ts', 'line/domain/rents.ts']) {
    const { queue, fault, waits, cancels, faults, logged } = await place();
    await queue.types(HERON, own('before'));
    fault.in(at);
    const bad = await queue.types(HERON, own('bad'));
    assert.ok('number' in bad && bad.number === '2', 'it is kept');
    assert.ok('number' in await queue.types(HERON, own('after')), at);
    assert.deepEqual(marks(await queue.begins(ANVIL)), ['after', 'before'], at);
    const says = await waits('bad');
    assert.deepEqual([says?.aside, says?.number, says?.reasons], [true, '2', []], at);
    assert.equal((await waits('after'))?.aside, undefined);
    assert.deepEqual(await faults(), [[`${at}:`, 2, 'set-aside']]);
    const [seen, steers] = [await queue.status(HERON), await queue.status(KETTLE)];
    assert.deepEqual(seen.waiting.map(({ number, set_aside, why, reasons }) => [number, set_aside, why, reasons]), [[2, true, null, []]]);
    assert.deepEqual([seen.faults, seen.in_itself, seen.state?.is], [undefined, undefined, 'well'], 'where it is concerns whoever may pause');
    assert.ok(!JSON.stringify([queue.place.logged, steers.faults]).includes(SECRET), 'what the fault says may hold a name');
    assert.deepEqual(logged(), ['set-aside'], 'once in the log');
    await queue.later(30_000);
    const met = fault.met;
    await queue.later(30_000);
    assert.equal(fault.met, met, 'and it is not tried again at each move');
    assert.equal(await cancels('bad'), 'done', at);
    assert.deepEqual([await faults(), await waits('bad')], [[], undefined]);
  }
});

test('several such jobs are found in one move, and of each kind of word that comes meanwhile nothing is lost', async () => {
  const { queue, fault, faults, cancels } = await place();
  const bad = ['bad', 'bad2', 'bad3', 'bad4', 'bad5', 'bad6', 'bad7', 'bad8', 'bad9', 'bad10', 'bad11'];
  for (const one of bad) fault.only.add(one);
  await queue.asks.order(KETTLE, { do: 'pause', until: null, because: null });
  for (const one of bad) await queue.types(HERON, own(one));
  await queue.types(HERON, own('good'));
  fault.in(BARS);
  await queue.asks.order(KETTLE, { do: 'go-on' });
  assert.equal((await queue.status(KETTLE)).pause?.on, false, 'what the person said holds');
  await queue.later(5_000);
  assert.deepEqual(marks(await queue.begins(ANVIL)), ['good']);
  assert.equal((await faults()).filter(([, , does]) => does === 'set-aside').length, bad.length);
  assert.equal(await cancels('bad7'), 'done');
});

test('a job that runs when the fault comes goes on: what its computer says of it is kept, its cores stay taken, and its result comes home', async () => {
  const { queue, fault, faults } = await place();
  await queue.types(HERON, own('bad'));
  const [run] = await queue.begins(ANVIL);
  assert.equal(run?.mark, 'bad');
  fault.in(BARS, VIEW, 'line/domain/tell.ts', 'line/domain/ways.ts', 'line/domain/room.ts');
  await queue.types(HERON, own('big', {}, { limits: { minutes: 20, quiet_minutes: null, cores: 8 } as never }));
  await queue.later(5_000);
  assert.deepEqual(await faults().then((all) => all.map(([, of, does]) => [of, does])), [[1, 'set-aside']]);
  assert.ok(!(await queue.tells(ANVIL)).some((tell) => tell.tell === 'end'), 'nobody ends it');
  await queue.types(HERON, own('small'));
  assert.ok((await queue.begins(ANVIL)).some((one) => one.mark === 'small'), 'beside it others begin');
  assert.equal(await queue.ends(ANVIL, run as NonNullable<typeof run>), 'kept');
  const over = (await queue.tells(HERON)).find((tell) => tell.tell === 'over' && tell.mark === 'bad');
  assert.ok(over?.tell === 'over' && over.over.how === 'ran' && over.over.exit === 0);
  assert.deepEqual(await faults(), [], 'what is over is nobody\'s trouble');
});

test('a fault in the very move of a word keeps that word: a start, an end, a withdrawal, a job handed in', async () => {
  const { queue, fault, cancels } = await place();
  fault.only.add('bad2');
  await queue.types(HERON, own('bad'));
  const [start] = (await queue.tells(ANVIL)).filter((tell) => tell.tell === 'start');
  assert.ok(start);
  fault.in(...LIFE);
  queue.there.get(ANVIL)?.push({ run: start.run, mark: start.mark, begun: true, cores: start.cores, alone: false, gpu: false, most_seconds: 1_800, core_seconds: null, memory_mb: null });
  assert.equal(await queue.says(ANVIL), 'kept');
  fault.in();
  assert.ok((await queue.status(KETTLE)).groups.flatMap(({ runs }) => runs).some(({ number, began_at }) => number === 1 && began_at !== null), 'it has begun');
  fault.in(...LIFE);
  assert.ok('number' in await queue.types(HERON, own('bad2')));
  assert.equal(await cancels('bad2'), 'done');
  await queue.ends(ANVIL, start, 0, { end: { how: 'ran', exit: 3 } });
  const over = (await queue.tells(HERON)).find((tell) => tell.tell === 'over' && tell.mark === 'bad');
  assert.ok(over?.tell === 'over' && 'exit' in over.over && over.over.exit === 3);
  assert.equal((await queue.report(HERON)).length, 2, 'both stand in the record');
});

test('a job typed with --now that is set aside ends at once, as one that finds no place', async () => {
  const { queue, fault } = await place();
  fault.in(BARS);
  await queue.types(HERON, own('bad', { now: true }));
  const [tell] = (await queue.tells(HERON)).filter((one) => 'mark' in one && one.mark === 'bad');
  assert.ok(tell?.tell === 'over' && tell.over.how === 'not-now');
});

test('it stays aside over a restart, and is tried again with another version or when a computer changes', async () => {
  for (const what of ['version', 'computer'] as const) {
    const { queue, fault, waits } = await place();
    fault.in(BARS);
    await queue.types(HERON, own('bad'));
    // After this the job is read from the disk, and brings no fault any more.
    await queue.again();
    await queue.speak();
    await queue.later(61_000);
    assert.equal((await waits('bad'))?.aside, true);
    assert.deepEqual(await queue.begins(ANVIL), []);
    if (what === 'version') { queue.place.releases('1.0.1'); await queue.again(); await queue.speak(); await queue.later(61_000); }
    else { queue.facts.set(ANVIL, { ...FACTS, gpu: true }); await queue.later(5_000); }
    assert.deepEqual(marks(await queue.begins(ANVIL)), ['bad'], what);
  }
});

test('one that fails again with the next version is set aside again', async () => {
  const { queue, fault, waits } = await place();
  fault.in(BARS);
  await queue.types(HERON, own('bad'));
  queue.facts.set(ANVIL, { ...FACTS, gpu: true });
  const met = fault.met;
  await queue.later(5_000);
  assert.ok(fault.met > met, 'it was tried');
  assert.equal((await waits('bad'))?.aside, true);
});

test('when no job is the cause nobody gets a place, the queue hears all and says so, and goes on when it has passed', async () => {
  const fault = faulty();
  const { queue, faults, waits, cancels } = await place({ computers: [[HERON, LAPTOP], [ANVIL, fault.facts(FACTS)]] });
  await queue.types(HERON, own('first'));
  const [run] = await queue.begins(ANVIL);
  assert.ok(run);
  fault.in('line/domain/lacks.ts', 'line/domain/step.ts', 'line/domain/programs.ts', 'line/domain/look-for.ts', BARS, VIEW, 'line/domain/room.ts', 'line/domain/computer.ts');
  assert.ok('number' in await queue.types(HERON, own('second')));
  assert.ok('number' in await queue.types(HERON, own('third')));
  for (const one of ['fourth', 'fifth']) assert.ok('number' in await queue.types(HERON, own(one)));
  assert.ok(fault.met > 0);
  const status = await queue.status(HERON);
  assert.ok(status.in_itself?.nothing_begins, JSON.stringify(status.in_itself));
  assert.deepEqual([status.state?.is, status.state?.why, status.state?.ends_by], ['broken', null, 'person']);
  assert.ok((await faults()).some(([, of, does]) => of === null && does === 'nothing-begins'));
  assert.equal(await cancels('third'), 'done');
  assert.equal(await queue.ends(ANVIL, run), 'kept');
  assert.ok((await queue.tells(HERON)).some((tell) => tell.tell === 'over' && tell.mark === 'first'));
  assert.equal((await waits('second'))?.aside, undefined, 'no job pays for it');
  fault.in();
  await queue.later(5_000);
  assert.equal((await queue.status(HERON)).in_itself?.nothing_begins ?? null, null);
  assert.deepEqual(marks(await queue.begins(ANVIL)), ['fifth', 'fourth', 'second']);
});

test('a job that only the status cannot show is missing there, which the status says, and waits and runs as any other', async () => {
  const { queue, fault, faults } = await place();
  await queue.types(HERON, own('bad'));
  await queue.types(HERON, own('good'));
  fault.in(STATUS);
  const status = await queue.status(HERON);
  assert.deepEqual([status.groups.flatMap(({ runs }) => runs).map(({ number }) => number), typeof status.in_itself?.list_incomplete], [[2], 'string']);
  assert.deepEqual(await faults(), [[`${STATUS}:`, 1, 'not-shown']]);
  const starts = await queue.begins(ANVIL);
  assert.deepEqual(marks(starts), ['bad', 'good']);
  for (const one of starts) assert.equal(await queue.ends(ANVIL, one), 'kept');
  assert.equal(await queue.tick(), 'goes on');
  fault.in();
  await queue.later(61_000);
  assert.equal((await queue.status(HERON)).in_itself, undefined, 'a minute later it is tried again');
  assert.deepEqual((await queue.report(KETTLE)).map(({ job: of }) => of), [2], 'a line that cannot be made is left out of the record, and the queue goes on');
});

test('a fault in what renting reads of a job rents nothing for it, rents for others, and passes no limit', async () => {
  const { queue, fault, waits } = await place();
  const may = { may_go: { computers: [ANVIL], rented: true }, rent: 'default' } as const;
  await queue.asks.rent(KETTLE, { do: 'limit', day: 6_000_000, month: 40_000_000, key: SERVICE_KEY });
  await queue.asks.order(KETTLE, { do: 'out', of: ANVIL, until: null, as: null, because: null });
  fault.in('line/domain/renting.ts', 'line/domain/rents.ts');
  await queue.types(HERON, own('bad', {}, may));
  await queue.later(70_000);
  assert.equal(queue.place.service.boxes.length, 0);
  assert.equal((await waits('bad'))?.aside, true);
  await queue.types(HERON, own('good', {}, may));
  await queue.later(70_000);
  await queue.later(5_000);
  assert.equal(queue.place.service.boxes.length, 1);
});

test('a computer that comes back with such a job is heard all the same: its other jobs count, and nobody runs again what it has run', async () => {
  const { queue, fault, faults } = await place({ silent: [ANVIL] });
  const meanwhile = ['before', 'bad', 'after'].map((called, nth) => {
    const began = queue.clock.now() - 60_000;
    const run: Run = { ...runOf(`r${called}`, 'Anvil', 60), given_at: began, begun_at: began, ended: 1, ended_at: queue.clock.now(), end: { how: 'ran', exit: nth }, used: { core_seconds: 60, memory_mb: 900, still_seconds: null }, gone: true };
    return { number: name(`Anvil-${nth + 1}`), asks: fault.asks(asksOf(own(called), ANVIL, began, null), true), run };
  });
  fault.in(...LIFE);
  for (let times = 0; times < 2; times += 1) assert.equal(await queue.says(ANVIL, { meanwhile, open: meanwhile.map(({ asks }) => asks.mark) }), 'kept');
  const tells = (await queue.tells(ANVIL)).flatMap((tell) => tell.tell === 'over' ? [[tell.mark, 'exit' in tell.over && tell.over.exit]] : []);
  assert.deepEqual(tells.toSorted(), [['after', 2], ['bad', 1], ['before', 0]]);
  assert.ok((await faults()).some(([, of]) => String(of) === 'Anvil-2'), 'its number is named');
  assert.ok(!(await queue.tells(ANVIL)).some((tell) => tell.tell === 'start'));
});

test('one that is set aside is tried again after ten minutes, after twenty more, and then each hour, and starts once the fault has passed', async () => {
  const { queue, fault, waits } = await place();
  fault.in(BARS);
  await queue.types(HERON, own('bad'));
  const minutes: number[] = [];
  let met = fault.met;
  for (let minute = 1; minute <= 160; minute += 1) {
    for (let times = 0; times < 6; times += 1) await queue.later(10_000);
    if (fault.met > met) minutes.push(minute);
    met = fault.met;
  }
  // The queue looks at the time every ten seconds here.
  assert.deepEqual(minutes.map((minute, at) => Math.round((minute - (minutes[at - 1] ?? 0)) / 10) * 10), [10, 20, 60, 60]);
  assert.equal((await waits('bad'))?.aside, true);
  fault.in();
  for (let times = 0; times < 61 * 4; times += 1) await queue.later(15_000);
  assert.equal((await waits('bad'))?.aside, undefined);
  assert.deepEqual(marks(await queue.begins(ANVIL)), ['bad']);
});

test('while three such jobs wait and nobody gets a place, a healthy run on a computer that says nothing any more is given to another one in time', async () => {
  const { queue, fault } = await place({ computers: [[HERON, LAPTOP], [ANVIL, FACTS], [GABLE, { ...FACTS, cores: 4 }]] });
  for (const one of ['bad2', 'bad3']) fault.only.add(one);
  await queue.types(HERON, own('good'));
  const [run] = await queue.begins(ANVIL);
  assert.equal(run?.mark, 'good');
  fault.in(BARS);
  for (const one of ['bad', 'bad2', 'bad3']) await queue.types(HERON, own(one));
  queue.quiet.add(ANVIL);
  for (let times = 0; times < 20; times += 1) await queue.later(15_000);
  assert.ok((await queue.tells(HERON)).every((tell) => tell.tell !== 'begun' || tell.mark !== 'good'), 'its command hears that it runs there no more');
  assert.ok(!(await queue.status(HERON)).groups.flatMap(({ runs }) => runs).some(({ number, on }) => number === 1 && String(on) === 'Anvil'));
});

test('a queue that begins anew beside the run of a job that is set aside keeps nobody waiting for it', async () => {
  const { queue, fault } = await place();
  await queue.types(HERON, own('bad'));
  await queue.begins(ANVIL);
  fault.in(VIEW, 'line/domain/tell.ts');
  await queue.types(HERON, own('other'));
  await queue.later(5_000);
  assert.ok((await queue.status(KETTLE)).faults?.some(({ does }) => does === 'set-aside'));
  await queue.again();
  await queue.speak();
  await queue.types(HERON, own('good'));
  await queue.later(5_000);
  assert.ok((await queue.begins(ANVIL)).some((one) => one.mark === 'good'), 'and not only after a minute');
});

test('the run of a job that is set aside counts as lost when its computer says nothing any more, as any other, and its command hears it', async () => {
  const { queue, fault, waits } = await place();
  await queue.types(HERON, own('bad'));
  await queue.begins(ANVIL);
  fault.in(BARS, VIEW, 'line/domain/tell.ts', 'line/domain/ways.ts', 'line/domain/room.ts');
  await queue.types(HERON, own('other'));
  queue.quiet.add(ANVIL);
  for (let times = 0; times < 20; times += 1) await queue.later(15_000);
  const says = (await queue.tells(HERON)).filter((tell) => 'mark' in tell && tell.mark === 'bad').map(({ tell }) => tell);
  assert.deepEqual([says, (await waits('bad'))?.aside], [['waits'], true]);
});
