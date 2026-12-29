import assert from 'node:assert/strict';
import test from 'node:test';
import type { Name } from '../../../src/shared/domain/texts.ts';
import type { Order } from '../../../src/talk/offers.ts';
import { passes, passing } from '../../../sim/things/passing.ts';
import { ANVIL, HERON, KETTLE, mark, name } from '../../../sim/worlds/two-computers.ts';
import { desk } from '../../driver/desk.ts';
import { begun, FACTS, job, LAPTOP, read } from '../../driver/way.ts';

const HOUR = 3_600_000;
const FOR = name('transcription');
const MEETINGS = name('meetings');
const out = (more: Partial<Extract<Order, { do: 'out' }>> = {}): Order => ({ do: 'out', of: null, until: null, as: null, because: null, ...more });
const back = (as: Name | null = null, of: Name | null = null): Order => ({ do: 'in', of, as });
const heldOf = async (queue: Awaited<ReturnType<typeof desk>>, reader = HERON) => (await queue.status(reader)).groups.find((group) => group.name === ANVIL)?.held;

test('a computer takes itself out: what runs goes on, nothing new comes, and it comes back', async () => {
  const queue = await desk();
  await queue.types(HERON, job('j1'));
  const [runs] = await queue.begins(ANVIL);
  assert.ok(runs);
  assert.equal(await queue.asks.order(ANVIL, out()), 'done');
  await queue.types(HERON, job('j2', { same: mark('s2') }, { again: true }));
  assert.deepEqual(await queue.begins(ANVIL), []);
  assert.deepEqual((await queue.status(HERON)).groups.map((group) => group.runs.map(({ number }) => number)), [[1]]);
  assert.deepEqual(await heldOf(queue), [{ by: 'person', why: null, until: null, on: null }]);
  assert.equal(await queue.asks.order(ANVIL, back()), 'done');
  assert.equal((await queue.begins(ANVIL)).length, 1);
  assert.deepEqual(await heldOf(queue), []);
});

test('a program ends only the pause that it began, a person ends all, and a pause ends at its time', async () => {
  const queue = await desk();
  await queue.asks.order(ANVIL, out({ as: MEETINGS, because: FOR, until: queue.clock.now() + HOUR }));
  await queue.asks.order(ANVIL, out({ until: queue.clock.now() + 2 * HOUR }));
  assert.deepEqual((await heldOf(queue))?.map(({ by, why }) => [by, why]), [['program', FOR], ['person', null]]);
  assert.equal(await queue.asks.order(ANVIL, back(name('another'))), 'done');
  assert.equal((await heldOf(queue))?.length, 2);
  await queue.asks.order(ANVIL, back(MEETINGS));
  assert.deepEqual((await heldOf(queue))?.map(({ by }) => by), ['person']);
  await queue.asks.order(ANVIL, out({ as: MEETINGS }));
  await queue.asks.order(ANVIL, back());
  assert.deepEqual(await heldOf(queue), []);
  await queue.asks.order(ANVIL, out({ until: queue.clock.now() + HOUR }));
  await queue.again();
  await queue.later(HOUR - 1_000);
  assert.equal((await heldOf(queue))?.length, 1);
  await queue.later(1_000);
  assert.deepEqual(await heldOf(queue), []);
});

test('nobody steers another computer or the job of another one, unless he sits where the queue is kept', async () => {
  const queue = await desk({ self: KETTLE });
  await queue.types(HERON, job('j1'));
  assert.deepEqual(await queue.asks.order(HERON, out({ of: ANVIL })), { refused: 'may-not-steer' });
  assert.deepEqual(await queue.asks.order(HERON, back(null, ANVIL)), { refused: 'may-not-steer' });
  for (const does of ['cancel', 'first'] as const) assert.deepEqual(await queue.asks.order(ANVIL, { do: does, which: { number: name('1') } }), { refused: 'may-not-steer' });
  assert.equal((await heldOf(queue))?.length, 0);
  assert.equal(await queue.asks.order(KETTLE, out({ of: ANVIL })), 'done');
  assert.equal(await queue.asks.order(KETTLE, { do: 'cancel', which: { mark: mark('j1') } }), 'done');
  assert.ok((await queue.tells(HERON)).some((tell) => tell.tell === 'over' && tell.over.how === 'withdrawn'));
  assert.deepEqual(await queue.asks.order(KETTLE, { do: 'cancel', which: { mark: mark('j1') } }), { refused: 'too-late' });
});

