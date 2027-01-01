// The pause of all work and the modes of a processor, asked over the queue, and what `lease status --json` says of them.
import assert from 'node:assert/strict';
import test from 'node:test';
import type { Order } from '../../../src/talk/offers.ts';
import { SERVICE_KEY } from '../../../sim/things/queue.ts';
import { ANVIL, HERON, KETTLE, mark, name } from '../../../sim/worlds/two-computers.ts';
import { desk } from '../../driver/desk.ts';
import { FACTS, job, LAPTOP } from '../../driver/way.ts';

const HOUR = 3_600_000;
const pause = (more: Partial<Extract<Order, { do: 'pause' }>> = {}): Order => ({ do: 'pause', until: null, because: null, ...more });
const mode = (is: 'full' | 'shared' | null, until: number | null = null): Order => ({ do: 'mode', of: ANVIL, is, until });
const GABLE = name('Gable');
const LIMIT = { do: 'limit', day: 6_000_000, month: 40_000_000, key: SERVICE_KEY } as const;
const queueOn = (more: Parameters<typeof desk>[0] = {}) => desk({ self: KETTLE, ...more });
type Queue = Awaited<ReturnType<typeof queueOn>>;
const anvilIn = async (queue: Queue, of = KETTLE) => (await queue.status(of)).groups.find(({ name: its }) => its === ANVIL);

