import assert from 'node:assert/strict';
import test from 'node:test';
import { isOfRoom } from '../../../src/run/domain/room.ts';

test('what Git complains of tells a full disk from code that is not here', () => {
  const table: readonly (readonly [complaint: string, expected: boolean])[] = [
    ['fatal: write error: No space left on device', true],
    ['error: unable to write file src/tides.ts', true],
    ["error: couldn't write .git/index.lock", true],
    ['fatal: could not write config file', true],
    ['error: unable to create directory for src/tides/tables.ts', true],
    ['error: unable to create directory for src/tides/tables.ts: Permission denied', false],
    ['fatal: bad object 5c1e0f', false],
    ['', false],
  ];
  for (const [complaint, expected] of table) assert.equal(isOfRoom(complaint), expected, complaint);
});
