import assert from 'node:assert/strict';
import test from 'node:test';
import { invented } from '../../../sim/ports/passage/end.ts';
import { manyBytes } from '../../../sim/things/bytes.ts';
import { message } from '../../../sim/things/liar.ts';
import { given, JOB } from '../../../sim/worlds/one-job.ts';
import { answer, calls, mayGo, mayGoOut, NEW, type Calls, type End, type Files, type Job, type Keeps, type Progress } from '../../../src/passage/offers.ts';
import { isCommandWord, isContainerNumber, isFileName, isMark, type Bytes, isVariable } from '../../../src/shared/domain/texts.ts';

const RUN = given(isMark, 'm4k2x8s1');
const NAME = given(isFileName, 'report/1.html');
const encoded = (text: string) => new TextEncoder().encode(text);

/** A worker's end whose receiver says `raw` to whatever it hears. */
async function hears(raw: string, call: (link: Calls) => Promise<unknown>): Promise<{ heard: unknown; closed: boolean }> {
  const [mine, theirs] = invented();
  // A long answer is only taken while it is read, so nobody waits for it here.
  void theirs.write(encoded(raw));
  const heard = await call(calls(mine));
  return { heard, closed: await theirs.write(encoded('x')) === 'gone' };
}

type Table = readonly (readonly [what: string, call: (link: Calls) => Promise<unknown>, right: readonly (readonly [string, unknown])[], wrong: readonly string[]])[];
const job = (fields: object) => message('ask', { form: 1, do: 'run', ...JOB, ...fields });
const code = (fields: object) => job({ code: { ...JOB.code, ...fields } });
const GO = { do: 'go-on' };

