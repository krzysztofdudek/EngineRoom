// A computer that goes down with a job of somebody else. On all of them the receiver that ships.
import assert from 'node:assert/strict';
import test from 'node:test';
import { passes, passing } from '../../../sim/things/passing.ts';
import { SCRIPT, two, typed } from '../../driver/two.ts';

const MINUTE = 60_000;
const LONG = { ...SCRIPT, steps: [...SCRIPT.steps, { rest: 5 * MINUTE }] };
async function world() {
  let isAway = false;
  const its = await two({ script: LONG, anvil: { ways: () => isAway ? 'nobody' : 'whole' } });
  await passes(its.clock, 5_000);
  const job = its.heron.types(typed('j1'));
  const until = async (is: () => boolean) => { for (let at = 0; !is(); at += 100) { assert.ok(at < 10 * MINUTE); await passes(its.clock, 100); } };
  return {
    ...its, job, until,
    /** All its programs are gone, and its receiver begins anew. */
    async goesDown() { isAway = true; for (const gone of [...its.anvil.groups.values()].flatMap((one) => [...one])) gone(); its.anvil.receivers.at(-1)?.end(); await passes(its.clock, 90_000); isAway = false; },
  };
}
const begun = (its: Awaited<ReturnType<typeof world>>) => [...its.anvil.really.values()].filter(({ began }) => began).length;

test('a job that brings its computer down twice ends, and says so', async () => {
  const its = await world();
  for (const times of [1, 2]) { await its.until(() => begun(its) === times); await its.goesDown(); }
  const over = await passing(its.clock, its.job.over);
  assert.ok(typeof over === 'object' && 'what' in over, JSON.stringify(over));
  assert.deepEqual([over.how, over.why, begun(its)], ['did-not-run', 'lost-twice', 2]);
});
