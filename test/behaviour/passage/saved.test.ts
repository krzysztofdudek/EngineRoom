import assert from 'node:assert/strict';
import test from 'node:test';
import { invented } from '../../../sim/ports/passage/end.ts';
import { chanceOf } from '../../../sim/things/chance.ts';
import { given } from '../../../sim/worlds/one-job.ts';
import { answer, calls, FORM, NEW, type By, type End, type Files, type Job, type Keeps, type Over } from '../../../src/passage/offers.ts';
import { readAsked } from '../../../src/passage/calls/ask.ts';
import { isCommandWord, isCommitNumber, isContainerNumber, isFileName, isFolderName, isMark, isVariable, type Bytes } from '../../../src/shared/domain/texts.ts';
import { exchangeOf, type Message } from '../../driver/saved.ts';

const commit = (short: string) => given(isCommitNumber, short.repeat(5));
const file = (name: string) => given(isFileName, name);
/** What stands in the kept exchange, written once more by hand. */
const JOB: Job = {
  run: given(isMark, 'm4k2x8s1'), copy: given(isMark, 'c07be1d4'),
  code: { store: given(isMark, '51be09aa'), work: commit('3f9c21d8'), head: commit('e41b7702'), brought: commit('7ad05c13'), branches: [{ name: given(isFolderName, 'main'), commit: commit('9a0c55e1') }] },
  packages: null, prepare: { text: given(isCommandWord, 'npm ci'), again_for: [file('package-lock.json')] }, keep: [file('node_modules')],
  command: [...['npm', 'run', 'e2e', '--', '--say="it\'s here"'].map((word) => given(isCommandWord, word)), { brought: file('0/probe.sh') }, { before: given(isCommandWord, '--config='), brought: file('1/config.json') }],
  folder: given(isFolderName, ''), variables: [given(isVariable, 'CI=1')],
  docker: true, bring: [file('report/*'), file('$TMPDIR/logs-*')], seconds: 1200, leaves_nothing: false,
};
/** The same exchange in both numbers. In the second the first two files come together, and one more by itself. */
const EXCHANGES = [1, 2].map((form) => ({ form, exchange: exchangeOf(form) }));
const bytesOf = (bytes: Uint8Array): Bytes => ({ size: bytes.length, async *pieces() { if (bytes.length) yield bytes; } });
async function all(bytes: Bytes): Promise<number[]> {
  const out: number[] = [];
  for await (const piece of bytes.pieces()) { assert.notEqual(piece, 'gone'); out.push(...piece as Uint8Array); }
  return out;
}
async function read(end: End, size: number): Promise<number[]> {
  const out: number[] = [];
  while (out.length < size) {
    const piece = await end.some(size - out.length);
    if (piece === 'gone') break;
    out.push(...piece);
  }
  return out;
}
/** One sign for each byte, so that a difference can be read. */
const signs = (bytes: Iterable<number>) => Array.from(bytes, (byte) => String.fromCharCode(byte)).join('');
const same = (heard: readonly number[], kept: Message) => assert.equal(signs(heard), signs(kept.wire));

for (const { form, exchange: EXCHANGE } of EXCHANGES) test(`form ${form}: the worker's end says the kept calls byte by byte, and understands the kept answers`, async () => {
  const [mine, theirs] = invented((most) => 1 + chanceOf(most)(most));
  const receiver = (async () => {
    for (const { call, answer: said } of EXCHANGE) { same(await read(theirs, call.wire.length), call); assert.equal(await theirs.write(said.wire), 'written'); }
  })();
  const link = calls(mine);
  const sent = Buffer.concat(EXCHANGE.filter(({ call }) => call.word === 'files').map(({ call }) => call.bytes));
  const files = (name: string, length: number, runs: boolean, from: number, to?: number): Files => ({ name: file(name), length, runs, bytes: bytesOf(sent.subarray(from, to)) });
  const says = (text: string | Uint8Array) => bytesOf(typeof text === 'string' ? new TextEncoder().encode(text) : text);
  const fish = new TextEncoder().encode('ok 1 \u{1f41f}\n');

  // Whoever speaks the second number hears the first one from a receiver of before.
  assert.deepEqual(await link.ask({ form }), { form, do: 'run', ...JOB });
  assert.deepEqual(await link.report({ what: 'container', number: given(isContainerNumber, '4be1c07d'.repeat(8)) }), { do: 'go-on' });
  const fetched = await link.fetch({ what: 'code', has: [commit('9a0c55e1')] });
  assert.ok(typeof fetched === 'object' && fetched.do === 'go-on');
  assert.deepEqual(await all(fetched.bytes), [...EXCHANGE[2]?.answer.bytes ?? []]);
  assert.deepEqual(await link.report({ what: 'printed', from: 'prepare', at: 0, bytes: says('added 12 packages\n') }), { do: 'go-on' });
  assert.deepEqual(await link.place({ ready: true }), { do: 'wait' });
  assert.deepEqual(await link.report({ what: 'nothing' }), { do: 'go-on' });
  assert.deepEqual(await link.place({ ready: true }), { do: 'begin', processes: 4 });
  assert.deepEqual(await link.report({ what: 'printed', from: 'out', at: 18, bytes: says(fish.subarray(0, 7)) }), { do: 'go-on' });
  assert.deepEqual(await link.report({ what: 'printed', from: 'out', at: 25, bytes: says(fish.subarray(7)) }), { do: 'go-on' });
  assert.deepEqual(await link.report({ what: 'printed', from: 'err', at: 28, bytes: says('not ok 2\n') }), { do: 'end' });
  assert.deepEqual(await link.report({ what: 'printed', from: 'programs', at: 37, bytes: says('node server.js\n') }), { do: 'end' });
  assert.deepEqual(await link.report({ what: 'over', by: 'cut' }), { do: 'end' });
  assert.deepEqual(await link.report({ what: 'ended', exit: 143, files: form + 1 }), { do: 'go-on' });
  const [page, script, tides] = [files('report/deep/1.html', 63, false, 0, 44), files('$TMPDIR/logs-1/again.sh', 21, true, 44, 85), files('report/tides.txt', 18, false, 85)];
  assert.equal(link.together([page, script]), form);
  if (form === 1) for (const one of [page, script]) assert.deepEqual(await link.files(one), { do: 'go-on' });
  else { assert.deepEqual(await link.files(page, script), { do: 'go-on' }); assert.deepEqual(await link.files(tides), { do: 'go-on' }); }
  await receiver;
});