const ANSWERS: Table = [
  ['ask', (link) => link.ask({ form: 1 }), [
    [job({ note: 'more' }), { form: 1, do: 'run', ...JOB }],
    [job({ copy: null, code: null, folder: '/srv/work', command: ['a'] }), { form: 1, do: 'run', ...JOB, copy: null, code: null, folder: '/srv/work', command: ['a'] }],
    [job({ prepare: null, packages: 'a'.repeat(64) }), { form: 1, do: 'run', ...JOB, prepare: null, packages: 'a'.repeat(64) }],
    [message('ask', { form: 1, do: 'pass-on', run: RUN }), { form: 1, do: 'pass-on', run: RUN }],
    [message('ask', { form: 1, do: 'leave' }), { form: 1, do: 'leave' }],
  ], [
    message('ask', { form: 1, do: 'go-on', at: 0 }), message('ask', { form: 2, do: 'leave' }), message('ask', { form: 0, do: 'leave' }), message('ask', { do: 'leave' }), message('ask', { form: 1 }), message('ask', { form: 1, do: 'stay' }),
    message('ask', { form: 1, do: 'pass-on' }), message('ask', { form: 1, do: 'pass-on', run: '../x' }), message('ask', { form: 1, do: 'leave' }, 1), message('fetch', { form: 1, do: 'leave' }), message('ask', [1]),
    'ask 1000001 0\n', 'ask 2 0\n{]', 'ask\n', 'x'.repeat(40),
    ...['run', 'copy', 'code', 'packages', 'prepare', 'keep', 'command', 'folder', 'variables', 'docker', 'bring', 'seconds'].map((field) => job({ [field]: undefined })),
    job({ run: 'A' }), job({ copy: '../x' }), job({ copy: null }), job({ code: null }), job({ copy: null, code: null }), job({ copy: null, code: null, folder: '/srv', command: [{ brought: 'a' }] }), job({ packages: 'x' }), job({ folder: '/srv/work' }), job({ folder: '..' }),
    job({ command: [] }), job({ command: 'npm' }), job({ command: ['a\0'] }), job({ command: [1] }), job({ command: [{ brought: '../a' }] }), job({ command: [{ before: '--a=' }] }), job({ command: [{ before: 1, brought: 'a' }] }), job({ command: [{ before: null, brought: 'a' }] }), job({ command: [{ before: 'a\0', brought: 'a' }] }), job({ variables: ['A'] }), job({ variables: 'A=1' }), job({ docker: 1 }), job({ bring: ['../a'] }), job({ bring: null }),
    job({ seconds: 0 }), job({ seconds: 1.5 }), job({ seconds: '9' }), job({ prepare: 'npm ci' }), job({ prepare: { ...JOB.prepare, text: null } }), job({ prepare: { ...JOB.prepare, keep: ['node_modules'] }, keep: undefined }), job({ keep: ['/a'] }), job({ keep: 'node_modules' }), job({ prepare: { ...JOB.prepare, again_for: undefined } }),
    code({ store: '..' }), code({ work: 'main' }), code({ head: null }), code({ brought: 'x' }), code({ brought: null }), code({ branches: [{ name: '', commit: 'a'.repeat(40) }] }), code({ branches: [{ name: '../x', commit: 'a'.repeat(40) }] }), code({ branches: [{ name: 'main', commit: 'x' }] }), code({ branches: undefined }),
  ]],
  ['ask of a worker at work', (link) => link.ask({ form: 1, run: RUN }), [
    [message('ask', { form: 1, do: 'go-on', at: 18233 }), { form: 1, do: 'go-on', at: 18233 }], [message('ask', { form: 1, do: 'leave' }), { form: 1, do: 'leave' }],
  ], [job({}), message('ask', { form: 1, do: 'pass-on', run: RUN }), message('ask', { form: 1, do: 'go-on' }), message('ask', { form: 1, do: 'go-on', at: -1 })]],
  ['fetch', async (link) => { const heard = await link.fetch({ what: 'packages' }); return typeof heard === 'object' && heard.do === 'go-on' ? heard.bytes.size : heard; }, [
    [message('fetch', GO, 5), 5], [message('fetch', GO), 0], [message('fetch', { do: 'leave' }), { do: 'leave' }],
  ], [message('fetch', { do: 'leave' }, 5), message('fetch', { do: 'end' }), message('fetch', {}), `fetch 14 ${2_000_000_000 - 14 + 1}\n${JSON.stringify(GO)}`]],
  ['place', (link) => link.place({ ready: true }), [
    [message('place', { do: 'begin', processes: 4 }), { do: 'begin', processes: 4 }], [message('place', { do: 'wait' }), { do: 'wait' }], [message('place', { do: 'leave' }), { do: 'leave' }],
  ], [message('place', { do: 'begin' }), message('place', { do: 'begin', processes: 0 }), message('place', { do: 'begin', processes: 2.5 }), message('place', GO), message('place', { do: 'wait' }, 1), 'place 1025 0\n']],
  ['place without a copy', (link) => link.place({ ready: false, why: 'no-code' }), [[message('place', { do: 'leave' }), { do: 'leave' }]], [message('place', { do: 'begin', processes: 4 }), message('place', { do: 'wait' })]],
  ['report', (link) => link.report({ what: 'nothing' }), [[message('report', GO), GO], [message('report', { do: 'end' }), { do: 'end' }]], [message('report', { do: 'leave' }), message('report', {}), message('report', GO, 1), 'report 65537 0\n']],
  ['files', (link) => link.files({ name: NAME, length: 0, runs: false, bytes: manyBytes(0) }), [[message('files', GO), GO]], [message('files', { do: 'end' }), message('files', { do: 'leave' }), message('files', GO, 1), 'files 1000001 0\n']],
];

for (const [what, call, right, wrong] of ANSWERS) test(`the worker's end judges the answer to ${what}`, async () => {
  for (const [raw, expected] of right) assert.deepEqual(await hears(raw, call), { heard: expected, closed: false }, raw.slice(0, 200));
  for (const raw of wrong) assert.deepEqual(await hears(raw, call), { heard: 'wrong', closed: true }, raw.slice(0, 600));
});

