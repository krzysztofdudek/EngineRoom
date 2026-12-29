// What is unusual about renting, for whoever may read of the money.
import assert from 'node:assert/strict';
import test from 'node:test';
import { NOTHING_RENTED, rentedNow, TUNING, type State } from '../../../src/rent/offers.ts';
import type { Mark, Name } from '../../../src/shared/domain/texts.ts';
import { unusualIn } from '../../../src/telling/domain/rented.ts';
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

test('renting that has stopped needs a person, and renting that is off needs nobody', () => {
  const stopped = { why: 'refuses-key', since: NOW } as const;
  assert.deepEqual(unusual(300, 3000, { stopped }), ['renting-stopped']);
  assert.deepEqual(unusual(110, 3000, { stopped, on: false }), []);
});
