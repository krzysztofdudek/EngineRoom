// Starts of computers run out before the money does: how long an empty one stays, for whom it goes, when the next start is asked for,
// and which jobs bring none.
import assert from 'node:assert/strict';
import test from 'node:test';
import { today } from '../../../src/rent/offers.ts';
import { desk } from '../../driver/renting.ts';

const [MINUTE, HOUR] = [60_000, 3_600_000];
const MUCH = { day: 60_000_000, month: 900_000_000 };
const PRICE = 30_000;
type Queue = Awaited<ReturnType<typeof desk>>;
type Hands = NonNullable<Parameters<Queue['hands']>[1]>;
const there = (queue: Queue) => queue.service.boxes.filter((box) => queue.service.isThere(box)).length;

/** A computer has run a job of `brook/tidebook`, and nothing waits any more. */
async function emptied(more: Parameters<typeof desk>[0] = {}, some: Hands = {}) {
  const queue = await desk({ limits: MUCH, ...more });
  await queue.isFull();
  await queue.hands('a', some);
  await queue.lives(180);
  await queue.starts('a');
  await queue.lives(10);
  await queue.ends('a');
  await queue.lives(10);
  assert.deepEqual([queue.phases, queue.service.boxes.length], [{ 'Rented 1': 'up' }, 1]);
  return queue;
}
/** For how many minutes the first one stays from now on. */
async function staysFor(queue: Queue): Promise<number> {
  const from = queue.now();
  while (there(queue) && queue.now() - from < 2 * HOUR) await queue.lives(10);
  return Math.round((queue.now() - from) / MINUTE);
}

test('an empty computer stays for 15 minutes, and for 30 when fewer than 50 starts of the day are left', async () => {
  for (const [left, minutes] of [[undefined, 15], [50, 15], [49, 30], [0, 30]] as const) {
    const queue = await desk({ limits: MUCH });
    queue.service.plan.starts = left === undefined ? {} : { left };
    await queue.isFull();
    await queue.hands('a');
    await queue.lives(180);
    await queue.starts('a');
    await queue.ends('a');
    assert.equal(await staysFor(queue), minutes, `${left} left`);
    assert.deepEqual([queue.state.failed, queue.state.pause], [0, null], 'and that is no failed start');
  }
});

test('the next job of its project begins there at once, and the time begins anew after it', async () => {
  const queue = await emptied();
  await queue.lives(12 * 60);
  // Its code is still on its way, so it is not given to the computer yet.
  await queue.hands('b', {}, false);
  await queue.lives(60);
  assert.deepEqual(queue.phases, { 'Rented 1': 'up' }, 'the two minutes count from the job on');
  await queue.withdraws('b');
  await queue.hands('c');
  assert.equal(queue.on('c'), 'Rented 1');
  await queue.starts('c');
  await queue.lives(60);
  await queue.ends('c');
  assert.deepEqual([await staysFor(queue), queue.service.boxes.length], [15, 1]);
});

test('one whose job was withdrawn, or taken by another computer, while it was on its way comes all the same and stays, unless somebody else needs its place', async () => {
  const comes = async () => { const queue = await desk({ limits: MUCH, tuning: { most: 1 } }); await queue.isFull(); await queue.hands('a'); await queue.lives(80); assert.deepEqual(queue.phases, { 'Rented 1': 'rented' }); return queue; };
  const withdrawn = await comes();
  await withdrawn.withdraws('a');
  assert.ok(await staysFor(withdrawn) >= 15);
  const taken = await comes();
  await taken.ends('filler');
  await taken.says('Anvil', { cores: 4 });
  assert.equal(taken.on('a'), 'Anvil');
  assert.ok(await staysFor(taken) >= 15);
  assert.deepEqual([withdrawn, taken].map(({ state, service }) => [state.failed, state.pause, service.boxes.length]), [[0, null, 1], [0, null, 1]]);
  const needed = await comes();
  await needed.hands('x', { project: 'brook/harbour' });
  await needed.lives(20);
  await needed.withdraws('a');
  await needed.lives(60);
  assert.deepEqual(needed.state.computers.map(({ project }) => project), ['brook/harbour']);
});

test('when all places are taken an empty one goes at once for a job of another project, and no computer with a job is given up', async () => {
  const queue = await emptied({ tuning: { most: 2 } });
  const long: Hands = { limits: { minutes: 60, quiet_minutes: null }, measured: { cores: 4, memory_mb: 100, seconds: 3000 } };
  await queue.hands('b', long);
  await queue.hands('c', long);
  await queue.lives(200);
  for (const mark of ['b', 'c']) await queue.starts(mark);
  await queue.lives(11 * 60);
  await queue.ends('b');
  await queue.lives(10);
  const kept = queue.on('c');
  await queue.hands('x', { project: 'brook/harbour' });
  await queue.lives(90);
  assert.deepEqual([queue.state.computers.map(({ project }) => project).toSorted(), queue.on('c'), queue.phases[String(kept)]], [['brook/harbour', 'brook/tidebook'], kept, 'up']);
});

