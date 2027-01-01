// `--here` says where a job runs, and never who may know of it: others hear of it what they hear of the same command without it.
import assert from 'node:assert/strict';
import test from 'node:test';
import { cardsIn } from '../../../sim/ports/code/cards.ts';
import { folderOn } from '../../../sim/ports/code/folder.ts';
import { called } from '../../../sim/things/queued.ts';
import { SEVERAL, types } from '../../../sim/things/typing.ts';
import type { Around, Here, Stays } from '../../../src/code/offers.ts';
import { asksOf, forQueue, type HandIn, type HandUp } from '../../../src/talk/offers.ts';
import { readHandUp, writeHandUp } from '../../../src/talk/domain/handed.ts';
import { over } from '../../driver/evening.ts';
import { invented } from '../../driver/people.ts';
import { CLIENT, KEY, lays, OWN, tidebook, typing } from '../../driver/typing.ts';

const alice = () => invented(folderOn, cardsIn);
type Alice = ReturnType<typeof alice>;
type Case = {
  /** Lays what is there, and says what is typed when it is not `npm test` in `tidebook`. */
  lays(computer: Alice): Promise<{ readonly words?: readonly string[]; readonly at?: string; readonly swaps?: Partial<Around>; readonly more?: Partial<Here> } | void>;
};
const LETTERS = 'example.com/brook/letters';
const long = (text: string) => `${text}\n`.repeat(60);
const letters = async (computer: Alice) => {
  await computer.repository('post', { origin: 'git@example.com:brook/letters.git' });
  await computer.puts({ 'post/a.ts': long('a letter'), 'post/b.ts': long('another') });
  await computer.commits('post');
};
const withCard = (card: object, more: Readonly<Record<string, unknown>> = {}): Case => ({ lays: (computer) => tidebook(computer, {}, { own: { ...OWN, ...card }, ...more }) });

/** Each reason for which code stays, at least once. A new one is red here until somebody has said how it comes about. */
const STAYS: Readonly<Record<Stays['why'], Readonly<Record<string, Case>>>> = {
  'no-card': { 'no card names it': withCard({ recognise: { repositories: ['example.com/brook/osprey'] } }), 'there is no card': { lays: (computer) => tidebook(computer, {}, {}) } },
  'two-cards': { 'two cards name it': withCard({}, { client: { ...CLIENT, recognise: OWN.recognise } }) },
  'no-repository': { 'a folder in none, and two cards': { async lays(computer) { await lays(computer, { own: OWN, client: CLIENT }); await computer.puts({ 'loose/a.ts': 'a' }); return { at: 'loose' }; } } },
  'names-no-computer': { 'its card names this computer alone': withCard({ heavy_on: ['Heron'] }), 'its card names none': withCard({ heavy_on: undefined }), 'a client\'s card that names none': { async lays(computer) { await lays(computer, { client: CLIENT }); await computer.repository('booking', { origin: 'git@example.com:osprey/booking.git' }); await computer.puts({ 'booking/a.ts': 'a' }); await computer.commits('booking'); return { at: 'booking' }; } } },
  stays: {
    'its card keeps it': withCard({ stays: ['example.com/brook/tidebook'] }), 'its card keeps all': withCard({ stays: ['*'] }),
    'its card keeps it and runs it in the folder': withCard({ stays: ['example.com/brook/tidebook'], as_you: ['example.com/brook/tidebook'] }),
  },
  'broken-card': { 'a card is broken': withCard({}, { other: '{' }), 'nobody can read what its card keeps': withCard({ stays: 7 }) },
  'could-not-look': {
    'nobody can read the cards': { async lays(computer) { await tidebook(computer); return { swaps: { cards: cardsIn(computer.person, { areas: [computer.path('config/areas')], projects: '/x', secrets: [], isShut: true }) } }; } },
    'nobody can look through the code': { async lays(computer) { await tidebook(computer); return { swaps: { folder: { ...computer.folder, async *leaving() { yield 'could not ask' as const; } } } }; } },
  },
  'command-looks-like-password': { 'a password in the command': { async lays(computer) { await tidebook(computer); return { words: ['npm', 'test', `--key=${KEY}`] }; } } },
  'looks-like-password': { 'a password in a file': { lays: (computer) => tidebook(computer, { 'seed.ts': KEY }) } },
  'taken-along-stays': { 'the command takes along what a card keeps': { async lays(computer) { await tidebook(computer, {}, { own: { ...OWN, stays: [LETTERS] } }); await letters(computer); return { words: ['npm', 'test', computer.path('post/a.ts')] }; } } },
  'files-of-kept': { 'a copy of a kept one': { async lays(computer) { await tidebook(computer, { 'a.ts': long('a letter') }, { own: { ...OWN, stays: [LETTERS] } }); await letters(computer); } } },
  'history-of-kept': { 'a commit of a kept one': { async lays(computer) { await lays(computer, { own: { ...OWN, stays: [LETTERS] } }); await letters(computer); await computer.grows('logs', 'post', { origin: 'git@example.com:brook/logs.git' }); await computer.puts({ 'logs/own.ts': long('own') }); await computer.commits('logs'); return { at: 'logs' }; } } },
  'not-compared': { 'a kept one does not lie here': { async lays(computer) { await lays(computer, { own: { ...OWN, stays: [LETTERS] } }); await computer.puts({ 'loose/a.ts': 'a' }); return { at: 'loose' }; } } },
};

