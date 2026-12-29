// The limits of money, and the hour at which renting ends. In the invented service a minute costs three cents.
import assert from 'node:assert/strict';
import test from 'node:test';
import { thisMonth, today } from '../../../src/rent/offers.ts';
import { AFTERNOON, desk } from '../../driver/renting.ts';

const [CENT, HOUR] = [10_000, 3_600_000];

test('nothing is rented for which the money of the day would not do, what is set aside counted', async () => {
  // Two times 75 cents, and one cent too few for a third.
  const queue = await desk({ limits: { day: 224 * CENT, month: 1000 * CENT } });
  await queue.isFull();
  for (const project of ['one', 'two', 'three']) await queue.hands(project, { project: `brook/${project}` });
  await queue.goes(120, 'Anvil');
  assert.equal(queue.service.boxes.length, 2);
  const { spent, aside } = today(queue.state, queue.now());
  assert.ok(spent + aside === 150 * CENT, `${spent} and ${aside}`);
});

test('the money of the month counts as the service says it when that is more, and an old sum makes nothing cheaper', async () => {
  const queue = await desk({ limits: { day: 1000 * CENT, month: 100 * CENT }, bills_at: AFTERNOON + 24 * HOUR });
  queue.service.has('before', AFTERNOON + 20 * 60_000, 'Rented 9');
  queue.pass(1200);
  await queue.isFull();
  await queue.tick();
  assert.equal(thisMonth(queue.state, queue.now()).spent, 60 * CENT);
  await queue.hands('a');
  // So old that the sum of then is nothing.
  queue.old = 40 * 60_000;
  await queue.goes(700, 'Anvil');
  assert.deepEqual([thisMonth(queue.state, queue.now()).spent, queue.service.boxes.length], [60 * CENT, 1]);
});

test('a month that the service bills begins with nothing spent', async () => {
  const queue = await desk({ limits: { day: 1000 * CENT, month: 80 * CENT }, bills_at: AFTERNOON + 2 * HOUR });
  await queue.isFull();
  await queue.hands('a');
  await queue.goes(80, 'Anvil');
  await queue.goes(10, 'Anvil', 'Rented 1');
  await queue.starts('a');
  await queue.goes(600, 'Anvil', 'Rented 1');
  await queue.ends('a');
  await queue.goes(30, 'Anvil', 'Rented 1');
  await queue.hands('b');
  await queue.goes(300, 'Anvil');
  assert.equal(queue.service.boxes.length, 1);
  queue.fates.spent = 'no-room';
  queue.pass(2 * 3600);
  await queue.isFull();
  await queue.goes(200, 'Anvil');
  assert.equal(queue.service.boxes.length, 2);
});

test('at midnight renting goes on, and one that runs over midnight has to fit in both days', async () => {
  const queue = await desk({ limits: { day: 80 * CENT, month: 1000 * CENT }, from: new Date(2027, 3, 14, 23, 50).getTime() });
  await queue.isFull();
  await queue.hands('a');
  await queue.goes(80, 'Anvil');
  await queue.goes(10, 'Anvil', 'Rented 1');
  await queue.starts('a');
  await queue.hands('b', { project: 'brook/harbour' });
  await queue.goes(300, 'Anvil', 'Rented 1');
  assert.equal(queue.service.boxes.length, 1, 'the 35 cents of the next day are not enough for the way over midnight');
  await queue.ends('a');
  await queue.goes(700, 'Anvil', 'Rented 1');
  assert.equal(queue.service.boxes.length, 2);
});

