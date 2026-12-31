// `rent.emptyMinutes`: how long an empty rented computer stays when whoever tunes the queue says it, and what still ends it.
import assert from 'node:assert/strict';
import test from 'node:test';
import { readTuning, today, type Tuning } from '../../../src/rent/offers.ts';
import { desk } from '../../driver/renting.ts';

const [MINUTE, HOUR] = [60_000, 3_600_000];
const MUCH = { day: 200_000_000, month: 900_000_000 };
const PRICE = 30_000;
type Queue = Awaited<ReturnType<typeof desk>>;
type Hands = NonNullable<Parameters<Queue['hands']>[1]>;
const HARBOUR: Hands = { project: 'brook/harbour' };
const there = (queue: Queue) => queue.service.boxes.filter((box) => queue.service.isThere(box)).length;
const projects = (queue: Queue) => queue.state.computers.map(({ project }) => project).toSorted();
const up = (queue: Queue) => queue.state.computers.filter(({ phase }) => phase === 'up' || phase === 'empties').map(({ name }) => name);
/** Time in looks of half a minute, in which all that have come up speak. */
async function passes(queue: Queue, minutes: number, each: () => void = () => {}) {
  for (let at = 0; at < minutes; at += 0.5) { await queue.looks(30, 30, 'Anvil', ...up(queue)); each(); }
}
/** So many of `brook/tidebook` have run a job each and stand empty. */
async function empty(many: number, tuning: Partial<Tuning>, more: Parameters<typeof desk>[0] = {}) {
  const queue = await desk({ limits: MUCH, ...more, tuning });
  await queue.isFull();
  const marks = ['a', 'b', 'c'].slice(0, many);
  for (const mark of marks) await queue.hands(mark);
  await queue.lives(200);
  for (const mark of marks) { await queue.starts(mark); await queue.ends(mark); }
  await queue.lives(10);
  assert.deepEqual([up(queue).length, queue.service.boxes.length], [many, many]);
  return queue;
}

test('it is a whole number of minutes, nothing unless somebody says it, and a wrong one keeps what held', () => {
  assert.equal(readTuning(undefined).tuning.emptyMinutes, null);
  const { tuning, wrong } = readTuning({ emptyMinutes: 0 });
  assert.deepEqual([tuning.emptyMinutes, wrong], [0, []]);
  for (const emptyMinutes of [-1, 1.5, 'long', null, 43_201]) assert.deepEqual(readTuning({ emptyMinutes }, tuning), { tuning, wrong: [{ path: ['rent', 'emptyMinutes'], why: 'wrong-value', holds: 0 }] }, String(emptyMinutes));
  assert.equal(readTuning({}, tuning).tuning.emptyMinutes, null);
});

test('an empty one stays for so many minutes, whatever is left of the starts', async () => {
  for (const emptyMinutes of [5, 90]) {
    const queue = await empty(1, { emptyMinutes });
    queue.service.plan.starts = { left: 3 };
    const from = queue.state.computers[0]?.idle_since ?? 0;
    while (there(queue) && queue.now() - from < 3 * HOUR) await passes(queue, 0.5);
    assert.equal(Math.round((queue.now() - from) / MINUTE), emptyMinutes + 1);
    assert.equal(queue.state.failed, 0);
  }
});

test('it counts at once for those that are there, and so does taking it out', async () => {
  const tuning: { emptyMinutes: number | null } = { emptyMinutes: null };
  const queue = await empty(2, {});
  queue.tuned = tuning;
  await passes(queue, 10);
  tuning.emptyMinutes = 0;
  await passes(queue, 120);
  assert.equal(there(queue), 2);
  tuning.emptyMinutes = null;
  await passes(queue, 1);
  assert.equal(there(queue), 0);
});

