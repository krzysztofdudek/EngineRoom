import assert from 'node:assert/strict';
import test from 'node:test';
import { chanceOf } from '../../../sim/things/chance.ts';
import { live } from '../../../sim/world.ts';
import { PLAIN } from '../../../sim/worlds/one-job.ts';
import { twice } from '../../driver/twice.ts';
import { starts, whole } from '../../driver/whole.ts';

test('a receiver that vanishes twice in a row, or again and again, loses nothing', async () => {
  const steps = (await twice({})).steps.receivers[0] as number;
  const chance = chanceOf(7);
  let unlucky = 0;
  for (let round = 0; round < 250; round += 1) {
    const receivers = Array.from({ length: 2 + chance(5) }, () => 1 + chance(steps));
    const told = await (round < 10 ? twice : live)({ seed: round + 1, trouble: { receivers } });
    // Two that vanish one after the other in the middle of the job that they say leave two workers that never heard it whole.
    if (told.result === 'worker-gone' && told.runs.every(({ really }) => really.began === 0 && !really.printed.length)) { unlucky += 1; continue; }
    whole(told, PLAIN, `vanished at ${receivers}`);
    assert.equal(starts(told), 1);
  }
  assert.ok(unlucky <= 1, `${unlucky} jobs never began`);
});
