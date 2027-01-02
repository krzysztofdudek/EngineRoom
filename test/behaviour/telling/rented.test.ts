// What is unusual about renting, for whoever may read of the money.
import assert from 'node:assert/strict';
import test from 'node:test';
import { NOTHING_RENTED, rentedNow, TUNING, type State } from '../../../src/rent/offers.ts';
import type { Mark, Name } from '../../../src/shared/domain/texts.ts';
import { moneyOf, notRentedOf, unusualIn } from '../../../src/telling/domain/rented.ts';
import { AFTERNOON, desk } from '../../driver/renting.ts';

const [MINUTE, NOW] = [60_000, AFTERNOON];
const { offer } = (await desk()).service.renting;
const PRICE = offer.sizes.default.per_minute;
/** One computer worked through the last hour, which are 60 minutes of money. */
const unusual = (day: number, month: number, its: Partial<State> = {}) => {
  const state: State = {
    ...NOTHING_RENTED, on: true, limits: { day: day * PRICE, month: month * PRICE }, listed_at: NOW, billed: { spent: 0, ends_at: null, at: NOW },
    went: [{ called: 'before' as Mark, from: NOW - 60 * MINUTE, to: NOW, per_minute: PRICE }], ...its,
  };
  const now = rentedNow(state, { listens: false, waits: [], rented: new Map(), too_large: [], taken: () => 'Rented 1' as Name }, { now: NOW, offer, tuning: TUNING }, 20);
  return unusualIn({ now, jobs: [], areas: [] }, NOW).map(({ what }) => what);
};

test('money that lasts is nothing unusual, and money that ends within an hour is', () => {
  assert.deepEqual(unusual(300, 3000), []);
  assert.deepEqual(unusual(110, 3000), ['money-ends']);
});

test('a tenth of the money of the month is little, however slowly it goes', () => {
  assert.deepEqual([unusual(9000, 601, { went: [], billed: { spent: 540 * PRICE, ends_at: null, at: NOW } }), unusual(9000, 599, { went: [], billed: { spent: 540 * PRICE, ends_at: null, at: NOW } })], [[], ['money-ends']]);
});

test('money that is used up does not end soon any more', () => {
  const spent = (minutes: number) => ({ went: [], billed: { spent: minutes * PRICE, ends_at: null, at: NOW } });
  assert.deepEqual(unusual(61, 3000), [], 'another job does not fit into the day');
  assert.deepEqual(unusual(60, 3000), [], 'nothing is left of the day');
  assert.deepEqual([unusual(9000, 600, spent(595)), unusual(9000, 600, spent(600))], [[], []], 'nor of the month');
});

test('renting that has stopped needs a person, and renting that is off needs nobody', () => {
  const stopped = { why: 'refuses-key', since: NOW } as const;
  assert.deepEqual(unusual(300, 3000, { stopped }), ['renting-stopped']);
  assert.deepEqual(unusual(110, 3000, { stopped, on: false }), []);
});

test('a reason that has a code of the status stands there, any other one beside it, and none while renting is off', () => {
  const said = (its: Partial<State>, ...nots: readonly (string | null)[]) => {
    const now = rentedNow({ ...NOTHING_RENTED, on: true, limits: { day: 1, month: 1 }, ...its }, { listens: false, waits: [], rented: new Map(), too_large: [], taken: () => 'Rented 1' as Name }, { now: NOW, offer, tuning: TUNING }, 20);
    const all = notRentedOf({ now, areas: [], jobs: nots.map((not, at) => ({ mark: `m${at}`, not })) as unknown as Parameters<typeof notRentedOf>[0]['jobs'] });
    return nots.map((_, at) => { const one = all.get(`m${at}`); return one ? [one.not, one.never] : null; });
  };
  assert.deepEqual(said({}, 'project-says-no', 'card-says-no', 'code-on-its-way', null), [['project-says-no', null], [null, 'card-says-no'], [null, null], [null, null]]);
  assert.deepEqual([said({ on: false }, 'project-says-no'), said({ wanted: 0 }, 'project-says-no')], [[null], [null]]);
});

test('the status has a code for each reason why nothing more is rented, and none for renting that is off or has stopped', async () => {
  const queue = await desk();
  const why = (its: Partial<State>, ...waits: readonly number[]) => {
    const job = (minutes: number) => ({ mark: 'j1', number: '1', project: 'brook/tidebook', area: null, size: 'default', waits_seconds: 60, expected_seconds: 120, minutes, cores: 2, small: false, others_can: false, programs: [], not: null });
    const state: State = { ...NOTHING_RENTED, on: true, limits: { day: 60 * PRICE, month: 600 * PRICE }, listed_at: NOW, billed: { spent: 0, ends_at: null, at: NOW }, ...its };
    const now = rentedNow(state, { listens: false, waits: waits.map(job) as never, rented: new Map(), too_large: [], taken: () => 'Rented 1' as Name }, { now: NOW, offer, tuning: TUNING }, 20);
    return moneyOf(queue.line, { now, areas: [], jobs: [] })?.whyNotMore;
  };
  const pause = (starts: boolean) => ({ pause: { until: NOW + MINUTE, starts } });
  assert.deepEqual([why({}), why({}, 20), why({}, 300), why({ billed: null }), why(pause(false)), why(pause(true))], [null, null, 'over-the-limit', 'unknown-money', 'service-pauses', 'starts-of-the-day']);
  assert.deepEqual([why({ on: false }), why({ stopped: { why: 'refuses-key', since: NOW } })], [null, null]);
});

test('that a job waits for a rented computer is known only of one that such a computer would take', async () => {
  const queue = await desk();
  const now = rentedNow({ ...NOTHING_RENTED, limits: { day: 1, month: 1 } }, { listens: false, waits: [], rented: new Map(), too_large: [], taken: () => 'Rented 1' as Name }, { now: NOW, offer, tuning: TUNING }, 20);
  const awaited = (...nots: readonly (string | null)[]) => moneyOf(queue.line, { now, areas: [], jobs: nots.map((not) => ({ not })) as unknown as Parameters<typeof notRentedOf>[0]['jobs'] })?.more.isAwaited;
  assert.deepEqual([awaited(), awaited('project-says-no', 'lacks-there'), awaited('project-says-no', null)], [false, false, true]);
});

test('one that stays empty by the tuning says so beside its name, also after a new start of the queue, and one with a job does not', async () => {
  const queue = await desk({ tuning: { emptyMinutes: 0 } });
  await queue.isFull();
  await queue.hands('a');
  await queue.lives(200);
  await queue.starts('a');
  const each = () => { const now = queue.rent.now(20); assert.ok(now); return moneyOf(queue.line, { now, jobs: [], areas: [] })?.more.each; };
  assert.deepEqual(each(), [{ name: 'Rented 1', state: 'runs', leaves: false }]);
  await queue.ends('a');
  await queue.lives(3600);
  await queue.restarts();
  await queue.lives(300);
  const since = queue.state.computers[0]?.idle_since;
  assert.ok(since && queue.now() - since > 60 * MINUTE);
  assert.deepEqual(each(), [{ name: 'Rented 1', state: 'free', leaves: false, empty: { project: 'brook/tidebook', since, until: null, minutes: 0, money_ends: false } }]);
});