test('a second job gets its own money before it gets the place, and none without it', async () => {
  for (const [cents, on] of [[200, 'Rented 1'], [80, null]] as const) {
    const queue = await desk({ limits: { day: cents * CENT, month: 1000 * CENT } });
    await queue.isFull();
    await queue.hands('a', { measured: { cores: 2, memory_mb: 100, seconds: 300 } });
    await queue.goes(80, 'Anvil');
    await queue.goes(10, 'Anvil', 'Rented 1');
    await queue.starts('a');
    await queue.goes(400, 'Anvil', 'Rented 1');
    await queue.hands('b', { measured: { cores: 2, memory_mb: 100, seconds: 300 } });
    await queue.goes(20, 'Anvil', 'Rented 1');
    assert.equal(queue.on('b'), on);
    const [one] = queue.state.computers;
    assert.equal(one?.goes_at, queue.service.boxes[0]?.goes_at, 'the computer has heard until when it may stay');
    assert.ok((one?.goes_at ?? 0) - queue.now() >= (on ? 20 : 15) * 60_000);
  }
});

test('a computer that nobody speaks to is gone when the money that was set aside is over', async () => {
  const queue = await desk();
  await queue.isFull();
  await queue.hands('a');
  await queue.goes(70, 'Anvil');
  await queue.withdraws('a');
  queue.pass(3600);
  const [box] = queue.service.boxes;
  assert.ok(box && !queue.service.isThere(box) && queue.service.costs(box) === 75 * CENT);
  await queue.tick();
  assert.deepEqual([queue.state.computers.length, today(queue.state, queue.now()).spent], [0, 75 * CENT]);
});

test('off rents nothing new at once, and what runs may finish', async () => {
  const queue = await desk();
  await queue.isFull();
  await queue.hands('a');
  await queue.goes(80, 'Anvil');
  await queue.goes(10, 'Anvil', 'Rented 1');
  await queue.starts('a');
  await queue.hands('b'); await queue.hands('c', { project: 'brook/harbour' });
  await queue.rent.order({ do: 'off', now: false });
  await queue.goes(200, 'Anvil', 'Rented 1');
  assert.deepEqual([queue.service.boxes.length, queue.on('a')], [1, 'Rented 1']);
  await queue.ends('a');
  await queue.goes(30, 'Anvil', 'Rented 1');
  assert.deepEqual([queue.on('b'), queue.state.computers, queue.service.boxes.length], [null, [], 1]);
  await queue.rent.order({ do: 'limit', limits: { day: 700 * CENT, month: 1000 * CENT } });
  assert.equal(queue.state.on, false, 'a new limit turns nothing on that a person turned off');
  await queue.rent.order({ do: 'on', until: null });
  await queue.goes(20, 'Anvil');
  assert.equal(queue.service.boxes.length, 3, 'one for each of the two');
});

test('off gives one back that is still on its way', async () => {
  const queue = await desk();
  await queue.isFull();
  await queue.hands('a');
  await queue.goes(80, 'Anvil');
  assert.deepEqual(queue.phases, { 'Rented 1': 'rented' });
  await queue.rent.order({ do: 'off', now: false });
  await queue.goes(20, 'Anvil');
  assert.deepEqual([queue.phases, queue.service.boxes.some((box) => queue.service.isThere(box))], [{}, false]);
});

test('off --now ends them at once, and their jobs are back in the queue', async () => {
  const queue = await desk();
  await queue.isFull();
  await queue.hands('a');
  await queue.goes(80, 'Anvil');
  await queue.goes(10, 'Anvil', 'Rented 1');
  await queue.starts('a');
  await queue.rent.order({ do: 'off', now: true });
  assert.deepEqual([queue.on('a'), queue.rent.keyOf('Rented 1')], [null, undefined]);
  await queue.goes(10, 'Anvil');
  assert.ok(queue.service.boxes[0]?.ended);
});