/** Reads all, and says how many bytes there were. */
async function counted(bytes: Bytes): Promise<number | 'gone'> {
  let sum = 0;
  for await (const piece of bytes.pieces()) { if (piece === 'gone') return 'gone'; sum += piece.length; }
  return sum;
}
/** A receiver for calls that are written by hand, with whatever the test needs otherwise. */
function receives(from: Partial<Progress>, some: Partial<Keeps> = {}, with_: Partial<Job> = {}) {
  const [mine, theirs] = invented();
  const kept: Progress[] = [];
  const heard = answer(mine, { ...JOB, ...with_ }, { ...NEW, ...from }, {
    output: async () => 'kept', cut: async () => 'kept', progress: async ({ form, ...progress }) => { kept.push(progress); return 'kept'; }, container: async () => 'kept', file: async () => 'kept',
    fetched: async () => ({ do: 'go-on', bytes: manyBytes(0) }), place: async () => ({ do: 'wait' }), goesOn: () => 'go-on', ...some,
  });
  return { end: theirs, kept, heard };
}
async function asks(end: End, raw: string): Promise<string> {
  await end.write(encoded(raw));
  const head = await end.line(32);
  if (typeof head === 'string') return head;
  let out = '';
  for (let left = Number(head.line.split(' ')[1]); left > 0;) { const piece = await end.some(left); if (piece === 'gone') return piece; out += new TextDecoder().decode(piece); left -= piece.length; }
  return out;
}
const padded = (json: object, size: number) => { const text = JSON.stringify({ ...json, note: '' }); return `${text.slice(0, -2)}${'x'.repeat(size - text.length)}"}`; };

test('each call may be exactly as large as it says', async () => {
  const { end } = receives({}, { fetched: async () => ({ do: 'go-on', bytes: manyBytes(0) }) });
  assert.match(await asks(end, message('ask', padded({ form: 1 }, 1_000_000))), /"do":"run"/);
  assert.equal(await asks(end, message('fetch', padded({ what: 'code', has: [] }, 1_000_000))), '{"do":"go-on"}');
  assert.equal(await asks(end, message('place', padded({ ready: true }, 1_024))), '{"do":"wait"}');
  const said = JSON.stringify({ what: 'printed', from: 'prepare', at: 0 });
  assert.equal(await asks(end, message('report', said, 65_536 - said.length)), '{"do":"go-on"}');
  assert.equal((await hears(message('ask', padded({ form: 1, do: 'leave' }, 1_000_000)), (link) => link.ask({ form: 1 }))).closed, false);
});

const given_ = { given: true, begun: 4 } as const;
const file = (packed: number, length = 0): Files => ({ name: NAME, length, runs: false, bytes: manyBytes(packed) });
const JSON_OF_FILE = JSON.stringify({ name: NAME, length: 0, runs: false }).length;

test('the files of a job may be exactly as large as they say, together', async () => {
  const most = 500_000_000 - 2 * JSON_OF_FILE;
  const files = [file(most - 7), file(7)];
  assert.ok(mayGo(files));
  assert.ok(!mayGo([file(most - 7), file(8)]));
  assert.ok(mayGo([file(1, 1_999_999_999), file(1, 1)]));
  assert.ok(!mayGo([file(1, 1_999_999_999), file(1, 2)]));
  const sizes: unknown[] = [];
  const { end, heard } = receives({ ...given_, by: 'itself', ended: { exit: 0, files: 2 } }, { file: async ({ bytes }) => { sizes.push(await counted(bytes)); return 'kept'; } });
  const link = calls(end);
  await link.ask({ form: 1, run: RUN });
  for (const one of files) assert.deepEqual(await link.files(one), GO);
  assert.equal((await heard).progress.over, 'whole');
  assert.deepEqual(sizes, [most - 7, 7]);
});

test('what is fetched may be exactly as large as it says, and all of it arrives', async () => {
  const size = 2_000_000_000 - JSON.stringify(GO).length;
  const { end } = receives({}, { fetched: async () => ({ do: 'go-on', bytes: manyBytes(size) }) });
  const link = calls(end);
  await link.ask({ form: 1 });
  const heard = await link.fetch({ what: 'code', has: [] });
  assert.ok(typeof heard === 'object' && heard.do === 'go-on');
  assert.equal(await counted(heard.bytes), size);
  assert.deepEqual(await link.place({ ready: true }), { do: 'wait' });
});

