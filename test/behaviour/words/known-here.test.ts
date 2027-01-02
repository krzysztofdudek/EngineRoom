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
/** It lies in the home of the person and in no repository, so no job gets it. */
const SCRIPT = 'Notes/compare.js';
/** The same case, but the command also runs a script that no job gets. */
const withScript = (one: Case, more: readonly string[] = []): Case => ({ async lays(computer) {
  const its = await one.lays(computer) ?? {};
  await computer.puts({ [SCRIPT]: 'draw()' });
  return { ...its, words: ['node', ...its.words?.slice(2) ?? [], computer.path(SCRIPT), ...more] };
} });
const withCard = (card: object, more: Readonly<Record<string, unknown>> = {}): Case => ({ lays: (computer) => tidebook(computer, {}, { own: { ...OWN, ...card }, ...more }) });

/** Each reason for which code stays, at least once. A new one is red here until somebody has said how it comes about. */
const STAYS: Readonly<Record<Stays['why'], Readonly<Record<string, Case>>>> = {
  'no-card': { 'no card names it': withCard({ recognise: { repositories: ['example.com/brook/osprey'] } }), 'there is no card': { lays: (computer) => tidebook(computer, {}, {}) } },
  'two-cards': { 'two cards name it': withCard({}, { client: { ...CLIENT, recognise: OWN.recognise } }) },
  'no-repository': { 'a folder in none, and two cards': { async lays(computer) { await lays(computer, { own: OWN, client: CLIENT }); await computer.puts({ 'loose/a.ts': 'a' }); return { at: 'loose' }; } } },
  'names-no-computer': { 'its card names this computer alone': withCard({ heavy_on: ['Heron'] }), 'a client\'s card that names none': { async lays(computer) { await lays(computer, { client: CLIENT }); await computer.repository('booking', { origin: 'git@example.com:osprey/booking.git' }); await computer.puts({ 'booking/a.ts': 'a' }); await computer.commits('booking'); return { at: 'booking' }; } } },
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
/** What others hear of the same work when its command also runs a script that no job gets: nothing, or its project. Nobody looks at the code then, so what only its files say is not known. */
const WITH_SCRIPT: Readonly<Record<Stays['why'], 'nothing' | 'project'>> = {
  'no-card': 'nothing', 'two-cards': 'nothing', 'no-repository': 'nothing', 'names-no-computer': 'nothing', stays: 'nothing', 'broken-card': 'nothing', 'command-looks-like-password': 'nothing', 'taken-along-stays': 'nothing', 'not-compared': 'nothing',
  'could-not-look': 'nothing', 'looks-like-password': 'project', 'files-of-kept': 'project', 'history-of-kept': 'project',
};
const ONLY_ITS_FILES = 'nobody can look through the code';
const NAMES = ['tidebook', 'logs', 'loose', 'booking', 'letters', 'npm', 'Alice', 'Unit tests', 'Own work', 'Osprey', 'alice'];

for (const [why, cases] of Object.entries(STAYS)) for (const [what, one] of Object.entries(cases)) test(`nobody elsewhere hears a name, with and without --here: ${what}`, async () => {
  const plain = await typed(one, false);
  if (plain.job.found.runs === 'copy') assert.equal(plain.why, why);
  for (const { job } of [plain, await typed(one, true)]) {
    const { up, wire } = heardOf(job);
    assert.deepEqual([up.asks.may_go, up.asks.known_as, up.work, NAMES.filter((name) => wire.includes(name))], ['home', undefined, null, []], wire);
  }
});

/** All that leaves of a job that is known by its project alone. */
async function onlyItsProject(one: Case, says?: readonly string[]): Promise<void> {
  const { job, looks, left } = await typed(one, true, says);
  const { up, wire } = heardOf(job);
  const { project, area, seen_outside } = job.found;
  assert.deepEqual(up.asks.known_as, { project, area, seen_outside });
  assert.deepEqual(JSON.parse(wire).known_as, { project, area, seen_outside }, 'and nothing else is on its way');
  for (const hidden of ['compare', 'Notes', '/home/alice', 'node', 'Alice', 'Unit tests']) assert.ok(!wire.includes(hidden), `${hidden} in ${wire}`);
  const { may_go, command, title, what, entry, tree, folder } = up.asks;
  assert.deepEqual([may_go, up.work, up.asks.project, command, title, what, entry, tree, folder], ['home', null, null, null, null, null, null, null, null], 'the line has none of it');
  assert.deepEqual([looks, left], [0, 0], 'nobody takes a picture for it');
}
async function nothing(one: Case): Promise<void> {
  const { up, wire } = heardOf((await typed(one, true)).job);
  assert.deepEqual([up.asks.known_as, NAMES.filter((name) => wire.includes(name))], [undefined, []], wire);
}
for (const [why, cases] of Object.entries(STAYS)) for (const [what, one] of Object.entries(cases)) {
  const hears = what === ONLY_ITS_FILES ? 'project' : WITH_SCRIPT[why as Stays['why']];
  test(`with a script that no job gets others hear ${hears === 'nothing' ? 'no name' : 'its project alone'}: ${what}`, () => hears === 'nothing' ? nothing(withScript(one)) : onlyItsProject(withScript(one)));
}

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

/** The card that names the code lets others know of its jobs, and a script that no job gets is all that keeps the command here. */
const BY_PROJECT: Readonly<Record<string, readonly [Case, (readonly string[])?]>> = {
  ...Object.fromEntries(['its card names another computer', 'its card lets others see all of it', 'its card lets others count it', 'a client\'s code, as its card says'].map((what) => [what, [withScript(MAY[what] as Case)] as const])),
  'it does not say which system it needs, where there are several': [{ lays: async (computer) => ({ ...await withScript(withCard({})).lays(computer), more: { several: true } }) }],
  'it does not say what it does': [withScript(withCard({})), []],
  'an own card that names no computer': [withScript(withCard({ heavy_on: undefined }))],
  'an own card that names one and every other': [withScript(withCard({ heavy_on: ['Anvil', '*'] }))],
  'an own card that names no computer, beside that of a client that names this one': [withScript(withCard({ heavy_on: undefined }, { client: { ...CLIENT, heavy_on: ['Heron'] } }))],
  'options and numbers behind the script': [withScript(withCard({}), ['--steps', '20', '--fast', '-n', '0.5'])],
  'a path of the system behind the script': [withScript(withCard({}), ['/usr/share/dict/words'])],
  'another card whose words the command does not say': [withScript(withCard({}, { client: { ...CLIENT, recognise: { ...CLIENT.recognise, words: ['wader'] } } }))],
  'its own environment, which leads to the Python of the system': [{ async lays(computer) { const its = await withScript(withCard({})).lays(computer); await computer.puts({ '/usr/bin/python3*': '', 'tidebook/.venv/pyvenv.cfg': '' }); await computer.links('tidebook/.venv/bin/python', '/usr/bin/python3'); return { ...its, words: ['.venv/bin/python', computer.path(SCRIPT)] }; } }],
  ...Object.fromEntries(Object.entries({
    'a program of hers by its whole path, behind env with a variable': ['env', 'MINUTES=15', '/home/alice/.local/share/found-things/tools/part1a.sh', '17b'],
    'a program of hers by its whole path alone': ['/home/alice/.local/share/small-things/tools/run-four.sh'],
    'a program of hers in a folder for programs, which runs the script': ['/home/alice/tools/bin/draw', '*'],
    'a word behind the script that is the name of nothing': ['node', '*', 'flux', '--out=out.png', 'new/one.png', 'C++', '20', '--', '--top'],
    'a word that is a file or a folder of the repository': ['node', '*', 'here.txt', 'parts', './parts/one.txt', '/home/alice/tidebook/parts'],
    'a word that is a link within the repository': ['node', '*', 'near'],
  }).map(([what, words]) => [what, [beside(words)]] as const)),
  ...Object.fromEntries([['env', 'MINUTES=15', '/home/alice/.local/share/found-things/tools/part1a.sh', '17b'], ['/home/alice/.local/share/small-things/tools/run-four.sh']]
    .map((words) => [`beside a client whose card has no words: ${words.length > 1 ? 'behind env with a variable' : 'a program alone'}`, [beside(words, { recognise: { folders: ['/home/alice/osprey/**'] } })]] as const)),
  'a hidden folder with a Python of hers, to which her own environment leads': [hidden('/home/alice/.python/bin/py')],
  'its own card keeps something with its name': [named({ project: 'letters-fork', own: { stays: ['example.com/brook/letters', 'example.com/brook/fork-*'] } })],
  'a client keeps all of its own owner, and hers names the same one': [named({ stays: ['example.net/brook/*'] })],
  'neither its name nor its folder says anything of a client': [named({ stays: ['example.com/osprey/booking', 'example.com/brook/letters'] })],
};
for (const [what, [one, says]] of Object.entries(BY_PROJECT)) test(`a script that no job gets leaves the job its project: ${what}`, () => onlyItsProject(one, says));

/** Her folder, the script, and a client's folder that its card names. What is typed has the script at the `*`. */
function beside(words: readonly string[], client: object = { recognise: { folders: ['/home/alice/osprey/**'], words: ['wader'] } }): Case { return { async lays(computer) {
  await tidebook(computer, { 'here.txt': 'a', 'parts/one.txt': 'a' }, { own: OWN, client: { ...CLIENT, ...client } });
  await computer.repository('booking', { origin: 'git@example.com:osprey/booking.git' });
  await computer.puts({ [SCRIPT]: 'draw()', 'booking/a.ts': 'a', 'booking/bin/tool*': '', 'booking/.git/own.js': '', 'osprey/a.ts': 'a', 'osprey/run.js': '', 'Notes/wader.js': '', '/tmp/x/probe.sh': 'echo' });
  await computer.commits('booking');
  await computer.links('tidebook/data', '/home/alice/booking');
  await computer.links('Notes/link.js', '/home/alice/osprey/run.js');
  await computer.puts({ '.local/share/found-things/tools/part1a.sh*': '', '.local/share/small-things/tools/run-four.sh*': '', 'tools/bin/draw*': '' });
  await computer.links('tidebook/near', 'parts');
  await computer.links('tidebook/later', '/home/alice/booking/later.png');
  await computer.links('booking/mine.js', '/home/alice/Notes/compare.js');
  await computer.links('booking/bin/drawn', '/home/alice/tools/bin/draw');
  return { words: words.map((word) => word === '*' ? computer.path(SCRIPT) : word), swaps: { folder: { ...computer.folder, staysIn: async (top, names, folders) => !names.some((one) => one.endsWith('/shut')) && computer.folder.staysIn(top, names, folders) } } };
} }; }
/** Her own environment leads to this Python. A card of a client names `~/.osprey`, and `~/.tools` is a repository that none names. */
function hidden(python: string): Case { const words = ['.venv/bin/python', '*']; return { async lays(computer) {
  const its = await beside(words, { recognise: { folders: ['/home/alice/.osprey/**'], words: ['wader'] } }).lays(computer);
  await computer.repository('.tools', { origin: 'git@example.com:gull/tools.git' });
  await computer.puts({ 'tidebook/.venv/pyvenv.cfg': '', [python]: '' });
  await computer.links('tidebook/.venv/bin/python', python);
  return its;
} }; }
/** A repository of hers under another name or in another folder, beside a client with a word and with what its card keeps. */
function named({ project = 'tidebook', folder = 'work/tidebook', stays = [], words = ['wader'] as unknown, recognise = {}, own = {}, at = 'example.com:brook' }: { readonly project?: string; readonly folder?: string; readonly stays?: unknown; readonly words?: unknown; readonly recognise?: object; readonly own?: object; readonly at?: string }): Case { return { async lays(computer) {
  await lays(computer, { own: { ...OWN, ...own }, client: { ...CLIENT, stays, recognise: { ...CLIENT.recognise, words, ...recognise } } });
  await computer.repository(folder, { origin: `git@${at}/${project}.git` });
  await computer.puts({ [`${folder}/a.ts`]: 'a', [SCRIPT]: 'draw()' });
  await computer.commits(folder);
  return { words: ['node', computer.path(SCRIPT)], at: folder };
} }; }
const DOUBTS: Readonly<Record<string, Case>> = {
  'the script lies in the folder of a client': beside(['node', '/home/alice/osprey/run.js']), 'a link leads to a script of a client': beside(['node', '../Notes/link.js']),
  'the script lies among the files of the Git of a client': beside(['node', '/home/alice/booking/.git/own.js']), 'the path of the script says a word of a client': beside(['node', '/home/alice/Notes/wader.js']),
  'the folder of a client behind the script': beside(['node', '*', '/home/alice/osprey/a.ts']), 'the same by a way from here': beside(['node', '*', '../osprey/a.ts']), 'the same in an option': beside(['node', '*', '--in=/home/alice/osprey']), 'the same in an option without a sign between': beside(['node', '*', '-I/home/alice/osprey']),
  'the folder of a client before the script': beside(['node', '-I/home/alice/osprey', '*']), 'a repository of a client, known by its address alone': beside(['node', '*', '/home/alice/booking/a.ts']), 'the same before the script': beside(['node', '/home/alice/booking/a.ts', '*']),
  'a link in the folder that leads to a client, behind the script': beside(['node', '*', 'data']), 'a path inside a text': beside(['sh', '-c', 'cat ../booking/a.ts', '*']), 'a program of a client': beside(['/home/alice/booking/bin/tool', '*']),
  'a word of a client in the command': beside(['node', '*', '--wader']), 'a client whose words nobody can read': beside(['node', '*'], { recognise: { folders: ['/home/alice/osprey/**'], words: 'wader' } }), 'the folder of a client whose card has no words': beside(['node', '*', '/home/alice/osprey/a.ts'], { recognise: { folders: ['/home/alice/osprey/**'] } }),
  'a word of one client, beside another whose card has no words': { async lays(computer) { const its = await beside(['node', '*', '--wader']).lays(computer); await lays(computer, { other: { ...CLIENT, name: 'Gull', recognise: { repositories: ['example.com/gull/*'] } } }); return its; } }, 'something else that it takes along': beside(['sh', '/tmp/x/probe.sh', '*']), 'a password behind the script': beside(['node', '*', `--key=${KEY}`]),
  'a link to what does not lie there yet': beside(['node', '*', 'later']), 'such a link before the script': beside(['node', 'later', '*']), 'a way through a link': beside(['node', '*', 'data/new.png']), 'a way back behind a link': beside(['node', '*', 'data/../booking/a.ts']),
  'a link in an option': beside(['node', '*', '--in=data']), 'a name that nobody can look at': beside(['node', '*', 'shut']), 'a link in a variable': beside(['env', 'IN=data', 'node', '*']), 'a path in a variable': beside(['env', 'IN=../booking', 'node', '*']), 'a folder to begin in': beside(['env', '-C', 'parts', 'node', '*']),
  ...Object.fromEntries(['@data', 'in:data/a.ts', 'a.ts,/home/alice/osprey/a.ts', 'file:///home/alice/osprey/a.ts', '--in=a.ts,/home/alice/osprey', 'a=b=data', '~/osprey/a.ts', '$HOME/osprey', 'cat</home/alice/osprey/a.ts', '>data', 'd*/a.ts', 'dat?', '{data,parts}/a.ts', '(data)', '"data"', "'data'", '`data`', 'a tower', 'data//a.ts', 'parts//one.txt', 'parts/../here.txt', '..', 'data/x=1', '--in/home=parts']
    .map((word) => [`the word ${word}`, beside(['node', '*', word])] as const)),
  ...Object.fromEntries([['sh', '-c', 'cat', '*'], ['bash', '-lc', 'cat', '*'], ['env', '-S', 'node', '*'], ['env', '-Snode', '*'], ['env', '-Cparts', 'node', '*'], ['env', '--chdir=parts', 'node', '*'], ['env', '--split-string=node', '*'], ['node', 'data/../../Notes/compare.js']]
    .map((words) => [`typed as ${words.join(' ')}`, beside(words)] as const)),
  'a program of a client in a hidden folder, to which her own environment leads': hidden('/home/alice/.osprey/bin/py'), 'an environment that leads into a repository': hidden('/home/alice/.tools/bin/py'),
  'more words than anybody looks at': beside(['node', '*', ...Array.from({ length: 50 }, (_, nth) => `w${nth}`)]),
  'the project says a word of a client': named({ project: 'wader-fork' }), 'the folder of the repository says one': named({ folder: 'work/wader-old' }), 'the project has the name of what a card keeps': named({ project: 'booking', stays: ['example.com/osprey/booking'] }), 'its folder has': named({ folder: 'work/booking-copy', stays: ['example.com/osprey/booking'] }),
  'the same of an own card that names no computer': named({ project: 'osprey-fork', stays: ['example.com/osprey/*'], own: { heavy_on: undefined } }),
  'the project says whose work a card keeps': named({ project: 'osprey-fork', stays: ['example.com/osprey/booking'] }), 'the same when the card has no words': named({ project: 'osprey-fork', stays: ['example.com/osprey/booking'], words: undefined }), 'nobody can read what a client keeps': named({ stays: 7 }), 'nobody can read the words of a client': named({ words: 7 }),
  ...Object.fromEntries(Object.entries({
    'all of an owner': { project: 'osprey-fork', stays: ['example.com/osprey/*'] }, 'the same without the host': { project: 'osprey-fork', stays: ['osprey/*'] }, 'everything': { project: 'osprey-fork', stays: ['*'] }, 'everything, said with stars alone': { project: 'osprey-fork', stays: ['example.net/*/*'] },
    'everything behind one letter': { project: 'osprey-fork', stays: ['example.com/o*/*'] }, 'everything, and it is known by its folder alone': { project: 'osprey-fork', stays: ['*'], words: undefined, recognise: { repositories: [], folders: ['/home/alice/osprey/**'] } }, 'a name that goes on behind a star': { project: 'osprey-fork', stays: ['example.com/gull/osprey-*'] }, 'a name between stars': { project: 'osprey-fork', stays: ['example.com/gull/*-osprey-*'] },
    'an owner who writes the name with a line': { project: 'deepsea_fork', stays: ['example.com/deep-sea/*'] }, 'a name that the folder says': { folder: 'work/osprey-old', stays: ['example.com/osprey/*'] }, 'a common word': { project: 'toolshed', stays: ['example.com/tools/*'] },
    'an owner of the same name on another host': { at: 'example.net:osprey', project: 'nest', stays: ['example.com/osprey/*'], recognise: { repositories: ['example.com/osprey/*'] }, own: { recognise: { repositories: ['example.net/*/*'] } } },
  }).map(([what, one]) => [`a card of a client keeps ${what}`, named(one)] as const)),
  ...Object.fromEntries([['--directory=parts'], ['--directory', 'parts'], ['--cwd=parts'], ['--cwd', 'parts'], ['--prefix=parts'], ['--prefix', 'parts']].map((words) => [`begun elsewhere with ${words.join(' ')}`, beside(['node', ...words, '*'])] as const)),
  ...Object.fromEntries([['node', '*', '/proc/self/cwd/data'], ['node', '*', '--in=/dev/fd/3'], ['node', '*', '/proc'], ['/proc/self/root/usr/bin/node', '*']].map((words) => [`a place of the running system in ${words.join(' ')}`, beside(words)] as const)),
  'a link of a client to the script': beside(['node', '/home/alice/booking/mine.js']), 'a link of a client to a program': beside(['/home/alice/booking/bin/drawn', '*']), 'a file elsewhere in her home': beside(['node', '*', '/home/alice/Notes/other.js']),
};
for (const [what, one] of Object.entries(DOUBTS)) test(`a doubt about anything that the command names ends without a name: ${what}`, () => nothing(one));

/** What the look does when a folder on the network is dead or silent. The clock rings at once. */
const LOOKS: Readonly<Record<string, () => Promise<boolean>>> = { 'never answers': () => new Promise(() => {}), 'fails with an error that nobody knows': async () => { throw Object.assign(new Error('the other end is gone'), { code: 'ENOTCONN' }); } };
for (const [what, staysIn] of Object.entries(LOOKS)) test(`a look for a name that ${what} leaves the job without one, and it is handed in`, async () => {
  const rings: number[] = [];
  await nothing({ async lays(computer) {
    const its = await beside(['node', '*', 'net/x']).lays(computer);
    return { ...its, swaps: { folder: { ...computer.folder, staysIn }, clock: { now: () => 0, awake: () => 0, ring: (after, does) => { rings.push(after); let isOff = false; void Promise.resolve().then(() => { if (!isOff) does(); }); return () => { isOff = true; }; } } } };
  } });
  assert.deepEqual(rings, [1_000]);
});
test('for the project of a job somebody looks once for all its names, and the refusal of the same command without --here looks at nothing more', async () => {
  const [looked, names]: [string[], string[]] = [[], []];
  const counted: Case = { async lays(computer) {
    const its = await withScript(withCard({}), ['--steps', '20', '17b', '--out=new/one.png', '/usr/share/dict/words']).lays(computer);
    const counts = ([name, its]: readonly [string, unknown]) => [name, (...what: unknown[]) => { const does = its as (...all: unknown[]) => unknown; looked.push([name, ...what.filter((one) => typeof one === 'string')].join(' ')); if (name === 'staysIn') names.push(...what[1] as string[]); return does(...what); }] as const;
    const folder = Object.fromEntries(Object.entries(computer.folder).map(counts)) as unknown as typeof computer.folder;
    return { ...its, swaps: { folder } };
  } };
  const isSum = (one: string) => one.startsWith('sum') || one.startsWith('stamp');
  await onlyItsProject(counted);
  assert.deepEqual(names.splice(0), ['20', '17b', 'new/one.png'].map((one) => `/home/alice/tidebook/${one}`));
  const here = looked.splice(0).filter((one) => !isSum(one));
  assert.equal((await typed(counted, false)).job, undefined);
  const plain = looked.splice(0).filter((one) => !isSum(one));
  const first = ['where /home/alice/tidebook', 'text /home/alice/tidebook/lease.json'];
  const words = ['staysIn /home/alice/tidebook'];
  const forStamp = ['where /home/alice/tidebook'];
  assert.deepEqual(here, [...first, ...plain, ...words, ...forStamp]);
  assert.deepEqual([plain.at(-1), plain.filter((one) => one.startsWith('lies') && !one.includes('lock')).length], ['where /home/alice/Notes', 2], 'it ends at the script');
});
