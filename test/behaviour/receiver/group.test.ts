import assert from 'node:assert/strict';
import test from 'node:test';
import { coresIn, heldIn, workedIn } from '../../../src/shared/domain/group.ts';

test('a group holds what its programs hold, and no file that the system only keeps at hand', () => {
  const table: readonly (readonly [current: string, stat: string, holds: number])[] = [
    ['1000\n', 'anon 300\nfile 600\nshmem 100\ninactive_file 400\n', 500],
    ['1000\n', 'anon 900\nfile 0\nshmem 0\n', 1000],
    ['100\n', 'anon 10\nfile 600\nshmem 0\n', 0],
    ['1000\n', '', 1000],
  ];
  for (const [current, stat, holds] of table) assert.equal(heldIn(current, stat), holds, stat);
  assert.deepEqual(['150000 100000\n', '20000 50000', 'max 100000\n', ''].map(coresIn), [1.5, 0.4, null, null]);
  assert.equal(workedIn('usage_usec 31464819\nuser_usec 28458609\n'), 31_464.819);
  assert.ok(Number.isNaN(workedIn('')) && Number.isNaN(workedIn('user_usec 5\n')));
});
