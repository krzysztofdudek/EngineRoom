// The queue itself cannot give out the code of jobs for a while. Nobody is to blame for that, so the jobs keep their places and run later.
import assert from 'node:assert/strict';
import test from 'node:test';
import { passes, passing } from '../../../sim/things/passing.ts';
import { two, typed } from '../../driver/two.ts';

/** What Heron says may hold that a job went back into the line, as if its receiver vanished one day. */
const AGAIN = { heron: { vanishes: [Infinity] } };

for (const how of ['no room', 'nothing'] as const) test(`jobs run once the queue can give their code again, ${how === 'nothing' ? 'after it could not read it' : 'after its disk was full'}`, async () => {
  for (const seconds of [45, 180, 600]) {
    const { clock, place, heron, anvil } = await two(AGAIN);
    await passes(clock, 5_000);
    const { give } = place.store;
    place.store.give = async () => how;
    const jobs = ['j1', 'j2'].map((mark) => heron.types(typed(mark)));
    await passes(clock, seconds * 1_000);
    const before = [...anvil.really.values()].filter(({ began }) => began > 0).length;
    place.store.give = give;
    const overs = await passing(clock, Promise.all(jobs.map((job) => job.over)));
    assert.deepEqual([before, overs.map((over) => typeof over === 'object' && 'how' in over && over.how)], [0, ['ran', 'ran']], `${seconds}`);
  }
});

test('a queue that begins anew while a job waits for its code counts that against nobody either', async () => {
  const { clock, place, queue, heron } = await two(AGAIN);
  await passes(clock, 5_000);
  const { give } = place.store;
  place.store.give = async () => 'no room';
  const job = heron.types(typed('j1'));
  let now = queue;
  for (let nth = 0; nth < 6; nth += 1) {
    await passes(clock, 9_000);
    await now.close();
    const next = await place.begin();
    assert.ok(typeof next !== 'string');
    now = next;
  }
  place.store.give = give;
  const over = await passing(clock, job.over);
  assert.equal(typeof over === 'object' && 'how' in over && over.how, 'ran');
});
