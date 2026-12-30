import assert from 'node:assert/strict';
import test from 'node:test';
import { invented, type Fate } from '../../../sim/ports/rent/renting.ts';
import { inventedClock } from '../../../sim/things/clock.ts';
import { passes } from '../../../sim/things/passing.ts';
import { clockOf } from '../../../sim/ports/shared/clock.ts';
import { serviceOverHttp } from '../../../sim/things/service.ts';
import { given } from '../../../sim/worlds/one-job.ts';
import { rentingAt, type Picture } from '../../../src/rent/adapters/renting/service.ts';
import { waysBySsh, wordsFor } from '../../../src/rent/adapters/renting/ssh.ts';
import type { Opens, WayIn } from '../../../src/rent/adapters/renting/ways.ts';
import type { Renting, Wanted } from '../../../src/rent/offers.ts';
import { isMark, isName } from '../../../src/shared/domain/texts.ts';

const MINUTE = 60_000;
const NOON = Date.UTC(2027, 3, 14, 12);
const BILLS = Date.UTC(2027, 3, 20, 9);
const mark = (seed: number) => given(isMark, seed.toString(16).padStart(20, '0'));
const BYTES = new Uint8Array(32).fill(7);
const wanted = (seed: number, goes_at: number, size: Wanted['size'] = 'default'): Wanted => ({ called: mark(seed), size, goes_at, comes_as: { name: given(isName, `Rented ${seed}`), key: () => BYTES } });
type Clock = { now: number };
type Side = { readonly renting: Renting; fate(how: Fate): void; /** Whether the account may rent large ones. */ large(may: boolean): void };
const near = (one: number, other: number) => assert.ok(Math.abs(one - other) <= 1000, `${one} is not ${other}`);
async function there(renting: Renting): Promise<readonly { called: string; goes_at: number }[]> {
  const all = await renting.list();
  assert.ok(typeof all !== 'string');
  return [...all].sort((one, other) => one.called < other.called ? -1 : 1);
}