test('of a computer and a job of another area nobody hears more than of one that does not exist', async () => {
  const theirs = { ...FACTS, areas: [name('Osprey Ferries')] };
  const queue = await desk({ computers: [[HERON, LAPTOP], [ANVIL, theirs]] });
  await queue.types(ANVIL, job('j1', { area: name('Osprey Ferries'), may_go: { computers: [ANVIL], rented: false } }));
  for (const which of [ANVIL, name('Nobody')]) {
    assert.deepEqual(await queue.asks.order(HERON, out({ of: which })), { refused: 'unknown-computer' });
    assert.deepEqual(await queue.asks.order(HERON, back(null, which)), { refused: 'unknown-computer' });
  }
  for (const which of [{ number: name('1') }, { mark: mark('j1') }, { number: name('7') }]) assert.deepEqual(await queue.asks.order(HERON, { do: 'cancel', which }), { refused: 'unknown-job' });
});

test('an order that comes from a computer goes for that one when it names none, over the connection too', async () => {
  const { clock, anvil, heron } = await begun();
  await passes(clock, 2_000);
  assert.equal(await passing(clock, anvil.queue.order(out({ as: MEETINGS, because: FOR }))), 'done');
  const said = await passing(clock, heron.queue.status());
  assert.ok(typeof said === 'object' && 'form' in said);
  const { groups } = JSON.parse(read(said.form));
  assert.deepEqual(groups.map(({ name: its, held }: { name: string; held: { by: string; why: string }[] }) => [its, held.map(({ by, why }) => [by, why])]), [[ANVIL, [['program', FOR]]]]);
});

const inGroup = (more: Partial<typeof FACTS> = {}, alone = HERON) => ({ ...FACTS, group: { name: name('Desk'), cores: 8, alone }, ...more });
test('one computer steers another only when that one says itself that the group names it, whoever claims a group', async () => {
  // Heron says that it stands for Anvil and Kettle. Kettle names itself, and Anvil is in no group.
  for (const group of [null, name('Desk')]) {
    const queue = await desk({ computers: [[HERON, inGroup()], [KETTLE, inGroup({}, KETTLE)], [ANVIL, FACTS]] });
    const said = await queue.asks.order(HERON, out({ of: group }));
    assert.deepEqual(said, group === null ? 'done' : { refused: 'may-not-steer' });
    assert.deepEqual(await queue.asks.order(HERON, out({ of: KETTLE })), { refused: 'may-not-steer' });
    assert.deepEqual(await queue.asks.order(HERON, out({ of: ANVIL })), { refused: 'may-not-steer' });
    assert.equal((await heldOf(queue))?.length, 0);
  }
});
test('the one that stands for its group may also order for one of the others alone, and a pause of the group is told once', async () => {
  const queue = await desk({ computers: [[HERON, inGroup()], [ANVIL, inGroup()]] });
  const held = async () => (await queue.status(HERON)).groups[0]?.held;
  assert.deepEqual(await queue.asks.order(HERON, out()), { whom: [HERON, ANVIL] });
  assert.deepEqual(await held(), [{ by: 'person', why: null, until: null, on: null }]);
  assert.deepEqual(await queue.asks.order(HERON, back(null, ANVIL)), { refused: 'of-group', group: name('Desk') });
  assert.equal((await held())?.length, 1);
  await queue.asks.order(HERON, out({ of: ANVIL }));
  assert.equal(await queue.asks.order(HERON, back(null, ANVIL)), 'done');
  await queue.asks.order(HERON, back());
  assert.equal((await held())?.length, 0);
});
test('of a computer of another area whoever takes it out with the group hears no name', async () => {
  const queue = await desk({ computers: [[HERON, inGroup()], [ANVIL, inGroup({ areas: [name('Osprey Ferries')] })]] });
  assert.deepEqual(await queue.asks.order(HERON, out()), { whom: [HERON, null] });
  assert.equal(await queue.asks.order(ANVIL, back()), 'done');
});