test('a job of which nobody says whether it may leave something leaves nothing', () => {
  const { leaves_nothing: _, ...unsaid } = JOB;
  const heard = (job: object) => { const said = readAsked({ form: FORM, do: 'run', ...job }, { form: FORM }); return said?.do === 'run' ? said.leaves_nothing : said; };
  assert.deepEqual([heard(JOB), heard(unsaid), heard({ ...unsaid, leaves_nothing: 'no' })], [false, true, undefined]);
});

test('a job measures time only when somebody says so', () => {
  const heard = (more: object) => { const said = readAsked({ form: FORM, do: 'run', ...JOB, ...more }, { form: FORM }); return said?.do === 'run' ? said.measures ?? false : said; };
  assert.deepEqual([heard({}), heard({ measures: true }), heard({ measures: false }), heard({ measures: 'yes' })], [false, true, false, undefined]);
});

for (const { form, exchange: EXCHANGE } of EXCHANGES) test(`form ${form}: the receiver's end answers the kept calls byte by byte, and keeps all that they say`, async () => {
  const [mine, theirs] = invented((most) => 1 + chanceOf(most)(most));
  const kept = { over: null as Over | null, by: null as By | null, containers: [] as string[], printed: [] as [string, string][], files: [] as [string, number, boolean, number[]][] };
  const answers = [{ do: 'wait' as const }, { do: 'begin' as const, processes: 4 }];
  const goesOn = EXCHANGE.filter(({ call }) => call.word === 'place' || (call.word === 'report' && call.json.what !== 'ended')).map(({ answer: said }) => said.json.do === 'end' ? 'end' as const : 'go-on' as const);
  const keeps: Keeps = {
    async output({ from, bytes }) { kept.printed.push([from, signs(bytes)]); return 'kept'; },
    cut: async () => 'kept',
    async progress({ over, by }) { [kept.over, kept.by] = [over, by]; return 'kept'; },
    async container(number) { kept.containers.push(number); return 'kept'; },
    async file({ bytes }, parts) { const its = await all(bytes); for (const { name, length, runs, at, size } of parts) kept.files.push([name, length, runs, its.slice(at, at + size)]); return 'kept'; },
    fetched: async (said) => { assert.deepEqual(said, { what: 'code', has: [commit('9a0c55e1')] }); return { do: 'go-on', bytes: bytesOf(EXCHANGE[2]?.answer.bytes as Uint8Array) }; },
    place: async () => answers.shift() ?? { do: 'leave' },
    goesOn: () => goesOn.shift() ?? 'go-on',
  };
  const sent = EXCHANGE.filter(({ call }) => call.word === 'files').flatMap(({ call }) => [...call.bytes]);
  const receiver = answer(mine, JOB, NEW, keeps);
  for (const { call, answer: said } of EXCHANGE) { await theirs.write(call.wire); same(await read(theirs, said.wire.length), said); }
  assert.equal((await receiver).how, 'over');
  assert.equal(await theirs.some(1), 'gone');
  assert.deepEqual(kept, {
    over: 'whole', by: 'cut', containers: ['4be1c07d'.repeat(8)],
    printed: [['prepare', 'added 12 packages\n'], ['out', 'ok 1 \xf0\x9f'], ['out', '\x90\x9f\n'], ['err', 'not ok 2\n'], ['programs', 'node server.js\n']],
    files: [['report/deep/1.html', 63, false, sent.slice(0, 44)], ['$TMPDIR/logs-1/again.sh', 21, true, sent.slice(44, 85)], ...form === 2 ? [['report/tides.txt', 18, false, sent.slice(85)]] : []],
  });
});
