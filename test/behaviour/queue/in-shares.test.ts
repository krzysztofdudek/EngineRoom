// A job in shares, from the command that typed it to its result, with receivers and a queue that ship.
import assert from 'node:assert/strict';
import test from 'node:test';
import { passes, passing } from '../../../sim/things/passing.ts';
import { computerIn } from '../../../sim/things/receiving.ts';
import { types } from '../../../sim/things/typing.ts';
import { given, type Script } from '../../../sim/worlds/one-job.ts';
import { name } from '../../../sim/worlds/two-computers.ts';
import { isCommandWord, type Mark } from '../../../src/shared/domain/texts.ts';
import type { HandIn, Over, Refusal, Unsure } from '../../../src/talk/offers.ts';
import { COMPUTES, printedBy, SCRIPT, two, typed } from '../../driver/two.ts';

const GREEN: Script = { ...SCRIPT, exit: 0 };
const TYPED = ['npm', 'test'].map((word) => given(isCommandWord, word));
const SHARES = { words: given(isCommandWord, '--share {k}/{n}'), most: 4 };
const GABLE = name('Gable');
const large = (mark: string, more: Partial<HandIn['found']> = {}, typing: Partial<HandIn['typed']> = {}): HandIn => { const job = typed(mark); return { ...job, typed: { ...job.typed, ...typing }, found: { ...job.found, remember: true, shares: SHARES, may_go: { computers: [name('Heron'), name('Anvil'), GABLE], rented: false }, ...more }, picture: job.picture && { ...job.picture, may_go: { computers: [name('Heron'), name('Anvil'), GABLE], rented: false } } }; };
const isOver = (over: Over | Refusal | Unsure | 'no answer'): Over => { assert.ok(typeof over === 'object' && 'what' in over, JSON.stringify(over)); return over; };

/** Anvil and Gable with two cores each, so that four shares have a place. A share that runs on Gable ends with `exit`. */
async function world({ exit = 0, vanishes }: { readonly exit?: number; readonly vanishes?: readonly number[] } = {}) {
  const made = await two({ script: GREEN, anvil: { facts: { ...COMPUTES, cores: 4 } } });
  made.place.lists(GABLE);
  const gable = computerIn(made.place, made.clock, GABLE, { facts: { ...COMPUTES, cores: 4 }, script: { ...GREEN, exit }, ...vanishes && { vanishes } });
  await passes(made.clock, 65_000);
  return { ...made, gable };
}
const words = (commands: readonly ({ readonly command: readonly unknown[] } | undefined)[]) => commands.map((one) => one?.command.slice(-2).join(' ')).sort();
const ofJobs = (...computers: readonly Awaited<ReturnType<typeof two>>['anvil'][]) => computers.flatMap(({ really }) => [...really.values()].map((one) => one.job));
const textOf = (bytes: Uint8Array) => new TextDecoder().decode(bytes);
/** The run under which the output of all shares stands. */
const runIn = ({ said }: ReturnType<Awaited<ReturnType<typeof two>>['heron']['types']>): Mark => { const begun = said.find((one) => one.what === 'begun'); assert.ok(begun?.what === 'begun'); return begun.run; };

test('shares run on several computers, and whoever typed the job gets one number, one result, the output of each under its line, and a folder of files for each', async () => {
  const { clock, heron, anvil, gable } = await world();
  const job = heron.types(large('j1'));
  const over = isOver(await passing(clock, job.over));
  assert.deepEqual(words(ofJobs(anvil, gable)), ['--share 1/4', '--share 2/4', '--share 3/4', '--share 4/4']);
  assert.deepEqual(job.states(), ['waits', 'given', 'begun']);
  assert.deepEqual([over.number, over.how, over.exit, over.shares, over.lacks], ['1', 'ran', 0, { n: 4, ks: [1, 2, 3, 4], red: [] }, null]);
  const parts = job.text(runIn(job)).split(/^(?=lease-notes )/m);
  assert.equal(parts.length, 4);
  for (const part of parts) {
    const [line = '', ...rest] = part.split(/(?<=\n)/);
    assert.match(line, /^lease-notes \{"note":"share","k":\d,"n":4,"on":"(Anvil|Gable)","seconds":\d+,"red":false\}\n$/);
    assert.equal(rest.join(''), printedBy(GREEN));
  }
  const [, folder] = over.files && 'count' in over.files ? [over.files.count, over.files.folder] : [];
  assert.equal(over.files && 'count' in over.files && over.files.count, 8);
  const lie = [...heron.disk.keys()].filter((path) => path.startsWith(`${folder}/`)).map((path) => path.slice(`${folder}/`.length));
  for (const k of [1, 2, 3, 4]) assert.ok(lie.includes(`share-${k}/report/1.html`), lie.join(' '));
});

