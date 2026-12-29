// A computer that goes out of its queue for good, through the receivers and the queue that ship.
import assert from 'node:assert/strict';
import test from 'node:test';
import { inventedSettings } from '../../../sim/ports/talk/settings.ts';
import { passes, passing } from '../../../sim/things/passing.ts';
import { ANVIL, HERON } from '../../../sim/worlds/two-computers.ts';
import { toOwnQueue, withoutQueue, type Order } from '../../../src/talk/offers.ts';
import { COMPUTES, SCRIPT, two, typed } from '../../driver/two.ts';

/** So long a job takes from the moment that a receiver has it. */
const LASTS = 18_000;
const LEAVE: Order = { do: 'leave', of: null };
const OUT: Order = { do: 'out', of: null, until: null, as: null, because: null };
const FILE = '{"form":1,"name":"Anvil","cores":8,"server":{"address":"kettle.example.com:4600"}}';

/** Anvil, whose `computer.json` names the queue until `forgets`. Once `way.is` says `never`, the queue lets it in and answers nothing. */
async function world(file = FILE) {
  const [on, way] = [{ file }, { is: 'whole' as 'whole' | 'never' }];
  const all = await two({ anvil: { lies: () => on.file, ways: () => way.is } });
  const settings = inventedSettings(() => on.file, (text) => { on.file = text; });
  await passes(all.clock, 5_000);
  const kept = () => [...all.place.state.rows.keys()].filter((row) => row.startsWith('computer ')).map((row) => row.slice('computer '.length));
  return { ...all, on, way, kept, orders: (order: Order) => passing(all.clock, all.anvil.command.order(order)), async forgets() { assert.equal(await settings.write(withoutQueue(on.file) ?? ''), 'kept'); } };
}
const how = (over: unknown) => typeof over === 'object' && over !== null && 'how' in over ? over.how : JSON.stringify(over);

