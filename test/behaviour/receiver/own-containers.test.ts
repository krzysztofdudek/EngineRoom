import assert from 'node:assert/strict';
import test from 'node:test';
import { inventedClock } from '../../../sim/things/clock.ts';
import { passes, passing } from '../../../sim/things/passing.ts';
import { computerIn } from '../../../sim/things/receiving.ts';
import { given } from '../../../sim/worlds/one-job.ts';
import { ANVIL, HANDED } from '../../../sim/worlds/two-computers.ts';
import { isCommandWord } from '../../../src/shared/domain/texts.ts';
import { COMPUTES, networkless, SCRIPT, typed } from '../../driver/two.ts';

test('a command that was cut in the folder of a person is over only when its containers were asked for', async () => {
  for (const isCut of [true, false]) {
    const cleared = Promise.withResolvers<void>();
    let [isMeant, isOver] = [false, false];
    const clock = inventedClock();
    const script = { ...SCRIPT, job: { ...SCRIPT.job, code: null, packages: null, prepare: null }, steps: [{ rest: isCut ? 3_600_000 : 30_000 }], made: [] };
    const anvil = computerIn(networkless, clock, ANVIL, { facts: { ...COMPUTES, areas: null }, script, alone: true, clearing: async () => { if (isMeant) await cleared.promise; } });
    const { found, ...rest } = typed('a1');
    const command = ['npm', 'test'].map((one) => given(isCommandWord, one));
    const job = anvil.types({ ...rest, typed: { ...rest.typed, no_job: true }, found: { ...found, runs: 'asked', job: { ...found.job, command, prepare: null, keep: [], folder: HANDED.typed.folder } }, picture: null });
    void job.over.then(() => { isOver = true; });
    await passes(clock, 10_000);
    assert.ok(job.states().includes('begun'), job.states().join());
    isMeant = true;
    await passes(clock, 45 * 60_000);
    assert.equal(isOver, !isCut);
    cleared.resolve();
    await passing(clock, job.over);
  }
});