test('what nobody has read of an answer or of a file does not stand in the way of the next call', async () => {
  const { end, heard } = receives({}, { fetched: async () => ({ do: 'go-on', bytes: manyBytes(3_000_000) }) });
  const link = calls(end);
  await link.ask({ form: 1 });
  await link.fetch({ what: 'code', has: [] });
  assert.deepEqual(await link.place({ ready: true }), { do: 'wait' });
  end.close();
  assert.equal((await heard).how, 'gone');
  // The invented keeper of files reads none of them, and the one that `bring` does not name never reaches it.
  const files = receives({ ...given_, by: 'itself', ended: { exit: 0, files: 2 } });
  const other = calls(files.end);
  await other.ask({ form: 1, run: RUN });
  assert.deepEqual(await other.files(file(3_000_000)), GO);
  assert.deepEqual(await other.files({ ...file(3_000_000), name: given(isFileName, 'src/a.ts') }), GO);
  assert.equal((await files.heard).progress.over, 'whole');
});

test('whoever would say too much is told of a defect, and sends nothing', async () => {
  const [mine] = invented();
  const link = calls(mine);
  await assert.rejects(link.files(file(500_000_000)), { name: 'Fault' });
  await assert.rejects(calls(invented()[0]).report({ what: 'printed', from: 'out', at: 0, bytes: manyBytes(65_536) }), { name: 'Fault' });
});

test('a job goes out only when the system can start a program with each of its words', () => {
  const fits = (more: Partial<Job>) => mayGoOut({ ...JOB, ...more });
  const [long, longer] = [120_000, 120_001].map((size) => 'x'.repeat(size)) as [string, string];
  const word = (text: string) => given(isCommandWord, text);
  const prepare = (text: string) => ({ ...JOB.prepare, text: word(text) }) as NonNullable<Job['prepare']>;
  assert.deepEqual([fits({ command: [word(long)] }), fits({ command: [word('a'), word(longer)] })], [true, false]);
  assert.deepEqual([fits({ prepare: prepare(long) }), fits({ prepare: prepare(longer) })], [true, false]);
  assert.deepEqual([fits({ variables: [given(isVariable, `A=${long.slice(2)}`)] }), fits({ variables: [given(isVariable, `A=${longer.slice(2)}`)] })], [true, false]);
  assert.deepEqual([fits({ command: [word('\u{fc}'.repeat(60_000))] }), fits({ command: [word('\u{fc}'.repeat(60_001))] })], [true, false], 'the system counts bytes');
  const along = (before: string) => [{ before: word(before), brought: given(isFileName, '0/a') }];
  assert.deepEqual([fits({ command: along(long.slice(3)) }), fits({ command: along(long.slice(2)) })], [true, false], 'a word is one, whatever it is made of');
  assert.equal(fits({ prepare: null }), true);
});

test('a job or code that is too large hears `leave`, and nothing of it breaks the receiver', async () => {
  const words = (last: number) => [...Array(9).fill('x'.repeat(100_000)), 'x'.repeat(last)].map((word) => given(isCommandWord, word));
  // The longest name that a run can have, so the job may wait under any other.
  const long = given(isMark, 'z'.repeat(26));
  const room = 100_000 - JSON.stringify({ form: 1, do: 'run', ...JOB, run: long, command: words(100_000) }).length + 1_000_000;
  assert.ok(mayGoOut({ ...JOB, command: words(room) }));
  assert.ok(!mayGoOut({ ...JOB, command: words(room + 1) }));
  const largest = receives({}, {}, { run: long, command: words(room) });
  assert.equal((await asks(largest.end, message('ask', { form: 1 }))).length, 1_000_000);
  const larger = receives({}, {}, { command: words(room + 1) });
  assert.equal(await asks(larger.end, message('ask', { form: 1 })), '{"form":1,"do":"leave"}');
  assert.deepEqual([(await larger.heard).how, (await larger.heard).progress.over, (await larger.heard).progress.given], ['over', 'left', false]);
  const most = 2_000_000_000 - JSON.stringify(GO).length;
  for (const size of [most + 1, Number.NaN, -1]) {
    const { end, heard } = receives({}, { fetched: async () => ({ do: 'go-on', bytes: { size, async *pieces() {} } }) });
    await asks(end, message('ask', { form: 1 }));
    assert.equal(await asks(end, message('fetch', { what: 'code', has: [] })), '{"do":"leave"}');
    assert.equal((await heard).progress.over, 'left');
  }
});

