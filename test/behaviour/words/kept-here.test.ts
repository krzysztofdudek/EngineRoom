// `--here` for code that runs nowhere else: the card and the command say it, so the answer is the same whether or not a queue is heard.
import assert from 'node:assert/strict';
import test from 'node:test';
import { cardsIn } from '../../../sim/ports/code/cards.ts';
import { folderOn } from '../../../sim/ports/code/folder.ts';
import { called, hand } from '../../../sim/things/queued.ts';
import { FOUND, types } from '../../../sim/things/typing.ts';
import type { Found, Stays } from '../../../src/code/offers.ts';
import { DEFAULTS, newLine, newQueue } from '../../../src/line/offers.ts';
import { over, WORDS } from '../../driver/evening.ts';
import { invented } from '../../driver/people.ts';
import { CLIENT, finds, lays, OWN, refusal, tidebook, typing } from '../../driver/typing.ts';

const alice = () => invented(folderOn, cardsIn);
const HERE = { here: true };
const TIDEBOOK = 'example.com/brook/tidebook';
/** What the line hears of a command that was found so. */
const hears = async (found: Found) => (await types(['--here', ...WORDS], { found, says: [over('430')] })).handed[0]?.typed.no_job;

test('every command of code that goes to no other computer may run in the folder', async () => {
  const computer = alice();
  for (const [card, may] of [
    [{ stays: [TIDEBOOK] }, true], [{ stays: ['*'] }, true], [{ heavy_on: ['Heron'] }, true],
    [{ recognise: { repositories: ['example.com/brook/osprey'] } }, true],
    [{}, false], [{ stays: ['example.com/brook/osprey'] }, false],
  ] as const) {
    await tidebook(computer, {}, { own: { ...OWN, ...card } });
    const found = await finds(typing(computer), computer, ['make'], 'tidebook', HERE);
    assert.deepEqual([found.runs, await hears(found)], ['asked', may], JSON.stringify(card));
  }
  await tidebook(computer, {}, { own: OWN, client: CLIENT });
  await computer.puts({ 'loose/a.ts': 'a' });
  const loose = await finds(typing(computer), computer, ['make'], 'loose', HERE);
  assert.deepEqual([loose.stays?.why, await hears(loose)], ['no-repository', true]);
  for (const stays of [{ why: 'not-compared', repositories: [], path: null }, { why: 'files-of-kept', shared: 1, of: 1, files: [] }, { why: 'history-of-kept' }] satisfies readonly Stays[]) {
    assert.equal(await hears({ ...FOUND, runs: 'asked', stays }), true, stays.why);
  }
});
test('a copy of code that a card keeps may run in its folder, also where the card of that folder lets jobs go', async () => {
  const computer = alice();
  const files = Object.fromEntries(Array.from({ length: 12 }, (_, nth) => [`src/part${nth}.ts`, `export const part${nth} = '${'kept text '.repeat(30)}${nth}';\n`]));
  const lies = (folder: string) => computer.puts(Object.fromEntries(Object.entries(files).map(([name, text]) => [`${folder}/${name}`, text])));
  await lays(computer, { own: { ...OWN, stays: ['example.com/brook/letters'] } });
  await computer.repository('letters', { origin: 'git@example.com:brook/letters.git' });
  await lies('letters');
  await computer.commits('letters');
  await lies('loose');
  await computer.puts({ 'other/a.ts': 'a' });
  for (const [folder, may] of [['loose', true], ['other', false]] as const) {
    const { handed } = await types(['--here', ...WORDS], { real: { code: typing(computer).code, folder: computer.path(folder) }, says: [over('430')] });
    assert.deepEqual([handed[0]?.found.runs, handed[0]?.typed.no_job], ['asked', may], folder);
  }
});
test('whoever types --here hears when nobody could see what the command made at Docker', async () => {
  const says = [{ prints: 'no-door\n', from: 'prepare' as const }, over('430')];
  const err = async (line: readonly string[], found: Found, all: typeof says | [ReturnType<typeof over>]) => (await types(line, { found, says: all })).screen.err;
  const inFolder: Found = { ...FOUND, runs: 'asked', stays: { why: 'no-card' } };
  const LINE = /^lease: Docker did not answer in time, or it is not on this computer, .* are not cleared up\. /m;
  assert.match(await err(['--here', ...WORDS], inFolder, says), LINE);
  assert.doesNotMatch(await err(['--here', ...WORDS], inFolder, [over('430')]), /Docker/);
  assert.doesNotMatch(await err(WORDS, FOUND, says), /Docker/, 'a job on a copy says something else there');
});
test('where something is only to be mended, nobody has decided that the code stays', async () => {
  for (const stays of [{ why: 'could-not-look' }, { why: 'broken-card', file: null, wrong: null }, { why: 'two-cards', cards: [] }, { why: 'command-looks-like-password' }] satisfies readonly Stays[]) {
    assert.equal(await hears({ ...FOUND, runs: 'asked', stays }), false, stays.why);
  }
});
test('--here changes nothing for a repository whose card always runs it in the folder', async () => {
  const computer = alice();
  await tidebook(computer, {}, { own: { ...OWN, as_you: [TIDEBOOK] } });
  for (const words of [['npm', 'test'], ['docker', 'exec', 'web', 'make']]) {
    const [plain, here] = [await finds(typing(computer), computer, words), await finds(typing(computer), computer, words, 'tidebook', HERE)];
    assert.equal(here.runs, 'card');
    assert.deepEqual(here, plain);
  }
});

test('what the card and the command say gets the same answer while nobody hears the queue, and after', () => {
  const own = hand(DEFAULTS, newLine(called('Heron'), newQueue));
  own.begins('Heron'); own.says('Heron');
  const queue = hand();
  const answers = (when: string) => { for (const [nth, some] of ([{ runs: 'asked', no_job: true }, { runs: 'card' }] as const).entries()) for (const line of [own, queue]) {
    const mark = `${when}${nth}`;
    line.hands(mark, { may_go: 'home', seen_outside: 'counts', ...some });
    assert.equal(line.job(mark).over, null, `${mark} ${line === own ? 'here' : 'at the queue'}`);
  } };
  queue.begins('Heron', 'Anvil');
  own.move({ what: 'silent' });
  answers('early');
  queue.says('Heron'); queue.says('Anvil');
  own.says('Heron');
  answers('late');
});

test('a star alone names every command that no other entry names, wherever it stands', async () => {
  const computer = alice();
  const jobs = [{ command: '*', minutes: 5, prepare: 'make tools' }, { command: 'npm test *', minutes: 9 }];
  await tidebook(computer, { 'lease.json': JSON.stringify({ form: 1, jobs }) });
  const typed = typing(computer);
  for (const [words, command, minutes] of [[['npm', 'test', 'a'], 'npm test *', 9], [['make'], '*', 5], [['npm'], '*', 5]] as const) {
    const { kind, limits, job } = await finds(typed, computer, words);
    assert.deepEqual([kind.command, limits.minutes, job.prepare?.text ?? null], [command, minutes, command === '*' ? 'make tools' : null], words.join(' '));
  }
  assert.deepEqual(await refusal(typed, computer, ['git', 'push']), { refused: 'acts-outside', words: 'git push' }, 'it says nothing about what a command does');
  const { screen } = await types(['project', 'try', '--', 'make'], { found: await finds(typed, computer, ['make']), form: 'no answer' });
  assert.match(screen.out, /^Project brook\/tidebook, job "\*", settings in lease\.json$/m);
});
