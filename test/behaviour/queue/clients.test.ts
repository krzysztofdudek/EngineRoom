// Of a client's code nothing stays with the queue but the line about the job.
import assert from 'node:assert/strict';
import test from 'node:test';
import { passes } from '../../../sim/things/passing.ts';
import { inPieces } from '../../../sim/things/talking.ts';
import { ANVIL, HANDED, HERON, KETTLE, mark } from '../../../sim/worlds/two-computers.ts';
import type { Bytes, Mark, Name } from '../../../src/shared/domain/texts.ts';
import { CODE, desk, type Start } from '../../driver/desk.ts';
import { FACTS, job, LAPTOP, read, REPORT, text } from '../../driver/way.ts';
import { packedOf, printedBy, SCRIPT, two, typed } from '../../driver/two.ts';

const [MINUTE, DAY] = [60_000, 86_400_000];
type Queue = Awaited<ReturnType<typeof desk>>;
const THREE = { computers: [[HERON, LAPTOP], [KETTLE, LAPTOP], [ANVIL, FACTS]] } as const;
const ALL = { computers: [HERON, KETTLE, ANVIL], rented: false } as const;
const its = (called: string, more: Parameters<typeof job>[1] = {}, how: Parameters<typeof job>[2] = {}) => job(called, { of_client: true, same: mark(`s${called}`), may_go: ALL, ...more }, how);
const packed = (called: string) => { const one = its(called); return { ...one, picture: one.picture && HANDED.picture && { ...one.picture, packages: HANDED.picture.packages } }; };
const only = async (queue: Queue): Promise<Start> => { const [one, ...more] = await queue.begins(ANVIL); assert.ok(one && more.length === 0); return one; };
/** What lies beside the line: code, packages, output and files, and the small things that are kept with it. The settings that the queue saw last are its own, and of no job. */
const lies = ({ place: { store, shelf, state } }: Queue) =>
  [...store.names().map(() => 'code'), ...new Set(shelf.names().map((one) => one.split('/')[0])), ...new Set([...state.rows.keys()].flatMap((one) => /^beside (?!(?:settings|computers)$)(\w+)/.exec(one)?.[1] ?? []))].toSorted();
/** Prints, brings a file and ends. */
async function ends(queue: Queue, run: Start) {
  await queue.prints(ANVIL, run, 'one\n');
  await queue.asks.fileUp(ANVIL, { mark: run.mark, run: run.run, nth: 0, name: REPORT[0], length: REPORT[1].length, runs: false }, inPieces(REPORT[1]));
  assert.equal(await queue.ends(ANVIL, run, 4, { files: { count: 1 } }), 'kept');
}
/** Its computer has the results of all its jobs but these. */
async function waitsFor(queue: Queue, of: Name, ...open: readonly string[]) {
  for (let at = 0; at < 2; at += 1) await queue.says(of, { open: open.map(mark) });
  await queue.tick();
}
/** Fetches all that a run has printed and brought. */
async function fetches(queue: Queue, of: Name, called: string, { run }: Start) {
  await queue.asks.outputDown(of, { mark: mark(called), run, at: 4 });
  const said = await queue.asks.fileDown(of, { mark: mark(called), run, nth: 0 });
  assert.ok('bytes' in said, JSON.stringify(said));
  for await (const _ of said.bytes.pieces());
}
/** Begins to fetch the file, and has not got its end. */
async function begins(queue: Queue, of: Name, called: string, { run }: Start) {
  const said = await queue.asks.fileDown(of, { mark: mark(called), run, nth: 0 });
  assert.ok('bytes' in said, JSON.stringify(said));
  const pieces = said.bytes.pieces()[Symbol.asyncIterator]();
  await pieces.next();
  return pieces;
}
/** All are heard every 20 seconds for so long. */
async function heard(queue: Queue, ms: number) { for (let at = 0; at < ms; at += 20_000) await queue.later(20_000); }
const outputOf = async (queue: Queue, of: Name, called: string, run: Mark) => { const said = await queue.asks.outputDown(of, { mark: mark(called), run, at: 0 }); return 'what' in said && said.what === 'printed' ? read(said.bytes) : said; };

