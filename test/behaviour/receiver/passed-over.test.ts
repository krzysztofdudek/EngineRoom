import assert from 'node:assert/strict';
import test from 'node:test';
import { passing } from '../../../sim/things/passing.ts';
import { two, typed } from '../../driver/two.ts';

test('a job begins at once although its computer takes long to look at itself', async () => {
  const { clock, anvil } = await two({ anvil: { measures: 1_000 } });
  const before = clock.now();
  const job = anvil.types(typed('a1'));
  await passing(clock, job.over);
  assert.ok(clock.now() - before < 30_000, `${clock.now() - before}`);
});