function contract(side: string, open: (clock: Clock) => Side) {
  const start = () => { const clock = { now: NOON }; return { clock, ...open(clock) }; };
  test(`${side} renting: one is there until it is ended or its time is over, and a second word under its name rents nothing`, async () => {
    const { clock, renting } = start();
    assert.deepEqual(await there(renting), []);
    assert.equal(await renting.rent(wanted(1, NOON + 20 * MINUTE)), 'done');
    assert.equal(await renting.rent(wanted(1, NOON + 20 * MINUTE)), 'done');
    assert.equal(await renting.rent(wanted(2, NOON + 30 * MINUTE, 'large')), 'done');
    const [one, two, ...more] = await there(renting);
    assert.deepEqual([one?.called, two?.called, more], [mark(1), mark(2), []]);
    near(one?.goes_at ?? 0, NOON + 20 * MINUTE);
    assert.equal(await renting.end(mark(2)), 'done');
    assert.deepEqual((await there(renting)).map(({ called }) => called), [mark(1)]);
    clock.now += 21 * MINUTE;
    assert.deepEqual(await there(renting), []);
  });
  test(`${side} renting: one gets more time and never less, and what is gone gets none`, async () => {
    const { clock, renting } = start();
    await renting.rent(wanted(1, NOON + 20 * MINUTE));
    assert.equal(await renting.rent({ ...wanted(1, NOON + 40 * MINUTE), comes_as: null }), 'done');
    assert.equal(await renting.rent({ ...wanted(1, NOON + 10 * MINUTE), comes_as: null }), 'done');
    near((await there(renting))[0]?.goes_at ?? 0, NOON + 40 * MINUTE);
    clock.now += 41 * MINUTE;
    assert.equal(await renting.rent({ ...wanted(1, clock.now + 40 * MINUTE), comes_as: null }), 'not-there');
    assert.deepEqual([await renting.rent({ ...wanted(3, clock.now + MINUTE), comes_as: null }), await renting.end(mark(3))], ['not-there', 'not-there']);
    assert.deepEqual(await there(renting), []);
  });
  test(`${side} renting: the month costs what the minutes cost, and a new one begins at nothing`, async () => {
    const { clock, renting } = start();
    const { default: small, large } = renting.offer.sizes;
    assert.deepEqual(await renting.spent(), { spent: 0, ends_at: BILLS });
    await renting.rent(wanted(1, NOON + 20 * MINUTE));
    await renting.rent(wanted(2, NOON + 60 * MINUTE, 'large'));
    clock.now += 10 * MINUTE;
    assert.equal(await renting.end(mark(2)), 'done');
    clock.now += 60 * MINUTE;
    assert.deepEqual(await renting.spent(), { spent: 20 * small.per_minute + 10 * large.per_minute, ends_at: BILLS });
    clock.now = BILLS + MINUTE;
    const later = await renting.spent();
    assert.ok(typeof later !== 'string');
    assert.equal(later.spent, 0);
  });
  test(`${side} renting: each refusal has its word, and nothing is rented by it`, async () => {
    const { renting, fate } = start();
    for (const how of ['refuses-key', 'no-starts', 'no-room'] as const) {
      fate(how);
      assert.equal(await renting.rent(wanted(1, NOON + 20 * MINUTE)), how);
      fate('done');
      assert.deepEqual(await there(renting), [], how);
    }
    fate('refuses-key');
    assert.deepEqual([await renting.list(), await renting.spent(), await renting.rent({ ...wanted(1, NOON), comes_as: null })], ['refuses-key', 'refuses-key', 'refuses-key']);
  });
  test(`${side} renting: an account that may rent no large one hears that, and gets the usual size`, async () => {
    const { renting, large } = start();
    large(false);
    assert.equal(await renting.rent(wanted(1, NOON + 20 * MINUTE, 'large')), 'no-large');
    assert.deepEqual(await there(renting), []);
    assert.equal(await renting.rent(wanted(2, NOON + 20 * MINUTE)), 'done');
    large(true);
    assert.equal(await renting.rent(wanted(3, NOON + 20 * MINUTE, 'large')), 'done');
  });
  test(`${side} renting: it says what a new one begins from, and asks nobody for that`, async () => {
    const { renting, fate } = start();
    const before = await renting.begins_from();
    fate('unheard');
    assert.deepEqual([before.startsWith('picture '), await renting.begins_from()], [true, before]);
  });
  test(`${side} renting: a lost answer is no answer, and the list says what came of it`, async () => {
    const { renting, fate } = start();
    fate('unheard');
    assert.equal(await renting.rent(wanted(1, NOON + 20 * MINUTE)), 'could not ask');
    fate('lost');
    assert.equal(await renting.rent(wanted(2, NOON + 20 * MINUTE)), 'could not ask');
    assert.deepEqual([await renting.list(), await renting.spent()], ['could not ask', 'could not ask']);
    fate('done');
    assert.deepEqual((await there(renting)).map(({ called }) => called), [mark(2)]);
    fate('lost');
    assert.equal(await renting.end(mark(2)), 'could not ask');
    fate('done');
    assert.deepEqual(await there(renting), []);
  });
}
contract('simulated', (clock) => {
  let how: Fate = 'done';
  const { renting, plan } = invented({ now: () => clock.now, fate: () => how, bills_at: BILLS });
  return { renting, fate(next) { how = next; }, large(may) { plan.large = may; } };
});

const KEY = 'EXAMPLE key';
/** Nothing rings here: the test moves the time by itself. */
const still = (now: () => number) => ({ now, awake: now, ring: () => () => {} });
const NO_WAY = { key: async () => 'could not ask', opens: () => ({ ended: new Promise<undefined>(() => {}), ends() {} }) } as const;
/** The real side, and a service that speaks as the real one says that it does. */
function overHttp(clock: Clock, key: () => string | null = () => KEY, ways: Parameters<typeof rentingAt>[0]['ways'] = NO_WAY) {
  const service = serviceOverHttp({ now: () => clock.now, key: () => KEY });
  const from: { name: Picture } = { name: 'prepared' };
  service.next.bills_at = BILLS;
  /** As after a new start of the queue. */
  const open = () => rentingAt({
    place: 'https://renting.example.com/api/v1', clock: still(() => clock.now), key: async () => key(), starts_from: async () => from.name, asks: service.asks, ways,
  });
  return { ...service, from, open };
}
contract('real', (clock) => {
  const { next, open } = overHttp(clock);
  return {
    renting: open(),
    fate(how) {
      next.breaks = how === 'unheard' ? 'before' : how === 'lost' ? 'after' : null;
      next.starts = how === 'no-starts' ? 0.03 : 0;
      next.answer = how === 'refuses-key' ? { status: 401, code: 'unauthorized' } : null;
      next.room = how !== 'no-room';
    },
    large(may) { next.no_large = !may; },
  };
});