test('the code goes with the end of the job, and the output two minutes after all of it was fetched', async () => {
  const queue = await desk();
  await queue.types(HERON, packed('j1'));
  const run = await only(queue);
  await waitsFor(queue, HERON, 'j1');
  assert.deepEqual(lies(queue), ['code', 'packages', 'work'], 'another run may need it');
  await ends(queue, run);
  await waitsFor(queue, HERON, 'j1');
  assert.deepEqual(lies(queue), ['end', 'file', 'runs']);
  assert.equal(await outputOf(queue, HERON, 'j1', run.run), 'one\n');
  await waitsFor(queue, HERON);
  const going = await begins(queue, HERON, 'j1', run);
  await heard(queue, 10 * MINUTE);
  assert.deepEqual(lies(queue), ['end', 'file', 'runs'], 'its computer has heard the end, and is still fetching');
  await going.return?.();
  await fetches(queue, HERON, 'j1', run);
  await heard(queue, 2 * MINUTE - 20_000);
  assert.deepEqual(lies(queue), ['end', 'file', 'runs']);
  await heard(queue, 20_000);
  assert.deepEqual(lies(queue), []);
  assert.deepEqual((await queue.report(HERON)).map((one) => one.job), [1]);
  assert.equal(await queue.ends(ANVIL, run, 4, { files: { count: 1 } }), 'kept', 'whoever ran it may say so once more');
  assert.deepEqual(lies(queue), []);
});

test('the work of the person stays as long as ever', async () => {
  const queue = await desk();
  await queue.types(HERON, { ...packed('j1'), found: { ...packed('j1').found, of_client: false } });
  await ends(queue, await only(queue));
  await waitsFor(queue, HERON);
  assert.deepEqual(lies(queue), ['code', 'end', 'file', 'packages', 'runs', 'work']);
});

test('a result that two computers wait for stays until both have it', async () => {
  const queue = await desk(THREE);
  const same = { remember: true, same: mark('s1') };
  await queue.types(HERON, its('j1', same));
  const run = await only(queue);
  await queue.types(KETTLE, its('j2', same));
  await ends(queue, run);
  await waitsFor(queue, KETTLE, 'j2');
  await waitsFor(queue, HERON);
  assert.deepEqual(lies(queue), ['end', 'file', 'runs']);
  assert.equal(await outputOf(queue, KETTLE, 'j2', run.run), 'one\n');
  await waitsFor(queue, KETTLE);
  await fetches(queue, HERON, 'j1', run);
  const going = await begins(queue, KETTLE, 'j2', run);
  await heard(queue, 5 * MINUTE);
  assert.deepEqual(lies(queue), ['end', 'file', 'runs'], 'one of them has not fetched it');
  await going.return?.();
  await fetches(queue, KETTLE, 'j2', run);
  await heard(queue, 2 * MINUTE);
  assert.deepEqual(lies(queue), []);
});

/** A job that is over on Heron, in a queue with so little room that it keeps nothing that is home, and the minutes until that is so. */
async function overOn(of_client: boolean) {
  const queue = await desk();
  queue.place.shelf.leaves(39 * 1024 ** 3);
  const called = (name: string) => its(name, { of_client, remember: true, same: mark('s1') });
  await queue.types(HERON, called('j1'));
  const run = await only(queue);
  await ends(queue, run);
  await waitsFor(queue, HERON);
  return { queue, run, called, stays: (of_client ? 2 : 10) * MINUTE, isThere: () => lies(queue).includes('runs') };
}
test('a job that is given the result while its files are on their way to the same computer keeps it some minutes longer, and not for its day', async () => {
  for (const of_client of [true, false]) {
    const { queue, run, called, stays, isThere } = await overOn(of_client);
    await fetches(queue, HERON, 'j1', run);
    await queue.later(20_000);
    await queue.types(HERON, called('j2'));
    assert.deepEqual(await queue.begins(ANVIL), [], 'it is given from memory');
    await queue.asks.outputDown(HERON, { mark: mark('j2'), run: run.run, at: 4 });
    await waitsFor(queue, HERON);
    await heard(queue, stays - 20_000);
    assert.ok(isThere(), 'the second job may still ask for it');
    await heard(queue, 40_000);
    assert.equal(isThere(), false, `client: ${of_client}`);
  }
});

test('a computer without room for a file breaks off and never asks again, and holds nothing back for a day', async () => {
  for (const of_client of [true, false]) {
    const { queue, run, stays, isThere } = await overOn(of_client);
    await queue.asks.outputDown(HERON, { mark: mark('j1'), run: run.run, at: 4 });
    await (await begins(queue, HERON, 'j1', run)).return?.();
    await heard(queue, stays - 20_000);
    assert.ok(isThere(), 'a connection that broke looks the same, and then it asks again');
    await heard(queue, 40_000);
    assert.equal(isThere(), false, `client: ${of_client}`);
  }
});

