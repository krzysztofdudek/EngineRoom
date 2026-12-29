// Taking a computer out of the queue, and putting it back.
import assert from 'node:assert/strict';
import test from 'node:test';
import { LONE, nameOf, onDay, types } from '../../../sim/things/typing.ts';

type Held = { readonly by: string; readonly why: string | null; readonly until: string | null; readonly on?: readonly string[] | null };
const group = (name: string, computers: readonly string[], runs: readonly string[], hidden = 0, held: readonly Held[] = []) =>
  ({ name, held, computers: computers.map((one) => ({ name: one })), runs: runs.map((on) => ({ on })), hidden: { jobs: hidden, cores: 0, computers: 0 } });
const formOf = (...groups: readonly ReturnType<typeof group>[]) => JSON.stringify({ form: 1, groups });
const HELD: Held = { by: 'person', why: null, until: null };

test('a computer that is taken out says how many jobs still run there', async () => {
  const says = async (form: string) => (await types(['out', 'Anvil'], { form })).screen.shown;
  const OUT = 'Anvil is out of the queue: nothing new starts there';
  assert.equal(await says(formOf(group('Anvil', ['Anvil'], ['Anvil', 'Anvil']))), `${OUT}, 2 jobs run to the end\n`);
  assert.equal(await says(formOf(group('Anvil', ['Anvil'], [], 1))), `${OUT}, one job runs to the end\n`);
  assert.equal(await says(formOf(group('Anvil', ['Anvil'], []))), `${OUT}\n`);
  assert.equal(await says(formOf(group('Desk', ['Anvil', 'Heron'], ['Anvil', 'Heron']))), `${OUT}, one job runs to the end\n`, 'the other computer of its processor is not counted');
  assert.equal(await says(formOf(group('Desk', ['Anvil', 'Heron'], ['Anvil'], 1))), `${OUT}\n`, 'nobody can tell on which of the two the hidden one runs');
  assert.equal(await says(formOf(group('Kettle', ['Kettle'], ['Kettle']))), `${OUT}\n`);
});
test('a program takes this computer out for a while, in its own name', async () => {
  const { exit, orders, screen } = await types(['out', '--for', '30m', '--because', 'a meeting', '--as', 'Notes'], { form: formOf(group('Heron', ['Heron'], [])) });
  assert.deepEqual([exit, orders], [0, [{ do: 'out', of: null, until: onDay('10:42'), as: 'Notes', because: 'a meeting' }]]);
  assert.equal(screen.out, 'Heron is out of the queue until 10:42 ("a meeting"): nothing new starts there\n');
});
test('a computer that is put back may still be held by somebody else', async () => {
  const says = async (held: readonly Held[]) => { const { exit, orders, screen } = await types(['in', '--as', 'Notes'], { form: formOf(group('Heron', ['Heron'], [], 0, held)) }); return [exit, orders, screen.out]; };
  const orders = [{ do: 'in', of: null, as: 'Notes' }];
  assert.deepEqual(await says([]), [0, orders, 'Heron is in the queue again\n']);
  assert.deepEqual(await says([HELD]), [0, orders, 'Heron is still out of the queue: somebody else holds it\n']);
  const desk = async (on: readonly string[]) => (await types(['in'], { form: formOf(group('Desk', ['Heron', 'Anvil'], [], 0, [{ ...HELD, on }])) })).screen.out;
  assert.deepEqual([await desk(['Anvil']), await desk(['Anvil', 'Heron'])], ['Heron is in the queue again\n', 'Heron is still out of the queue: somebody else holds it\n'], 'another one of its group may still be out');
  assert.equal((await types(['in'], { mine: LONE, form: formOf(group('here', [], [])) })).screen.out, 'this computer is in the queue again\n');
});
test('a queue that says nothing holds nobody up', async () => {
  const silent = await types(['out', '--for', '30m', '--because', 'a meeting', '--as', 'Notes'], { order: 'never' });
  assert.deepEqual([silent.exit, silent.took], [1, 5_000]);
  assert.match(silent.screen.err, /no answer came in time, so nobody can say whether that was done/);
  const after = await types(['out', 'Anvil'], { form: 'no answer' });
  assert.deepEqual([after.exit, after.screen.out], [0, 'Anvil is out of the queue: nothing new starts there\n'], 'it is done, and only the number is missing');
});
test('whoever may not do it hears where to go', async () => {
  const says = async (refused: 'may-not-steer' | 'unknown-computer' | 'connection-ended' | 'is-back') => { const { exit, screen } = await types(['out', 'Anvil'], { order: { refused } }); return [exit, screen.err]; };
  assert.deepEqual(await says('may-not-steer'), [1, 'lease: Heron decides only about itself. Type this on Anvil, or on the computer that keeps the queue. Nothing changed\n']);
  assert.deepEqual(await says('unknown-computer'), [1, 'lease: nobody here knows a computer of that name. Nothing changed\n']);
  assert.deepEqual(await says('is-back'), [1, 'lease: this pause is over already: lease in --as with the same name came before it. Nothing changed\n']);
  assert.deepEqual(await says('connection-ended'), [1, 'lease: the queue does not answer, so nobody can say whether that was done. Look with: lease status\n']);
});
test('whoever ends the pause of one computer that only its group holds hears how all of it ends', async () => {
  const says = async (group: string | null) => { const { exit, screen } = await types(['in', 'Anvil'], { order: { refused: 'of-group', group: group as never } }); return [exit, screen.err]; };
  assert.deepEqual(await says('Desk'), [1, 'lease: it is out only because its whole group is, and that ends only for all of it: lease in "Desk". Nothing changed\n']);
  assert.deepEqual(await says(null), [1, 'lease: it is out only because its whole group is, and that ends only for all of it. Nothing changed\n']);
});
test('whoever takes a whole group out hears who is out, and how many jobs of all of them still run', async () => {
  const [HERON, ANVIL] = [nameOf('Heron'), nameOf('Anvil')];
  const says = async (words: readonly string[], whom: readonly (typeof HERON | null)[], held: readonly Held[] = []) => (await types(words, { order: { whom }, form: formOf(group('Desk', ['Heron', 'Anvil'], ['Anvil', 'Heron'], 0, held)) })).screen.shown;
  assert.equal(await says(['out', '--for', '30m', '--because', 'a meeting', '--as', 'Notes'], [HERON, ANVIL]), 'Heron and Anvil are out of the queue until 10:42 ("a meeting"): nothing new starts there, 2 jobs run to the end\n');
  assert.equal(await says(['out', 'Desk'], [HERON, null]), 'Heron and a computer of another area are out of the queue: nothing new starts there, 2 jobs run to the end\n');
  assert.equal(await says(['out'], [null, HERON, null]), 'Heron and 2 computers of other areas are out of the queue: nothing new starts there, 2 jobs run to the end\n');
  assert.equal(await says(['in', '--as', 'Notes'], [HERON, ANVIL]), 'Heron and Anvil are in the queue again\n');
  assert.equal(await says(['in', '--as', 'Notes'], [HERON, ANVIL], [HELD]), 'Heron and Anvil are not all in the queue again: somebody else holds one of them\n');
});
test('whoever orders something while the queue is silent hears that the queue does not know it yet', async () => {
  const says = async (...words: readonly string[]) => { const { exit, screen } = await types(words, { order: 'later', form: formOf(group('Desk', ['Heron'], [])) }); return [exit, screen.shown]; };
  assert.deepEqual(await says('out'), [0, 'Heron is out of the queue: nothing new starts there. The queue does not answer, and hears this as soon as it is back\n']);
  assert.deepEqual(await says('in'), [0, 'Heron is in the queue again. The queue does not answer, and hears this as soon as it is back\n']);
});
test('where the group has the name of the computer, whoever may not order for it hears how to mean the computer', async () => {
  const { exit, screen } = await types(['out', 'Heron'], { order: { refused: 'may-not-steer' } });
  assert.deepEqual([exit, screen.err], [1, 'lease: Heron is also the name of its group, and only the computer that the group names as "alone" decides about all of it. For this one alone type the command without a name. Nothing changed\n']);
});