test('real renting: a new computer gets nothing of the account, no more than its time, and the way to the queue', async () => {
  const { boxes, open } = overHttp({ now: NOON });
  await open().rent(wanted(1, NOON + 20 * MINUTE + 999, 'large'));
  assert.deepEqual(boxes[0]?.asked, {
    from: 'prepared', type: 'large', ttlSeconds: 1200, failFast: true, noEnv: true, monitoring: false, snapshots: false,
    labels: { 'engine-room': mark(1) }, env: { ENGINE_ROOM_NAME: 'Rented 1', ENGINE_ROOM_KEY: '07'.repeat(32), ENGINE_ROOM_QUEUE: '127.0.0.1:4520' },
    setupScript: boxes[0]?.asked.setupScript,
  });
  assert.equal(boxes[0]?.asked.setupScript, 'bash "$HOME/.oma/engine-room/rented/begin"\n');
});
test('real renting: without a picture the newest release is fetched, and a picture named later counts at once', async () => {
  const { boxes, from, open } = overHttp({ now: NOON });
  const renting = open();
  from.name = null;
  await renting.rent(wanted(1, NOON + 20 * MINUTE));
  assert.ok(!('from' in (boxes[0]?.asked ?? {})));
  assert.match(String(boxes[0]?.asked.setupScript), /releases\/latest\/download\/begin \| bash\n$/);
  from.name = 'another';
  await renting.rent(wanted(2, NOON + 20 * MINUTE));
  assert.equal(boxes[1]?.asked.from, 'another');
});
test('real renting: a picture that is wrongly named rents nothing and asks nobody', async () => {
  const { boxes, said, from, open } = overHttp({ now: NOON });
  from.name = 'wrong';
  assert.equal(await open().rent(wanted(1, NOON + 20 * MINUTE)), 'no-room');
  assert.deepEqual([boxes, said], [[], []]);
});
test('real renting: a start that costs money by itself is none, and neither is one that the service would refuse', async () => {
  const { boxes, next, said, open } = overHttp({ now: NOON });
  for (const starts of [0.03, null]) {
    next.starts = starts;
    assert.equal(await open().rent(wanted(1, NOON + MINUTE)), 'no-starts');
  }
  assert.deepEqual([boxes, said], [[], ['GET limits', 'GET limits']]);
});
test('real renting: a refusal says which window is full and when the next start is free, as far as the service can be read', async () => {
  const said = async (some: object) => await rentingAt({
    place: 'https://renting.example.com/api/v1', clock: still(() => NOON), key: async () => KEY, starts_from: async () => null, ways: NO_WAY,
    asks: async () => ({ status: 200, json: async () => ({ canStart: false, nextStartDollars: null, ...some }) }),
  }).rent(wanted(1, NOON + 20 * MINUTE));
  const free = NOON + 40 * MINUTE;
  const starts = (minute: number, hour: number, day: number) => ({ starts: { unlimited: false, minute: { limit: 12, used: 12 - minute, remaining: minute }, hour: { limit: 60, used: 60 - hour, remaining: hour }, day: { limit: 200, used: 200 - day, remaining: day } } });
  for (const [some, how] of [
    [{ startWindowFull: { window: 'hour', limit: 60, freesAt: new Date(free).toISOString() } }, { full: 'hour', frees_at: free }],
    [{ startWindowFull: { window: 'day', limit: 200, freesAt: free } }, { full: 'day', frees_at: free }],
    [{ startWindowFull: { window: 'minute', limit: 12, freesAt: free / 1000 } }, { full: 'minute', frees_at: free }],
    [{ startWindowFull: { window: 'hour', freesAt: { in: 'a while' } } }, { full: 'hour', frees_at: null }],
    [{ startWindowFull: { window: 'week', freesAt: 'soon' } }, 'no-starts'], [{ startWindowFull: 'hour' }, 'no-starts'], [{ starts: { minute: null, hour: null, day: null } }, 'no-starts'], [{ starts: 'some' }, 'no-starts'],
    [starts(0, 9, 90), { full: 'minute', frees_at: null }], [starts(0, 0, 90), { full: 'hour', frees_at: null }], [starts(0, 0, 0), { full: 'day', frees_at: null }], [starts(1, 2, 3), 'no-starts'],
  ] as const) assert.deepEqual(await said(some), how, JSON.stringify(some));
});
test('real renting: how many starts of the day are left comes with the money, when the service says it', async () => {
  const said = async (some: object) => await rentingAt({
    place: 'https://renting.example.com/api/v1', clock: still(() => NOON), key: async () => KEY, starts_from: async () => null, ways: NO_WAY,
    asks: async (where) => ({ status: 200, json: async () => where.endsWith('/limits') ? { canStart: true, planIncluded: null, ...some } : { groups: [] } }),
  }).spent();
  assert.deepEqual(await said({ starts: { minute: null, hour: null, day: { limit: 200, used: 160, remaining: 40 } } }), { spent: 0, ends_at: null, starts_left: 40 });
  for (const some of [{}, { starts: null }, { starts: { day: null } }, { starts: { day: { remaining: 'few' } } }]) assert.deepEqual(await said(some), { spent: 0, ends_at: null }, JSON.stringify(some));
});
test('real renting: what a new one begins from has a name: the picture, or else the release', async () => {
  const from = async (name: Picture) => await rentingAt({ place: 'https://renting.example.com/api/v1', clock: still(() => NOON), key: async () => KEY, starts_from: async () => name, release: '1.4.0', ways: NO_WAY }).begins_from();
  assert.deepEqual([await from('prepared'), await from(null), await from('wrong'), await from('could not ask')], ['picture prepared', 'release 1.4.0', 'could not ask', 'could not ask']);
});
test("real renting: what is somebody else's in the same account is neither listed nor counted", async () => {
  const clock = { now: NOON };
  const { has, boxes, open } = overHttp(clock);
  for (const labels of [{}, { 'engine-room': 'the wall' }, { other: mark(1) }]) has(labels);
  const renting = open();
  await renting.rent(wanted(1, NOON + 10 * MINUTE));
  clock.now += 5 * MINUTE;
  assert.deepEqual((await there(renting)).map(({ called }) => called), [mark(1)]);
  assert.equal(await renting.end(mark(2)), 'not-there');
  assert.equal(boxes.filter(({ ended }) => ended !== null).length, 0);
});
test('real renting: after a new start of the queue it finds one by its name, also on a later page', async () => {
  const { next, boxes, open } = overHttp({ now: NOON });
  const renting = open();
  for (const seed of [1, 2, 3, 4, 5]) await renting.rent(wanted(seed, NOON + 10 * MINUTE));
  next.page = 2;
  assert.deepEqual((await there(open())).map(({ called }) => called), [1, 2, 3, 4, 5].map(mark));
  assert.equal(await open().end(mark(5)), 'done');
  assert.deepEqual(boxes.map(({ ended }) => ended !== null), [false, false, false, false, true]);
});
test('real renting: the same name asked for once more with another time is left to the list', async () => {
  const clock = { now: NOON };
  const { boxes, open } = overHttp(clock);
  await open().rent(wanted(1, NOON + 10 * MINUTE));
  clock.now += MINUTE;
  assert.equal(await open().rent(wanted(1, NOON + 20 * MINUTE)), 'could not ask');
  assert.equal(boxes.length, 1);
});
test('real renting: one without an end of its own is told as such, so that somebody ends it', async () => {
  const { has, open } = overHttp({ now: NOON });
  has({ 'engine-room': mark(9) });
  const [one] = await there(open());
  assert.ok(one && one.goes_at > NOON + 365 * 86_400_000);
});
test('real renting: another key counts from the next word on, and without one nobody is asked', async () => {
  let key: string | null = null;
  const { said, open } = overHttp({ now: NOON }, () => key);
  const renting = open();
  assert.deepEqual([await renting.list(), said], ['refuses-key', []]);
  key = 'EXAMPLE old key';
  assert.equal(await renting.list(), 'refuses-key');
  key = KEY;
  assert.deepEqual(await renting.list(), []);
});
test('real renting: whatever else the service answers has a word of the queue', async () => {
  const { next, open } = overHttp({ now: NOON });
  const renting = open();
  await renting.rent(wanted(1, NOON + 10 * MINUTE));
  for (const [status, code, list, more] of [
    [401, 'api_key_expired', 'refuses-key', 'refuses-key'], [401, 'unauthorized', 'refuses-key', 'refuses-key'], [403, 'api_key_revoked', 'refuses-key', 'refuses-key'], [403, 'forbidden', 'could not ask', 'could not ask'], [403, 'account_suspended', 'could not ask', 'could not ask'], [404, 'not_found', 'could not ask', 'not-there'],
    [429, 'rate_limited', 'could not ask', 'could not ask'], [500, 'internal', 'could not ask', 'could not ask'], [503, 'service_unavailable', 'could not ask', 'could not ask'],
  ] as const) {
    next.answer = { status, code };
    assert.deepEqual([await renting.list(), await renting.spent(), await renting.end(mark(1)), await renting.rent({ ...wanted(1, NOON + 20 * MINUTE), comes_as: null })], [list, list, more, more], code);
  }
});
test('real renting: whichever way the service says that the plan has no large one, it is no word about the key', async () => {
  for (const [code, size, how] of [['plan_required', 'large', 'no-large'], ['trial_machine_class_not_allowed', 'large', 'no-large'], ['plan_required', 'default', 'no-room'], ['forbidden', 'large', 'no-room'], ['api_key_revoked', 'large', 'refuses-key']] as const) {
    const asks = async (where: string) => where.endsWith('/limits') ? { status: 200, json: async () => ({ canStart: true, nextStartDollars: 0 }) } : { status: 403, json: async () => ({ error: { code } }) };
    const renting = rentingAt({ place: 'https://renting.example.com/api/v1', clock: still(() => NOON), key: async () => KEY, starts_from: async () => null, ways: NO_WAY, asks });
    assert.equal(await renting.rent(wanted(1, NOON + 10 * MINUTE, size)), how, `${code} ${size}`);
  }
});
test('real renting: when the question for the limits fails it is certain that nothing was rented', async () => {
  for (const limits of [async () => { throw new TypeError('fetch failed'); }, async () => ({ status: 500, json: async () => ({}) }), async () => ({ status: 200, json: async () => ({ canStart: 'yes' }) })]) {
    const said: string[] = [];
    const renting = rentingAt({ place: 'https://renting.example.com/api/v1', clock: still(() => NOON), key: async () => KEY, starts_from: async () => null, ways: NO_WAY, asks: async (where) => { said.push(where.split('/').at(-1) ?? ''); return limits(); } });
    assert.deepEqual([await renting.rent(wanted(1, NOON + 10 * MINUTE)), said], ['no-room', ['limits']]);
  }
});
test('real renting: after a fault of the service only the list knows whether there is a new one', async () => {
  const asks = async (where: string) => where.endsWith('/limits') ? { status: 200, json: async () => ({ canStart: true, nextStartDollars: 0 }) } : { status: 500, json: async () => ({ error: { code: 'internal' } }) };
  const renting = rentingAt({ place: 'https://renting.example.com/api/v1', clock: still(() => NOON), key: async () => KEY, starts_from: async () => null, ways: NO_WAY, asks });
  assert.equal(await renting.rent(wanted(1, NOON + 10 * MINUTE)), 'could not ask');
});
test('real renting: an answer that is not what it should be is none', async () => {
  const at = (body: unknown) => rentingAt({ place: 'https://renting.example.com/api/v1', clock: still(() => NOON), key: async () => KEY, starts_from: async () => null, ways: NO_WAY, asks: async () => ({ status: 200, json: async () => body }) });
  const its = { id: 'bx_22222222', labels: { 'engine-room': mark(1) } };
  for (const body of [null, [], {}, { sandboxes: [] }, { sandboxes: [], pageInfo: { hasMore: true, nextCursor: null } }, { sandboxes: [{ ...its, state: 'ready', archiveAfter: 'soon' }], pageInfo: { hasMore: false, nextCursor: null } }]) {
    assert.deepEqual([await at(body).list(), await at(body).spent(), await at(body).rent(wanted(1, NOON + MINUTE))], ['could not ask', 'could not ask', 'no-room'], JSON.stringify(body));
  }
  assert.deepEqual(await at({ sandboxes: [{ ...its, state: 'something new', archiveAfter: null }], pageInfo: { hasMore: false, nextCursor: null } }).list(), [{ called: mark(1), goes_at: Number.MAX_SAFE_INTEGER }], 'in a state that nobody knows it can cost money');
});
test('real renting: the month that the service bills begins a month before it ends, also after a short one', async () => {
  const asked: string[] = [];
  const spentWith = async (periodEnd: string | null) => {
    asked.length = 0;
    const renting = rentingAt({ place: 'https://renting.example.com/api/v1', clock: still(() => NOON), key: async () => KEY, starts_from: async () => null, ways: NO_WAY, asks: async (where) => { asked.push(where); return { status: 200, json: async () => ({ planIncluded: { periodEnd }, groups: [{ value: null, dollars: 5 }, { value: 'a', dollars: 0.1 }, { value: 'b', dollars: 0.2 }] }) }; } });
    assert.deepEqual(await renting.spent(), { spent: 300_000, ends_at: periodEnd === null ? null : Date.parse(periodEnd) });
    const since = new URL(asked[1] ?? '').searchParams.get('since');
    return since === null ? null : new Date(Number(since) * 1000).toISOString().slice(0, 16);
  };
  assert.equal(await spentWith('2027-05-20T09:30:00.000Z'), '2027-04-20T09:30');
  assert.equal(await spentWith('2027-03-31T09:30:00.000Z'), '2027-02-28T09:30');
  assert.equal(await spentWith('2027-01-05T00:00:00.000Z'), '2026-12-05T00:00');
  assert.equal(await spentWith(null), null);
});

