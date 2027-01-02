// What a person reads about renting: why nothing more comes, when it goes on, and when the money ends.
import assert from 'node:assert/strict';
import test from 'node:test';
import { NOTHING_RENTED, rentedNow, TUNING, type Computer, type State } from '../../../src/rent/offers.ts';
import { rentsFor } from '../../../src/rent/domain/step.ts';
import { expectedWith, type Other } from '../../../src/rent/domain/what-if.ts';
import type { Mark, Name } from '../../../src/shared/domain/texts.ts';
import { AFTERNOON, desk } from '../../driver/renting.ts';

const [CENT, MINUTE, HOUR] = [10_000, 60_000, 3_600_000];
const MIDNIGHT = AFTERNOON + 10 * HOUR;
const { offer } = (await desk()).service.renting;
const PRICE = offer.sizes.default.per_minute;
const one = (nth: number, its: Partial<Computer> = {}): Computer => ({
  called: `${nth}` as Mark, name: `Rented ${nth}` as Name, project: 'brook/tides' as Name, size: 'default', per_minute: PRICE, asked_at: AFTERNOON, paid_until: AFTERNOON + 21 * MINUTE, goes_at: AFTERNOON + 21 * MINUTE,
  phase: 'up', idle_since: null, again_at: 0, ran: true, unseen: null, passed_since: null, ends_since: null, from: null, ...its,
});
const NOW = AFTERNOON;
const state = (its: Partial<State>): State => ({ ...NOTHING_RENTED, on: true, limits: { day: 1000 * CENT, month: 100_000 * CENT }, listed_at: NOW, billed: { spent: 0, ends_at: null, at: NOW }, ...its });
const went = (minutes: number) => ({ called: 'before' as Mark, from: NOW - minutes * MINUTE, to: NOW, per_minute: PRICE });
/** Nothing waits, so it tells of a job of twenty minutes. With what is set aside for its start that is 25 minutes. */
const told = (its: Partial<State>, most = TUNING.most) =>
  rentedNow(state(its), { listens: false, waits: [], rented: new Map(), too_large: [], taken: () => 'Rented 9' as Name }, { now: NOW, offer, tuning: { ...TUNING, most } }, 20);

test('nothing stands in the way of one more, and what it may cost is told', () => {
  const { why_not, next_cost, must_go, goes_on_at, money_ends } = told({});
  assert.deepEqual([why_not, next_cost, must_go, goes_on_at, money_ends], [null, 25 * PRICE, null, null, null]);
});

test('so many have to go first as are needed for the money or the place of one more', () => {
  const three = [1, 2, 3].map((nth) => one(nth, { paid_until: NOW + nth * 10 * MINUTE }));
  // 60 minutes are set aside. Without the first two of them 25 more fit into 55.
  assert.deepEqual([told({ computers: three, limits: { day: 55 * PRICE, month: 100_000 * CENT } }, 9)].map(({ why_not, must_go }) => [why_not, must_go]), [['money-set-aside', 2]]);
  assert.deepEqual([told({ computers: three })].map(({ why_not, must_go }) => [why_not, must_go]), [['most-at-once', 1]]);
});

test('the money of the day is there again at midnight, unless renting ends before', () => {
  const used = { limits: { day: 60 * PRICE, month: 100_000 * CENT }, went: [went(60)] };
  assert.deepEqual([told(used)].map(({ why_not, goes_on_at, money_ends }) => [why_not, goes_on_at, money_ends]), [['money-of-the-day', MIDNIGHT, null]]);
  assert.equal(told({ ...used, until: MIDNIGHT - HOUR }).goes_on_at, null);
  assert.equal(told({ ...used, until: MIDNIGHT + HOUR }).goes_on_at, MIDNIGHT);
});