/** What the queue hears of it, by the program that ships on each side. */
function heardOf(job: HandIn): { readonly up: HandUp; readonly wire: string } {
  const wire = JSON.stringify(writeHandUp(forQueue(job, asksOf(job, called('Heron'), 1_000, null))));
  const up = readHandUp(JSON.parse(wire));
  assert.ok(up);
  return { up, wire };
}
async function typed(one: Case, here: boolean, says: readonly string[] = ['--what', 'Unit tests'], between = async (_: Alice) => {}) {
  const computer = alice();
  const { words = ['npm', 'test'], at = 'tidebook', swaps = {}, more = {} } = await one.lays(computer) ?? {};
  const code = typing(computer, more, swaps).code;
  const reasons: (Stays | null)[] = [];
  let looked = false;
  const sees: typeof code = { ...code, async find(...what) { if (looked) await between(computer); looked = true; return code.find(...what); }, async picture(...what) { const got = await code.picture(...what); if (!('refused' in got)) reasons.push(got.stays); return got; } };
  const { handed: [job] } = await types([...here ? ['--here'] : [], 'cpu', '--as', 'Alice', ...says, '--', ...words], { real: { code: sees, folder: computer.path(at) }, mine: SEVERAL, says: [over('430')] });
  return { job: job as HandIn, why: reasons.at(-1)?.why, looks: reasons.length, left: computer.person.pictures.size };
}
const NAMES = ['tidebook', 'logs', 'loose', 'booking', 'letters', 'npm', 'Alice', 'Unit tests', 'Own work', 'Osprey', 'alice'];

for (const [why, cases] of Object.entries(STAYS)) for (const [what, one] of Object.entries(cases)) test(`nobody elsewhere hears a name, with and without --here: ${what}`, async () => {
  const plain = await typed(one, false);
  if (plain.job.found.runs === 'copy') assert.equal(plain.why, why);
  for (const { job } of [plain, await typed(one, true)]) {
    const { up, wire } = heardOf(job);
    assert.deepEqual([up.asks.may_go, up.asks.known_as, up.work, NAMES.filter((name) => wire.includes(name))], ['home', undefined, null, []], wire);
  }
});

