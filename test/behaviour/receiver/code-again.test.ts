// The queue asks for the code of a job a second time, and the computer of the job has not heard that it had come the first time.
import assert from 'node:assert/strict';
import test from 'node:test';
import { passes } from '../../../sim/things/passing.ts';
import { ANVIL } from '../../../sim/worlds/two-computers.ts';
import { COMPUTES, two, typed } from '../../driver/two.ts';

test('code that is asked for again is brought, also when nobody heard that it had come before', async () => {
  for (const hears of [true, false]) {
    let [isDeaf, refused] = [false, false];
    const world: Awaited<ReturnType<typeof two>> = await two({
      heron: { suffers: 'disturbed', facts: { ...COMPUTES, cores: 0 }, refuses: (word) => {
        if (word === 'look' && isDeaf) return 'not-kept';
        if (word !== 'codeUp' || refused) return null;
        // The question that is open now still hears that the queue asks for the code.
        isDeaf = !hears;
        return world.clock.until(world.clock.now() + 100).then(() => null);
      } },
      anvil: { facts: COMPUTES, refuses: (word) => { if (word !== 'codeDown' || refused) return null; refused = true; return 'no-room'; } },
    });
    const { clock, heron, anvil } = world;
    await passes(clock, 5_000);
    const job = heron.types(typed('j1'));
    let over: Awaited<typeof job.over> | undefined;
    void job.over.then((its) => { over = its; });
    await passes(clock, 20_000);
    isDeaf = false;
    await passes(clock, 60_000);
    const its = over as Awaited<typeof job.over> | undefined;
    assert.ok(typeof its === 'object' && 'lacks' in its, `${hears}: ${JSON.stringify(its)}, ${job.states()}`);
    assert.deepEqual([its.how, its.on, its.lacks, anvil.really.size], ['ran', ANVIL, null, 2]);
  }
});
