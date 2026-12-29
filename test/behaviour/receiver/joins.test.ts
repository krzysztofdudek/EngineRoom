// A computer that gets a queue, or gives it up, while it has jobs. The person writes the file, and the receiver begins anew in the middle.
import assert from 'node:assert/strict';
import test from 'node:test';
import { passes, passing } from '../../../sim/things/passing.ts';
import type { Over, Refusal, Unsure } from '../../../src/talk/offers.ts';
import { its, SCRIPT, two, typed } from '../../driver/two.ts';

const file = (some: object) => JSON.stringify({ form: 1, cores: 1, ...some });
const [ALONE, IN_QUEUE] = [file({}), file({ server: { address: 'kettle.example.com:4600' } })];
const LONG = { ...SCRIPT, steps: [{ rest: 60_000 }, ...SCRIPT.steps] };
const ran = (over: Over | Refusal | Unsure | 'no answer') => typeof over === 'object' && 'what' in over ? over.how : JSON.stringify(over);

type World = Awaited<ReturnType<typeof two>>;
const begins = ({ anvil }: World) => [...anvil.really.values()].map(({ began }) => began);
/** Anvil has begun `first` and lets `waits` wait when its file changes. The receiver ends at that moment, as when somebody signs out. */
async function changes(before: string, after: string, first: (world: World) => ReturnType<World['heron']['types']>) {
  const on = { file: before };
  const world = await two({ script: LONG, heron: { suffers: 'disturbed' }, anvil: { lies: () => on.file } });
  const { clock, anvil } = world;
  const runs = first(world);
  while (!begins(world).includes(1)) await passes(clock, 100);
  const waits = anvil.types(typed('a2'));
  await passes(clock, 1_000);
  const turns = (file: string) => { on.file = file; anvil.receivers.at(-1)?.end(); };
  turns(after);
  return { ...world, world, runs, waits, turns };
}

test('a computer that gets a queue or gives it up ends its jobs once, the one that runs and the one that waits', async () => {
  for (const [before, after] of [[ALONE, IN_QUEUE], [IN_QUEUE, ALONE]] as const) {
    const { clock, world, runs, waits, turns, place } = await changes(before, after, ({ anvil }) => anvil.types(typed('a1')));
    assert.deepEqual([ran(await passing(clock, runs.over)), ran(await passing(clock, waits.over))], ['ran', 'ran'], after);
    // Back again, the queue still knows them, or hears of them for the first time.
    turns(before);
    await passes(clock, 60_000);
    turns(after);
    await passes(clock, 600_000);
    assert.deepEqual(begins(world), [1, 1], after);
    assert.equal(its(place).every(({ over }) => over?.how === 'ran'), true, `${after}: the queue waits for none of them`);
  }
});
test('what another computer typed goes on where the queue was given up, and when that computer is soon back its result comes home', async () => {
  const { clock, world, runs, waits, turns } = await changes(IN_QUEUE, ALONE, ({ heron }) => heron.types(typed('h1')));
  await passes(clock, 30_000);
  turns(IN_QUEUE);
  assert.deepEqual([ran(await passing(clock, runs.over)), ran(await passing(clock, waits.over))], ['ran', 'ran']);
  assert.deepEqual(begins(world), [1, 1]);
});
test('a computer that is back after that run was over has nothing of it for the queue any more, and the job begins once more', async () => {
  const { clock, world, runs, waits, turns } = await changes(IN_QUEUE, ALONE, ({ heron }) => heron.types(typed('h1')));
  assert.equal(ran(await passing(clock, waits.over)), 'ran');
  turns(IN_QUEUE);
  assert.equal(ran(await passing(clock, runs.over)), 'ran');
  assert.deepEqual([runs.states().includes('back'), begins(world)], [true, [1, 1, 1]]);
});