test('a run names ten thousand containers and no more', async () => {
  const named = (at: number) => message('report', { what: 'container', number: at.toString(16).padStart(64, '0') });
  const last = given(isContainerNumber, '9'.padStart(64, '0'));
  const put: string[] = [];
  const from = (came: number) => receives({ ...given_, containers: { came, last } }, { container: async (number) => { put.push(number); return 'kept'; } });
  const { end, heard } = from(9_999);
  await asks(end, message('ask', { form: 1, run: RUN }));
  assert.equal(await asks(end, named(9)), '{"do":"go-on"}');
  assert.deepEqual(put, [], 'the last one may be named again, because its answer can have been lost');
  assert.equal(await asks(end, named(10)), '{"do":"go-on"}');
  assert.equal(await asks(end, named(11)), 'gone');
  assert.deepEqual([(await heard).how, (await heard).progress.containers.came, put.length], ['wrong', 10_000, 1]);
  const full = from(10_000);
  await asks(full.end, message('ask', { form: 1, run: RUN }));
  assert.equal(await asks(full.end, named(9)), '{"do":"go-on"}');
});

test('a worker that was told to end begins nothing any more', async () => {
  const { end, heard } = receives({ given: true, ending: true }, { place: async () => assert.fail('nobody asks for a place') });
  await asks(end, message('ask', { form: 1, run: RUN }));
  assert.equal(await asks(end, message('place', { ready: true })), '{"do":"leave"}');
  assert.deepEqual([(await heard).how, (await heard).progress.over], ['over', 'left']);
});

test('a copy that has begun cannot turn out not to be ready', async () => {
  const { end, heard } = receives(given_);
  await asks(end, message('ask', { form: 1, run: RUN }));
  assert.equal(await asks(end, message('place', { ready: false, why: 'no-room' })), 'gone');
  assert.deepEqual([(await heard).how, (await heard).progress.notReady], ['wrong', null]);
});

test('whatever is said after a whole result does not take it away', async () => {
  const { end, kept, heard } = receives({ ...given_, by: 'itself', ended: { exit: 0, files: 0 }, over: 'whole' });
  await asks(end, message('ask', { form: 1 }));
  assert.equal(await asks(end, 'x'.repeat(40)), 'gone');
  assert.deepEqual([(await heard).how, (await heard).progress.over, kept.at(-1)?.over], ['wrong', 'whole', 'whole']);
});

test('bytes that break off where they come from are never made up', async () => {
  const short: Bytes = { size: 9, async *pieces() { yield new Uint8Array(4); yield 'gone'; } };
  const few: Bytes = { size: 9, async *pieces() { yield new Uint8Array(4); } };
  const many: Bytes = { size: 9, async *pieces() { yield new Uint8Array(4); yield new Uint8Array(6); } };
  for (const bytes of [short, few, many]) {
    const [mine, theirs] = invented();
    assert.equal(await calls(mine).files({ ...file(0), bytes }), 'short');
    assert.equal(await theirs.write(encoded('x')), 'gone');
    const { end, kept, heard } = receives({}, { fetched: async () => ({ do: 'go-on', bytes }) });
    const link = calls(end);
    await link.ask({ form: 1 });
    const got = await link.fetch({ what: 'code', has: [] });
    assert.ok(typeof got === 'object' && got.do === 'go-on');
    assert.equal(await counted(got.bytes), 'gone');
    const { how, progress } = await heard;
    assert.deepEqual([how, progress.over, kept.at(-1)?.over], ['over', 'left', 'left'], 'nobody sends the same bytes again');
    assert.equal(await link.place({ ready: true }), 'gone');
  }
});

test('a call while another one waits for its answer is a defect', async () => {
  const link = calls(invented()[0]);
  void link.ask({ form: 1 });
  await assert.rejects(link.report({ what: 'nothing' }), { name: 'Fault' });
});

test('a worker of another version hears the lower number', async () => {
  for (const [says, hears] of [[3, 2], [2, 2], [1, 1]]) assert.ok((await asks(receives({}).end, message('ask', { form: says }))).startsWith(`{"form":${hears},"do":"run"`), `${says}`);
});

