// A client's code on a computer where it was not typed.
import assert from 'node:assert/strict';
import test from 'node:test';
import { passes, passing } from '../../../sim/things/passing.ts';
import { COMPUTES, printedBy, SCRIPT, two, typed } from '../../driver/two.ts';

/** The queue answers a look no later than that, and only its answer says that it has the result. */
const HEARD = 60_000;
const ofClient = (mark: string, of_client = true) => { const job = typed(mark); return { ...job, found: { ...job.found, of_client } }; };
const HOUR = 3_600_000;
/** All computers sleep, so this takes no time. */
async function later(clock: Awaited<ReturnType<typeof two>>['clock'], ms: number): Promise<void> { clock.sleeps(ms); await passes(clock, 20_000); }
const leaves = ({ really }: { readonly really: ReadonlyMap<unknown, { readonly job?: { readonly leaves_nothing: boolean } }> }) => [...really.values()].map(({ job }) => job?.leaves_nothing);

test('its worker is told to leave nothing, and output and files go once the queue has them', async () => {
  for (const of_client of [true, false]) {
    const { clock, heron, anvil } = await two();
    const job = heron.types(ofClient('j1', of_client));
    const over = await passing(clock, job.over);
    assert.ok(typeof over === 'object' && 'what' in over && over.how === 'ran', JSON.stringify(over));
    await passes(clock, HEARD);
    const [run] = anvil.really.keys();
    assert.deepEqual([leaves(anvil), job.text(run as never), over.files !== null && 'count' in over.files && over.files.count], [[of_client], printedBy(SCRIPT), 2]);
    assert.deepEqual([anvil.shelf.names().length, heron.shelf.names().length], [of_client ? 0 : 2, 2], 'where it was typed it stays for its day');
  }
});
test('where it was typed a client is like anybody', async () => {
  const { clock, heron } = await two({ heron: { facts: COMPUTES }, anvil: { facts: { ...COMPUTES, cores: 0 } } });
  await passing(clock, heron.types(ofClient('j1')).over);
  await passes(clock, 10_000);
  assert.deepEqual([leaves(heron), heron.shelf.names().length], [[false], 3]);
});
test('its output goes also when the receiver vanishes at any step after the end', async () => {
  const whole = await two();
  await passing(whole.clock, whole.heron.types(ofClient('j1')).over);
  const steps = () => whole.anvil.receivers[0]?.steps() ?? 0;
  const over = steps();
  for (let waits = 0; waits < HEARD && whole.anvil.shelf.names().length; waits += 100) await passes(whole.clock, 100);
  const gone = steps();
  assert.ok(gone > over && gone < over + 40, `over at ${over}, gone at ${gone}`);
  for (const step of whole.anvil.receivers[0]?.moments() ?? []) {
    if (step < over - 12 || step > gone) continue;
    const { clock, heron, anvil } = await two({ anvil: { vanishes: [step] } });
    const said = await passing(clock, heron.types(ofClient('j1')).over);
    assert.ok(typeof said === 'object' && 'what' in said && said.how === 'ran', `${step}: ${JSON.stringify(said)}`);
    await passes(clock, HEARD + 20_000);
    assert.deepEqual([anvil.shelf.names(), [...anvil.really.values()].map(({ began }) => began)], [[], [1]], `vanishes at ${step}`);
  }
});
test('what a dead worker has left is cleared when a receiver begins and after each run, and again after a minute when nothing answered', async () => {
  const { clock, heron, anvil } = await two({ anvil: { stuck: 2 } });
  await passes(clock, 1_000);
  assert.equal(anvil.clears.length, 1);
  await passing(clock, heron.types(ofClient('j1')).over);
  const [, second = 0] = anvil.clears;
  assert.deepEqual([anvil.clears.length, second > 0], [2, true]);
  await passes(clock, 59_000);
  assert.equal(anvil.clears.length, 2);
  await passes(clock, 2_000);
  assert.deepEqual(anvil.clears.slice(1), [second, second + 60_000]);
});
test('a client gets all files, also when fetching them takes a minute or their computer sleeps for two minutes in the middle, and then the queue lets go', async () => {
  for (const sleeps of [false, true]) {
    let [isAsleep, asked] = [false, 0];
    const { clock, place, heron } = await two({ heron: { ways: () => isAsleep ? 'nobody' : 'whole', async refuses(word) {
      if (word !== 'fileDown') return null;
      asked += 1;
      if (sleeps && asked === 1) isAsleep = true;
      if (!sleeps) await clock.until(clock.now() + 25_000);
      return null;
    } } });
    const job = heron.types(ofClient('j1'));
    if (sleeps) { while (!isAsleep) await passes(clock, 100); await passes(clock, 2 * HEARD); isAsleep = false; }
    const over = await passing(clock, job.over);
    assert.ok(typeof over === 'object' && 'what' in over, JSON.stringify(over));
    assert.deepEqual([over.how, over.lacks, over.files && 'count' in over.files && over.files.count], ['ran', null, 2], `sleeps: ${sleeps}`);
    await passes(clock, 3 * HEARD);
    assert.deepEqual(place.shelf.names(), []);
  }
});
test('a client who types the same where it runs gets all of it too', async () => {
  const { clock, place, heron, anvil } = await two({ script: { ...SCRIPT, exit: 0, steps: [...SCRIPT.steps, { rest: 20_000 }] } });
  const same = (mark: string) => { const job = ofClient(mark); return { ...job, found: { ...job.found, remember: true } }; };
  const first = heron.types(same('j1'));
  while (!first.states().includes('begun')) await passes(clock, 100);
  const jobs = [first, anvil.types(same('j2'))];
  for (const job of jobs) {
    const over = await passing(clock, job.over);
    assert.ok(typeof over === 'object' && 'what' in over, JSON.stringify(over));
    assert.deepEqual([over.how, over.lacks, over.files && 'count' in over.files && over.files.count, job.text([...anvil.really.keys()][0] as never)], ['ran', null, 2, printedBy(SCRIPT)]);
  }
  assert.equal(anvil.really.size, 1);
  await passes(clock, 4 * HEARD);
  assert.deepEqual([place.shelf.names(), anvil.shelf.names().map((one) => one.split('/')[2])], [[], ['home', 'output']]);
});
test('while the computer that typed the job stays away, the one that ran it has nothing, and the queue lets go within a day', async () => {
  let isAway = false;
  const { clock, place, heron, anvil } = await two({ heron: { ways: () => isAway ? 'nobody' : 'whole' } });
  void heron.types(ofClient('j1')).over;
  while (!anvil.really.size) await passes(clock, 100);
  isAway = true;
  await passes(clock, 5 * HEARD);
  assert.deepEqual([anvil.shelf.names(), place.shelf.names().length > 0], [[], true]);
  await later(clock, 24 * HOUR - 4 * HEARD);
  assert.deepEqual([anvil.shelf.names(), place.shelf.names()], [[], []]);
});
test('while the queue stays away, the computer that ran it keeps the output for a day at the latest, and then the job counts as lost', async () => {
  for (const of_client of [true, false]) {
    const { clock, place, queue, heron, anvil } = await two();
    const job = heron.types(ofClient('j1', of_client));
    while (!job.states().includes('begun')) await passes(clock, 100);
    await queue.close();
    await passes(clock, HEARD);
    const [run] = anvil.really.keys();
    assert.deepEqual([anvil.groups.size, anvil.shelf.names().length], [0, 2]);
    await later(clock, 23 * HOUR);
    assert.equal(anvil.shelf.names().length, 2, 'the queue may still come back');
    await later(clock, HOUR - HEARD);
    assert.equal(anvil.shelf.names().length, of_client ? 0 : 2);
    await place.begin();
    const over = await passing(clock, job.over);
    assert.ok(typeof over === 'object' && 'what' in over && over.how === 'ran', JSON.stringify(over));
    assert.deepEqual([anvil.really.size, anvil.really.get(run as never)?.began], [of_client ? 2 : 1, 1], 'it runs once more, under another name');
  }
});
