// A job in shares, from the command that typed it to its result, with receivers and a queue that ship.
import assert from 'node:assert/strict';
import test from 'node:test';
import { passes, passing } from '../../../sim/things/passing.ts';
import { computerIn } from '../../../sim/things/receiving.ts';
import { types } from '../../../sim/things/typing.ts';
import { given, type Script } from '../../../sim/worlds/one-job.ts';
import { name } from '../../../sim/worlds/two-computers.ts';
import { isCommandWord, isMark, type Mark } from '../../../src/shared/domain/texts.ts';
import type { HandIn, Over, Refusal, Unsure } from '../../../src/talk/offers.ts';
import { COMPUTES, printedBy, SCRIPT, two, typed } from '../../driver/two.ts';

const GREEN: Script = { ...SCRIPT, exit: 0 };
const TYPED = ['npm', 'test'].map((word) => given(isCommandWord, word));
const SHARES = { words: given(isCommandWord, '--share {k}/{n}'), most: 4 };
const GABLE = name('Gable');
const large = (mark: string, more: Partial<HandIn['found']> = {}, typing: Partial<HandIn['typed']> = {}): HandIn => { const job = typed(mark); return { ...job, typed: { ...job.typed, ...typing }, found: { ...job.found, remember: true, shares: SHARES, may_go: { computers: [name('Heron'), name('Anvil'), GABLE], rented: false }, ...more }, picture: job.picture && { ...job.picture, may_go: { computers: [name('Heron'), name('Anvil'), GABLE], rented: false } } }; };
const isOver = (over: Over | Refusal | Unsure | 'no answer'): Over => { assert.ok(typeof over === 'object' && 'what' in over, JSON.stringify(over)); return over; };

/** Anvil and Gable with two cores each, so that four shares have a place. A share that runs on Gable ends with `exit`. */
async function world({ exit = 0, vanishes, noRoom, notReady, heron }: { readonly exit?: number; readonly notReady?: 'no-room'; readonly vanishes?: readonly number[]; readonly noRoom?: true; readonly heron?: NonNullable<Parameters<typeof two>[0]>['heron'] } = {}) {
  const made = await two({ script: GREEN, ...heron && { heron }, anvil: { facts: { ...COMPUTES, cores: 4 } } });
  made.place.lists(GABLE);
  const gable = computerIn(made.place, made.clock, GABLE, { facts: { ...COMPUTES, cores: 4 }, script: { ...GREEN, exit, ...noRoom && { noRoom }, ...notReady && { notReady } }, ...vanishes && { vanishes } });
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
  assert.deepEqual([over.number, over.how, over.exit, over.shares, over.lacks], ['1', 'ran', 0, { n: 4, ks: [1, 2, 3, 4], red: [], not_run: [] }, null]);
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
  const [first] = form.groups[0].runs;
  const lost = { ...form, groups: [{ ...form.groups[0], runs: [{ ...first, shares: { ...first.shares, done: 2, red: 1, did_not_run: 1 } }] }, ...form.groups.slice(1)] };
  assert.match((await types(['status'], { form: JSON.stringify(lost), typedHere: said.own })).screen.shown, /: 1 runs, 2 of 4 shares over, 1 red, 1 did not run, 4 run now$/m);
  await passing(clock, job.over);
  const [anvil, gable] = form.groups;
  assert.deepEqual([anvil.runs.length, gable.runs.length, form.waiting.length, form.today.jobs], [1, 0, 0, 1]);
  const { number, cores, shares } = anvil.runs[0];
  assert.deepEqual([number, cores, { ...shares, running: shares.running.map(({ share, on }: { readonly share: number; readonly on: string }) => [share, on]) }], [1, 8, { of: 4, done: 0, red: 0, did_not_run: 0, waits: 0, running: [[1, 'Anvil'], [2, 'Gable'], [3, 'Anvil'], [4, 'Gable']] }]);
  assert.match(shown[0] ?? '', /^brook\/tidebook: 1 runs, 0 of 4 shares over, 4 run now$/m);
  assert.match(shown[1] ?? '', /^Anvil cpu .*: runs, 4 cores: job 1 of Heron .*, 2 shares here, 0 of 4 shares over$/m);
  assert.match(shown[1] ?? '', /^Gable cpu .*: runs, 4 cores: 2 shares of job 1$/m);
  const lines = await place.record.since(0);
  assert.equal(lines.length, 1);
  const [{ known, ...counted }] = lines as [(typeof lines)[number]];
  assert.deepEqual([counted.job, counted.coresSetAside, known?.exit, known?.shares?.of, known?.shares?.red.length, known?.runs.map((run) => run.share).toSorted()], [1, 8, 7, 4, 2, [1, 2, 3, 4]]);
});