test('the next job begins with nothing: it brings its code anew, and there is no result to remember', async () => {
  const queue = await desk();
  await queue.types(HERON, its('j1', { remember: true }));
  const run = await only(queue);
  await ends(queue, run);
  await waitsFor(queue, HERON);
  await fetches(queue, HERON, 'j1', run);
  await heard(queue, 2 * MINUTE);
  const next = await queue.types(HERON, its('j2', { remember: true }), null);
  assert.deepEqual(next, { number: '2', wants: ['code'], has: [] });
  assert.equal(await queue.asks.codeUp(HERON, { mark: mark('j2'), what: 'code' }, inPieces(CODE)), 'kept');
  assert.equal((await only(queue)).mark, mark('j2'));
});

test('code that another job of the project still needs stays for it', async () => {
  const queue = await desk();
  await queue.types(HERON, its('j1'));
  const run = await only(queue);
  await queue.asks.order(ANVIL, { do: 'out', of: null, until: null, as: null, because: null });
  await queue.types(HERON, its('j2'));
  await ends(queue, run);
  await waitsFor(queue, HERON, 'j2');
  await fetches(queue, HERON, 'j1', run);
  await heard(queue, 2 * MINUTE);
  assert.deepEqual(lies(queue), ['code', 'work']);
  await queue.asks.order(HERON, { do: 'cancel', which: { mark: mark('j2') } });
  await queue.tick();
  assert.deepEqual(lies(queue), []);
});

test('of a job that was withdrawn nothing comes up any more once nobody reads it, and its code goes with the run', async () => {
  const queue = await desk();
  await queue.types(HERON, its('j1'));
  const run = await only(queue);
  await queue.prints(ANVIL, run, 'one\n');
  await queue.asks.order(HERON, { do: 'cancel', which: { mark: mark('j1') } });
  await waitsFor(queue, HERON);
  assert.deepEqual(lies(queue), ['code', 'work'], 'the run may still fetch it');
  assert.deepEqual(await queue.prints(ANVIL, run, 'two\n', 4), { refused: 'unknown-job' });
  assert.deepEqual(await queue.asks.fileUp(ANVIL, { mark: run.mark, run: run.run, nth: 0, name: REPORT[0], length: 3, runs: false }, inPieces(text('all'))), { refused: 'unknown-job' });
  assert.equal(await queue.ends(ANVIL, run, 8), 'kept');
  await queue.tick();
  assert.deepEqual(lies(queue), []);
});

test('after a day all of it goes, whether anybody has fetched it or not', async () => {
  const queue = await desk(THREE);
  await queue.types(HERON, its('j1'));
  await ends(queue, await only(queue));
  await queue.types(KETTLE, its('j2'));
  const lost = await only(queue);
  await queue.prints(ANVIL, lost, 'one\n');
  await queue.asks.order(KETTLE, { do: 'cancel', which: { mark: mark('j2') } });
  for (const who of [HERON, KETTLE, ANVIL]) queue.quiet.add(who);
  await queue.later(DAY - MINUTE);
  assert.ok(lies(queue).includes('runs'));
  await queue.later(2 * MINUTE);
  await queue.later(11 * MINUTE);
  assert.deepEqual(lies(queue), []);
});

test('a queue that begins again takes at once what is a day old, also of a job that has left the line meanwhile', async () => {
  for (const isEarly of [true, false]) {
    const queue = await desk();
    await queue.types(HERON, its('j1'));
    await ends(queue, await only(queue));
    for (const who of [HERON, ANVIL]) queue.quiet.add(who);
    await queue.later(DAY - 2 * MINUTE);
    if (!isEarly) queue.clock.sleeps(3 * MINUTE);
    await queue.again();
    await queue.tick();
    assert.equal(lies(queue).includes('runs'), isEarly);
  }
});

