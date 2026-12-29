// A queue that says no, and says it again. Whoever is refused may ask once more, but never without a pause.
import assert from 'node:assert/strict';
import test from 'node:test';
import { passes } from '../../../sim/things/passing.ts';
import type { Refusal, ToQueue } from '../../../src/talk/offers.ts';
import { two, typed, SCRIPT, COMPUTES } from '../../driver/two.ts';

const WORDS = ['look', 'handIn', 'work', 'codeUp', 'codeDown', 'outputUp', 'outputDown', 'fileUp', 'fileDown', 'order'] as const satisfies readonly (keyof ToQueue)[];
const REFUSALS = ['not-kept', 'no-room', 'unknown-job', 'not-there'] as const satisfies readonly Refusal['refused'][];
/** So many times in ten seconds at the most, of all that a computer asks. */
const MOST = 45;

for (const word of WORDS) {
  test(`${word}: whatever the queue refuses, nobody asks again without a pause`, async () => {
    const wrong: string[] = [];
    for (const refused of REFUSALS) for (const isHere of ['look', 'codeUp'].includes(word) ? [false, true] : [false]) {
      const asked: number[] = [];
      let [isOn, now] = [true, () => 0];
      const refuses = (one: keyof ToQueue) => {
        asked.push(now());
        if (asked.length > MOST && (asked.at(-1 - MOST) ?? 0) > now() - 10_000 && isOn) { isOn = false; wrong.push(`${refused}${isHere ? ', on its own computer' : ''} at ${now()}`); }
        return isOn && one === word ? refused : null;
      };
      const world: Awaited<ReturnType<typeof two>> = await two({ script: { ...SCRIPT, steps: [...SCRIPT.steps, { rest: 5_000 }, { print: 'out', text: 'low tide\n' }] }, heron: { suffers: ['outputDown', 'fileDown'].includes(word) ? 'loss' : 'disturbed', refuses, ...isHere && { facts: COMPUTES } }, anvil: { refuses, ...isHere && { facts: { ...COMPUTES, cores: 0 } } } });
      const { clock, heron } = world;
      now = clock.now;
      await passes(clock, 5_000);
      heron.types(typed('j1'));
      const later = typed('j2');
      await passes(clock, 6_000);
      heron.types(later);
      await passes(clock, 4_000);
      void heron.command.order({ do: 'cancel', which: { mark: later.mark } });
      await passes(clock, 60_000);
    }
    assert.deepEqual(wrong, []);
  });
}

test('a file that breaks off each time is asked for again after a pause', async () => {
  const script = { ...SCRIPT, made: SCRIPT.made.map((one) => ({ ...one, packed: 40_000 })) };
  let [isBroken, knocks, most] = [false, 0, 0];
  const { clock, heron } = await two({ script, heron: { ways: () => {
    if (!isBroken) return 'whole';
    knocks += 1;
    if (knocks > 200) isBroken = false;
    return { cut: 'down', after: 10_000 };
  } } });
  await passes(clock, 5_000);
  const job = heron.types(typed('j1'));
  while (!job.states().includes('begun')) await passes(clock, 100);
  isBroken = true;
  for (let seconds = 0; seconds < 60; seconds += 10) { const before = knocks; await passes(clock, 10_000); most = Math.max(most, knocks - before); }
  assert.ok(most > 5 && most <= MOST, `${most} questions in ten seconds`);
});