/** A queue with its ways, on a clock of the test. `now` moves only by it. */
function withWays() {
  const world = inventedClock();
  const time = { get now() { return NOON + world.now(); } };
  const [opened, open] = [[] as { called: string; to: WayIn }[], new Map<string, () => void>()];
  const opens: Opens = (called, to) => {
    const ended = Promise.withResolvers<undefined>();
    opened.push({ called, to });
    const ends = () => { open.delete(called); ended.resolve(undefined); };
    open.set(called, ends);
    return { ended: ended.promise, ends };
  };
  const service = serviceOverHttp({ now: () => time.now, key: () => KEY });
  const start = () => rentingAt({ place: 'https://renting.example.com/api/v1', clock: { ...clockOf(world), now: () => time.now }, key: async () => KEY, starts_from: async () => null, asks: service.asks, ways: { key: async () => 'ssh-ed25519 AAAAQUEUE', opens } });
  return { ...service, world, time, opened, open, start, later: (ms: number) => passes(world, ms) };
}
test('real renting: the way to a new computer is opened from here, and only the key of the queue is let in', async () => {
  const { boxes, next, opened, start, later } = withWays();
  next.answer = null;
  assert.equal(await start().rent(wanted(1, NOON + 20 * MINUTE)), 'done');
  await later(10);
  assert.deepEqual(opened, [{ called: mark(1), to: { host: '203.0.113.10', port: 22, user: 'user', host_key: 'ssh-ed25519 AAAAEXAMPLE' } }]);
  assert.deepEqual(boxes[0]?.lets, ['ssh-ed25519 AAAAQUEUE']);
});
test('real renting: a way that breaks is opened again, until the time of the computer is over', async () => {
  const { said, opened, open, start, later } = withWays();
  const renting = start();
  await renting.rent(wanted(1, NOON + 20 * MINUTE));
  await later(10);
  open.get(mark(1))?.();
  await later(1_000);
  assert.equal(opened.length, 1, 'not at once, or a broken network would be asked without end');
  await later(5_000);
  assert.equal(opened.length, 2);
  await renting.rent({ ...wanted(1, NOON + 40 * MINUTE), comes_as: null });
  await later(25 * MINUTE);
  open.get(mark(1))?.();
  await later(6_000);
  assert.equal(opened.length, 3, 'it had got more time');
  await later(20 * MINUTE);
  const before = said.length;
  open.get(mark(1))?.();
  await later(MINUTE);
  assert.deepEqual([opened.length, said.length], [3, before], 'nobody asks for one whose time is over');
});
test('real renting: a new start of the queue opens the way again, and one way to each is enough', async () => {
  const { opened, start, later } = withWays();
  await start().rent(wanted(1, NOON + 20 * MINUTE));
  await later(10);
  const after = start();
  for (let nth = 0; nth < 3; nth += 1) { assert.equal((await there(after)).length, 1); await later(10); }
  assert.equal(opened.length, 2);
});
test('real renting: whoever is ended has no way any more', async () => {
  const { opened, open, start, later } = withWays();
  const renting = start();
  for (const seed of [1, 2]) await renting.rent(wanted(seed, NOON + 20 * MINUTE));
  await later(10);
  assert.equal(await renting.end(mark(1)), 'done');
  assert.deepEqual([...open.keys()], [mark(2)]);
  await later(MINUTE);
  assert.equal(opened.length, 2);
});
test('real renting: a computer that lets nobody in yet is asked again, and one that is gone is not', async () => {
  const { next, said, opened, start, later } = withWays();
  const renting = start();
  next.way_in = { ...next.way_in, hostKey: '' };
  await renting.rent(wanted(1, NOON + 20 * MINUTE));
  await later(12_000);
  assert.equal(opened.length, 0);
  next.way_in = { machineIp: null, sshEndpoint: '203.0.113.10:22001', sshUser: 'user', hostKey: 'ssh-ed25519 AAAAEXAMPLE' };
  await later(5_000);
  assert.deepEqual(opened.map(({ to }) => [to.host, to.port]), [['203.0.113.10', 22001]]);
  next.answer = { status: 404, code: 'not_found' };
  await renting.rent(wanted(2, NOON + 20 * MINUTE));
  const before = said.length;
  await later(MINUTE);
  assert.equal(said.length, before);
});
test('real renting: what the service says of a way is only an address, and never an option of the program that opens it', async () => {
  for (const odd of [{ machineIp: '-oProxyCommand=x' }, { machineIp: 'a b' }, { machineIp: null }, { sshUser: '-l' }, { sshEndpoint: '-x:22' }, { sshEndpoint: '203.0.113.10' }, { hostKey: 'ssh-ed25519 AAAA\n* ssh-ed25519 BBBB' }]) {
    const { next, opened, start, later } = withWays();
    next.way_in = { ...next.way_in, ...odd };
    await start().rent(wanted(1, NOON + 20 * MINUTE));
    await later(20_000);
    assert.deepEqual(opened, [], JSON.stringify(odd));
  }
});
test('real renting: only the computer with the key that the service told may answer, and it learns no address of the queue', () => {
  const to = { host: '203.0.113.10', port: 22001, user: 'user', host_key: 'ssh-ed25519 AAAAEXAMPLE' };
  const words = wordsFor(to, { called: mark(1), door: { host: '2001:db8::1', port: 4600 }, key: '/a/key', known: '/a/known' });
  for (const one of ['StrictHostKeyChecking=yes', 'UserKnownHostsFile=/a/known', 'GlobalKnownHostsFile=/dev/null', `HostKeyAlias=${mark(1)}`, 'BatchMode=yes', 'ForwardAgent=no', 'ExitOnForwardFailure=yes']) assert.equal(words[words.indexOf(one) - 1], '-o', one);
  assert.equal(words[words.indexOf('-R') + 1], '127.0.0.1:4520:[2001:db8::1]:4600');
  assert.deepEqual(words.slice(-2), ['--', '203.0.113.10']);
});

