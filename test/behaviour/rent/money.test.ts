// What rented computers cost, and in which day and month.
import assert from 'node:assert/strict';
import test from 'node:test';
import { dayOf, monthOf } from '../../../src/rent/offers.ts';
import { costOfAll } from '../../../src/rent/domain/money.ts';

const at = (month: number, day: number, hour = 0, minute = 0) => new Date(2027, month - 1, day, hour, minute).getTime();

test('a computer costs its minutes, and what lies in another day counts there', () => {
  const night = { from: at(4, 14, 23, 50), to: at(4, 15, 0, 20), per_minute: 30_000 };
  assert.equal(costOfAll([night]), 900_000);
  assert.deepEqual([at(4, 14, 9), at(4, 15, 9)].map((day) => costOfAll([night], dayOf(day))), [300_000, 600_000]);
  assert.equal(costOfAll([{ from: 0, to: 1, per_minute: 30_000 }]), 1, 'a part of the smallest sum is a whole one');
  assert.equal(costOfAll([{ from: 5, to: 1, per_minute: 30_000 }]), 0, 'a clock that jumped back makes nothing cheaper');
});

test('a month is that of the calendar until the service says when it bills', () => {
  const cases: readonly (readonly [number, number | null, readonly [number, number]])[] = [
    [at(4, 14, 9), null, [at(4, 1), at(5, 1)]],
    [at(4, 14, 9), at(4, 27, 8), [at(3, 27, 8), at(4, 27, 8)]],
    [at(4, 27, 8), at(4, 27, 8), [at(4, 27, 8), at(5, 27, 8)]],
    [at(6, 1), at(4, 27, 8), [at(5, 27, 8), at(6, 27, 8)]],
    [at(3, 1), at(4, 27, 8), [at(2, 27, 8), at(3, 27, 8)]],
    [at(2, 10), at(1, 31), [at(1, 31), at(2, 28)]],
  ];
  for (const [now, ends, [from, to]] of cases) assert.deepEqual(monthOf(now, ends), { from, to }, new Date(now).toISOString());
});