test('none goes for another computer when the service has said that no start is left', async () => {
  const queue = await emptied({ tuning: { most: 1 } });
  queue.service.plan.starts = { left: 0 };
  await queue.lives(610);
  await queue.hands('x', { project: 'brook/harbour' });
  await queue.lives(120);
  assert.deepEqual(queue.state.computers.map(({ project, phase }) => [project, phase]), [['brook/tidebook', 'up']]);
});

test('no more go than are needed, and none while the service begins no other one', async () => {
  const queue = await desk({ limits: MUCH, tuning: { most: 2 } });
  await queue.isFull();
  for (const mark of ['a', 'b']) await queue.hands(mark);
  await queue.lives(200);
  for (const mark of ['a', 'b']) { await queue.starts(mark); await queue.ends(mark); }
  await queue.lives(10);
  queue.service.plan.starts = { full: { full: 'hour', frees_at: queue.now() + 8 * MINUTE } };
  await queue.hands('x', { project: 'brook/harbour' });
  await queue.lives(100);
  assert.deepEqual([there(queue), queue.state.pause?.starts], [1, false], 'the first refusal is heard only when one has gone');
  await queue.lives(5 * 60);
  assert.equal(there(queue), 1, 'and until the next start is free the other one stays');
  queue.service.plan.starts = {};
  await queue.lives(3 * 60);
  assert.deepEqual(queue.state.computers.map(({ project }) => project).toSorted(), ['brook/harbour', 'brook/tidebook']);
});

test('the time in which it stays is paid, and set aside only as far as the money of the day goes', async () => {
  // Twenty minutes for the job, five until it begins.
  const queue = await emptied({ limits: { day: 26 * PRICE, month: 900_000_000 } }, { limits: { minutes: 20, quiet_minutes: null } });
  const { spent, aside } = today(queue.state, queue.now());
  assert.ok(aside > 0 && spent + aside <= 26 * PRICE);
  await queue.lives(20 * 60);
  const cost = queue.service.boxes.reduce((sum, box) => sum + queue.service.costs(box), 0);
  assert.ok(today(queue.state, queue.now()).spent >= Math.floor(cost) && cost <= 26 * PRICE, `${cost}`);
  assert.equal(there(queue), 0);
});

test('it goes at once when its money is what keeps a job from another computer', async () => {
  // One of 60 minutes has ended early. What is set aside for the empty one and what the next job may cost do not fit into the day together.
  const queue = await emptied({ limits: { day: 45 * PRICE, month: 900_000_000 } }, { limits: { minutes: 30, quiet_minutes: null } });
  await queue.hands('x', { project: 'brook/harbour' });
  await queue.lives(100);
  assert.deepEqual(queue.state.computers.map(({ project }) => project), ['brook/harbour']);
});

test('it goes at once when its money is what keeps a job from more time on a computer that is there', async () => {
  const queue = await desk({ limits: { day: 75 * PRICE, month: 900_000_000 } });
  await queue.isFull();
  const some = (minutes: number): Hands => ({ limits: { minutes, quiet_minutes: null } });
  await queue.hands('a', some(20));
  await queue.hands('x', { ...some(20), project: 'brook/harbour' });
  await queue.lives(200);
  for (const mark of ['a', 'x']) await queue.starts(mark);
  await queue.lives(10);
  await queue.ends('x');
  await queue.lives(60);
  await queue.hands('b', some(45));
  await queue.ends('a');
  await queue.lives(60);
  assert.deepEqual([queue.on('b'), queue.service.boxes.length, there(queue)], ['Rented 1', 2, 1]);
});

test('it goes at once when a person ends renting or wants fewer, and with the hour of --until', async () => {
  for (const order of [{ do: 'off', now: false }, { do: 'off', now: true }, { do: 'size', most: 0 }] as const) {
    const queue = await emptied();
    await queue.rent.order(order);
    await queue.lives(20);
    assert.equal(there(queue), 0, JSON.stringify(order));
  }
  const queue = await emptied();
  const until = queue.now() + 5 * MINUTE;
  await queue.rent.order({ do: 'on', until });
  await queue.lives(290);
  assert.deepEqual([there(queue), queue.state.computers.every(({ paid_until }) => paid_until <= until || queue.now() < until)], [1, true]);
  await queue.lives(30);
  assert.equal(there(queue), 0);
});

