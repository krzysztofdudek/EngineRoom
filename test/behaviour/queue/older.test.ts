// An older copy of the queue's state is put back while the computers have gone on.
import assert from 'node:assert/strict';
import test from 'node:test';
import { passes, passing } from '../../../sim/things/passing.ts';
import { printedBy, SCRIPT, two, typed } from '../../driver/two.ts';

test('a run that ended after the copy was made is no lost one: its job does not run a second time, and its result comes home', async () => {
  let isAsleep = false;
  // Heron has heard the end and still fetches the files when the queue forgets them.
  const { clock, place, queue, heron, anvil } = await two({ heron: { suffers: 'loss', ways: () => isAsleep ? 'nobody' : 'whole' } });
  await passes(clock, 5_000);
  const one = heron.types(typed('j1'));
  while (![...anvil.really.values()].some(({ began }) => began > 0)) await passes(clock, 100);
  await passes(clock, 100);
  const older = place.state.rows;
  isAsleep = true;
  await passes(clock, 25_000);
  await queue.close();
  place.state.puts(older);
  assert.equal(typeof await place.begin(), 'object');
  await passes(clock, 60_000);
  isAsleep = false;
  const over = await passing(clock, one.over);
  await passes(clock, 60_000);
  assert.deepEqual([...anvil.really.values()].map(({ began }) => began), [1], JSON.stringify(over));
  assert.equal(one.text([...anvil.really.keys()][0] as never), printedBy(SCRIPT));
  assert.ok(typeof over === 'object' && 'what' in over && over.how === 'ran' && over.lacks === 'output', 'and it says that some of it may be missing');
});

/** Anvil has told the queue how `j1` ended, and Heron sleeps since it began. Then the queue goes on from one of the states that lay on its disk until then. */
async function evening(which: (copies: readonly ReadonlyMap<string, string>[]) => ReadonlyMap<string, string>, of_client = false, vanishes: readonly number[] = []) {
  let isAsleep = false;
  const world = await two({ heron: { ways: () => isAsleep ? 'nobody' : { slow: 20 } }, anvil: { ways: () => ({ slow: 20 }), vanishes } });
  const { clock, place, queue, heron, anvil } = world;
  const copies = [new Map(place.state.rows)];
  const job = typed('j1');
  const one = heron.types({ ...job, found: { ...job.found, of_client } });
  const began = () => [...anvil.really.values()].map((run) => run.began);
  while (!began().some((times) => times > 0)) { await passes(clock, 10); if (JSON.stringify([...place.state.rows]) !== JSON.stringify([...copies.at(-1) ?? []])) copies.push(new Map(place.state.rows)); }
  isAsleep = true;
  await passes(clock, 60_000);
  await queue.close();
  place.state.puts(new Map(which(copies)));
  const from = anvil.receivers[0]?.steps() ?? 0;
  assert.equal(typeof await place.begin(), 'object');
  await passes(clock, 3_000);
  isAsleep = false;
  const over = await passing(clock, one.over);
  await passes(clock, 60_000);
  assert.ok(typeof over === 'object' && 'what' in over && over.how === 'ran', JSON.stringify(over));
  const home = 'run' in over ? over.run : undefined;
  return { copies: copies.length, began: began(), text: one.text(([...anvil.really.keys()].find((run) => run === home) ?? [...anvil.really.keys()].at(-1)) as never), moments: (anvil.receivers[0]?.moments() ?? []).filter((step) => step >= from), receivers: anvil.receivers.length };
}

test('whichever older state the queue goes on from, or from none, a job whose end it had heard comes home and does not run again', async () => {
  const { copies } = await evening((all) => all.at(-1) ?? new Map());
  assert.ok(copies > 4, `${copies} copies`);
  for (let nth = 0; nth < copies; nth += 1) {
    const { began, text } = await evening((all) => all[nth] ?? new Map());
    assert.deepEqual([began, text], [[1], printedBy(SCRIPT)], `copy ${nth}`);
  }
  const { began, text } = await evening(() => new Map());
  assert.deepEqual([began, text], [[1], printedBy(SCRIPT)], 'nothing is left');
});

test("nothing of a client's job is left to give, so that one runs again", async () => {
  const { began, text } = await evening((all) => all[1] ?? new Map(), true);
  assert.deepEqual([began, text], [[1, 1], printedBy(SCRIPT)]);
});

test('a receiver that vanishes at any step while it is asked loses nothing of what it has heard', async () => {
  const { moments: [from = 0, ...later] } = await evening((all) => all[1] ?? new Map());
  for (const step of [from, ...later.filter((one) => one < from + 24)]) {
    const { began, text, receivers } = await evening((all) => all[1] ?? new Map(), false, [step]);
    assert.deepEqual([began, text, receivers], [[1], printedBy(SCRIPT), 2], `vanishes at ${step}`);
  }
});
