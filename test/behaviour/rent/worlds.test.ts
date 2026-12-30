// Whole days of a queue that rents, with money. In each of them nothing costs more than was set aside, no computer is left over, and no
// job waits for ever.
import assert from 'node:assert/strict';
import test from 'node:test';
import { rentDay, type RentMishaps } from '../../../sim/worlds/rent-days.ts';
import { asked } from '../../../sim/things/queued.ts';

const SMALL = { jobs: 32, hours: 1 };
const DAYS: Readonly<Record<string, RentMishaps>> = {
  'a slow service': { slow: 40 }, 'a service that refuses': { refuses: 4 }, 'an account without large ones': { noLarge: true }, 'lost answers': { loses: 3 }, 'a service that forgets computers': { forgets: 100 }, 'computers that fall silent': { dies: 100 },
  'computers that never come up': { neverUp: 3 }, 'old lists and old sums': { old: 3 }, 'a queue that vanishes': { queueVanishes: 200 }, 'a queue that loses its state': { queueVanishes: 200, losesState: 2 },
  'all of it at once': { slow: 40, refuses: 8, loses: 8, forgets: 300, dies: 300, neverUp: 6, old: 4, queueVanishes: 400 },
};

test('a calm day: what the own computer cannot take goes to rented ones, and all is paid', async () => {
  const day = await rentDay({ seed: 1, ...SMALL });
  assert.deepEqual(day.wrong, []);
  assert.ok(day.onRented >= 6 && day.starts >= 5 && day.starts <= 20 && day.spent < 6_000_000, JSON.stringify({ ...day, journal: 0, ends: 0, waits: 0 }));
  assert.ok(Object.values(day.ends).every((end) => end.startsWith('ran ')));
});
for (const [nth, [what, mishaps]] of Object.entries(DAYS).entries()) test(`a day with ${what}`, async () => {
  const day = await rentDay({ seed: nth + 2, ...SMALL, mishaps });
  assert.deepEqual(day.wrong, []);
  assert.ok(day.starts > 0);
});
/** `many` jobs of one project, typed in one minute, that only Linux can run. */
const typedAt = (at: number, project: string, many: number, seconds: number) => Array.from({ length: many }, (_, nth) => ({
  at, seconds, asks: asked(`${project.at(-1) ?? ''}${nth}`, { project, command: `make ${project}`, typed_on: 'Anvil', may_go: ['Anvil'], system: 'linux', limits: { minutes: 20, quiet_minutes: null }, measured: { cores: 4, memory_mb: 100, seconds } }),
}));
const ALONE = { own: { Anvil: { cores: 1, system: 'macos' as const } }, limits: { day: 60_000_000, month: 400_000_000 } };
test('a day on which one project has many jobs: two others come to their turn as well, and no computer goes to and fro', async () => {
  const day = await rentDay({ seed: 1, jobs: 0, hours: 1, ...ALONE, typed: [...typedAt(1, 'brook/a', 14, 400), ...typedAt(14, 'brook/b', 3, 400), ...typedAt(15, 'brook/c', 3, 400)] });
  assert.deepEqual(day.wrong, []);
  const first = (letter: string) => Math.min(...Object.entries(day.waits).flatMap(([mark, seconds]) => mark.startsWith(letter) ? [seconds] : []));
  // Three minutes, the rest of a job, and the way up.
  assert.ok(Math.max(first('b'), first('c')) <= 900, JSON.stringify([first('b'), first('c')]));
  assert.deepEqual([day.givenUp, day.starts <= 6], [2, true], JSON.stringify(day.starts));
});
test('a day of short jobs: one alone gets a computer after a while, and many share a few', async () => {
  const day = await rentDay({ seed: 1, jobs: 0, hours: 1, ...ALONE, typed: [...typedAt(1, 'brook/a', 12, 20), ...typedAt(30, 'brook/b', 1, 20)] });
  assert.deepEqual(day.wrong, []);
  assert.ok(Object.values(day.waits).every((seconds) => seconds <= 360), JSON.stringify(day.waits));
  assert.deepEqual([day.onRented, day.idle, day.starts <= 3], [13, 0, true], JSON.stringify(day.starts));
});
test('a day with little money, and one on which a person turns it off', async () => {
  const poor = await rentDay({ seed: 1, ...SMALL, limits: { day: 1_300_000, month: 40_000_000 } });
  assert.deepEqual(poor.wrong, []);
  assert.ok(poor.spent <= 1_300_000 && poor.starts > 0);
  const off = await rentDay({ seed: 1, ...SMALL, orders: [{ at: 0.5, order: { do: 'off', now: true } }] });
  assert.deepEqual(off.wrong, []);
  assert.ok(off.spent < poor.spent + 1_300_000 && off.starts > 0);
});
test('a day with jobs that need a program, Docker or much memory: no more than two computers come for each in vain', async () => {
  const day = await rentDay({ seed: 15, ...SMALL, needy: 4 });
  assert.deepEqual(day.wrong, []);
  assert.ok(day.idle >= 1 && day.idle <= 4 && day.onRented > 0, JSON.stringify([day.idle, day.starts, day.onRented]));
});
test('a day on which older copies of the state are put back costs no more than its limit', async () => {
  for (const seed of [1, 3]) {
    const day = await rentDay({ seed, ...SMALL, limits: { day: 900_000, month: 40_000_000 }, mishaps: { queueVanishes: 60, olderCopy: 1 } });
    assert.deepEqual(day.wrong, []);
    assert.ok(day.starts > 0 && day.journal.some((line) => line.includes('older copy')));
  }
});
test('the same seed is the same day', async () => {
  const mishaps = DAYS['all of it at once'] ?? {};
  const [one, other] = [await rentDay({ seed: 5, jobs: 20, hours: 0.7, mishaps }), await rentDay({ seed: 5, jobs: 20, hours: 0.7, mishaps })];
  assert.deepEqual(one.journal, other.journal);
});