test('at the hour that a person named renting ends, and a job that still runs there goes back into the queue', async () => {
  const until = AFTERNOON + 15 * 60_000;
  const queue = await desk();
  await queue.rent.order({ do: 'on', until });
  await queue.isFull();
  await queue.hands('a');
  await queue.goes(80, 'Anvil');
  assert.equal(queue.service.boxes[0]?.goes_at, until, 'the computer has heard the hour');
  await queue.goes(10, 'Anvil', 'Rented 1');
  assert.equal(queue.on('a'), 'Rented 1', 'it mostly takes five minutes');
  await queue.starts('a');
  await queue.hands('long', { measured: { cores: 1, memory_mb: 100, seconds: 1000 }, project: 'brook/harbour' });
  await queue.goes(700, 'Anvil', 'Rented 1');
  assert.deepEqual([queue.on('a'), queue.service.boxes.length], ['Rented 1', 1], 'one that takes longer than is left rents nothing');
  await queue.goes(120, 'Anvil', 'Rented 1');
  assert.deepEqual([queue.on('a'), queue.state.on, queue.state.until, queue.state.computers.filter(({ phase }) => phase !== 'goes').length, queue.service.boxes.length], [null, false, null, 0, 1]);
  await queue.goes(300, 'Anvil');
  assert.deepEqual([queue.service.boxes.length, queue.service.isThere(queue.service.boxes[0] as never)], [1, false]);
});

test('an hour that is named after a job has begun ends that job too', async () => {
  const queue = await desk();
  await queue.isFull();
  await queue.hands('a');
  await queue.goes(80, 'Anvil');
  await queue.goes(10, 'Anvil', 'Rented 1');
  await queue.starts('a');
  await queue.rent.order({ do: 'on', until: queue.now() + 2 * 60_000 });
  await queue.goes(110, 'Anvil', 'Rented 1');
  assert.equal(queue.on('a'), 'Rented 1');
  await queue.goes(20, 'Anvil', 'Rented 1');
  assert.deepEqual([queue.on('a'), queue.service.boxes.map((box) => queue.service.isThere(box))], [null, [false]]);
});

test('one that the service has forgotten is paid until its time is over', async () => {
  const queue = await desk();
  await queue.isFull();
  await queue.hands('a');
  await queue.goes(70, 'Anvil');
  const [box] = queue.service.boxes;
  assert.ok(box);
  queue.service.forgets(box.called);
  await queue.withdraws('a');
  await queue.goes(120, 'Anvil');
  assert.deepEqual(queue.phases, { 'Rented 1': 'goes' }, 'it still costs money, and takes a place');
  await queue.goes(1440, 'Anvil');
  assert.deepEqual([queue.phases, today(queue.state, queue.now()).spent], [{}, queue.service.costs(box)]);
});

const spentReally = (queue: Awaited<ReturnType<typeof desk>>) => queue.service.boxes.reduce((sum, box) => sum + queue.service.costs(box), 0);
test('no job is cut because its copy took minutes to prepare: what the last ones of the project needed is set aside, and five minutes where nobody knows', async () => {
  for (const [cents, rents] of [[74, false], [75, true]] as const) {
    const queue = await desk({ limits: { day: cents * CENT, month: 1000 * CENT } });
    await queue.isFull();
    await queue.hands('a');
    await queue.goes(70, 'Anvil');
    assert.equal(queue.service.boxes.length, rents ? 1 : 0, `${cents} cents`);
    if (!rents) continue;
    await queue.goes(10, 'Anvil', 'Rented 1');
    await queue.hears('a');
    await queue.goes(220, 'Anvil', 'Rented 1');
    await queue.starts('a');
    await queue.goes(1190, 'Anvil', 'Rented 1');
    assert.deepEqual([queue.on('a'), spentReally(queue) <= cents * CENT], ['Rented 1', true]);
  }
  const queue = await desk();
  await queue.isFull();
  const minutesFor = async (mark: string, project: string, prepares: number) => {
    await queue.hands(mark, { project });
    await queue.goes(70, 'Anvil');
    const one = queue.state.computers.at(-1);
    await queue.goes(30, 'Anvil', 'Rented 1');
    await queue.hears(mark);
    await queue.goes(prepares, 'Anvil', 'Rented 1');
    await queue.starts(mark);
    await queue.goes(10, 'Anvil', 'Rented 1');
    await queue.ends(mark);
    await queue.goes(30, 'Anvil', 'Rented 1');
    return ((one?.paid_until ?? 0) - (one?.asked_at ?? 0)) / 60_000;
  };
  assert.deepEqual([await minutesFor('a', 'brook/tidebook', 10), await minutesFor('b', 'brook/tidebook', 130), await minutesFor('c', 'brook/tidebook', 10), await minutesFor('d', 'brook/harbour', 10)], [25, 21, 21, 25]);
  await queue.restarts();
  await queue.isFull();
  assert.deepEqual([await minutesFor('e', 'brook/tidebook', 10), await minutesFor('f', 'brook/tidebook', 10), await minutesFor('g', 'brook/tidebook', 10)], [21, 21, 21], 'the usual one of the last three counts, also after a new start');
  assert.deepEqual([await minutesFor('h', 'brook/tidebook', 130), await minutesFor('i', 'brook/tidebook', 130), await minutesFor('j', 'brook/tidebook', 10)], [21, 21, 23], 'two of three that took long are the usual');
});

