// The queue looks at the code of a job and refuses it, and the receiver of the computer where it was typed knows nothing special of that.
import assert from 'node:assert/strict';
import test from 'node:test';
import { passes, passing } from '../../../sim/things/passing.ts';
import { HERON } from '../../../sim/worlds/two-computers.ts';
import { OWN } from '../../driver/typing.ts';
import { COMPUTES, SCRIPT, two, typed } from '../../driver/two.ts';

test('a job whose code the queue refuses waits for its own computer, runs there, and the other one never has it', async () => {
  const { clock, place, heron, anvil } = await two({ script: { ...SCRIPT, steps: [...SCRIPT.steps, { rest: 30_000 }] }, heron: { facts: { ...COMPUTES, cores: 2 } }, anvil: { facts: { ...COMPUTES, cores: 8 } } });
  // Each job is of brook/tidebook, which this card on the computer of the queue keeps.
  place.person.files.set('/home/alice/cards/Own work.json', { text: JSON.stringify({ ...OWN, stays: ['example.com/brook/tidebook'] }) });
  await passes(clock, 5_000);
  const [first, second] = [typed('j1'), typed('j2')].map((one) => heron.types(one)) as [ReturnType<typeof heron.types>, ReturnType<typeof heron.types>];
  await passes(clock, 10_000);
  assert.deepEqual([first, second].map((one) => one.states().includes('begun')), [true, false], 'Heron is full');
  assert.equal(second.said.findLast((one) => one.what === 'waits')?.stays, 'card-keeps-it');
  for (const { over: its } of [first, second]) {
    const over = await passing(clock, its);
    assert.ok(typeof over === 'object' && 'how' in over);
    assert.deepEqual([over.how, over.on, anvil.really.size], ['ran', HERON, 0]);
  }
});
