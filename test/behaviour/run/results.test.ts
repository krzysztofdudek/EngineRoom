import assert from 'node:assert/strict';
import test from 'node:test';
import { fitResults, type Result } from '../../../src/run/domain/tidied.ts';

const [HOUR, GB] = [3_600_000, 1024 ** 3];
const NOW = 100 * HOUR;
const result = (name: string, hours: number, gb: number | null): Result => ({ name, came: NOW - hours * HOUR, bytes: gb === null ? null : gb * GB });
async function goneOf(all: readonly Result[], stuck: readonly string[] = []): Promise<readonly string[]> {
  const gone: string[] = [];
  await fitResults(all, NOW, async ({ name }) => !stuck.includes(name) && gone.push(name) > 0);
  return gone;
}

test('the oldest results go until the rest keep to 3 GB, and no more', async () => {
  assert.deepEqual(await goneOf([result('new', 2, 1), result('old', 9, 1), result('mid', 5, 1)]), []);
  assert.deepEqual(await goneOf([result('new', 2, 2), result('old', 9, 1), result('mid', 5, 1)]), ['old']);
});
test('a result that came less than an hour ago stays, and the newest stays whatever it takes', async () => {
  assert.deepEqual(await goneOf([result('a', 0.9, 4), result('b', 0.5, 4), result('c', 1, 4)]), ['c']);
  assert.deepEqual(await goneOf([result('only', 50, 4)]), []);
  assert.deepEqual(await goneOf([result('a', 50, 4), result('b', 20, 4)]), ['a']);
});
test('one that cannot go, or was not measured, stays, and the next goes in its place', async () => {
  assert.deepEqual(await goneOf([result('a', 9, 2), result('b', 8, 2), result('c', 7, null), result('d', 6, 2)], ['a']), ['b']);
});