test('a job for which no day can pay says so, in the queue and at its end, and so does lease rent', async () => {
  const money = (cents: number) => ({ limits: { day: cents * CENT, month: 4000 * CENT } });
  const slow = async (queue: Awaited<ReturnType<typeof desk>>) => {
    await queue.isFull();
    await queue.hands('a');
    await queue.goes(80, 'Anvil');
    await queue.goes(10, 'Anvil', 'Rented 1');
    await queue.hears('a');
    await queue.goes(900, 'Anvil', 'Rented 1');
    await queue.starts('a');
    await queue.ends('a');
    await queue.goes(60, 'Anvil', 'Rented 1');
    queue.pass(86_400);
    await queue.isFull();
    await queue.goes(20, 'Anvil');
  };
  const told = (queue: Awaited<ReturnType<typeof desk>>) => { const now = queue.rent.now(20); return [now?.why_not, now && now.next_cost / CENT]; };
  const queue = await desk(money(100));
  await slow(queue);
  assert.deepEqual(told(queue), [null, 75], 'nothing waits');
  await queue.hands('b');
  await queue.goes(600, 'Anvil');
  assert.deepEqual([queue.service.boxes.length, told(queue), queue.waits('b')], [1, ['over-the-limit', 108], [['Anvil', 'cores'], ['Rented 1', 'over-the-limit']]]);
  await queue.hands('own', { rent: 'no' });
  await queue.goes(10, 'Anvil');
  assert.deepEqual(queue.waits('own'), [['Anvil', 'cores']], 'the limit is not what keeps it here');
  await queue.rent.order({ do: 'off', now: false });
  assert.equal(told(queue)[0], 'off');
  await queue.rent.order({ do: 'on', until: null });
  await queue.hands('short', { limits: { minutes: 10, quiet_minutes: null } });
  await queue.goes(100, 'Anvil');
  assert.deepEqual([queue.service.boxes.length, queue.waits('short').length], [2, 1], 'it stands in the way of no other');
  const alone = await desk(money(100));
  await slow(alone);
  await alone.ends('filler');
  await alone.says('Anvil', { system: 'macos' });
  await alone.hands('b', { system: 'linux' });
  await alone.goes(20);
  const over = alone.over('b');
  assert.deepEqual(over?.how === 'did-not-run' && over.reasons.map(({ on, why }) => [on, why]), [['Anvil', 'system'], ['Rented 1', 'over-the-limit']]);
});

test('a job begins on a computer that is there only when the time for its copy is paid too', async () => {
  for (const [cents, on] of [[78, null], [90, 'Rented 1']] as const) {
    const queue = await desk({ limits: { day: cents * CENT, month: 1000 * CENT } });
    await queue.isFull();
    await queue.hands('a', { measured: { cores: 2, memory_mb: 100, seconds: 300 } });
    await queue.goes(70, 'Anvil');
    await queue.goes(10, 'Anvil', 'Rented 1');
    await queue.hears('a');
    await queue.goes(170, 'Anvil', 'Rented 1');
    await queue.starts('a');
    await queue.goes(90, 'Anvil', 'Rented 1');
    await queue.hands('b', { measured: { cores: 2, memory_mb: 100, seconds: 300 } });
    await queue.goes(30, 'Anvil', 'Rented 1');
    assert.equal(queue.on('b'), on, `${cents} cents`);
  }
});