test('design: part 13, three stay through 20 hours without a job, one gives way to another project, the money of the day ends without cutting a job, and the next day begins with a job', async () => {
  // At two in the night. Three cost 5.40 an hour.
  const from = new Date(2027, 3, 14, 2).getTime();
  const DAY = 113_500_000;
  const queue = await empty(3, { emptyMinutes: 0 }, { from, limits: { day: DAY, month: 900_000_000 } });
  let aside = 0;
  // What was set aside for a job that ended early is used first.
  await passes(queue, 30);
  await passes(queue, 19.5 * 60, () => { aside = Math.max(aside, today(queue.state, queue.now()).aside); });
  assert.deepEqual([there(queue), queue.service.boxes.length], [3, 3], 'none went, and none came');
  assert.ok(aside <= 3 * 10 * PRICE, `never more than the next ten minutes are set aside: ${aside}`);
  assert.ok(queue.service.said.filter((word) => word === 'longer').length < 800, 'the service hears of it now and then, and not with each look');

  await queue.hands('x', HARBOUR);
  await queue.lives(240);
  assert.deepEqual([projects(queue), queue.service.boxes.length], [['brook/harbour', 'brook/tidebook', 'brook/tidebook'], 4]);
  assert.ok(queue.on('x'));
  await queue.starts('x');
  await passes(queue, 10);
  await queue.ends('x');

  // Its job begins when little is left, and runs on while the empty ones go.
  while (DAY - today(queue.state, queue.now()).spent > 60 * 3 * PRICE / 2 + 20 * PRICE) await passes(queue, 0.5);
  await queue.hands('y', HARBOUR);
  await queue.lives(20);
  await queue.starts('y');
  const on = queue.on('y');
  await passes(queue, 19);
  await passes(queue, 0.5);
  assert.deepEqual([queue.on('y'), queue.over('y')], [on, null]);
  await queue.ends('y');
  while (there(queue)) await passes(queue, 0.5);
  assert.equal(new Date(queue.now()).getDate(), 14, 'the money ended, and not the day');
  const cost = queue.service.boxes.reduce((sum, box) => sum + queue.service.costs(box), 0);
  assert.ok(cost <= DAY && cost > DAY - 3 * 10 * PRICE, `${cost}`);
  assert.deepEqual([queue.state.failed, queue.state.pause], [0, null]);

  const boxes = queue.service.boxes.length;
  while (new Date(queue.now()).getDate() === 14) await passes(queue, 1);
  await passes(queue, 60);
  assert.equal(queue.service.boxes.length, boxes, 'without a job none comes');
  await queue.hands('z');
  await queue.lives(200);
  assert.deepEqual([there(queue), queue.on('z') !== null], [1, true]);
  await queue.starts('z');
  await queue.ends('z');
  await passes(queue, 120);
  assert.equal(there(queue), 1, 'and it stays again');
});

test('another project waits no longer for its place or its money than without the setting', async () => {
  const waited = async (tuning: Partial<Tuning>, limits = MUCH, many = 2) => {
    const queue = await empty(many, tuning, { limits });
    await queue.lives(600);
    await queue.hands('x', HARBOUR);
    const from = queue.now();
    while (!queue.on('x') && queue.now() - from < HOUR) await queue.lives(10);
    return [(queue.now() - from) / 1000, projects(queue)];
  };
  assert.deepEqual(await waited({ most: 2, emptyMinutes: 0 }), await waited({ most: 2 }));
  const little = { day: 80 * PRICE, month: 900_000_000 };
  const [seconds, all] = await waited({ emptyMinutes: 0 }, little);
  assert.ok(Number(seconds) < 300 && (all as string[]).includes('brook/harbour'), `${seconds} ${all}`);
});

test('its own next job takes one that stays, and what is set aside for the others does not keep the money from it', async () => {
  const queue = await empty(3, { emptyMinutes: 0 }, { limits: { day: 160 * PRICE, month: 900_000_000 } });
  await passes(queue, 20);
  await queue.hands('long', { limits: { minutes: 50, quiet_minutes: null } });
  await queue.lives(60);
  assert.deepEqual([queue.on('long') !== null, queue.service.boxes.length], [true, 3]);
});

test('off, a smaller number and the hour of --until end those that stay', async () => {
  for (const order of [{ do: 'off', now: false }, { do: 'off', now: true }, { do: 'size', most: 0 }] as const) {
    const queue = await empty(2, { emptyMinutes: 0 });
    await passes(queue, 60);
    await queue.rent.order(order);
    await queue.lives(20);
    assert.equal(there(queue), 0, JSON.stringify(order));
  }
  const queue = await empty(2, { emptyMinutes: 0 });
  await queue.rent.order({ do: 'on', until: queue.now() + 60 * MINUTE });
  await passes(queue, 59);
  assert.equal(there(queue), 2);
  await passes(queue, 1.5);
  assert.equal(there(queue), 0);
});

test('how renting stands names those that stay, and the end of the money counts them from the first minute on', async () => {
  const limits = { day: 100 * PRICE, month: 900_000_000 };
  const plain = (await empty(2, {}, { limits })).rent.now(20);
  assert.deepEqual(plain?.empty, []);
  const queue = await empty(2, { emptyMinutes: 0 }, { limits });
  const [now, since] = [queue.rent.now(20), queue.state.computers[0]?.idle_since];
  assert.deepEqual(now?.empty, ['Rented 1', 'Rented 2'].map((name) => ({ name, project: 'brook/tidebook', since, until: null, minutes: 0, money_ends: false })));
  const left = limits.day - (now?.today.spent ?? 0);
  assert.equal(now?.money_ends?.at, Math.round(queue.now() + left / (2 * PRICE) * MINUTE));
  const until = queue.now() + 30 * MINUTE;
  await queue.rent.order({ do: 'on', until });
  assert.deepEqual(queue.rent.now(20)?.empty.map((one) => one.until), [until, until]);
  const some = await empty(1, { emptyMinutes: 90 });
  assert.deepEqual(some.rent.now(20)?.empty.map(({ since: at, until: to, minutes }) => [to === at + 90 * MINUTE, minutes]), [[true, 90]]);
});

