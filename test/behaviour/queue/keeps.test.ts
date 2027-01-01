import assert from 'node:assert/strict';
import test from 'node:test';
import { passes } from '../../../sim/things/passing.ts';
import { ANVIL, commit, HANDED, HERON, KETTLE, mark, name } from '../../../sim/worlds/two-computers.ts';
import { allOf, inPieces } from '../../../sim/things/talking.ts';
import { CODE, desk, type Start } from '../../driver/desk.ts';
import { FACTS, job, LAPTOP, on, read, text } from '../../driver/way.ts';

const [MINUTE, DAY] = [60_000, 86_400_000];
type Queue = Awaited<ReturnType<typeof desk>>;
const only = async (queue: Queue): Promise<Start> => { const [one, ...more] = await queue.begins(ANVIL); assert.ok(one && more.length === 0); return one; };
const overOf = async (queue: Queue, of: string) => (await queue.tells(HERON)).flatMap((tell) => tell.tell === 'over' && tell.mark === mark(of) ? [tell.over.how] : []);
/** A job that brings packages too. */
const packed = (called: string) => ({ ...HANDED, mark: mark(called), found: { ...HANDED.found, remember: false, same: mark(`s${called}`) }, typed: { ...HANDED.typed, again: true } });

test('a run is over only when all of its output and its files are here', async () => {
  const queue = await desk();
  await queue.types(HERON, job('j1'));
  const run = await only(queue);
  await queue.prints(ANVIL, run, 'one\n');
  assert.deepEqual(await queue.ends(ANVIL, run, 8), { refused: 'not-there' });
  assert.deepEqual(await overOf(queue, 'j1'), []);
  await queue.prints(ANVIL, run, 'two\n', 4);
  assert.deepEqual(await queue.ends(ANVIL, run, 8, { files: { count: 1 } }), { refused: 'not-there' });
  await queue.asks.fileUp(ANVIL, { mark: run.mark, run: run.run, nth: 0, name: name('report.txt') as never, length: 3, runs: false }, inPieces(text('all')));
  assert.equal(await queue.ends(ANVIL, run, 8, { files: { count: 1 } }), 'kept');
  assert.deepEqual(await overOf(queue, 'j1'), ['ran']);
  assert.equal(await queue.ends(ANVIL, run, 8, { files: { count: 1 } }), 'kept');
  assert.equal((await queue.report(HERON)).length, 1);
});

test('files that came together or one by one go out together or one by one, each with its own bytes', async () => {
  const queue = await desk();
  await queue.types(HERON, job('j1'));
  const run = await only(queue);
  const of = { mark: run.mark, run: run.run };
  const its = (nth: number) => ({ name: name(`${nth}.txt`) as never, length: nth, runs: nth === 2 });
  const up = (nth: number, bytes: string, ...also: readonly (readonly [number, number])[]) => queue.asks.fileUp(ANVIL, { ...of, nth, ...its(nth), ...also.length && { also: also.map(([one, size]) => ({ ...its(one), size })) } }, inPieces(text(bytes)));
  const down = async (nth: number, several = true) => {
    const said = await queue.asks.fileDown(HERON, { ...of, nth, several });
    if ('refused' in said) return said.refused;
    const bytes = await allOf(said.bytes);
    return [[said.file.nth, said.file.name, said.file.length, said.file.runs], said.file.also?.map(({ name: one, size }) => [one, size]) ?? [], bytes === 'gone' ? bytes : read(bytes)];
  };
  assert.equal(await up(0, 'a'), 'kept');
  assert.equal(await up(1, 'bbccc', [2, 3], [3, 0]), 'kept');
  assert.equal(await up(5, 'f'), 'kept');
  assert.deepEqual(await queue.ends(ANVIL, run, 0, { files: { count: 6 } }), { refused: 'not-there' }, 'the fifth one has not come');
  assert.deepEqual(await down(0), [[0, '0.txt', 0, false], [['1.txt', 2], ['2.txt', 3], ['3.txt', 0]], 'abbccc']);
  assert.deepEqual([await down(2, false), await down(4)], [[[2, '2.txt', 2, true], [], 'ccc'], 'not-there']);
  // The same once more changes nothing, and neither does one of them that comes by itself, as from a computer that went back to an older version.
  assert.equal(await up(1, 'bbccc', [2, 3], [3, 0]), 'kept');
  assert.equal(await up(1, 'bb'), 'kept');
  assert.equal(await up(4, 'ee'), 'kept');
  await queue.again();
  assert.equal(await queue.ends(ANVIL, run, 0, { files: { count: 6 } }), 'kept');
  assert.deepEqual(await down(0), [[0, '0.txt', 0, false], [['1.txt', 2], ['2.txt', 3], ['3.txt', 0], ['4.txt', 2], ['5.txt', 1]], 'abbccceef']);
});