test('nothing is answered before it is kept', async () => {
  const { end, heard } = receives({ given: true }, { progress: async () => 'not kept' });
  const link = calls(end);
  await link.ask({ form: 1, run: RUN });
  assert.equal(await link.report({ what: 'printed', from: 'prepare', at: 0, bytes: manyBytes(5) }), 'gone');
  assert.deepEqual(await heard, { how: 'stopped', progress: { ...NEW, given: true } });
  const full = receives(given_, { output: async () => 'not kept' });
  await calls(full.end).ask({ form: 1, run: RUN });
  await full.end.write(encoded(message('report', { what: 'printed', from: 'out', at: 0 }, 5)));
  assert.deepEqual([(await full.heard).how, full.kept], ['stopped', []], 'what is not written does not count');
  const uncut = receives({ ...given_, at: 7 }, { cut: async (at) => { assert.equal(at, 7); return 'not kept'; } });
  assert.deepEqual([(await uncut.heard).how, await uncut.end.some(1)], ['stopped', 'gone'], 'nobody is asked before the output is cut');
  const less = receives({ ...given_, by: 'itself', ended: { exit: 0, files: 0 }, over: 'whole' }, { cut: async () => 'lacks' });
  assert.deepEqual([(await less.heard).how, less.kept.at(-1)?.over, await less.end.some(1)], ['over', 'worker-gone', 'gone'], 'a result without its output is none');
  for (const refuses of ['container', 'file'] as const) {
    const other = receives({ ...given_, by: 'itself', ended: refuses === 'file' ? { exit: 0, files: 1 } : null }, { [refuses]: async () => 'not kept' });
    const worker = calls(other.end);
    await worker.ask({ form: 1, run: RUN });
    assert.equal(refuses === 'file' ? await worker.files(file(5)) : await worker.report({ what: 'container', number: 'a'.repeat(64) as never }), 'gone');
    assert.equal((await other.heard).how, 'stopped');
    assert.deepEqual(other.kept, []);
  }
});

test('a worker that comes back may say its last call once more, and it counts once', async () => {
  const back = async (from: Partial<Progress>, some: Partial<Keeps> = {}) => {
    const { end, kept, heard } = receives({ ...given_, ...from }, some);
    const link = calls(end);
    assert.deepEqual(await link.ask({ form: 1, run: RUN }), { form: 1, do: 'go-on', at: from.at ?? 0 });
    return { link, kept, heard };
  };
  const begun = await back({}, { place: async () => ({ do: 'begin', processes: 9 }) });
  assert.deepEqual(await begun.link.place({ ready: true }), { do: 'begin', processes: 4 }, 'the number that went out before');
  assert.equal(await begun.link.place({ ready: true }), 'gone', 'only once');

  const heardIt = await back({ at: 3 });
  assert.deepEqual(await heardIt.link.report({ what: 'printed', from: 'out', at: 3, bytes: manyBytes(1) }), GO);
  assert.equal(await heardIt.link.place({ ready: true }), 'gone', 'output shows that begin was heard');

  const over = await back({ by: 'itself' });
  assert.deepEqual(await over.link.report({ what: 'over', by: 'itself' }), GO);
  assert.equal(await over.link.report({ what: 'over', by: 'itself' }), 'gone', 'only once');
  assert.equal(await (await back({ by: 'itself', ending: true })).link.report({ what: 'over', by: 'cut' }), 'gone', 'only the same word');

  assert.equal(await (await back({ by: 'itself' })).link.place({ ready: true }), 'gone', 'nothing begins after it');
  assert.equal(await (await back({ begun: null, ending: true, by: 'cut' })).link.fetch({ what: 'code', has: [] }), 'gone', 'and nothing is fetched');

  const ended = { exit: 3, files: 2 };
  const by = 'itself' as const;
  assert.equal(await (await back({ by, ended })).link.report({ what: 'over', by }), 'gone', 'not after the end');
  const end = await back({ by, ended });
  assert.deepEqual(await end.link.report({ what: 'ended', ...ended }), GO);
  assert.equal(await end.link.report({ what: 'ended', ...ended }), 'gone', 'only once');
  for (const other of [{ exit: 0, files: 2 }, { exit: 3, files: 1 }]) assert.equal(await (await back({ by, ended })).link.report({ what: 'ended', ...other }), 'gone', 'only the same end');

  const read: unknown[] = [];
  const came = { by, ended, files: { came: 1, packed: JSON_OF_FILE + 5, unpacked: 0 }, last: { name: NAME, packed: JSON_OF_FILE + 5 } };
  const filed = await back(came, { file: async ({ name }) => { read.push(name); return 'kept'; } });
  assert.deepEqual(await filed.link.files(file(5)), GO);
  assert.deepEqual([read, filed.kept], [[], []], 'the file is there already');
  assert.deepEqual(await filed.link.files({ ...file(5), name: given(isFileName, 'report/2.html') }), GO);
  assert.equal((await filed.heard).progress.over, 'whole');
  assert.equal(await (await back(came)).link.files(file(6)), 'gone', 'only the same file');
  const lastOne = await back({ ...came, files: { ...came.files, packed: 500_000_000 }, last: { name: NAME, packed: JSON_OF_FILE + 5 } });
  assert.deepEqual(await lastOne.link.files(file(5)), GO, 'the last of all bytes may come again');
});