test('when the money ends is told only when it ends before the day or the month does', () => {
  // One computer through the last hour. With 60 minutes spent, 120 more last two hours, and 660 more last until after midnight.
  assert.deepEqual(told({ went: [went(60)], limits: { day: 180 * PRICE, month: 100_000 * CENT } }).money_ends, { at: NOW + 2 * HOUR, of: 'day' });
  assert.equal(told({ went: [went(60)], limits: { day: 720 * PRICE, month: 100_000 * CENT } }).money_ends, null);
  assert.deepEqual(told({ went: [went(60)], limits: { day: 720 * PRICE, month: 180 * PRICE } }).money_ends, { at: NOW + 2 * HOUR, of: 'month' });
});

test('while computers are there it is told when the money ends with them, also when none more can be paid', () => {
  const ends = (limit: number, its: Partial<State> = {}) => told({ went: [went(60)], computers: [one(1)], limits: { day: limit * PRICE, month: 100_000 * CENT }, ...its }).ends_with_these;
  assert.equal(told({ went: [went(60)], computers: [one(1)], limits: { day: 83 * PRICE, month: 100_000 * CENT } }).why_not, 'money-of-the-day');
  assert.equal(ends(83), NOW + 23 * MINUTE);
  assert.equal(ends(60), NOW + 21 * MINUTE, 'until what is set aside is over');
  assert.equal(ends(83, { computers: [] }), null, 'nothing is spent');
  assert.equal(ends(2_000), null, 'midnight comes first');
});

test('what would follow of another limit names no less than what is spent and set aside, and the first hour at which the money ends', () => {
  const HOUR_OF_ONE = 60 * PRICE;
  const then = (other: Other, its: Partial<State> = {}) => expectedWith(state({ computers: [one(1, { paid_until: NOW + 20 * MINUTE })], went: [went(60)], ...its }), [{ ...other, to: Infinity }], () => ({ listens: false, waits: [], rented: new Map(), too_large: [], taken: () => 'Rented 9' as Name }), { now: NOW, offer, tuning: TUNING });
  const few: Other = { limits: { day: 1000 * CENT, month: 10 * PRICE } };
  assert.equal(then(few).costs_at_most, 80 * PRICE, 'an hour is spent, and twenty minutes are set aside');
  assert.equal(then({ limits: { day: 0, month: 1000 * CENT } }).costs_at_most, 80 * PRICE);
  // Ten hours are left of today. Tomorrow twelve of 24 can be paid, long before the month is used up.
  const day = { day: 12 * HOUR_OF_ONE, month: 30 * HOUR_OF_ONE };
  assert.equal(then({ limits: day }).ends_at, MIDNIGHT + 12 * HOUR);
  assert.equal(then({ limits: { ...day, day: 24 * HOUR_OF_ONE } }).ends_at, NOW + 29 * HOUR, 'the month, when each day has enough');
  assert.equal(then({ limits: { ...day, day: 9 * HOUR_OF_ONE } }).ends_at, NOW + 8 * HOUR);
  const first = (other: Other, hours: number) => expectedWith(state({ computers: [one(1, { paid_until: NOW + 20 * MINUTE })], went: [went(60)] }), [{ ...other, to: NOW + hours * HOUR }, { limits: day, to: Infinity }], () => ({ listens: false, waits: [], rented: new Map(), too_large: [], taken: () => 'Rented 9' as Name }), { now: NOW, offer, tuning: TUNING }).ends_at;
  const low = { ...day, month: 4 * HOUR_OF_ONE };
  assert.deepEqual([first({ limits: low }, 2), first({ limits: low }, 4), first({ on: false, limits: day }, 30)], [MIDNIGHT + 12 * HOUR, NOW + 3 * HOUR, MIDNIGHT + 36 * HOUR], 'what holds only for a while counts only as long as it does');
  const now = told({ computers: [one(1)], went: [went(60)], limits: day });
  assert.deepEqual([now.money_ends, now.ends_with_these], [null, null], 'and no end of the month is told that a day comes before');
});

test('where none is wanted, a job that waits is not told that one more comes when another has ended', () => {
  const halts = (most: number, computers: State['computers']) => rentsFor(state({ computers }), { now: NOW, offer, tuning: { ...TUNING, most } })?.halts;
  assert.deepEqual([halts(0, []), halts(1, [one(1)]), halts(2, [one(1)])], ['none-wanted', 'most-at-once', null]);
});