test('a request that nobody heard holds its place for two lists, and costs nothing', async () => {
  const queue = await desk();
  await queue.isFull();
  queue.fates.rent = 'unheard';
  await queue.hands('a', { limits: { minutes: 120, quiet_minutes: null } });
  await queue.goes(70, 'Anvil');
  delete queue.fates.rent;
  await queue.withdraws('a');
  await queue.goes(240, 'Anvil');
  assert.deepEqual([queue.phases, today(queue.state, queue.now())], [{}, { spent: 0, aside: 0 }]);
});

test('one that a list names after all is ended, and what it cost is counted', async () => {
  const queue = await desk();
  await queue.isFull();
  queue.fates.rent = 'lost';
  await queue.hands('a');
  await queue.goes(70, 'Anvil');
  delete queue.fates.rent;
  await queue.withdraws('a');
  queue.fates.end = 'unheard';
  queue.old = 20 * 60_000;
  await queue.goes(300, 'Anvil');
  assert.deepEqual([queue.phases, queue.service.boxes.length], [{}, 1]);
  queue.old = 0;
  delete queue.fates.end;
  await queue.goes(620, 'Anvil');
  const [box] = queue.service.boxes;
  assert.ok(box && box.ended !== null && today(queue.state, queue.now()).spent >= queue.service.costs(box), JSON.stringify([box, today(queue.state, queue.now())]));
});

test('the day counts at least what the sum of the service has grown since its first look: after an older copy, and at a new price', async () => {
  const queue = await desk({ limits: { day: 130 * CENT, month: 1000 * CENT }, bills_at: AFTERNOON + 24 * HOUR });
  await queue.isFull();
  const old = new Map(queue.shelf.rows);
  await queue.hands('a');
  await queue.goes(80, 'Anvil');
  await queue.goes(10, 'Anvil', 'Rented 1');
  await queue.starts('a');
  await queue.goes(1100, 'Anvil', 'Rented 1');
  await queue.ends('a');
  await queue.goes(30, 'Anvil', 'Rented 1');
  const real = spentReally(queue);
  assert.ok(real > 55 * CENT);
  queue.shelf.vanishes(); queue.shelf.puts(old);
  await queue.restarts();
  await queue.goes(10, 'Anvil');
  assert.equal(today(queue.state, queue.now()).spent, Math.floor(real));
  queue.price = 3;
  await queue.goes(610, 'Anvil');
  assert.equal(today(queue.state, queue.now()).spent, Math.floor(3 * real), 'what it asks now counts, and not what it asked once');
  queue.pass(11 * 3600);
  await queue.isFull();
  await queue.goes(610, 'Anvil');
  assert.equal(today(queue.state, queue.now()).spent, 0, 'a new day begins with nothing');
});

test('once the service has named the end of its month, an answer without one is no answer', async () => {
  const queue = await desk({ limits: { day: 1000 * CENT, month: 100 * CENT }, bills_at: AFTERNOON + 24 * HOUR });
  queue.service.has('before', AFTERNOON + 30 * 60_000, 'Rented 9');
  queue.pass(1800);
  await queue.isFull();
  assert.equal(thisMonth(queue.state, queue.now()).spent, 90 * CENT);
  queue.bills_at = null; queue.price = 0;
  await queue.goes(610, 'Anvil');
  await queue.hands('a');
  await queue.goes(100, 'Anvil');
  assert.deepEqual([thisMonth(queue.state, queue.now()).spent, queue.service.boxes.length], [90 * CENT, 1]);
});