test('what was said to leave stays so', async () => {
  for (const over of ['left', 'broken', 'whole', 'not-ready'] as const) {
    const { end, heard } = receives({ ...given_, over });
    assert.equal(await asks(end, message('ask', { form: 1 })), '{"form":1,"do":"pass-on","run":"m4k2x8s1"}');
    assert.equal(await asks(end, message('ask', { form: 1, run: RUN })), '{"form":1,"do":"leave"}');
    assert.deepEqual([(await heard).how, (await heard).progress.over], ['over', over]);
  }
  const twice = receives({ given: true });
  await asks(twice.end, message('ask', { form: 1 }));
  assert.equal(await asks(twice.end, message('ask', { form: 1 })), 'gone');
  for (const word of ['fetch', 'place'] as const) {
    const { end, heard } = receives({}, { fetched: async () => ({ do: 'leave' }), place: async () => ({ do: 'leave' }) });
    await asks(end, message('ask', { form: 1 }));
    assert.equal(await asks(end, message(word, word === 'fetch' ? { what: 'code', has: [] } : { ready: true })), '{"do":"leave"}');
    assert.equal((await heard).progress.over, 'left');
  }
});

test('only the run itself may come back', async () => {
  assert.equal(await asks(receives({ given: true }).end, message('ask', { form: 1, run: 'zzzz' })), 'gone');
  const old = receives({ given: true });
  await asks(old.end, message('ask', { form: 1 }));
  assert.equal(await asks(old.end, message('ask', { form: 1, run: 'zzzz' })), 'gone');
  assert.deepEqual([(await old.heard).how, (await old.heard).progress.over], ['wrong', 'broken']);
});

test('a file that breaks off does not count, also one that nobody asked for', async () => {
  for (const name of ['report/1.html', 'src/a.ts']) {
    const { end, kept, heard } = receives({ ...given_, by: 'itself', ended: { exit: 0, files: 1 } });
    await asks(end, message('ask', { form: 1, run: RUN }));
    await end.write(encoded(message('files', { name, length: 9, runs: false }, 9).slice(0, -1)));
    end.close();
    assert.equal((await heard).how, 'gone', name);
    assert.deepEqual(kept, [], name);
  }
});

test('once it was told to end, the worker hears nothing else until its end', async () => {
  let asked = 0;
  const { end, kept } = receives({ given: true }, { goesOn: () => { asked += 1; return 'end'; } });
  const link = calls(end);
  await link.ask({ form: 1, run: RUN });
  assert.deepEqual(await link.report({ what: 'nothing' }), { do: 'end' });
  assert.equal(kept.at(-1)?.ending, true, 'kept before it is said, because the end may come now');
  assert.deepEqual(await link.report({ what: 'nothing' }), { do: 'end' });
  assert.equal(asked, 1);
  assert.deepEqual(await link.report({ what: 'over', by: 'cut' }), { do: 'end' });
  assert.deepEqual(await link.report({ what: 'ended', exit: 143, files: 1 }), GO);
  assert.deepEqual(await link.report({ what: 'nothing' }), GO);
});