test('a computer that has left runs its jobs in a line of its own, and the pause that it had in the queue is gone', async () => {
  const { clock, anvil, kept, orders, forgets, on } = await world();
  assert.deepEqual([kept(), await orders(OUT), await orders(LEAVE), kept()], [[HERON, ANVIL], 'done', { whom: [ANVIL] }, [HERON]]);
  await forgets();
  assert.deepEqual(JSON.parse(on.file), { form: 1, name: 'Anvil', cores: 8 });
  await passes(clock, 20_000);
  assert.deepEqual(anvil.stopped, ['new-settings']);
  assert.equal(how(await passing(clock, anvil.types(typed('a1')).over)), 'ran');
  assert.deepEqual(kept(), [HERON]);
});
test('while a job that was typed there waits, or one of another computer runs there, it stays', async () => {
  const { clock, heron, anvil, kept, orders } = await world();
  const theirs = heron.types(typed('h1'));
  while (!anvil.really.size) await passes(clock, 100);
  assert.deepEqual(await orders(LEAVE), { refused: 'has-jobs', jobs: 1 });
  const mine = anvil.types(typed('a1'));
  await passes(clock, 100);
  assert.deepEqual(await orders(LEAVE), { refused: 'has-jobs', jobs: 2 });
  assert.deepEqual([how(await passing(clock, theirs.over)), how(await passing(clock, mine.over))], ['ran', 'ran']);
  await passes(clock, 30_000);
  assert.deepEqual([await orders(LEAVE), kept()], ['done', [HERON]]);
});
/** Anvil shares its processor with Heron, which stands for both. */
const IN_GROUP = JSON.stringify({ ...JSON.parse(FILE), group: { name: 'Desk', cores: 8, alone: HERON } });
test('a job that is typed right after its computer has left runs at once, also in a group for which another one stands', async () => {
  for (const file of [FILE, IN_GROUP]) for (const isSilent of [false, true]) for (const after of [0, 1_000, 5_000]) {
    const { clock, queue, anvil, on, orders, forgets } = await world(file);
    if (isSilent) { await queue.close(); await passes(clock, 60_000); }
    assert.equal(await orders(LEAVE), isSilent ? 'later' : 'done');
    await forgets();
    await passes(clock, after);
    const from = clock.now();
    const job = anvil.types(typed('a1'));
    assert.equal(how(await passing(clock, job.over)), 'ran', on.file);
    assert.ok(clock.now() - from < LASTS + 5_000, `${clock.now() - from} ms`);
  }
});
test('a job that is typed while its computer leaves waits for the answer, and one that comes to the receiver before keeps it there', async () => {
  const { clock, anvil, way, forgets } = await world(IN_GROUP);
  way.is = 'never';
  const left = anvil.command.order(LEAVE);
  await passes(clock, 1_000);
  const job = anvil.types(typed('a1'));
  assert.deepEqual([await passing(clock, left), job.said], ['later', []]);
  const next = anvil.types(typed('a2'));
  await passes(clock, 2_000);
  assert.deepEqual([job.said, next.said], [[], []], 'nobody has it before the file names no queue any more');
  await forgets();
  assert.equal(how(await passing(clock, next.over)), 'ran');
  assert.equal(how(await passing(clock, job.over)), 'ran');
  const early = await world();
  const first = early.anvil.types(typed('a1'));
  assert.deepEqual(await early.orders(LEAVE), { refused: 'has-jobs', jobs: 1 });
  assert.equal(how(await passing(early.clock, first.over)), 'ran');
});
test('a computer whose file still names the queue after it has left is asked for again, and does not wait for ever', async () => {
  const { clock, anvil, orders } = await world();
  assert.equal(await orders(LEAVE), 'done');
  await passes(clock, 9_000);
  assert.deepEqual(anvil.stopped, []);
  await passes(clock, 2_000);
  assert.deepEqual(anvil.stopped, ['new-settings']);
});
test('a job that has ended while the queue was silent holds nobody there, and neither does it hold a receiver whose file names no queue any more', async () => {
  const { clock, queue, anvil, orders, forgets } = await world();
  await queue.close();
  await passes(clock, 60_000);
  assert.equal(how(await passing(clock, anvil.types(typed('a1')).over)), 'ran');
  assert.equal(await orders(LEAVE), 'later');
  const byHand = await world();
  await byHand.queue.close();
  await passes(byHand.clock, 60_000);
  assert.equal(how(await passing(byHand.clock, byHand.anvil.types(typed('a1')).over)), 'ran');
  await byHand.forgets();
  await passes(byHand.clock, 30_000);
  assert.deepEqual(byHand.anvil.stopped, ['new-settings']);
  await forgets();
  await passes(clock, 30_000);
  assert.equal(how(await passing(clock, anvil.types(typed('a2')).over)), 'ran');
});
test('a computer that has left before its queue confirmed the end of a job is there again once its file names the queue, and after a day nothing of that job stays', async () => {
  for (const isBack of [true, false]) for (const isSilent of [true, false]) {
    const { clock, queue, heron, anvil, place, on, kept, orders, forgets } = await world();
    if (isSilent) { await queue.close(); await passes(clock, 60_000); }
    assert.equal(how(await passing(clock, (isSilent ? anvil : heron).types(typed('a1')).over)), 'ran');
    assert.equal(anvil.really.size, 1);
    assert.equal(await orders(LEAVE), isSilent ? 'later' : 'done');
    await forgets();
    await passes(clock, 60_000);
    assert.deepEqual(anvil.stopped, ['new-settings']);
    const runs = () => [...anvil.state.rows.keys()].filter((row) => row.startsWith('beside taken/')).length;
    assert.equal(runs(), 1);
    if (!isBack) {
      clock.sleeps(31 * 60 * 60_000);
      await passes(clock, 20_000);
      assert.equal(runs(), 0);
      continue;
    }
    if (isSilent) await place.begin();
    place.lists(ANVIL);
    on.file = FILE;
    await passes(clock, 60_000);
    assert.deepEqual([anvil.stopped, kept()], [['new-settings', 'new-settings'], [HERON, ANVIL]]);
  }
});
test('a queue that is silent, or that has let go of it already, holds no computer', async () => {
  const silent = await world();
  await silent.queue.close();
  assert.equal(await silent.orders(LEAVE), 'later');
  await passes(silent.clock, 60_000);
  assert.equal(await silent.orders(LEAVE), 'later', 'also once its own line decides');
  const mine = silent.anvil.types(typed('a1'));
  await passes(silent.clock, 100);
  assert.deepEqual(await silent.orders(LEAVE), { refused: 'has-jobs', jobs: 1 }, 'its own jobs hold it all the same');
  assert.equal(how(await passing(silent.clock, mine.over)), 'ran');
  const paused = await world();
  await paused.queue.close();
  assert.deepEqual([await paused.orders(OUT), await paused.orders(LEAVE)], ['later', { whom: [ANVIL], later: true }], 'its pause ends all the same');
  const mute = await world();
  mute.way.is = 'never';
  const from = mute.clock.now();
  assert.equal(await mute.orders(LEAVE), 'later', 'it lets the computer in and says nothing');
  assert.ok(mute.clock.now() - from < 5_000, 'the command waits for five seconds');
  const twice = await world();
  assert.deepEqual([await twice.orders(LEAVE), await twice.orders(LEAVE)], ['done', 'later'], 'as when the command was cut before it changed the file');
});
test('a computer that was let go of while it slept ends a job of which only the queue knows, and does not run it again when it is back', async () => {
  for (const cores of [1, 0]) for (const isBack of [false, true]) {
    const way = { is: 'whole' as 'whole' | 'nobody' };
    const all = await two({ script: { ...SCRIPT, steps: [{ rest: 60_000 }] }, heron: { ...cores && { facts: { ...COMPUTES, cores } }, ways: () => way.is } });
    const { clock, place, heron, anvil } = all;
    await passes(clock, 5_000);
    // What the queue gives to nobody before Heron is away waits there for ever, because Heron cannot run it.
    if (!cores) assert.equal(await passing(clock, anvil.command.order(OUT)), 'done');
    const job = heron.types(typed('h1'));
    const ends: Awaited<typeof job.over>[] = [];
    void job.over.then((over) => { ends.push(over); });
    await passes(clock, cores ? 15_000 : 1_000);
    way.is = 'nobody';
    // A look that is under way still hears to whom the job goes.
    if (!cores) { await passes(clock, 60_000); assert.equal(await passing(clock, anvil.command.order({ do: 'in', of: null, as: null })), 'done'); }
    const kettle = toOwnQueue(place.here, place.port);
    let left: unknown;
    for (let nth = 0; nth < 60 && left !== 'done'; nth += 1) { await passes(clock, 5_000); left = await passing(clock, kettle.order({ do: 'leave', of: HERON })); }
    assert.equal(left, 'done');
    way.is = 'whole';
    await passes(clock, 10 * 60_000);
    assert.equal(ends.length, 0, 'somebody may still mend the key');
    if (isBack) {
      place.lists(HERON);
      await passes(clock, 5 * 60_000);
      assert.deepEqual([ends.map(how), anvil.really.size, heron.really.size], [['ran'], 1, 0], 'the queue has kept the result for it');
      continue;
    }
    await passes(clock, 25 * 60_000);
    const [over] = ends;
    assert.ok(typeof over === 'object' && 'what' in over, JSON.stringify(over));
    assert.deepEqual([over.how, over.why, over.on, over.exit], ['did-not-run', 'let-go', null, null]);
    place.lists(HERON);
    await passes(clock, 10 * 60_000);
    assert.deepEqual([anvil.really.size, heron.really.size], [1, 0]);
    assert.equal(await passing(clock, heron.command.order(LEAVE)), 'done', 'and it may leave');
  }
});
test('from a computer that is in the queue nobody lets go of another one', async () => {
  const { clock, anvil, place } = await two();
  await passes(clock, 5_000);
  assert.deepEqual([await passing(clock, anvil.command.order({ do: 'leave', of: HERON })), place.keyed()], [{ refused: 'may-not-steer' }, [HERON, ANVIL]]);
});