test('output that comes twice or overlaps is there once, and a gap is not filled with anything', async () => {
  const queue = await desk();
  await queue.types(HERON, job('j1'));
  const run = await only(queue);
  assert.deepEqual(await queue.prints(ANVIL, run, 'abcd'), { at: 4 });
  assert.deepEqual(await queue.prints(ANVIL, run, 'abcd'), { at: 4 });
  assert.deepEqual(await queue.prints(ANVIL, run, 'cdef', 2), { at: 6 });
  assert.deepEqual(await queue.prints(ANVIL, run, 'xyz', 9), { at: 6 });
  let all = '';
  for (;;) {
    const piece = await queue.asks.outputDown(HERON, { mark: run.mark, run: run.run, at: all.length });
    if (!('what' in piece) || piece.what !== 'printed') break;
    all += read(piece.bytes);
  }
  assert.equal(all, 'abcdef');
});

test('after a restart everything goes on: the run, its output, what was ended, and the numbers', async () => {
  const queue = await desk();
  await queue.types(HERON, job('j1'));
  const run = await only(queue);
  await queue.prints(ANVIL, run, 'one\n');
  await queue.again();
  await queue.speak();
  assert.deepEqual(await queue.prints(ANVIL, run, 'two\n', 4), { at: 8 });
  assert.equal(await queue.ends(ANVIL, run, 8), 'kept');
  await queue.again();
  assert.deepEqual(await overOf(queue, 'j1'), ['ran']);
  await queue.speak();
  const next = await queue.types(HERON, job('j2'));
  assert.equal('number' in next && next.number, '2');
  assert.deepEqual((await queue.report(HERON)).map((one) => one.job), [1]);
});

test('an ended job that could not be written down is written later, once, also by the next program', async () => {
  const queue = await desk();
  queue.place.record.full(true);
  for (const called of ['j1', 'j2']) {
    await queue.types(HERON, job(called, { same: mark(`s${called}`) }, { again: true }));
    const run = await only(queue);
    await queue.ends(ANVIL, run);
  }
  assert.deepEqual(await queue.report(HERON), []);
  assert.deepEqual([await overOf(queue, 'j1'), await overOf(queue, 'j2')], [['ran'], ['ran']]);
  await queue.again();
  queue.place.record.full(false);
  await queue.later(5_000);
  await queue.later(5_000);
  assert.deepEqual((await queue.report(HERON)).map((one) => one.job), [1, 2]);
});

const GB = 1024 ** 3;
/** A queue with jobs that brought one file of 1.4 GB, or none. */
async function withFiles() {
  const queue = await desk();
  const { shelf, state } = queue.place;
  const get = shelf.get.bind(shelf);
  shelf.get = async (at, part) => { const one = await get(at, part); return one === 'nothing' || !at.includes('/files/') ? one : { ...one, size: 1.4 * GB }; };
  const runs = new Map<string, Start>();
  async function types(called: string, files = 1, its = job(called, { same: mark(`s${called}`) })) {
    await queue.types(HERON, its);
    const run = await only(queue);
    runs.set(called, run);
    await queue.prints(ANVIL, run, 'one\n');
    if (files) await queue.asks.fileUp(ANVIL, { mark: run.mark, run: run.run, nth: 0, name: name('report.txt') as never, length: 3, runs: false }, inPieces(text('all')));
    assert.equal(await queue.ends(ANVIL, run, 4, { files: files ? { count: files } : null }), 'kept');
    await passes(queue.clock, 1_000);
  }
  const of = (called: string, run = called) => ({ mark: mark(called), run: (runs.get(run) as Start).run });
  const output = (called: string, run?: string) => queue.asks.outputDown(HERON, { ...of(called, run), at: 4 });
  async function file(called: string, run?: string) {
    const said = await queue.asks.fileDown(HERON, { ...of(called, run), nth: 0 });
    return 'refused' in said ? said.refused : said.bytes;
  }
  return {
    queue, types, output, file,
    async fetches(called: string, run?: string) { await output(called, run); const bytes = await file(called, run); assert.ok(typeof bytes === 'object'); for await (const _ of bytes.pieces()); },
    async begins(called: string) { const bytes = await file(called); assert.ok(typeof bytes === 'object'); const pieces = bytes.pieces()[Symbol.asyncIterator](); await pieces.next(); return pieces; },
    /** For its computer all jobs are over but these. */
    async minutes(count: number, ...open: readonly string[]) { for (let at = 0; at < 2; at += 1) await queue.says(HERON, { open: open.map(mark) }); for (let at = 0; at < count; at += 1) await queue.later(MINUTE); },
    lie: () => [...runs].filter(([, { run }]) => shelf.names().some((one) => one.includes(run)) && [...state.rows.keys()].some((one) => one.startsWith('beside end ') && one.includes(run))).map(([called]) => called),
  };
}

