import assert from 'node:assert/strict';
import test from 'node:test';
import type { Facts } from '../../../src/line/offers.ts';
import { ANVIL, AT_HOME, HERON, KETTLE, mark, name } from '../../../sim/worlds/two-computers.ts';
import { inPieces } from '../../../sim/things/talking.ts';
import { CODE, desk } from '../../driver/desk.ts';
import { FACTS, job, LAPTOP } from '../../driver/way.ts';

const FERRIES = name('Osprey Ferries');
const theirs = (facts: Facts): Facts => ({ ...facts, areas: [FERRIES] });
const GABLE = name('Gable');
/** A job of the other area, which lets nobody outside see more than a number of cores. */
const secret = (called: string, more: Parameters<typeof job>[1] = {}) => job(called, { project: name('osprey/booking'), area: FERRIES, may_go: { computers: [KETTLE, GABLE], rented: false }, seen_outside: 'counts', same: mark(`s${called}`), ...more }, { title: name('Booking form'), again: true });
const SECRETS = ['osprey', 'Osprey', 'Booking', 'Gable', '/home/alice', 'npm test'];
const isClean = (some: unknown) => { const all = JSON.stringify(some); assert.deepEqual(SECRETS.filter((one) => all.includes(one)), [], all); };

/** Kettle and Gable belong to a client, Heron and Anvil to Alice. The queue is kept on Anvil. */
async function two() {
  const queue = await desk({ self: ANVIL, computers: [[HERON, LAPTOP], [ANVIL, FACTS], [KETTLE, theirs(LAPTOP)], [GABLE, theirs(FACTS)]] });
  await queue.types(KETTLE, secret('o1'));
  const [run] = await queue.begins(GABLE);
  assert.ok(run);
  return { queue, run };
}

test('work of a hidden area is a number of jobs and cores, and nothing else of it is told: not in the status, a tell or the report', async () => {
  const { queue, run } = await two();
  assert.equal(await queue.asks.order(ANVIL, { do: 'out', of: GABLE, until: null, as: null, because: name('Booking week') }), 'done');
  await queue.types(KETTLE, secret('o2'), null);
  await queue.types(HERON, job('j1'));
  await queue.begins(ANVIL);
  await queue.asks.order(ANVIL, { do: 'out', of: null, until: null, as: null, because: null });
  await queue.types(HERON, job('j2', { same: mark('s2') }, { again: true }));
  const status = await queue.status(HERON);
  isClean(status);
  assert.ok(!JSON.stringify(status).includes(run.run), 'a job that is only counted does not give the id of its run');
  assert.deepEqual([status.waiting_hidden, status.groups.map(({ hidden }) => hidden.jobs)], [1, [0, 1]]);
  const tells = await queue.tells(HERON);
  isClean(tells);
  assert.deepEqual(tells.flatMap((tell) => tell.tell === 'waits' ? tell.reasons.map(({ on }) => on) : []), [HERON, ANVIL]);
  await queue.ends(GABLE, run);
  isClean(await queue.report(HERON));
  assert.deepEqual((await queue.report(KETTLE)).map((one) => one.project), ['osprey/booking']);
  assert.deepEqual((await queue.report(ANVIL)).map((one) => one.project), ['osprey/booking'], 'where the queue is kept all is seen');
});

test('whoever asks for the work, code, output or files of somebody else hears that there is no such job', async () => {
  const { queue, run } = await two();
  await queue.prints(GABLE, run, 'one\n');
  const of = { mark: run.mark, run: run.run };
  const no = { refused: 'unknown-job' };
  for (const who of [HERON, ANVIL]) {
    assert.deepEqual(await queue.asks.work(who, run.mark), no);
    assert.deepEqual(await queue.asks.codeDown(who, { mark: run.mark, what: 'code', has: [] }), no);
    assert.deepEqual(await queue.asks.codeUp(who, { mark: run.mark, what: 'code' }, inPieces(CODE)), no);
    assert.deepEqual(await queue.asks.outputDown(who, { ...of, at: 0 }), no);
    assert.deepEqual(await queue.asks.fileDown(who, { ...of, nth: 0 }), no);
    assert.deepEqual(await queue.types(who, secret('o1'), null), no);
  }
  await queue.later(3 * 60_000);
  assert.deepEqual(await queue.prints(ANVIL, run, 'mine'), no);
  assert.ok('job' in await queue.asks.work(GABLE, run.mark));
  assert.deepEqual(await queue.asks.outputDown(KETTLE, { ...of, run: mark('r9'), at: 0 }), no);
});

test('the queue takes no code of a job that stays at home, and keeps no name of it', async () => {
  const queue = await desk({ computers: [[HERON, FACTS], [ANVIL, FACTS]] });
  const kept = await queue.types(HERON, AT_HOME, null);
  assert.deepEqual('wants' in kept && kept.wants, []);
  for (const what of ['code', 'packages'] as const) assert.deepEqual(await queue.asks.codeUp(HERON, { mark: AT_HOME.mark, what }, inPieces(CODE)), { refused: 'stays-home' });
  assert.deepEqual(queue.place.shelf.names(), []);
  const [run] = await queue.begins(HERON);
  assert.ok(run);
  const shown = async (reader: typeof HERON) => (await queue.status(reader)).groups.flatMap(({ runs, hidden }) => [...runs.map(({ number, project, title }) => [number, project, title]), hidden.jobs]);
  assert.deepEqual([await shown(HERON), await shown(ANVIL)], [[[1, null, null], 0, 0], [1, 0]], 'only where it was typed it is more than a number of cores');
  await queue.ends(HERON, run);
  const lies = JSON.stringify([...queue.place.state.rows, await queue.status(HERON), await queue.report(HERON), await queue.status(ANVIL)]);
  for (const one of ['tidebook', 'Tides page', 'npm', '/home/alice']) assert.ok(!lies.includes(one), one);
});

test('two projects never hear from the queue that they have the same packages', async () => {
  const { queue } = await two();
  const packed = (called: string, store: string) => { const one = job(called, { same: mark(`s${called}`) }, { again: true }); return { ...one, picture: one.picture && { ...one.picture, store: mark(store), packages: 'a'.repeat(64) as never } }; };
  await queue.types(HERON, packed('p1', '11'));
  const [same, other] = [await queue.types(HERON, packed('p2', '11')), await queue.types(HERON, packed('p3', '22'))];
  assert.deepEqual([same, other].map((one) => 'wants' in one && one.wants), [[], ['code', 'packages']]);
});

test('a wrong tuning is told to whoever may steer, with what holds in its place', async () => {
  const { queue } = await two();
  queue.place.sets('{"form":1,"computers":{\n"Gable":{"limits":{"cores":"all"}},\n"Anvil":{"limits":{"cores":3}}}}');
  await queue.tick();
  assert.deepEqual([(await queue.status(ANVIL)).wrong_tuning, (await queue.status(HERON)).wrong_tuning], [[{ path: ['computers', 'Gable', 'limits', 'cores'], why: 'wrong-value', holds: null, line: 2 }], []]);
  assert.equal((await queue.status(ANVIL)).groups.find((group) => group.name === ANVIL)?.cores, 3);
  queue.place.sets('{\n"form":1,,\n}');
  await queue.tick();
  assert.deepEqual([(await queue.status(ANVIL)).wrong_tuning, (await queue.status(ANVIL)).groups.find((group) => group.name === ANVIL)?.cores], [[{ path: ['computers.json'], why: 'wrong-value', holds: null, line: 2 }], 3]);
});