test('real renting: a list that was asked before one was ended opens no way to it again', async () => {
  const { boxes, asks, said, opened, time, world, later } = withWays();
  let [holds, goes]: [Promise<void> | null, () => void] = [null, () => {}];
  const renting = rentingAt({
    place: 'https://renting.example.com/api/v1', clock: { ...clockOf(world), now: () => time.now }, key: async () => KEY, starts_from: async () => null,
    asks: async (where, how) => { const answer = await asks(where, how); if (holds && where.includes('/sandboxes?')) await holds; return answer; },
    ways: { key: async () => 'ssh-ed25519 AAAAQUEUE', opens: (called, to) => { opened.push({ called, to }); const ended = Promise.withResolvers<undefined>(); return { ended: ended.promise, ends: () => ended.resolve(undefined) }; } },
  });
  await renting.rent(wanted(1, NOON + 60 * MINUTE));
  await later(10);
  holds = new Promise((resolve) => { goes = resolve; });
  const list = renting.list();
  await later(10);
  assert.equal(await renting.end(mark(1)), 'done');
  goes();
  assert.equal((await list as readonly unknown[]).length, 1);
  const before = said.length;
  await later(5 * MINUTE);
  assert.deepEqual([opened.length, said.length - before, boxes.length], [1, 0, 1]);
});
test('real renting: whatever a way throws, it is one that broke, and it is opened again', async () => {
  for (const throws of ['key', 'opens', 'ended'] as const) {
    const { asks, time, world, later } = withWays();
    let [isWhole, opened] = [false, 0];
    const breaks = (at: typeof throws) => { if (!isWhole && at === throws) throw Object.assign(new Error('no space left on device'), { code: 'ENOSPC' }); };
    const renting = rentingAt({
      place: 'https://renting.example.com/api/v1', clock: { ...clockOf(world), now: () => time.now }, key: async () => KEY, starts_from: async () => null, asks,
      ways: { async key() { breaks('key'); return 'ssh-ed25519 AAAAQUEUE'; }, opens() { breaks('opens'); opened += 1; return { ended: (async () => { breaks('ended'); return await new Promise<undefined>(() => {}); })(), ends() {} }; } },
    });
    assert.equal(await renting.rent(wanted(1, NOON + 60 * MINUTE)), 'done');
    await later(20_000);
    isWhole = true;
    const before = opened;
    await later(6_000);
    assert.equal(opened, before + 1, throws);
  }
});