test('a program that begins again does not know what was fetched, and lets go once its computer was heard for two minutes and asked for nothing', async () => {
  const queue = await desk();
  await queue.types(HERON, packed('j1'));
  const run = await only(queue);
  await ends(queue, run);
  await waitsFor(queue, HERON);
  await queue.later(1_000);
  await queue.again();
  await begins(queue, HERON, 'j1', run);
  await heard(queue, 10 * MINUTE);
  assert.deepEqual(lies(queue), ['end', 'file', 'runs'], 'the file is still on its way');
  await queue.again();
  await queue.later(1_000);
  queue.quiet.add(HERON);
  await heard(queue, 10 * MINUTE);
  assert.deepEqual(lies(queue), ['end', 'file', 'runs'], 'a computer that sleeps asks for nothing either');
  queue.quiet.delete(HERON);
  await queue.later(1_000);
  await heard(queue, 2 * MINUTE - 20_000);
  assert.deepEqual(lies(queue), ['end', 'file', 'runs']);
  await heard(queue, 20_000);
  assert.deepEqual(lies(queue), []);
});

test('a computer that has left the queue, or that ran the job itself and never asks, holds nothing back for a day', async () => {
  const queue = await desk(THREE);
  await queue.types(KETTLE, its('j1'));
  await ends(queue, await only(queue));
  await waitsFor(queue, KETTLE);
  await queue.later(1_000);
  assert.deepEqual(lies(queue), ['end', 'file', 'runs']);
  assert.equal(await queue.asks.order(KETTLE, { do: 'leave', of: null }), 'done');
  await queue.tick();
  assert.deepEqual(lies(queue), []);
  await queue.types(ANVIL, its('j2'));
  await ends(queue, await only(queue));
  await waitsFor(queue, ANVIL);
  await heard(queue, 2 * MINUTE + 20_000);
  assert.deepEqual(lies(queue), []);
});

test('code whose job the queue has lost goes after a day, not after three', async () => {
  const queue = await desk();
  const empty = queue.place.state.rows;
  await queue.types(HERON, packed('j1'));
  queue.place.state.puts(empty);
  await queue.again();
  await queue.later(DAY + MINUTE);
  await queue.later(11 * MINUTE);
  assert.deepEqual(lies(queue), []);
});

test('a job that is withdrawn while its code comes leaves none of it', async () => {
  const queue = await desk();
  await queue.types(HERON, packed('j1'), null);
  const held = Promise.withResolvers<void>();
  const slow: Bytes = { size: CODE.length, async *pieces() { await held.promise; yield CODE; } };
  const ups = (['code', 'packages'] as const).map((what) => queue.asks.codeUp(HERON, { mark: mark('j1'), what }, slow));
  await queue.asks.order(HERON, { do: 'cancel', which: { mark: mark('j1') } });
  await waitsFor(queue, HERON);
  held.resolve();
  await Promise.all(ups);
  await queue.tick();
  assert.deepEqual(lies(queue), []);
});

test('a job that comes while the code of the last one goes is asked for its own', async () => {
  const held = Promise.withResolvers<void>();
  const first = await desk();
  const { store } = first.place;
  const queue = await desk({ real: { judge: first.place.around().judge, store: { ...store, async drop(one) { await held.promise; await store.drop(one); } } } });
  await queue.types(HERON, its('j1'));
  await ends(queue, await only(queue));
  for (let at = 0; at < 2; at += 1) await queue.says(HERON, { open: [] });
  const ticks = queue.tick();
  await passes(queue.clock, 1);
  const next = queue.types(HERON, its('j2'), null);
  await passes(queue.clock, 1);
  held.resolve();
  await ticks;
  assert.deepEqual(await next, { number: '2', wants: ['code'], has: [] });
});

test('between two receivers a job of a client comes home whole, and the queue has nothing of it some minutes later', async () => {
  const { clock, place, heron, anvil } = await two();
  await passes(clock, 5_000);
  const one = typed('j1');
  const heard = heron.types({ ...one, found: { ...one.found, of_client: true } });
  const over = heard.over;
  await passes(clock, 10 * MINUTE);
  const said = await over;
  assert.ok(typeof said === 'object' && 'what' in said && said.files && 'count' in said.files && said.files.count > 0, JSON.stringify(said));
  const [run] = [...anvil.really.keys()];
  assert.equal(run && heard.text(run), printedBy(SCRIPT));
  assert.ok([...heron.disk.values()].length > 0 && packedOf(SCRIPT, 0));
  assert.deepEqual([place.store.names(), place.shelf.names(), [...place.state.rows.keys()].filter((row) => row.startsWith('beside ') && row !== 'beside settings' && row !== 'beside computers')], [[], [], []]);
});