test('what the own computers have cost counts for the whole month, also when the service says nothing more', async () => {
  const queue = await desk({ bills_at: AFTERNOON + 29 * 24 * HOUR });
  await queue.isFull();
  await queue.hands('a');
  await queue.goes(80, 'Anvil');
  await queue.goes(10, 'Anvil', 'Rented 1');
  await queue.starts('a');
  await queue.goes(600, 'Anvil', 'Rented 1');
  await queue.ends('a');
  queue.fates.spent = 'no-room';
  await queue.goes(30, 'Anvil', 'Rented 1');
  for (let day = 0; day < 28; day += 1) { queue.pass(86_400); await queue.tick(); }
  assert.deepEqual([thisMonth(queue.state, queue.now()).spent, today(queue.state, queue.now()).spent], [Math.ceil(spentReally(queue)), 0]);
});

test('the service is asked every ten minutes what the month has cost', async () => {
  const queue = await desk();
  await queue.isFull();
  const before = queue.service.said.filter((word) => word === 'spent').length;
  await queue.goes(3600, 'Anvil');
  assert.equal(queue.service.said.filter((word) => word === 'spent').length - before, 6);
});

test('with a full disk a computer that is to go is given back again and again, until the service has answered', async () => {
  for (const speaks of [true, false]) {
    const queue = await desk();
    await queue.isFull();
    await queue.hands('a', { limits: { minutes: 100, quiet_minutes: null } });
    await queue.goes(80, 'Anvil');
    await queue.goes(10, 'Anvil', 'Rented 1');
    await queue.starts('a');
    await queue.goes(10, 'Anvil', 'Rented 1');
    const ends = () => queue.service.said.filter((word) => word === 'end').length;
    const there = () => queue.service.boxes.filter((box) => queue.service.isThere(box)).length;
    queue.shelf.isFull(true);
    queue.fates.end = 'unheard';
    assert.equal(await queue.rent.order({ do: 'off', now: true }), 'no-room');
    await queue.goes(100, 'Anvil', ...speaks ? ['Rented 1'] : []);
    assert.deepEqual([ends(), there()], [4, 1], 'every half a minute');
    delete queue.fates.end;
    await queue.goes(30, 'Anvil', ...speaks ? ['Rented 1'] : []);
    assert.deepEqual([ends(), there()], [5, 0]);
    await queue.goes(300, 'Anvil');
    assert.equal(ends(), 5, 'it has answered');
  }
});

test('an end of the month that moves by less than a day, or is named for the first time, makes nothing of the month one of today', async () => {
  const end = AFTERNOON + 9 * 24 * HOUR;
  const cases: readonly (readonly [string, (nth: number) => number | null])[] = [['steady', () => end], ['by a second', (nth) => end + nth % 2 * 1000], ['by hours', (nth) => end + nth % 2 * 20 * HOUR], ['named later', (nth) => nth < 3 ? null : end]];
  for (const [what, ends_at] of cases) {
    const queue = await desk({ limits: { day: 200 * CENT, month: 4000 * CENT } });
    let nth = 0;
    queue.tells = () => { nth += 1; return { spent: 1500 * CENT, ends_at: ends_at(nth) }; };
    await queue.isFull();
    await queue.goes(3000, 'Anvil');
    assert.deepEqual([nth > 4, today(queue.state, queue.now()).spent, thisMonth(queue.state, queue.now()).spent], [true, 0, 1500 * CENT], what);
  }
});

test('when the month ends in the middle of a day, that day keeps what it has cost before and counts what comes', async () => {
  const queue = await desk({ limits: { day: 200 * CENT, month: 4000 * CENT } });
  const end = AFTERNOON + HOUR;
  queue.tells = () => queue.now() < end ? { spent: (1000 + (queue.now() > AFTERNOON + HOUR / 2 ? 50 : 0)) * CENT, ends_at: end } : { spent: 7 * CENT, ends_at: AFTERNOON + 30 * 24 * HOUR };
  await queue.isFull();
  await queue.goes(3000, 'Anvil');
  assert.equal(today(queue.state, queue.now()).spent, 50 * CENT);
  await queue.goes(1800, 'Anvil');
  assert.deepEqual([today(queue.state, queue.now()).spent, thisMonth(queue.state, queue.now()).spent], [57 * CENT, 7 * CENT]);
});