test('a red share is told while the others go on, and then only what was red runs once more, on the code as it is then', async () => {
  const { clock, heron, anvil, gable } = await world({ exit: 7 });
  const job = heron.types(large('j1', {}, { words: TYPED }));
  const over = isOver(await passing(clock, job.over));
  const red = over.shares?.red ?? [];
  assert.deepEqual([over.how, over.exit, red.length], ['ran', 7, 2]);
  assert.equal(job.text(runIn(job)).match(/"red":true/g)?.length, 2);
  const again = await passing(clock, heron.command.red({ number: name('1') }));
  assert.ok(typeof again === 'object' && 'words' in again, JSON.stringify(again));
  assert.deepEqual([again.folder, again.only], ['/home/alice/tidebook', { n: 4, ks: red }]);
  const before = ofJobs(anvil, gable).length;
  const second = heron.types(large('j2', {}, { words: again.words, ...again.only && { only: again.only } }));
  const then = isOver(await passing(clock, second.over));
  assert.deepEqual(then.shares?.ks, red);
  assert.deepEqual(ofJobs(anvil, gable).length - before, 2);
});

test('what was red is asked for in vain while the job runs, when it was green, and when nobody knows it', async () => {
  const { clock, heron } = await world();
  const job = heron.types(large('j1'));
  await passes(clock, 12_000);
  const asks = (number: string) => passing(clock, heron.command.red({ number: name(number) }));
  assert.deepEqual(await asks('1'), { refused: 'not-over' });
  await passing(clock, job.over);
  assert.deepEqual(await asks('1'), { refused: 'nothing-red' });
  assert.deepEqual(await asks('9'), { refused: 'unknown-job' });
});

test('the same command on the same code has the result of all shares from memory, with their output and files', async () => {
  const { clock, heron, anvil, gable } = await world();
  isOver(await passing(clock, heron.types(large('j1')).over));
  await passes(clock, 60_000);
  const second = gable.types(large('j2'));
  const over = isOver(await passing(clock, second.over));
  assert.equal(ofJobs(anvil, gable).length, 4);
  assert.deepEqual([over.exit, over.result_of, over.shares?.ks.length], [0, '1', 4]);
  assert.equal(over.files && 'count' in over.files && over.files.count, 8);
});

test('the queue goes away while shares run and between two that are over, and still each has its output once', async () => {
  for (const after of [12_000, 17_000, 19_000, 21_000]) {
    const { clock, place, queue, heron, anvil, gable } = await world();
    const job = heron.types(large('j1'));
    await passes(clock, after);
    await queue.close();
    await passes(clock, 20_000);
    const next = await place.begin();
    assert.ok(typeof next !== 'string');
    const over = isOver(await passing(clock, job.over));
    assert.deepEqual([over.exit, over.shares?.ks.length, ofJobs(anvil, gable).length], [0, 4, 4], `${after}`);
    const text = job.text(runIn(job));
    assert.equal(text.match(/"note":"share"/g)?.length, 4);
    assert.equal(text.length, text.split(/^(?=lease-notes )/m).reduce((sum, part) => sum + part.split('\n')[0]!.length + 1 + printedBy(GREEN).length, 0));
  }
});

test('the status shows one job with its shares, and the record keeps one line with the runs of all', async () => {
  const { clock, place, heron } = await world({ exit: 7 });
  const job = heron.types(large('j1', { shares: { ...SHARES, most: 6 } }));
  await passes(clock, 9_000);
  const said = await passing(clock, heron.command.status());
  assert.ok(typeof said === 'object' && 'form' in said);
  const form = JSON.parse(textOf(said.form));
  const shown = [];
  for (const more of [[], ['--all']]) shown.push((await types(['status', ...more], { form: JSON.stringify(form), typedHere: said.own })).screen.shown);
  await passing(clock, job.over);
  const [anvil, gable] = form.groups;
  assert.deepEqual([anvil.runs.length, gable.runs.length, form.waiting.length, form.today.jobs], [1, 0, 0, 1]);
  const { number, cores, shares } = anvil.runs[0];
  assert.deepEqual([number, cores, { ...shares, running: shares.running.map(({ share, on }: { readonly share: number; readonly on: string }) => [share, on]) }], [1, 8, { of: 4, done: 0, red: 0, waits: 0, running: [[1, 'Anvil'], [2, 'Gable'], [3, 'Anvil'], [4, 'Gable']] }]);
  assert.match(shown[0] ?? '', /^brook\/tidebook: 1 runs, 0 of 4 shares over, 4 run now$/m);
  assert.match(shown[1] ?? '', /^Anvil cpu .*: runs, 4 cores: job 1 of Heron .*, 2 shares here, 0 of 4 shares over$/m);
  assert.match(shown[1] ?? '', /^Gable cpu .*: runs, 4 cores: 2 shares of job 1$/m);
  const lines = await place.record.since(0);
  assert.equal(lines.length, 1);
  const [{ known, ...counted }] = lines as [(typeof lines)[number]];
  assert.deepEqual([counted.job, counted.coresSetAside, known?.exit, known?.shares?.of, known?.shares?.red.length, known?.runs.map((run) => run.share).toSorted()], [1, 8, 7, 4, 2, [1, 2, 3, 4]]);
});