test('real ways: where nothing can be written there is no key, and a way has broken at once', async () => {
  const ways = waysBySsh({ at: '/dev/null/ways', door: { host: '127.0.0.1', port: 9 } });
  assert.equal(await ways.key(), 'could not ask');
  await ways.opens(mark(1), { host: '203.0.113.10', port: 22, user: 'user', host_key: 'ssh-ed25519 AAAAEXAMPLE' }).ended;
});

test('real renting: a list of which a page is missing is none', async () => {
  const { next, asks, open } = overHttp({ now: NOON });
  for (const seed of [1, 2, 3]) await open().rent(wanted(seed, NOON + 10 * MINUTE));
  next.page = 2;
  const renting = rentingAt({
    place: 'https://renting.example.com/api/v1', clock: still(() => NOON), key: async () => KEY, starts_from: async () => null, ways: NO_WAY,
    asks: async (where, how) => { if (where.includes('cursor=')) throw new TypeError('terminated'); return asks(where, how); },
  });
  assert.equal(await renting.list(), 'could not ask');
});
test('real renting: one that is just starting is there, and one that has ended is not', async () => {
  const stateOf = async (state: string) => {
    const body = { sandboxes: [{ id: 'bx_22222222', labels: { 'engine-room': mark(1) }, state, archiveAfter: null }], pageInfo: { hasMore: false, nextCursor: null } };
    return (await there(rentingAt({ place: 'https://renting.example.com/api/v1', clock: still(() => NOON), key: async () => KEY, starts_from: async () => null, ways: NO_WAY, asks: async () => ({ status: 200, json: async () => body }) }))).length;
  };
  assert.deepEqual([await stateOf('starting'), await stateOf('ready'), await stateOf('archiving'), await stateOf('archived')], [1, 1, 0, 0]);
});
test('real renting: the key goes to the one place that it is for, and follows nobody elsewhere', async () => {
  const hows: unknown[] = [];
  const renting = rentingAt({ place: 'https://renting.example.com/api/v1', clock: still(() => NOON), key: async () => KEY, starts_from: async () => null, ways: NO_WAY, asks: async (where, { redirect }) => { hows.push([new URL(where).host, redirect]); return { status: 500, json: async () => ({}) }; } });
  await renting.list(); await renting.spent(); await renting.end(mark(1)); await renting.rent(wanted(1, NOON + MINUTE));
  assert.deepEqual([...new Set(hows.map((one) => JSON.stringify(one)))], [JSON.stringify(['renting.example.com', 'error'])]);
});
