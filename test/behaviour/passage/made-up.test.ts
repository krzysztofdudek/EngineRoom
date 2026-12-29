import assert from 'node:assert/strict';
import test from 'node:test';
import { chanceOf } from '../../../sim/things/chance.ts';
import { flat, live, type Trouble } from '../../../sim/world.ts';
import { madeUp } from '../../../sim/worlds/one-job.ts';
import { twice } from '../../driver/twice.ts';
import { sameOutput, starts, whole } from '../../driver/whole.ts';

/** Number 2701 is withdrawn while its receiver is away, just when its place is to be asked for. */
const SEEDS = [...Array.from({ length: 100 }, (_, at) => at + 1), 2701];
test('a hundred jobs made up from a seed, each with trouble of its own', async () => {
  const seen = new Set<string>();
  for (const seed of SEEDS) {
    const script = madeUp(seed);
    const chance = chanceOf(seed + 1_000);
    const trouble: Trouble = { receivers: Array.from({ length: chance(4) }, () => 1 + chance(60)), full: [1 + chance(20)] };
    const told = await (seed <= 25 ? twice : live)({ seed, script, trouble });
    const { result, run } = told;
    seen.add(String(result));
    sameOutput(flat(run.printed), flat(run.really.printed), `seed ${seed}`);
    assert.equal(told.left, false, `seed ${seed}`);
    if (result === 'whole') whole(told, script, `seed ${seed}`);
    // Withdrawn before its command began.
    else if (result === 'left') assert.deepEqual([told.took >= (script.withdrawnAt ?? Infinity), starts(told)], [true, 0], `seed ${seed}`);
    else assert.deepEqual([result, run.progress?.notReady], ['not-ready', script.notReady ? { why: script.notReady } : { why: 'did-not-prepare', exit: script.prepares.exit }], `seed ${seed}`);
    assert.equal(starts(told) <= 1, true, `seed ${seed}`);
  }
  assert.deepEqual([...seen].sort(), ['left', 'not-ready', 'whole']);
});

test('another number gives another record', async () => {
  const records = new Set<string>();
  for (let seed = 1; seed <= 25; seed += 1) records.add((await twice({ seed, script: madeUp(seed) })).journal.join('\n'));
  assert.equal(records.size, 25);
});
