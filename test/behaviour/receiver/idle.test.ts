// A receiver that a command has started on a computer alone, and that goes when nobody needs it.
import assert from 'node:assert/strict';
import test from 'node:test';
import { inventedClock } from '../../../sim/things/clock.ts';
import { passes, passing } from '../../../sim/things/passing.ts';
import { computerIn, type Computer } from '../../../sim/things/receiving.ts';
import { ANVIL } from '../../../sim/worlds/two-computers.ts';
import type { Over, Refusal, Unsure } from '../../../src/talk/offers.ts';
import { COMPUTES, networkless, SCRIPT, two, typed } from '../../driver/two.ts';

const LONG = { ...SCRIPT, steps: [{ rest: 300_000 }] };
function alone(more: Partial<Computer> = {}) {
  const clock = inventedClock();
  return { clock, anvil: computerIn(networkless, clock, ANVIL, { facts: { ...COMPUTES, areas: null }, script: SCRIPT, alone: true, leaves: true, ...more }) };
}
const ran = (over: Over | Refusal | Unsure | 'no answer') => typeof over === 'object' && 'what' in over ? over.how : JSON.stringify(over);

test('it goes a minute after the last job, and whoever asks later starts the next one, which still knows the job', async () => {
  const { clock, anvil } = alone();
  assert.equal(ran(await passing(clock, anvil.types(typed('a1')).over)), 'ran');
  await passes(clock, 50_000);
  assert.deepEqual(anvil.stopped, []);
  await passes(clock, 20_000);
  assert.deepEqual([anvil.stopped, await anvil.knocks()], [['idle'], 'nobody']);
  await passes(clock, 3_600_000);
  assert.equal(anvil.receivers.length, 1, 'nothing starts one but a command');
  const heard: string[] = [];
  const again = await passing(clock, anvil.command.follow({ number: '1' as never }, null, (said) => { if (said.what === 'printed') heard.push(new TextDecoder().decode(said.bytes)); }));
  assert.deepEqual([ran(again), heard.length > 0, anvil.receivers.length], ['ran', true, 2]);
  assert.equal((await anvil.record.since(0)).length, 1);
});
test('it stays while a job runs or waits, although its commands have gone', async () => {
  const { clock, anvil } = alone({ script: LONG, facts: { ...COMPUTES, cores: 1, areas: null }, commands: (nth) => nth < 2 ? { cut: 'down', after: 40 } : 'nobody' });
  assert.deepEqual(await passing(clock, Promise.all([anvil.types(typed('a1')).over, anvil.types(typed('a2')).over])), [{ unsure: null }, { unsure: null }]);
  await passes(clock, 400_000);
  assert.deepEqual([anvil.stopped, anvil.groups.size], [[], 1], 'the second one runs');
  await passes(clock, 400_000);
  assert.deepEqual([anvil.stopped, [...anvil.really.values()].map(({ began }) => began)], [['idle'], [1, 1]]);
});
test('a command that comes at any moment while it goes is served, and its job runs once', async () => {
  const whole = alone();
  await passing(whole.clock, whole.anvil.types(typed('a1')).over);
  while (!whole.anvil.stopped.length) await passes(whole.clock, 100);
  const goes = whole.clock.now();
  for (let at = goes - 1_000; at <= goes + 400; at += 50) {
    const { clock, anvil } = alone();
    await passing(clock, anvil.types(typed('a1')).over);
    await passes(clock, at - clock.now());
    const before = clock.now();
    const next = anvil.types(typed('a2'));
    assert.equal(ran(await passing(clock, next.over)), 'ran', `${at - goes}`);
    assert.ok(clock.now() - before < 30_000, `${at - goes}: ${clock.now() - before}`);
    assert.deepEqual([...anvil.really.values()].map(({ began }) => began), [1, 1], `${at - goes}`);
  }
});
test('one that comes while the last one has closed its door and still has the line waits for it', async () => {
  const { clock, anvil } = alone({ lies: () => '{"cores":8}' });
  const kept = await anvil.state.keeper.open();
  assert.ok(typeof kept === 'object');
  clock.ring(2_000, () => void kept.close());
  assert.equal(ran(await passing(clock, anvil.types(typed('a1')).over)), 'ran');
  assert.deepEqual([anvil.stopped, anvil.receivers.length], [[], 1]);
});
test('in a queue it stays', async () => {
  const { clock, anvil } = await two({ anvil: { leaves: true } });
  await passes(clock, 600_000);
  assert.deepEqual(anvil.stopped, []);
});
test('it goes within seconds when its folder is deleted, also in a queue and with a job that still runs or waits', async () => {
  for (const { clock, anvil } of [alone({ script: LONG }), await two({ anvil: { leaves: true, facts: COMPUTES }, script: LONG })]) {
    void anvil.types(typed('a1')).over;
    void anvil.types(typed('a2')).over;
    await passes(clock, 20_000);
    assert.deepEqual(anvil.stopped, []);
    anvil.folderGoes();
    await passes(clock, 15_000);
    assert.deepEqual(anvil.stopped, ['folder gone']);
  }
});
test('one that cannot begin on a computer alone says so for a minute and goes, and sooner when its folder is deleted', async () => {
  const { clock, anvil } = alone();
  anvil.state.isShut(true);
  await passes(clock, 50_000);
  assert.deepEqual([anvil.stopped, await anvil.knocks()], [[], 'somebody']);
  await passes(clock, 20_000);
  assert.deepEqual([anvil.stopped, await anvil.knocks()], [['idle'], 'nobody']);
  const other = alone();
  other.anvil.state.isShut(true);
  await passes(other.clock, 5_000);
  other.anvil.folderGoes();
  await passes(other.clock, 20_000);
  assert.deepEqual(other.anvil.stopped, ['folder gone']);
});
test('the one of a service stays when its folder is deleted, because the system would only start it again', async () => {
  const { clock, anvil } = await two();
  await passes(clock, 5_000);
  anvil.folderGoes();
  await passes(clock, 60_000);
  assert.deepEqual(anvil.stopped, []);
});