test('files go only some minutes after their computer has asked for anything of them, and never while something is on its way there', async () => {
  const { queue, types, fetches, begins, minutes, lie } = await withFiles();
  queue.place.shelf.leaves(39 * GB);
  for (const called of ['j1', 'j2', 'j3', 'j4']) await types(called);
  await fetches('j1');
  const going = await begins('j2');
  await minutes(9, 'j3', 'j4');
  assert.deepEqual(lie(), ['j1', 'j2', 'j3', 'j4']);
  await minutes(2, 'j3', 'j4');
  assert.deepEqual(lie(), ['j2', 'j3', 'j4'], 'one is on its way, and of two their computer has not heard the end');
  await fetches('j4');
  await queue.says(HERON, { open: [mark('j3')] });
  await queue.says(HERON, { open: [mark('j3')] });
  await passes(queue.clock, 30 * MINUTE);
  await queue.tick();
  assert.deepEqual(lie(), ['j2', 'j3', 'j4'], 'nobody has heard since then whether it arrived');
  await going.return?.();
  await queue.again();
  await minutes(9, 'j3');
  assert.deepEqual(lie(), ['j2', 'j3', 'j4'], 'another program does not know what was served');
  await minutes(2, 'j3');
  assert.deepEqual(lie(), ['j3']);
});

test('after a gap the minutes in which a computer has to be heard begin anew, also when the queue itself slept', async () => {
  const { queue, types, fetches, minutes, lie } = await withFiles();
  queue.place.shelf.leaves(39 * GB);
  await types('j1');
  await fetches('j1');
  await queue.later(61_000);
  await minutes(9);
  assert.deepEqual(lie(), ['j1']);
  queue.clock.sleeps(60 * MINUTE);
  await queue.later(1_000);
  await minutes(9);
  assert.deepEqual(lie(), ['j1']);
  await minutes(2);
  assert.deepEqual(lie(), []);
});

test('files that are home take 3 GB at most, and the oldest go first', async () => {
  const { types, fetches, minutes, lie } = await withFiles();
  for (const called of ['j1', 'j2', 'j3']) await types(called);
  for (const called of ['j2', 'j3']) await fetches(called);
  await minutes(12, 'j1');
  assert.deepEqual(lie(), ['j1', 'j2', 'j3'], 'two of them fit');
  await fetches('j1');
  await minutes(12);
  assert.deepEqual(lie(), ['j2', 'j3']);
});

test('with little room output alone stays and is given again, and files stay for a later job that was given the same', async () => {
  const { queue, types, output, fetches, minutes, lie } = await withFiles();
  queue.place.shelf.leaves(39 * GB);
  const same = (called: string, of = called) => on(job(called, { same: mark(`s${of}`), remember: true }), { exactly: mark(`e${of}`) });
  await types('j1', 0, same('j1'));
  await types('j2', 1, same('j2'));
  await output('j1');
  await fetches('j2');
  await minutes(9);
  for (const [called, of] of [['k1', 'j1'], ['k2', 'j2']] as const) await queue.types(HERON, same(called, of));
  assert.deepEqual([await overOf(queue, 'k1'), await overOf(queue, 'k2')], [['ran'], ['ran']]);
  await minutes(5);
  assert.deepEqual(lie(), ['j1', 'j2'], 'the second job may still ask for it');
  await fetches('k2', 'j2');
  await output('k1', 'j1');
  await minutes(12);
  assert.deepEqual(lie(), ['j1']);
  await queue.types(HERON, same('l1', 'j1'));
  assert.deepEqual([await overOf(queue, 'l1'), await queue.begins(ANVIL)], [['ran'], []]);
});

