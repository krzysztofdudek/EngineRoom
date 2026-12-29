// The guard of a receiver: switched on by a command, kept, and there again after a restart.
import assert from 'node:assert/strict';
import test from 'node:test';
import { inventedHeavy } from '../../../sim/ports/guard/heavy.ts';
import { inventedClock } from '../../../sim/things/clock.ts';
import { passes, passing } from '../../../sim/things/passing.ts';
import { computerIn } from '../../../sim/things/receiving.ts';
import { ANVIL } from '../../../sim/worlds/two-computers.ts';
import { readKept, type Seen } from '../../../src/guard/offers.ts';
import type { GuardOrder } from '../../../src/talk/offers.ts';
import { savedOf } from '../../driver/saved.ts';
import { COMPUTES, networkless, SCRIPT } from '../../driver/two.ts';

test('a receiver that a command has started stays while its guard is on, and ends what an agent runs', async () => {
  const clock = inventedClock();
  const one = (number: number, parent: number, words: readonly string[], own = 0): Seen => ({ number, start: number, parent, words, folder: '/home/alice/tidebook', own, gone: 0, job: false });
  const programs = [one(10, 1, ['claude'])];
  const { heavy, said, asked } = inventedHeavy(programs);
  const anvil = computerIn(networkless, clock, ANVIL, { facts: { ...COMPUTES, areas: null }, script: SCRIPT, alone: true, leaves: true, heavy, vanishes: [150] });
  const stands = async (how: GuardOrder) => { const came = await passing(clock, anvil.command.guard(how)); return typeof came === 'object' && 'form' in came ? readKept(JSON.parse(new TextDecoder().decode(came.form))) : came; };
  assert.deepEqual(await stands(null), { form: 1, how: null, noted: [] });
  assert.deepEqual(await stands('on'), { form: 1, how: 'on', noted: [] });
  await passes(clock, 600_000);
  assert.deepEqual(anvil.stopped, []);
  while (anvil.receivers.length < 2) { await stands(null); await passes(clock, 1_000); }
  programs.push(one(11, 10, ['npm test']));
  await passes(clock, 10_000);
  programs[1] = one(11, 10, ['npm test'], 70_000);
  await passes(clock, 10_000);
  assert.deepEqual(asked, [11]);
  assert.match(said[0] ?? '', /^\nlease: this command was ended \(npm test\)\. .*:  lease cpu -- npm test\nlease: red results .* look at git status\. One test file at a time runs freely\n$/);
  const kept = await stands('off');
  assert.deepEqual([typeof kept === 'object' && 'noted' in kept && [kept.how, kept.noted.length]], [[null, 1]]);
  await passes(clock, 120_000);
  assert.deepEqual(anvil.stopped, ['idle']);
});
test('what a guard has kept is read as it was written, and nothing else is', () => {
  const saved = JSON.parse(savedOf('guard/kept', 1)) as object;
  assert.deepEqual(readKept(saved), saved);
  for (const no of [null, {}, { ...saved, form: 2 }, { ...saved, noted: null }]) assert.equal(readKept(no), undefined);
  assert.deepEqual(readKept({ ...saved, how: 'later', noted: [{ at: 1 }] }), { form: 1, how: null, noted: [] });
});
