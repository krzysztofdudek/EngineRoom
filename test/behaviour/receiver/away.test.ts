// A computer that is away from its queue for more than a day, and what the two make of its jobs when it is back.
import assert from 'node:assert/strict';
import test from 'node:test';
import { passes, passing } from '../../../sim/things/passing.ts';
import { COMPUTES, its, SCRIPT, two, typed } from '../../driver/two.ts';

const [HOUR, DAY] = [3_600_000, 86_400_000];
/** Shorter than a job may be quiet. */
const RESTS = 240_000;
const EXIT = SCRIPT.exit;
/** Heron, where the job is typed, alone with the queue. `lasts`: how long the command takes. */
async function alone(lasts: number, of_client: boolean) {
  let isAway = false;
  const script = { ...SCRIPT, waits: 0, prepares: { prints: '', exit: 0, rest: 0 }, steps: [{ rest: lasts }, { print: 'out' as const, text: 'high tide at 04:12\n' }] };
  const both = await two({ script, heron: { facts: COMPUTES, ways: () => isAway ? 'nobody' : { slow: 20 } }, anvil: { ways: () => 'nobody' } });
  const { clock, heron, place } = both;
  const job = typed('j1');
  return {
    ...both, job: heron.types({ ...job, found: { ...job.found, of_client } }),
    away(is: boolean) { isAway = is; },
    /** The computer sleeps in between, and looks round after each part. */
    async later(ms: number) { for (let nth = 0; nth < 4; nth += 1) { clock.sleeps(ms / 4); await passes(clock, 20_000); } },
    begins: () => [...heron.really.values()].map(({ began }) => began),
    atQueue: () => its(place).map(({ over, let_go }) => [over?.how, over?.exit, let_go]),
  };
}
for (const days of [0.5, 1.2, 40]) for (const of_client of [false, true]) test(`a job ${of_client ? 'of a client ' : ''}that waits in the queue runs once, when its computer goes on alone for ${days} days`, async () => {
  const { clock, job, away, later, begins, atQueue } = await alone(0, of_client);
  await passes(clock, 15_000);
  away(true);
  const over = await passing(clock, job.over);
  assert.ok(typeof over === 'object' && 'what' in over && over.how === 'ran', JSON.stringify(over));
  await later(days * DAY);
  away(false);
  await passes(clock, 300_000);
  assert.deepEqual([begins(), atQueue()], [[1], [['ran', EXIT, days > 1 || of_client]]]);
});
for (const of_client of [false, true]) test(`a job ${of_client ? 'of a client ' : ''}of which the queue has heard only the beginning runs once, when its end comes after days`, async () => {
  const { clock, job, away, later, begins, atQueue } = await alone(RESTS, of_client);
  await passes(clock, 15_000);
  away(true);
  await passes(clock, 90_000);
  away(false);
  await passes(clock, 60_000);
  assert.deepEqual([begins(), atQueue()], [[1], [[undefined, undefined, false]]]);
  away(true);
  await passing(clock, job.over);
  await later(3 * DAY);
  away(false);
  await passes(clock, 300_000 + HOUR / 4);
  assert.deepEqual([begins(), atQueue()], [[1], [['ran', EXIT, of_client]]]);
});
