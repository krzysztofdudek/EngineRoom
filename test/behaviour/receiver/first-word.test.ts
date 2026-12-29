// A job that is typed while the queue begins again, on a computer that takes a moment to measure itself: nobody has taken it back.
import assert from 'node:assert/strict';
import test from 'node:test';
import { passes, passing } from '../../../sim/things/passing.ts';
import { two, typed } from '../../driver/two.ts';

const TAKES = 700;
for (const [what, isBoth, comes] of [['the queue begins again', false, 1_000], ['the queue and the receiver begin again', true, 1_000], ['the receiver begins again, and after it the queue', true, 3_000]] as const) {
  test(`${what}: a job that is typed at any moment of it runs, and is not taken back`, async () => {
    const wrong: string[] = [];
    for (let at = 0; at <= comes + 3_000; at += 250) {
      const { clock, place, queue, heron } = await two({ heron: { measures: TAKES } });
      await passes(clock, 5_000);
      await queue.close();
      if (isBoth) heron.receivers.at(-1)?.end();
      clock.ring(clock.now() + comes, () => void place.begin());
      await passes(clock, at);
      const over = await passing(clock, heron.types(typed('j1')).over);
      const how = typeof over === 'object' && 'how' in over ? over.how : JSON.stringify(over);
      if (how !== 'ran') wrong.push(`${at}: ${how}`);
    }
    assert.deepEqual(wrong, []);
  });
}