test('a sum of the service above the own one is never passed, also when its answers stop', async () => {
  for (const which of ['day', 'month'] as const) for (const answers of [true, false]) {
    const LIMIT = 200 * PRICE;
    const queue = await empty(3, { emptyMinutes: 0 }, { limits: { day: 900_000_000, month: 900_000_000, [which]: LIMIT } });
    const cost = () => queue.service.boxes.reduce((sum, box) => sum + queue.service.costs(box), 0);
    const more = 30 * PRICE;
    queue.tells = () => ({ spent: Math.round(cost() + more), ends_at: null });
    await passes(queue, 11);
    if (!answers) { queue.tells = null; queue.fates.spent = 'unheard'; }
    for (let at = 0; there(queue) && at < 200; at += 1) await passes(queue, 1);
    assert.equal(there(queue), 0);
    assert.ok(cost() + more <= LIMIT, `${which} ${answers}: ${(cost() + more - LIMIT) / PRICE} minutes too much`);
  }
});

test('a lower number in the tuning ends the empty ones above it, and one with a job only when that is over', async () => {
  const queue = await empty(3, { emptyMinutes: 0 });
  await queue.hands('d', { limits: { minutes: 60, quiet_minutes: null } });
  await queue.lives(20);
  await queue.starts('d');
  queue.tuned = { most: 1 };
  await passes(queue, 3);
  assert.deepEqual([there(queue), queue.phases[String(queue.on('d'))]], [1, 'up']);
  queue.tuned = { most: 0 };
  await passes(queue, 3);
  assert.deepEqual([there(queue), queue.over('d')], [1, null]);
  await queue.ends('d');
  await passes(queue, 2);
  assert.equal(there(queue), 0);
});

test('after a new picture old empty ones that cannot take a job do not count against it, and a new one comes', async () => {
  for (const many of [2, 3]) {
    const queue = await empty(many, { emptyMinutes: 0 });
    await passes(queue, 30);
    queue.service.plan.from = 'picture two' as never;
    const needs = { docker: false, arm: false, memory: false, programs: [{ name: 'pandoc' as never, least: '3' as never }] };
    const version = (its: string) => ({ programs: [{ name: 'pandoc' as never, version: its as never }] });
    await queue.hands('new', { needs });
    await queue.lives(600, (spoken) => version(spoken > 900 ? '2.1' : '3.6'));
    assert.deepEqual([queue.on('new') !== null, queue.service.boxes.length, queue.state.in_vain], [true, many + 1, []], `${many}`);
  }
});

test('how renting stands says when the money lets one stay no longer, and when an empty one gives way it is not told as in the way', async () => {
  const queue = await empty(3, { emptyMinutes: 0 }, { limits: { day: 113 * PRICE, month: 900_000_000 } });
  assert.deepEqual([queue.rent.now(20)?.why_not, queue.rent.now(20)?.must_go], ['most-at-once', null]);
  const ends = () => queue.rent.now(20)?.empty.map(({ money_ends }) => money_ends) ?? [];
  while (there(queue) && !ends().includes(true)) await passes(queue, 0.5);
  const one = queue.rent.now(20)?.empty.find(({ money_ends }) => money_ends);
  assert.ok(one?.until && one.until > queue.now() && one.until - queue.now() <= 10 * MINUTE);
  while (queue.rent.now(20)?.there.includes(one.name)) await passes(queue, 0.5);
  assert.ok(Math.abs(queue.now() - one.until) <= MINUTE, 'and then it is gone');
});

test('a computer with a job counts beside the empty ones in the end of the money', async () => {
  const limits = { day: 200 * PRICE, month: 900_000_000 };
  const queue = await empty(3, { emptyMinutes: 0 }, { limits });
  await queue.hands('d');
  await queue.lives(20);
  await queue.starts('d');
  await queue.lives(10);
  const now = queue.rent.now(20);
  assert.ok(now);
  assert.equal(now.money_ends?.at, Math.round(queue.now() + (limits.day - now.today.spent) / (3 * PRICE) * MINUTE));
});

test('a lowered limit takes hold within ten minutes', async () => {
  const queue = await empty(3, { emptyMinutes: 0 });
  await passes(queue, 60);
  await queue.rent.order({ do: 'limit', limits: { day: 10 * PRICE, month: 900_000_000 } });
  await passes(queue, 10.5);
  assert.equal(there(queue), 0);
});
