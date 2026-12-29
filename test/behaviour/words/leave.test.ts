// Going out of the queue for good, and letting go of a computer that will never answer again.
import assert from 'node:assert/strict';
import test from 'node:test';
import type { Refusal } from '../../../src/talk/offers.ts';
import { LONE, types, type Evening } from '../../../sim/things/typing.ts';

const says = async (words: readonly string[], evening: Evening = {}) => { const { exit, orders, forgot, screen } = await types(['leave', ...words], evening); return { exit, orders, forgot, says: screen.shown.trimEnd() }; };
const MINE = { do: 'leave', of: null }, THEIRS = { do: 'leave', of: 'Anvil' };

test('a computer that leaves forgets its queue once that has let go of it', async () => {
  const left = { exit: 0, orders: [MINE], forgot: [1], says: 'Heron is in no queue any more, and has a line of its own' };
  assert.deepEqual([await says([]), await says(['Heron'])], [left, left], 'also by its own name');
  assert.deepEqual(await says([], { order: 'later' }), { ...left, says: `${left.says}. The queue did not answer. If it still shows Heron, type there: lease leave "Heron"` });
  const over = `${left.says}. It is not paused any more, so jobs start here again`;
  const group = '. The pause that it began for its group is over, so Anvil and a computer of another area are in the queue again';
  const whom = ['Heron', 'Anvil', null] as never;
  assert.deepEqual(await says([], { order: { whom: ['Heron'] as never } }), { ...left, says: over });
  assert.deepEqual(await says([], { order: { whom } }), { ...left, says: `${over}${group}` });
  assert.deepEqual(await says([], { order: { whom: ['Heron'] as never, later: true } }), { ...left, says: `${over}. The queue did not answer. If it still shows Heron, type there: lease leave "Heron"` });
  assert.deepEqual(await says([], { keepsSettings: true }), { ...left, exit: 1, says: 'lease: ~/.oma/engine-room/config/computer.json could not be changed, so Heron still asks the queue. Take "server" out of that file' });
});
test('a computer that stays says why, and forgets nothing', async () => {
  const refused = async (order: Refusal, ...words: readonly string[]) => { const { exit, forgot, says: line } = await says(words, { order }); assert.deepEqual([exit, forgot], [1, []], line); return line; };
  assert.equal(await refused({ refused: 'has-jobs', jobs: 2 }), 'lease: 2 jobs of Heron have not ended, so it stays in the queue. lease out keeps new ones away. Type this again when nothing waits or runs. Nothing changed');
  assert.equal(await refused({ refused: 'has-jobs', jobs: 1 }, 'Anvil'), 'lease: 1 job of Anvil has not ended, so it stays in the queue. End them first: lease status shows their numbers, and lease cancel <number> ends one. Nothing changed');
  assert.equal(await refused({ refused: 'still-there' }, 'Anvil'), 'lease: Anvil is not silent, so it leaves by itself: type lease leave on Anvil. Nothing changed');
  assert.equal(await refused({ refused: 'not-heard-yet' }, 'Anvil'), 'lease: the queue has just begun, and does not know yet whether Anvil is silent. Type this again in a minute. Nothing changed');
  assert.equal(await refused({ refused: 'keeps-queue' }), 'lease: Heron keeps the queue, so it cannot leave it. To let go of a computer that is silent for good: lease leave "<computer>". Nothing changed');
  assert.equal(await refused({ refused: 'may-not-steer' }, 'Anvil'), 'lease: Heron decides only about itself. Type this on Anvil, or on the computer that keeps the queue. Nothing changed');
  assert.equal(await refused({ refused: 'unknown-computer' }, 'Mill'), 'lease: nobody here knows a computer of that name. Nothing changed');
  assert.equal(await refused({ refused: 'not-kept' }), 'lease: this could not be kept, because the disk of the queue is full or takes no change. Look with: lease status');
  const never = await says([], { order: 'never' });
  assert.deepEqual([never.exit, never.forgot, /no answer came in time/.test(never.says)], [1, [], true]);
  assert.deepEqual((await says([], { order: 'no answer' })).forgot, []);
});
test('whoever lets go of another computer keeps the queue of this one', async () => {
  const gone = { exit: 0, orders: [THEIRS], forgot: [], says: 'Anvil is no longer in the queue, and its key opens nothing any more' };
  assert.deepEqual(await says(['Anvil']), gone);
  assert.deepEqual(await says(['Anvil'], { mine: LONE, keepsQueue: true }), gone, 'also where `computer.json` names no queue');
  assert.deepEqual(await says(['Anvil'], { order: { whom: ['Anvil', 'Mill'] as never } }), { ...gone, says: `${gone.says}. The pause that it began for its group is over, so Mill is in the queue again` });
});
test('a computer in no queue has none to leave, and no other to let go of', async () => {
  assert.deepEqual(await says([], { mine: LONE }), { exit: 1, orders: [], forgot: [], says: 'lease: this computer is in no queue. Nothing changed' });
  assert.deepEqual(await says(['Anvil'], { mine: LONE }), { exit: 1, orders: [], forgot: [], says: 'lease: this computer keeps no queue, and only there somebody lets go of another computer. Nothing changed' });
});