/** Nobody gets code of the queue from now on. The invented store looks at no code that is only bytes, so here it asks for all. */
function keepsCode({ place }: Awaited<ReturnType<typeof two>>) {
  place.judges({ rented: [], letsRent: () => true, letsRentNow: async () => true, rules: given(isMark, 'none'), looks: async () => 'stays' });
  const nothing = async function* () {};
  place.store.take = async (_, __, ___, { looks }) => await looks('history', null, nothing(), { files: [], commits: [] }) ? 'taken' : 'refused';
}

test('code that is refused goes to nobody, so red shares that were to run once more run as a whole where they were typed', async () => {
  const made = await world({ heron: { facts: { ...COMPUTES, cores: 4 } } });
  keepsCode(made);
  const { clock, heron, anvil, gable } = made;
  const over = isOver(await passing(clock, heron.types(large('j1', {}, { only: { n: 8, ks: [3, 5] } })).over));
  assert.deepEqual([over.how, over.exit, over.on, over.shares], ['ran', 0, name('Heron'), undefined]);
  assert.deepEqual([ofJobs(heron).length, ofJobs(heron).some((one) => one?.command.includes(given(isCommandWord, '--share'))), ofJobs(anvil, gable).length], [1, false, 0]);
});

test('a whole check that waits goes on waiting when what was red is asked for once more in the same folder', async () => {
  const { clock, heron } = await world({ exit: 7 });
  const same = given(isMark, 'f01der');
  const full = heron.types(large('j1'));
  await passes(clock, 9_000);
  const whole = heron.types(large('j2', { same }));
  await passes(clock, 2_000);
  const red = heron.types(large('j3', { same }, { only: { n: 4, ks: [2] } }));
  const overs = (await passing(clock, Promise.all([full.over, whole.over, red.over]))).map(isOver);
  assert.deepEqual(overs.map(({ how, shares }) => [how, shares?.ks.length]), [['ran', 4], ['ran', 4], ['ran', 1]]);
});

test('the files of the other shares come home when one has left its own behind', async () => {
  const { clock, heron } = await world({ noRoom: true });
  const { files } = isOver(await passing(clock, heron.types(large('j1')).over));
  assert.deepEqual(files && 'count' in files && [files.count, files.behind], [4, 'no-room']);
});

test('the files of green shares come home when other shares did not run', async () => {
  let isFull = false;
  // Its disk is full once four shares have their copies, so the last two get none.
  const script = { ...GREEN, get notReady() { return isFull ? 'no-room' : undefined; } } as Script;
  const { clock, heron, anvil } = await two({ script: GREEN, heron: { vanishes: [Infinity] }, anvil: { facts: { ...COMPUTES, cores: 8 }, script } });
  await passes(clock, 5_000);
  const may_go = { computers: [name('Anvil')], rented: false } as const;
  const handed = large('j1', { may_go }, { only: { n: 6, ks: [1, 2, 3, 4, 5, 6] } });
  const job = heron.types({ ...handed, picture: handed.picture && { ...handed.picture, may_go } });
  while (![...anvil.really.values()].some(({ began }) => began)) await passes(clock, 500);
  isFull = true;
  const over = isOver(await passing(clock, job.over));
  const ran = 6 - (over.shares?.not_run.length ?? 0);
  assert.ok(over.how === 'did-not-run' && ran > 0 && ran < 6, JSON.stringify(over));
  assert.deepEqual([over.in_vain?.how, over.shares?.red, over.files && 'count' in over.files && over.files.count], ['no-room', [], 2 * ran]);
  const folder = over.files && 'count' in over.files ? over.files.folder : '';
  assert.equal([...heron.disk.keys()].filter((path) => path.startsWith(`${folder}/share-`)).length, 2 * ran);
});

