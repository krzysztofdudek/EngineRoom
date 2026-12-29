// Two jobs with the same command on the same code: whoever gets the result of the other one has to see all of it.
import assert from 'node:assert/strict';
import test from 'node:test';
import { passes, passing } from '../../../sim/things/passing.ts';
import type { Mark } from '../../../src/shared/domain/texts.ts';
import type { Over, Refusal, Unsure } from '../../../src/talk/offers.ts';
import { printedBy, SCRIPT, two, typed } from '../../driver/two.ts';

const GREEN = { ...SCRIPT, exit: 0 };
/** Nobody but Anvil has the output of what was typed on Anvil, so the second job runs too. */
const runsOf = ({ really }: Awaited<ReturnType<typeof two>>['anvil']) => [...really.keys()] as Mark[];
const isOver = (over: Over | Refusal | Unsure | 'no answer'): Over => { assert.ok(typeof over === 'object' && 'what' in over, JSON.stringify(over)); return over; };

for (const [what, waits] of [['from memory', 3_600_000], ['of a run that still goes on', 5_000]] as const) test(`a result ${what} has the output and the files of the run, also when that one ran where it was typed`, async () => {
  const { clock, heron, anvil } = await two({ script: GREEN });
  await passes(clock, 5_000);
  const first = anvil.types(typed('j1'));
  await passes(clock, waits);
  const second = heron.types(typed('j2'));
  const [mine, theirs] = [isOver(await passing(clock, first.over)), isOver(await passing(clock, second.over))];
  assert.deepEqual([mine.how, theirs.how, mine.exit, theirs.exit], ['ran', 'ran', 0, 0]);
  const [own, other] = runsOf(anvil);
  assert.ok(own && other);
  assert.equal(first.text(own), printedBy(GREEN));
  assert.equal(second.text(other), printedBy(GREEN));
  assert.ok(theirs.files && 'count' in theirs.files && theirs.files.count === 2, JSON.stringify(theirs));
});
