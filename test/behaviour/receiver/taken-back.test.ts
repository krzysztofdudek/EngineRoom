// A job is taken back while the queue says nothing. The person gets the word at once, wherever the job was.
import assert from 'node:assert/strict';
import test from 'node:test';
import { passes, passing } from '../../../sim/things/passing.ts';
import { COMPUTES, SCRIPT, two, typed } from '../../driver/two.ts';

const LONG = { ...SCRIPT, steps: [...SCRIPT.steps, { rest: 90_000 }] };
const NOTHING = { ...COMPUTES, cores: 0 };

for (const [what, isHere, isTaken, before, most] of [
  ['its own computer has a place for it and has not begun', true, false, 0, 0], ['its own computer runs it', true, true, 0, 0],
  ['another computer runs it', false, true, 0, 10_000], ['another computer runs it, and the silence is known', false, true, 30_000, 0],
  ['another computer runs it, and nobody waits for the queue any more', false, true, 45_000, 0],
] as const) {
  test(`the queue is silent, ${what}: a job that is taken back is over`, async () => {
    let isAway = false;
    const { clock, heron } = await two({ script: LONG, heron: { facts: isHere ? COMPUTES : NOTHING, ways: () => isAway ? 'nobody' : 'whole' }, anvil: { facts: isHere ? NOTHING : COMPUTES } });
    await passes(clock, 5_000);
    if (!isTaken) heron.state.lacksRoomFor('taken/');
    const asked = typed('j1');
    const job = heron.types(asked);
    while (!job.states().includes(isTaken ? 'begun' : 'given')) await passes(clock, 100);
    isAway = true;
    await passes(clock, before);
    let over: Awaited<typeof job.over> | undefined;
    void job.over.then((its) => { over = its; });
    assert.equal(await passing(clock, heron.command.order({ do: 'cancel', which: { mark: asked.mark } })), 'done');
    await passes(clock, most + 100);
    const its = over as Awaited<typeof job.over> | undefined;
    assert.ok(typeof its === 'object' && 'how' in its, JSON.stringify(its));
    assert.deepEqual([its.how, its.exit], ['withdrawn', null]);
  });
}