test('with a full disk no move is heard of, what runs goes on, and with room again nobody was late', async () => {
  const queue = await desk();
  await queue.types(HERON, job('j1'));
  const run = await only(queue);
  queue.place.state.isFull(true);
  assert.deepEqual(await queue.types(HERON, job('j2', { same: mark('s2') }, { again: true })), { refused: 'not-kept' });
  assert.deepEqual(await queue.asks.order(HERON, { do: 'cancel', which: { mark: mark('j1') } }), { refused: 'not-kept' });
  for (let at = 0; at < 30; at += 1) assert.equal(await queue.later(20_000), 'goes on');
  assert.deepEqual((await queue.status(HERON)).groups.flatMap(({ runs }) => runs.map(({ number, state }) => [number, state])), [[1, 'runs']]);
  queue.place.state.isFull(false);
  await queue.tick();
  assert.equal(await queue.ends(ANVIL, run), 'kept');
  assert.deepEqual(await overOf(queue, 'j1'), ['ran']);
});

test('a queue whose disk is almost full takes no more output, and still says what it has', async () => {
  const GB = 1_073_741_824;
  const queue = await desk();
  const { shelf } = queue.place;
  await queue.types(HERON, job('j1'));
  const run = await only(queue);
  shelf.leaves(2 * GB);
  assert.deepEqual(await queue.prints(ANVIL, run, 'one\n'), { at: 4 });
  shelf.leaves(2 * GB - 1);
  assert.deepEqual(await queue.prints(ANVIL, run, 'two\n', 4), { refused: 'no-room' });
  assert.deepEqual(await queue.prints(ANVIL, run, 'one\n'), { at: 4 }, 'it has that already');
  assert.equal(await queue.ends(ANVIL, run, 4, { end: { how: 'full-queue', exit: 143 } }), 'kept');
  assert.deepEqual(await overOf(queue, 'j1'), ['full-queue']);
  const piece = await queue.asks.outputDown(HERON, { mark: run.mark, run: run.run, at: 0 });
  assert.equal('what' in piece && piece.what === 'printed' && read(piece.bytes), 'one\n');
  assert.equal((await queue.report(HERON)).at(-1)?.how, 'short-disk');
});

test('a shelf without room refuses code and output, and lets go of packages that no job needs', async () => {
  const queue = await desk();
  const { shelf, store } = queue.place;
  await queue.types(HERON, packed('j1'));
  const run = await only(queue);
  const packages = () => shelf.names().filter((one) => one.startsWith('packages/'));
  shelf.full(true);
  assert.deepEqual(await queue.prints(ANVIL, run, 'one\n'), { refused: 'no-room' });
  await queue.later(MINUTE);
  assert.equal(packages().length, 1, 'the job that runs needs them');
  shelf.full(false);
  await queue.ends(ANVIL, run);
  await queue.later(DAY + MINUTE);
  for (const one of [shelf, store]) one.full(true);
  const next = on(job('j2'), { work: commit('4') });
  const kept = await queue.types(HERON, next, null);
  assert.deepEqual('wants' in kept && kept.wants, ['code']);
  assert.deepEqual(await queue.asks.codeUp(HERON, { mark: mark('j2'), what: 'code' }, inPieces(CODE)), { refused: 'no-room' });
  const again = await queue.types(HERON, next, null);
  assert.deepEqual('wants' in again && again.wants, [], 'nothing is asked for while there is no room for it');
  await queue.later(MINUTE);
  assert.deepEqual(packages(), []);
  for (const one of [shelf, store]) one.full(false);
  assert.equal(await queue.asks.codeUp(HERON, { mark: mark('j2'), what: 'code' }, inPieces(CODE)), 'kept');
  assert.equal((await queue.begins(ANVIL)).length, 1);
});

