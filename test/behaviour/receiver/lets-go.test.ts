// What a run brought up to the queue goes from the computer where it ran, and nothing is lost by that.
import assert from 'node:assert/strict';
import test from 'node:test';
import { passes, passing } from '../../../sim/things/passing.ts';
import type { Over, Refusal, Unsure } from '../../../src/talk/offers.ts';
import { COMPUTES, printedBy, SCRIPT, two, typed } from '../../driver/two.ts';

const [MINUTE, GB] = [60_000, 1024 ** 3];
const GREEN = { ...SCRIPT, exit: 0 };
/** Long enough that whoever loses the network while it runs does not hear its end. */
const LONG = { ...SCRIPT, steps: [...SCRIPT.steps, { rest: 120_000 }, { print: 'out' as const, text: 'low tide\n' }] };
type World = Awaited<ReturnType<typeof two>>;
const kindsOf = ({ shelf }: World['anvil']) => shelf.names().map((one) => one.split('/')[2]);
const filesOf = (over: Over | Refusal | Unsure | 'no answer') => { assert.ok(typeof over === 'object' && 'what' in over, JSON.stringify(over)); return [over.how, over.lacks, over.files && 'count' in over.files ? over.files.count : over.files]; };
const begansOf = ({ really }: World['anvil']) => [...really.values()].map(({ began }) => began);

test('output and files go some minutes after the queue has them, and at once while the disk has little room', async () => {
  const { clock, heron, anvil } = await two();
  assert.deepEqual(filesOf(await passing(clock, heron.types(typed('j1')).over)), ['ran', null, 2]);
  await passes(clock, 9 * MINUTE);
  assert.equal(anvil.shelf.names().length, 2, 'a queue that has just lost its state still gets them');
  await passes(clock, 2 * MINUTE);
  assert.deepEqual(anvil.shelf.names(), []);
  anvil.shelf.leaves(39 * GB);
  await passing(clock, heron.types(typed('j2')).over);
  await passes(clock, MINUTE);
  assert.deepEqual(anvil.shelf.names(), []);
});
test('the output of a job that brought no files stays for its day, but not while the disk has little room', async () => {
  const { clock, heron, anvil } = await two({ script: { ...SCRIPT, made: [] } });
  await passing(clock, heron.types(typed('j1')).over);
  await passes(clock, 30 * MINUTE);
  assert.deepEqual(kindsOf(anvil), ['output']);
  anvil.shelf.leaves(39 * GB);
  await passes(clock, MINUTE);
  assert.deepEqual(kindsOf(anvil), []);
});
test('what the queue does not have, or what was typed on this very computer, stays also without room', async () => {
  const away = await two();
  const job = away.heron.types(typed('j1'));
  while (!job.states().includes('begun')) await passes(away.clock, 100);
  await away.queue.close();
  away.anvil.shelf.leaves(39 * GB);
  await passes(away.clock, 30 * MINUTE);
  assert.equal(away.anvil.shelf.names().length, 2);
  await away.place.begin();
  assert.deepEqual([filesOf(await passing(away.clock, job.over)), begansOf(away.anvil)], [['ran', null, 2], [1]]);

  const home = await two({ heron: { facts: COMPUTES }, anvil: { facts: { ...COMPUTES, cores: 0 } } });
  await passing(home.clock, home.heron.types(typed('j1')).over);
  const lay = home.heron.shelf.names();
  home.heron.shelf.leaves(39 * GB);
  await passes(home.clock, 30 * MINUTE);
  assert.deepEqual([home.heron.shelf.names(), lay.length], [lay, 3]);
});
test('a queue that has lost its state after that has the job run again, and whoever typed it gets all', async () => {
  for (const isEmpty of [true, false]) {
    let isAsleep = false;
    const { clock, place, queue, heron, anvil } = await two({ script: LONG, heron: { ways: () => isAsleep ? 'nobody' : 'whole' } });
    const one = heron.types(typed('j1'));
    while (!one.states().includes('begun')) await passes(clock, 100);
    const older = isEmpty ? new Map() : place.state.rows;
    isAsleep = true;
    await passes(clock, 14 * MINUTE);
    assert.deepEqual(anvil.shelf.names(), []);
    await queue.close();
    place.state.puts(older);
    assert.equal(typeof await place.begin(), 'object');
    await passes(clock, 10_000);
    isAsleep = false;
    const over = await passing(clock, one.over);
    const [first, second] = [...anvil.really.keys()];
    assert.deepEqual([filesOf(over), begansOf(anvil), first !== second], [['ran', null, 2], [1, 1], true]);
    assert.ok(one.text(second as never).endsWith(printedBy(LONG)), one.text(second as never));
  }
});
test('the receiver may end at any step while it lets go: all goes, and nothing runs again', async () => {
  const whole = await two();
  await passing(whole.clock, whole.heron.types(typed('j1')).over);
  await passes(whole.clock, 9 * MINUTE + 30_000);
  const from = whole.anvil.receivers[0]?.steps() ?? 0;
  while (whole.anvil.shelf.names().length) await passes(whole.clock, 100);
  const to = whole.anvil.receivers[0]?.steps() ?? 0;
  const steps = (whole.anvil.receivers[0]?.moments() ?? []).filter((step) => step > to - 12 && step <= to + 2);
  assert.ok(steps.length > 2 && from < to, `${from} to ${to}`);
  for (const step of steps) {
    const { clock, heron, anvil } = await two({ anvil: { vanishes: [step] } });
    await passing(clock, heron.types(typed('j1')).over);
    await passes(clock, 13 * MINUTE);
    assert.deepEqual([anvil.receivers.length, anvil.shelf.names(), begansOf(anvil)], [2, [], [1]], `vanishes at ${step}`);
  }
});
test('the same command typed later where the first one ran gets output and files from the queue', async () => {
  const { clock, heron, anvil } = await two({ script: GREEN });
  const same = (mark: string) => { const job = typed(mark); return { ...job, found: { ...job.found, remember: true } }; };
  await passing(clock, heron.types(same('j1')).over);
  await passes(clock, 11 * MINUTE);
  assert.deepEqual(anvil.shelf.names(), []);
  const second = anvil.types(same('j2'));
  assert.deepEqual(filesOf(await passing(clock, second.over)), ['ran', null, 2]);
  assert.deepEqual([begansOf(anvil), second.text([...anvil.really.keys()][0] as never)], [[1], printedBy(GREEN)]);
});