const MAY: Readonly<Record<string, Case>> = {
  'its card names another computer': withCard({}), 'its card lets others see all of it': withCard({ seen_outside: 'all' }), 'its card lets others count it': withCard({ seen_outside: 'counts' }),
  'a folder in no repository, and its only card': { async lays(computer) { await lays(computer, { own: OWN }); await computer.puts({ 'loose/a.ts': 'a' }); return { at: 'loose' }; } },
  'a client\'s code, as its card says': { async lays(computer) { await lays(computer, { client: { ...CLIENT, heavy_on: ['Anvil', 'Heron'] } }); await computer.repository('booking', { origin: 'git@example.com:osprey/booking.git' }); await computer.puts({ 'booking/a.ts': 'a' }); await computer.commits('booking'); return { at: 'booking' }; } },
  'a script that it takes along': { async lays(computer) { await tidebook(computer); await computer.puts({ '/tmp/x/probe.sh': 'echo' }); return { words: ['sh', computer.path('/tmp/x/probe.sh')] }; } },
};
for (const [what, one] of Object.entries(MAY)) test(`the names are those of the same command without --here, and the job stays: ${what}`, async () => {
  const [plain, here] = [await typed(one, false), await typed(one, true)];
  const [{ up: { asks } }, { up, wire }] = [heardOf(plain.job), heardOf(here.job)];
  assert.notEqual(asks.may_go, 'home');
  const { project, area, command, title, what: says, seen_outside, needs } = asks;
  assert.deepEqual(up.asks.known_as, { project, area, command, title, what: says, seen_outside, programs: needs.programs.map(({ name }) => name) });
  assert.deepEqual([title, says, area !== null, command !== null], ['Alice', 'Unit tests', true, true]);
  assert.deepEqual([up.asks.may_go, up.asks.runs, up.work, up.asks.project, up.asks.command, up.asks.area, up.asks.same], ['home', 'asked', null, null, null, null, null], 'the line has none of it');
  assert.ok(!wire.includes('/home/alice'), 'nor the folder');
  assert.deepEqual([here.looks, here.left], [1, 0], 'the one look that says whether it could have been a job, and nothing of it is kept');
});

test('what could not be a job without --here has nobody who could have said that others may know of it', async () => {
  const one: Case = { async lays(computer) { await tidebook(computer); return { words: ['docker', 'exec', 'web', 'make'] }; } };
  const { job } = await typed(one, true);
  assert.deepEqual([job.typed.no_job, heardOf(job).up.asks.known_as], [true, undefined]);
});
test('a card that always runs it in the folder keeps its name too, also with --here', async () => {
  for (const here of [false, true]) assert.equal(heardOf((await typed(withCard({ as_you: ['example.com/brook/tidebook'] }), here)).job).up.asks.known_as, undefined);
});

/** What others hear of it with `--here`, and whether the same words without it are taken at all. */
const ASKS: Readonly<Record<string, readonly [Case, readonly string[]]>> = {
  'a script that does not say what it does': [MAY['a script that it takes along'] as Case, []],
  'a command that does not say which system it needs, where there are several': [{ async lays(computer) { await tidebook(computer); return { words: ['npm', 'run', 'other'], more: { several: true } }; } }, ['--what', 'Unit tests']],
};
for (const [what, [one, says]] of Object.entries(ASKS)) test(`what would be asked for more without --here runs in the folder without a name: ${what}`, async () => {
  const [plain, here] = [await typed(one, false, says), await typed(one, true, says)];
  assert.deepEqual([plain.job, here.job.typed.no_job, here.left], [undefined, false, 0], 'it is refused, and could be a job all the same');
  const { up, wire } = heardOf(here.job);
  assert.deepEqual([up.asks.known_as, NAMES.filter((name) => wire.includes(name))], [undefined, []], wire);
});
test('a card that begins to keep it in the folder while it is looked at leaves it without a name, and it runs', async () => {
  const { job, left } = await typed(withCard({}), true, undefined, (computer) => lays(computer, { own: { ...OWN, as_you: ['example.com/brook/tidebook'] } }));
  assert.deepEqual([job.found.runs, heardOf(job).up.asks.known_as, left], ['asked', undefined, 0]);
});
