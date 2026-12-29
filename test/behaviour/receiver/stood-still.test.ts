// Somebody can have the system hold a job still. How long that was goes from the group of its run to whoever typed it.
import assert from 'node:assert/strict';
import test from 'node:test';
import { inventedClock } from '../../../sim/things/clock.ts';
import { passes, passing } from '../../../sim/things/passing.ts';
import { computerIn, type Computer } from '../../../sim/things/receiving.ts';
import { ANVIL } from '../../../sim/worlds/two-computers.ts';
import type { Over, Refusal, Unsure } from '../../../src/talk/offers.ts';
import { COMPUTES, networkless, SCRIPT, two, typed } from '../../driver/two.ts';

const ENDS = 60_500;
const RESTS = { ...SCRIPT, steps: [{ rest: ENDS }] };
const stillOf = (over: Over | Refusal | Unsure | 'no answer') => { assert.ok(typeof over === 'object' && 'what' in over && over.how === 'ran', JSON.stringify(over)); return over.still_seconds; };
/**
 * Its group, which was held still before its command began, and again just before that ended. Once it has ended the group is gone.
 * A second one was held still for a shorter time, and no container is counted.
 */
function held(began: () => number | undefined, now: () => number): Pick<Computer, 'uses'> {
  const since = () => { const from = began(); return from === undefined ? 0 : now() - from; };
  const group = { processor: 20, memory: 1_000_000 };
  return { uses: () => since() > ENDS + 100 ? [] : [{ of: 'worker', ...group, still: since() > ENDS - 400 ? 82_300 : 30_000 }, { of: 'another', ...group, still: 20_000 }, { of: 'box', ...group, still: null }] };
}
type Really = { readonly really: ReadonlyMap<unknown, { readonly began: number }> };
async function beginsIn({ really }: Really, clock: ReturnType<typeof inventedClock>) {
  for (let looks = 0; ![...really.values()].some((one) => one.began > 0); looks += 1) { assert.ok(looks < 1_000, 'it never comes'); await passes(clock, 100); }
  return clock.now();
}

test('for how long a job stood still since its command began comes to whoever typed it on another computer', async () => {
  let [began, now]: [number | undefined, () => number] = [undefined, () => 0];
  const { clock, heron, anvil } = await two({ script: RESTS, heron: { suffers: 'loss' }, anvil: held(() => began, () => now()) });
  now = clock.now;
  const { over } = heron.types(typed('a1'));
  began = await beginsIn(anvil, clock);
  assert.equal(stillOf(await passing(clock, over)), 52.3);
});

test('a computer in no queue says it too', async () => {
  let began: number | undefined;
  const clock = inventedClock();
  const anvil = computerIn(networkless, clock, ANVIL, { facts: { ...COMPUTES, areas: null }, script: RESTS, alone: true, suffers: 'loss', ...held(() => began, clock.now) });
  const { over } = anvil.types(typed('a1'));
  began = await beginsIn(anvil, clock);
  assert.equal(stillOf(await passing(clock, over)), 52.3);
});

test('where nobody counts it nobody says that a job never stood still', async () => {
  const { clock, heron } = await two();
  assert.equal(stillOf(await passing(clock, heron.types(typed('a1')).over)), null);
});