test('the output of shares waits while the disk of the queue is almost full, and comes as soon as there is room', async () => {
  const { clock, place, heron } = await world();
  const job = heron.types(large('j1'));
  // All have printed what they print, and none has said yet that it is over.
  await passes(clock, 18_500);
  let isHome = false;
  void job.over.then(() => { isHome = true; });
  place.shelf.leaves(1_000_000_000);
  await passes(clock, 120_000);
  assert.equal(isHome, false);
  place.shelf.leaves(200_000_000_000);
  assert.equal(isOver(await passing(clock, job.over)).shares?.ks.length, 4);
});

test('of a job that did not run nobody knows what is red, and of one in shares those run once more that did not', async () => {
  const { clock, heron } = await world();
  const asks = (number: string) => passing(clock, heron.command.red({ number: name(number) }));
  const nowhere = heron.types(large('j1', { system: 'macos', shares: SHARES }, { words: TYPED }));
  assert.equal(isOver(await passing(clock, nowhere.over)).how, 'did-not-run');
  assert.deepEqual(await asks('1'), { refused: 'no-result' });
  const full = await world({ notReady: 'no-room' });
  const only_there = { computers: [name('Heron'), GABLE], rented: false } as const;
  const handed = large('j1', { may_go: only_there }, { words: TYPED });
  const over = isOver(await passing(full.clock, full.heron.types({ ...handed, picture: handed.picture && { ...handed.picture, may_go: only_there } }).over));
  assert.deepEqual([over.how, over.why, over.shares?.red, over.shares?.not_run], ['did-not-run', 'lost-twice', [], over.shares?.ks]);
  const again = await passing(full.clock, full.heron.command.red({ number: name('1') }));
  assert.deepEqual(typeof again === 'object' && 'only' in again && again.only, { n: over.shares?.n, ks: over.shares?.ks });
});

test('a job for the graphics card whose entry says how it is cut runs as one job, beside one of which it is known when it ends', async () => {
  const { clock, heron, anvil } = await two({ script: { ...GREEN, steps: [{ rest: 300_000 }] }, anvil: { facts: { ...COMPUTES, cores: 4 }, machine: () => ({ gpu: true, memory_free: 28e9 }) } });
  await passes(clock, 65_000);
  const only = (job: HandIn): HandIn => ({ ...job, found: { ...job.found, may_go: { computers: [name('Heron'), name('Anvil')], rented: false } }, picture: job.picture && { ...job.picture, may_go: { computers: [name('Heron'), name('Anvil')], rented: false } } });
  // Its first run tells how long it takes, so its second one is known to end.
  const build = (mark: string) => { const job = only(large(mark)); const { shares: _, ...found } = job.found; return { ...job, found: { ...found, remember: false, job: { ...found.job, command: ['npm', 'run', 'build'].map((word) => given(isCommandWord, word)) } } }; };
  assert.equal(isOver(await passing(clock, heron.types(build('b1')).over)).how, 'ran');
  const other = heron.types(build('b2'));
  await passes(clock, 20_000);
  assert.equal(other.states().at(-1), 'begun');
  const draws = heron.types(only(large('j1', {}, { resource: 'gpu' })));
  const over = isOver(await passing(clock, draws.over));
  assert.deepEqual([over.how, over.exit, over.on, over.shares], ['ran', 0, 'Anvil', undefined]);
  assert.equal(isOver(await passing(clock, other.over)).how, 'ran');
  assert.ok(ofJobs(anvil).every((one) => !one?.command.join(' ').includes('--share')));
});