test('the pause after a refusal ends when the next start is free, and only the window of the day is told as the end of its starts', async () => {
  const cases = [
    ['minute', 1, 'service-pauses', 1], ['hour', 12, 'service-pauses', 12], ['day', 200, 'starts-of-the-day', 200], [null, 12, 'starts-of-the-day', 12],
    ['hour', null, 'service-pauses', 30], ['day', null, 'starts-of-the-day', 30], ['minute', 26 * 60, 'service-pauses', 30],
  ] as const;
  for (const [full, frees, halts, minutes] of cases) {
    const queue = await desk({ limits: MUCH });
    await queue.isFull();
    queue.service.plan.starts = { full: { full, frees_at: frees === null ? null : queue.now() + 60_000 + frees * MINUTE } };
    await queue.hands('a');
    await queue.goes(60, 'Anvil');
    const now = queue.rent.now(20);
    assert.deepEqual([queue.rent.rents()?.halts, now?.why_not, queue.service.boxes.length], [halts, halts === 'service-pauses' ? 'pause' : halts, 0], `${full} ${frees}`);
    assert.equal(Math.round(((now?.goes_on_at ?? 0) - queue.now()) / MINUTE), minutes, `${full} ${frees}`);
    queue.service.plan.starts = {};
    await queue.goes(minutes * 60 - 20, 'Anvil');
    assert.equal(queue.service.boxes.length, 0);
    await queue.goes(30, 'Anvil');
    assert.equal(queue.service.boxes.length, 1);
  }
});

const PANDOC: Hands = { needs: { docker: false, arm: false, memory: false, programs: [{ name: 'pandoc' as never, least: null }] } };
const NONE = { programs: [{ name: 'pandoc' as never, version: null }] };
const HAS = { programs: [{ name: 'pandoc' as never, version: '3.6' as never }] };
/** One has come for a job that needs pandoc, and has none. */
async function lacking() {
  const queue = await desk({ limits: MUCH });
  await queue.isFull();
  await queue.hands('a', PANDOC);
  await queue.lives(180, NONE);
  assert.deepEqual([queue.service.boxes.length, queue.never('a'), queue.state.failed], [1, 'lacks-there', 0]);
  await queue.lives(1200, NONE);
  assert.equal(there(queue), 0);
  return queue;
}
test('what one rented computer lacks brings no other one, for no job that names it, of whichever project, and others are not touched', async () => {
  const queue = await lacking();
  await queue.hands('b', { ...PANDOC, project: 'brook/harbour' });
  await queue.lives(3 * 3600, NONE);
  assert.deepEqual([queue.service.boxes.length, queue.never('b'), queue.waits('b')], [1, 'lacks-there', [['Anvil', 'looks-for-program'], ['Rented 1', 'lacks']]]);
  await queue.restarts();
  await queue.isFull();
  await queue.lives(300, NONE);
  assert.equal(queue.service.boxes.length, 1, 'it is kept');
  const needs = (name: string): Hands => ({ needs: { docker: false, arm: false, memory: false, programs: [{ name: name as never, least: null }] } });
  await queue.hands('path', { ...needs('/opt/pandoc'), project: 'brook/kiln' });
  await queue.lives(100, NONE);
  assert.deepEqual([queue.service.boxes.length, queue.never('path')], [2, null], 'only the same words are the same program');
});
test('it is forgotten with another picture, after a day, and when a rented computer has the program', async () => {
  const other = await lacking();
  other.service.plan.from = 'could not ask';
  await other.lives(100, NONE);
  assert.equal(other.service.boxes.length, 1, 'a name that cannot be read is no other name');
  other.service.plan.from = 'picture two' as never;
  await other.lives(300, HAS);
  assert.deepEqual([other.service.boxes.length, other.on('a')], [2, 'Rented 1']);

  const later = await lacking();
  later.pass(23 * 3600);
  await later.isFull();
  await later.lives(60, NONE);
  assert.equal(later.service.boxes.length, 1);
  later.pass(3600);
  await later.lives(60, NONE);
  assert.equal(later.service.boxes.length, 2);

  const has = await lacking();
  await has.hands('plain');
  await has.lives(180, HAS);
  assert.deepEqual([has.on('a'), has.state.lacks], ['Rented 1', []], 'and one that is there is offered the job, whatever another one lacked');
});
test('a job that only a rented computer could run ends with the name of the program', async () => {
  const queue = await lacking();
  await queue.says('Anvil', { system: 'macos' });
  await queue.hands('only', { ...PANDOC, system: 'linux' });
  await queue.says('Anvil', { system: 'macos' });
  await queue.tick();
  const over = queue.over('only');
  assert.ok(over?.how === 'did-not-run' && over.because === 'nobody-can', JSON.stringify(over));
  assert.deepEqual(over.reasons.map(({ on, why }) => [on, why]), [['Anvil', 'system'], ['Rented 1', 'lacks']]);
});