/** Heron, a laptop that gives no cores, is reached by no pause. */
test('only the computer that keeps the queue pauses all of it, and what runs goes on', async () => {
  const queue = await queueOn();
  await queue.types(HERON, job('j1'));
  const [runs] = await queue.begins(ANVIL);
  assert.ok(runs);
  for (const order of [pause(), { do: 'go-on' }, mode('full')] as const) assert.deepEqual(await queue.asks.order(HERON, order), { refused: 'may-not-steer' });
  assert.equal(await queue.asks.order(KETTLE, pause({ until: queue.clock.now() + HOUR, because: name('lunch') })), 'done');
  await queue.types(HERON, job('j2', { same: mark('s2') }, { again: true }));
  assert.deepEqual(await queue.begins(ANVIL), []);
  const { pause: how, state, standing, standing_hidden, groups, waiting } = await queue.status(KETTLE);
  assert.ok(how?.on);
  assert.deepEqual([how.by, how.running, how.reaches, Date.parse(how.until ?? '') - Date.parse(how.since)], ['person', 1, { computers: 1, hidden: 0 }, HOUR]);
  assert.deepEqual([state?.is, state?.why, state?.ends_by, state?.likely_done_at, state?.waiting_since], ['paused', 'paused', 'person', null, waiting[0]?.typed_at]);
  assert.deepEqual(standing?.map(({ count, why, on, needs_cores, ends_by }) => [count, why, on, needs_cores, ends_by]), [[1, 'paused', null, null, 'person']]);
  assert.deepEqual([standing_hidden, waiting[0]?.why, waiting[0]?.reasons.map(({ why }) => why)], [0, 'nobody-takes-work', ['no-jobs', 'out']]);
  assert.ok(groups.every(({ held }) => held?.length === 1 && held[0]?.why === 'lunch' && held[0].on === null), 'an older page shows each computer as closed');
  assert.ok(!('pause' in await queue.status(HERON)), 'whoever may not pause is told of none');
  assert.equal((await queue.status(HERON)).state?.is, 'paused');
  assert.equal(await queue.asks.order(KETTLE, { do: 'go-on' }), 'done');
  assert.equal((await queue.begins(ANVIL)).length, 1);
  assert.deepEqual((await queue.status(KETTLE)).pause, { on: false, reaches: { computers: 1, hidden: 0 } });
});
test('a pause ends at its hour, also when the queue was not there then', async () => {
  const queue = await queueOn();
  await queue.asks.order(KETTLE, pause({ until: queue.clock.now() + HOUR }));
  await queue.types(HERON, job('j1'));
  await queue.again();
  await queue.later(HOUR - 1_000);
  assert.deepEqual(await queue.begins(ANVIL), []);
  await queue.again();
  await queue.later(1_000);
  assert.equal((await queue.begins(ANVIL)).length, 1);
  assert.equal((await queue.status(KETTLE)).pause?.on, false);
  assert.deepEqual(queue.place.record.words.map(({ what, to, by }) => [what, to, by]), [['pause', 'paused', 'person'], ['pause', 'works', 'program']], 'and the record keeps both');
});
test('a job that only a computer without cores can run waits for the hour in the tuning, and begins then by itself, also when the queue began anew', async () => {
  const tuning = (until: number | null) => JSON.stringify({ form: 1, computers: { Anvil: { cores: until === null ? 0 : { value: 0, until: new Date(until).toISOString(), then: null } } } });
  const now = (await queueOn()).clock.now();
  const queue = await queueOn({ tuning: tuning(now + HOUR) });
  const only = { system: 'linux', may_go: { computers: [ANVIL], rented: false } } as const;
  await queue.types(HERON, job('j1', only));
  await queue.again();
  await queue.later(now + HOUR - 1_000 - queue.clock.now());
  const waits = (await queue.tells(HERON)).find((tell) => tell.tell === 'waits');
  assert.deepEqual(waits?.tell === 'waits' && waits.reasons.find(({ on }) => on === ANVIL), { on: ANVIL, why: 'no-jobs', tuned: { until: now + HOUR } });
  assert.deepEqual(await queue.begins(ANVIL), []);
  await queue.later(1_000);
  assert.equal((await queue.begins(ANVIL)).length, 1);
  const stays = await queueOn({ tuning: tuning(null) });
  await stays.types(HERON, job('j1', only));
  await stays.later(1_000);
  assert.ok((await stays.tells(HERON)).some((tell) => tell.tell === 'over' && tell.over.how === 'did-not-run'), 'without an hour it ends at once');
});
/** One rented computer that works when all is paused, and whose job ends a while later. */
async function rentedIn(emptyMinutes: number | null) {
  const [FIRST, RENTED] = [name('Rented 1'), { ...FACTS, cores: 4, processors: 4, areas: null }];
  const may = { may_go: { computers: [ANVIL], rented: true }, rent: 'default' } as const;
  const queue = await queueOn({ tuning: JSON.stringify({ form: 1, rent: { ...emptyMinutes !== null && { emptyMinutes } } }) });
  await queue.asks.rent(KETTLE, LIMIT);
  await queue.asks.order(KETTLE, { do: 'out', of: ANVIL, until: null, as: null, because: null });
  await queue.types(HERON, job('j1', may));
  await queue.later(5_000);
  queue.facts.set(FIRST, RENTED); queue.there.set(FIRST, []);
  await queue.later(10_000);
  const [run] = await queue.begins(FIRST);
  assert.ok(run);
  const goes = async (seconds: number) => { for (let at = 0; at < seconds; at += 30) await queue.later(30_000); };
  /** How many were rented, and how many of them are there. */
  const boxes = () => [queue.place.service.boxes.length, queue.place.service.boxes.filter((box) => queue.place.service.isThere(box)).length];
  await queue.asks.order(KETTLE, pause());
  await queue.types(HERON, job('j2', { ...may, same: mark('s2') }, { again: true }));
  await goes(180);
  assert.deepEqual(boxes(), [1, 1], 'the one that works finishes its job');
  await queue.ends(FIRST, run);
  await goes(180);
  return { queue, FIRST, goes, boxes };
}
test('nothing is rented in a pause, an empty rented computer goes, one that works stays, and after it one comes when a job needs it', async () => {
  const { queue, FIRST, goes, boxes } = await rentedIn(null);
  assert.deepEqual(boxes(), [1, 0], 'its job is over');
  queue.facts.delete(FIRST);
  await queue.asks.order(KETTLE, { do: 'go-on' });
  await goes(60);
  assert.deepEqual(boxes(), [2, 1]);
});
test('an empty rented computer that emptyMinutes keeps stays in a pause too, and takes the job that has waited', async () => {
  const { queue, FIRST, goes, boxes } = await rentedIn(0);
  await goes(3_600);
  assert.deepEqual([boxes(), await queue.begins(FIRST)], [[1, 1], []], 'it stays, and nothing begins there');
  await queue.asks.order(KETTLE, { do: 'go-on' });
  await goes(60);
  assert.deepEqual([boxes(), (await queue.begins(FIRST)).length], [[1, 1], 1]);
});
test('with a number of minutes an empty one goes in a pause when they are over', async () => {
  const { goes, boxes } = await rentedIn(10);
  assert.deepEqual(boxes(), [1, 1]);
  await goes(600);
  assert.deepEqual(boxes(), [1, 0]);
});
test('a full computer says its mode with its end and a higher ceiling, and what the settings say comes back', async () => {
  const queue = await queueOn({ computers: [[HERON, LAPTOP], [ANVIL, { ...FACTS, cores: 4, processors: 12 }]] });
  const before = await anvilIn(queue);
  assert.deepEqual([before?.mode, before?.ceiling], [{ is: 'shared', by: 'seen', since: null, until: null, cores: { full: 11, shared: 4 } }, 4]);
  assert.equal(await queue.asks.order(KETTLE, mode('full', queue.clock.now() + HOUR)), 'done');
  const full = await anvilIn(queue);
  assert.deepEqual([full?.mode?.is, full?.mode?.by, Date.parse(full?.mode?.until ?? '') - Date.parse(full?.mode?.since ?? '')], ['full', 'person', HOUR]);
  assert.deepEqual([full?.ceiling, full?.mode?.cores], [11, before?.mode?.cores], 'what jobs may have in each mode stays the same');
  await queue.asks.order(KETTLE, mode('shared'));
  assert.deepEqual([(await anvilIn(queue))?.mode?.is, (await anvilIn(queue))?.ceiling], ['shared', 4]);
  await queue.later(12 * HOUR);
  assert.deepEqual((await anvilIn(queue))?.mode, before?.mode);
  await queue.asks.order(KETTLE, mode('full'));
  await queue.asks.order(KETTLE, mode(null));
  assert.deepEqual([(await anvilIn(queue))?.mode, (await anvilIn(queue))?.ceiling], [before?.mode, 4]);
});
const first = (project: string, more: Partial<Extract<Order, { do: 'project-first' }>> = {}): Order => ({ do: 'project-first', project: name(project), until: null, ends: false, lies_here: false, ...more });
test('a project goes first at the word of the computer that keeps the queue, and of one on which its code lies, and a second one takes its place', async () => {
  const queue = await queueOn();
  assert.deepEqual(await queue.asks.order(HERON, first('brook/harbour')), { refused: 'may-not-steer' });
  assert.equal(await queue.asks.order(HERON, first('brook/harbour', { lies_here: true })), 'done');
  const { first: said } = await queue.status(KETTLE);
  assert.deepEqual([said?.project, said?.by, said?.typed_on, Date.parse(said?.until ?? '') - Date.parse(said?.since ?? '')], ['brook/harbour', 'person', HERON, 2 * HOUR]);
  assert.deepEqual(await queue.asks.order(KETTLE, first('brook/tidebook')), { whom: [], instead: 'brook/harbour' });
  assert.equal(await queue.asks.order(KETTLE, first('brook/tidebook', { until: queue.clock.now() + HOUR })), 'done', 'the same one takes no place');
  await queue.again();
  await queue.later(HOUR);
  assert.equal((await queue.status(KETTLE)).first, null);
  assert.deepEqual(queue.place.record.words.map(({ of, to, by }) => [of, to, by]), [['brook/harbour', 'first', 'person'], ['brook/harbour', null, 'person'], ['brook/tidebook', 'first', 'person'], ['brook/tidebook', 'first', 'person'], ['brook/tidebook', null, 'program']]);
});
test('whoever may not see the project whose place is taken hears that it was another one', async () => {
  const queue = await queueOn();
  await queue.asks.order(KETTLE, first('brook/harbour'));
  assert.deepEqual(await queue.asks.order(HERON, first('brook/tidebook', { lies_here: true })), { whom: [], instead: null });
});
test('a project keeps off a computer until its hour, over a new start of the queue, and the record has both moments', async () => {
  const queue = await queueOn();
  const avoid = { do: 'avoid', of: ANVIL, project: name('brook/harbour'), until: queue.clock.now() + HOUR, because: name('harbour release'), anyway: false, lies_here: false } as const;
  assert.deepEqual(await queue.asks.order(HERON, avoid), { refused: 'may-not-steer' });
  assert.deepEqual(await queue.asks.order(KETTLE, { ...avoid, of: GABLE }), { refused: 'unknown-computer' });
  assert.deepEqual(await queue.asks.order(KETTLE, avoid), { refused: 'no-other-computer' }, 'Heron is a laptop that gives no cores');
  assert.equal(await queue.asks.order(KETTLE, { ...avoid, anyway: true }), 'done');
  const [said] = (await queue.status(KETTLE)).avoids ?? [];
  assert.deepEqual([said?.project, said?.on, said?.why, said?.typed_on, Date.parse(said?.until ?? '') - Date.parse(said?.since ?? '')], ['brook/harbour', ANVIL, 'harbour release', KETTLE, HOUR]);
  await queue.again();
  await queue.later(HOUR);
  assert.deepEqual((await queue.status(KETTLE)).avoids, []);
  assert.deepEqual(queue.place.record.words.map((one) => [one.what, one.of, one.what === 'avoid' && one.project, one.to, one.by]), [['avoid', ANVIL, 'brook/harbour', 'avoids', 'person'], ['avoid', ANVIL, 'brook/harbour', null, 'program']]);
});
test('the command that waits says that its project keeps off, and hears of another end', async () => {
  const queue = await queueOn();
  const project = name('brook/harbour');
  const off = (hours: number) => queue.asks.order(KETTLE, { do: 'avoid', of: ANVIL, project, until: queue.clock.now() + hours * HOUR, because: name('films'), anyway: true, lies_here: false });
  const ends = async () => (await queue.tells(HERON)).flatMap((tell) => tell.tell === 'waits' ? tell.reasons.flatMap((one) => one.why === 'kept-off' ? [one.until - queue.clock.now()] : []) : []);
  await off(1);
  await queue.types(HERON, job('j1', { project }));
  assert.deepEqual(await ends(), [HOUR]);
  queue.stirred.length = 0;
  await off(2);
  assert.deepEqual([await ends(), queue.stirred.some(([of, what]) => of === HERON && what === 'tells')], [[2 * HOUR], true]);
  const { standing } = await queue.status(KETTLE);
  assert.deepEqual(standing?.map(({ why, on, ends_by }) => [why, on, ends_by]), [['kept-off', ANVIL, 'by-itself']]);
});
test('a computer that the queue does not know has no mode', async () => {
  const queue = await queueOn();
  assert.deepEqual(await queue.asks.order(KETTLE, { do: 'mode', of: GABLE, is: 'full', until: null }), { refused: 'unknown-computer' });
});
test('the record keeps each change of a number that somebody has set, also one that was made while no queue ran, and nothing while nobody changes any', async () => {
  const queue = await queueOn({ tuning: JSON.stringify({ form: 1, leaveCores: 3 }) });
  await queue.later(10_000);
  await queue.later(10_000);
  const { record } = queue.place;
  assert.deepEqual(record.changes, []);
  queue.facts.set(ANVIL, { ...FACTS, cores: 3 });
  await queue.later(10_000);
  queue.place.sets(JSON.stringify({ form: 1, all: { limits: { leaveCores: 2 } } }));
  await queue.again();
  await queue.later(10_000);
  assert.deepEqual(record.changes.map(({ name: its, from, to, until }) => [its, from, to, until]), [['gives.Anvil', FACTS.cores, 3, null], ['leaveCores', 3, 2, null]]);
  await queue.asks.rent(KETTLE, LIMIT);
  await queue.later(10_000);
  assert.deepEqual(record.changes.slice(2).map(({ name: its, from, to }) => [its, from, to]), [['rent.limit.day', null, 6], ['rent.limit.month', null, 40]]);
});
test('a queue that begins anew still knows that a pause was no waiting', async () => {
  const queue = await queueOn({ computers: [[HERON, LAPTOP], [ANVIL, { ...FACTS, cores: 2 }]] });
  await queue.types(HERON, job('j1')); await queue.begins(ANVIL);
  await queue.asks.order(KETTLE, pause());
  await queue.types(HERON, job('j2', { same: mark('s2') }, { again: true }));
  await queue.later(HOUR);
  await queue.asks.order(KETTLE, { do: 'go-on' });
  await queue.again();
  for (let at = 0; at < 12; at += 1) await queue.later(10_000);
  const { state, waiting } = await queue.status(KETTLE);
  assert.deepEqual([waiting.length, state?.waiting_since, state?.is], [1, '1970-01-01T00:00:00Z', 'well']);
});