/** The receiver that a command has started in a queue has a job, and then the service comes. */
async function served(again = true) {
  const { clock, heron, anvil } = await two({ anvil: { leaves: true, facts: COMPUTES }, script: LONG });
  const over = heron.types(typed('a1')).over;
  while (!anvil.really.size) await passes(clock, 100);
  anvil.serves(again);
  await passes(clock, 60_000);
  return { clock, heron, anvil, over };
}
const begun = ({ really }: ReturnType<typeof computerIn>) => [...really.values()].map(({ began }) => began);
test('in a queue it makes way for the one of the service, once its job is over, and that one waits and does not end over and over', async () => {
  const { clock, heron, anvil, over } = await served();
  assert.deepEqual([anvil.stopped, anvil.receivers.map((one) => one.alive())], [[], [true, true]]);
  assert.equal(ran(await passing(clock, over)), 'ran');
  await passes(clock, 60_000);
  assert.deepEqual([anvil.stopped, anvil.receivers.map((one) => one.alive())], [['idle'], [false, true]]);
  assert.equal(ran(await passing(clock, heron.types(typed('a2')).over)), 'ran');
  await passes(clock, 600_000);
  assert.deepEqual([anvil.stopped, anvil.receivers.length, begun(anvil)], [['idle'], 2, [1, 1]]);
});
test('the one of the service waits a while longer when the other has gone and still has the line', async () => {
  const { clock, anvil, over } = await served();
  assert.equal(ran(await passing(clock, over)), 'ran');
  while (!anvil.stopped.length) await passes(clock, 50);
  const kept = await anvil.state.keeper.open();
  assert.ok(typeof kept === 'object');
  clock.ring(clock.now() + 2_000, () => void kept.close());
  await passes(clock, 60_000);
  assert.deepEqual([anvil.stopped, anvil.receivers.map((one) => one.alive())], [['idle'], [false, true]]);
});
test('it stays in its queue when the one of the service has gone again before', async () => {
  const { clock, anvil, over } = await served(false);
  anvil.receivers.at(-1)?.end();
  assert.equal(ran(await passing(clock, over)), 'ran');
  await passes(clock, 60_000);
  assert.equal(anvil.receivers[0]?.alive(), true);
});
test('the one of a service makes way for nobody', async () => {
  const { clock, anvil } = await two({ anvil: { facts: COMPUTES } });
  await passes(clock, 5_000);
  anvil.serves();
  await passes(clock, 20_000);
  assert.deepEqual([anvil.receivers[0]?.alive(), anvil.stopped[0]], [true, 'held']);
});

test('while the service begins anew a command waits for it and starts none of its own', async () => {
  const clock = inventedClock();
  const anvil = computerIn(networkless, clock, ANVIL, { facts: { ...COMPUTES, areas: null }, script: SCRIPT, alone: true });
  await passes(clock, 5_000);
  anvil.receivers.at(-1)?.end();
  assert.equal(ran(await passing(clock, anvil.types(typed('a1')).over)), 'ran');
  await passes(clock, 600_000);
  assert.deepEqual([anvil.stopped, anvil.receivers.length], [[], 2]);
});
test('a command goes on with a receiver of its own when the service does not come, and the job runs once', async () => {
  const { clock, anvil } = alone({ keeps: () => true });
  await passes(clock, 5_000);
  anvil.receivers.at(-1)?.end();
  const { over } = anvil.types(typed('a1'));
  await passes(clock, 14_000);
  assert.equal(anvil.receivers.length, 1);
  await passes(clock, 2_000);
  assert.equal(anvil.receivers.length, 2);
  assert.equal(ran(await passing(clock, over)), 'ran');
  assert.deepEqual([anvil.receivers.length, begun(anvil)], [2, [1]]);
});