test('output goes a day after its job, and code and packages after three days without a job', async () => {
  const queue = await desk();
  const { shelf, store, state } = queue.place;
  const lies = () => [...store.names().map(() => 'code'), ...shelf.names().map((one) => one.split('/')[0])];
  await queue.types(HERON, packed('j1'));
  const run = await only(queue);
  await queue.prints(ANVIL, run, 'one\n');
  await queue.later(11 * MINUTE);
  assert.deepEqual(lies(), ['code', 'packages', 'runs']);
  await queue.ends(ANVIL, run, 4);
  await queue.later(DAY + MINUTE);
  await queue.later(11 * MINUTE);
  assert.deepEqual(lies(), ['code', 'packages']);
  assert.deepEqual([...state.rows.keys()].filter((one) => one.startsWith('beside ')), ['beside computers', 'beside settings'], 'what the queue saw of the settings is of no job');
  await queue.asks.order(ANVIL, { do: 'out', of: null, until: null, as: null, because: null });
  const next = await queue.types(HERON, packed('j2'));
  assert.deepEqual('wants' in next && next.wants, [], 'the code and the packages of the project are still here');
  await queue.later(3 * DAY);
  assert.deepEqual(lies(), ['code', 'packages'], 'a job waits for them');
  await queue.asks.order(HERON, { do: 'cancel', which: { mark: mark('j2') } });
  await queue.later(11 * MINUTE);
  assert.deepEqual(lies(), []);
});

test('an older copy of the state that was put back loses no result: whoever ran it tells of it again', async () => {
  const queue = await desk();
  await queue.speak();
  const older = queue.place.state.rows;
  await queue.types(HERON, job('j1'));
  const run = await only(queue);
  await queue.prints(ANVIL, run, 'one\n');
  await queue.later(5_000);
  queue.place.state.puts(older);
  await queue.again();
  // Nobody has handed the job in again yet, and the run is over.
  assert.deepEqual(await queue.ends(ANVIL, run, 4), { refused: 'not-there' });
  assert.deepEqual(await queue.prints(ANVIL, run, 'two\n', 4), { refused: 'not-kept' });
  await queue.speak();
  assert.deepEqual(await queue.types(HERON, job('j1')), { number: '1', wants: [], has: [] });
  assert.deepEqual(await queue.begins(ANVIL), [], 'it does not run a second time');
  assert.deepEqual(await queue.prints(ANVIL, run, 'two\n', 4), { at: 8 });
  assert.equal(await queue.ends(ANVIL, run, 8), 'kept');
  assert.deepEqual(await overOf(queue, 'j1'), ['ran']);
});

test('of a run that nobody knows any more after a while the queue wants nothing', async () => {
  const queue = await desk();
  await queue.later(3 * MINUTE);
  const run = { run: mark('r7'), mark: mark('j7') };
  assert.deepEqual(await queue.prints(ANVIL, run, 'one\n'), { refused: 'unknown-job' });
  assert.equal(await queue.ends(ANVIL, run, 4), 'kept');
});

test('one computer has at most two hundred jobs that wait, and others still hand theirs in', async () => {
  const queue = await desk({ computers: [[HERON, LAPTOP], [KETTLE, LAPTOP], [ANVIL, FACTS]] });
  const waits = (called: string) => job(called, { same: mark(`s${called}`), may_go: { computers: [HERON, KETTLE, ANVIL], rented: false } }, { again: true });
  await queue.asks.order(ANVIL, { do: 'out', of: null, until: null, as: null, because: null });
  const answers = [];
  for (let at = 0; at < 201; at += 1) answers.push(await queue.types(HERON, waits(`w${at}`), null));
  assert.deepEqual([answers[199], answers[200]].map((one) => one && 'refused' in one), [false, true]);
  assert.deepEqual(answers[200], { refused: 'too-many' });
  assert.ok('number' in await queue.types(KETTLE, waits('k1'), null));
  assert.ok('number' in await queue.types(HERON, waits('w3'), null), 'the same job once more is no new one');
});

test('a program whose line another one has taken says nothing more and ends', async () => {
  const queue = await desk();
  queue.place.state.vanishes();
  const next = await queue.place.holds();
  assert.deepEqual(await queue.types(HERON, job('j1')), { refused: 'not-kept' });
  assert.equal(await queue.tick(), 'another-holder');
  assert.equal(await next.tick(), 'goes on');
});
