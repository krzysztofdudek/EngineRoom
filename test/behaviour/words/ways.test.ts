// What a person reads of a job that is done in another way on each system: where it ran, both ways before it runs, and who is too old for it.
import assert from 'node:assert/strict';
import test from 'node:test';
import { FOUND, LONE, nameOf, PICTURE, types, type Evening } from '../../../sim/things/typing.ts';
import { given } from '../../../sim/worlds/one-job.ts';
import type { Found } from '../../../src/code/offers.ts';
import { written } from '../../../src/shared/domain/noted.ts';
import { isCommandWord, isVolumeName, isWholePath } from '../../../src/shared/domain/texts.ts';
import { KNOWS_VOLUMES, withVolumes } from '../../../src/shared/domain/volumes.ts';
import { KNOWS_WAYS, QUEUE_KNOWS_WAYS, TYPED_KNOWS_WAYS } from '../../../src/shared/domain/ways.ts';
import type { Reason } from '../../../src/talk/offers.ts';
import { cardsIn } from '../../../sim/ports/code/cards.ts';
import { folderOn } from '../../../sim/ports/code/folder.ts';
import { invented } from '../../driver/people.ts';
import { tidebook, typing } from '../../driver/typing.ts';
import { begun, over, waits, WORDS } from '../../driver/evening.ts';

const wordsOf = (text: string) => text.split(' ').map((one) => given(isCommandWord, one));
const [needsA, TYPED] = [(name: string, least: string | null = null) => ({ name: nameOf(name), least: least === null ? null : nameOf(least) }), 'npm run check --only tides'];
const plain = { ...FOUND.job, prepare: null, keep: [], bring: [], command: wordsOf(TYPED) };
const BOTH: Found = {
  ...FOUND, project: nameOf('brook/harbour'), kind: { command: given(isCommandWord, 'npm run check *'), name: null }, needs: { ...FOUND.needs, programs: [needsA(QUEUE_KNOWS_WAYS)] }, limits: { minutes: 20, quiet_minutes: null }, copy: null, job: plain,
  on: {
    linux: { programs: [needsA(KNOWS_WAYS), needsA('git'), needsA(KNOWS_VOLUMES)], docker: true, copy: null, job: { ...plain, command: wordsOf('sh tools/in-container.sh check --only tides'), docker: true, variables: withVolumes([], [given(isVolumeName, 'harbour-npm')]) } },
    macos: { programs: [needsA(KNOWS_WAYS), needsA('node', '24'), needsA('swift')], docker: false, copy: null, job: { ...plain, prepare: { text: given(isCommandWord, 'npm ci'), again_for: [] } } },
  },
};
const inQueue = JSON.stringify({ form: 1, groups: ['Anvil', 'Heron'].map((name) => ({ name, computers: [{ name }], runs: [], hidden: { jobs: 0, cores: 0, computers: 0 } })) });
const tried = async (more: Evening = {}) => (await types(['project', 'try', '--', ...TYPED.split(' ')], { found: BOTH, form: inQueue, picture: { ...PICTURE, may_go: { ...PICTURE.may_go as object, rented: true } as never }, ...more })).screen.out;
const ON_LINUX = `  on Linux:
    runs "sh tools/in-container.sh check --only tides"
    needs git and docker
    shares the Docker volume harbour-npm
`;
const ON_MAC = `  on a Mac:
    runs as it was typed, prepared with "npm ci"
    needs node 24 or newer and swift
`;

test('trying a command shows both ways, and only its own where nothing may leave', async () => {
  const front = 'Project brook/harbour, job "npm run check *", settings in lease.json\n  runs on a copy of your code\n';
  assert.equal(await tried(), `${front}  runs on Linux and a Mac, and may go to Anvil, Heron, or a rented computer\n  is ended after 20 min\n${ON_LINUX}${ON_MAC}Nothing ran\n`);
  const mac = { mine: { ...LONE, name: nameOf('Heron'), lone: false, system: 'macos' } } as const;
  assert.equal(await tried({ ...mac, picture: { ...PICTURE, may_go: 'home' } }), `${front}  runs on a Mac, and stays on Heron\n  is ended after 20 min\n${ON_MAC}Nothing ran\n`);
  assert.equal(await tried({ mine: LONE }), `${front}  is ended after 20 min\n${LONE.system === 'linux' ? ON_LINUX : ON_MAC}Nothing ran\n`);
});
const shown = async (...says: NonNullable<Evening['says']>) => (await types(WORDS, { says })).screen.shown;
test('where such a job runs is said when it begins and when it ends, with the system', async () => {
  const text = await shown(begun('418', { system: 'linux' }), over('418', { system: 'linux' }));
  assert.match(text, /^lease: job 418 runs on Anvil \(Linux\), on commit 3f9c21d8 of main with /m);
  assert.match(text, /^lease: job 418 ran on Anvil \(Linux\)$/m);
  assert.match(await shown(begun('418'), over('418')), /^lease: job 418 runs, on commit [^]*^lease: job 418 ran on Anvil$/m, 'and of any other job nothing new');
});
test('a share and a result from memory name the system too', async () => {
  const share = { prints: new TextDecoder().decode(written({ note: 'share', k: 3, n: 8, on: nameOf('Heron'), system: 'macos', seconds: 130, red: true })), from: 'programs' } as const;
  assert.match(await shown(begun('418', { shares: 8, system: 'linux' }), share, over('418', { shares: { n: 8, ks: [1, 2, 3], red: [], not_run: [] } })), /^lease: job 418 runs in 8 shares, on commit [^]*^lease: share 3 of 8, on Heron \(macOS\), 2 min 10 s, red$/m);
  const text = await shown({ what: 'same', number: nameOf('419'), how: 'from-memory', of: nameOf('418'), title: null, on: nameOf('Anvil'), system: 'linux', at: null, exit: 0 }, over('419', { result_of: nameOf('418'), system: 'linux' }));
  assert.match(text, /ended green on Anvil \(Linux\), as job 418/);
});
test('a preparation that failed is named only when both ways have the same', async () => {
  const back = { what: 'back', number: nameOf('418'), on: nameOf('Anvil'), why: 'not-prepared', exit: 1 } as never;
  const said = async (found: Found) => (await types(WORDS, { found, says: [back, over('418')] })).screen.shown;
  assert.match(await said(BOTH), /could not prepare its copy \(the preparation ended with 1;/);
  const { linux, macos } = BOTH.on ?? {};
  assert.ok(linux && macos);
  assert.match(await said({ ...BOTH, on: { linux: { ...linux, job: { ...linux.job, prepare: macos.job.prepare } }, macos } }), /could not prepare its copy \("npm ci" ended with 1;/);
});
const lacks = (on: string, program: string): Reason => ({ on: nameOf(on), why: 'lacks', program: nameOf(program), least: null, has: null });
test('a computer and a queue that are too old are named as that, and no sign stands there as a program', async () => {
  const last = async (...reasons: Reason[]) => (await shown(over('418', { how: 'did-not-run', why: 'nowhere', on: null, exit: null, reasons }))).trimEnd().split('\n').at(-1);
  assert.equal(await last(lacks('Gable', KNOWS_WAYS)), 'lease: job 418 can never run: Gable has an older Engine Room, which does not know "on" in lease.json. Withdrawn');
  assert.equal(await last(lacks('Gable', QUEUE_KNOWS_WAYS), lacks('Anvil', QUEUE_KNOWS_WAYS)), 'lease: job 418 can never run: the queue is kept by an older Engine Room, which does not know "on" in lease.json. Withdrawn');
  assert.equal(await last(lacks('Gable', TYPED_KNOWS_WAYS), lacks('Anvil', TYPED_KNOWS_WAYS)), 'lease: job 418 can never run: this computer still runs an older Engine Room, which does not know "on" in lease.json. Withdrawn');
  assert.match(await shown(waits('418', { reasons: [lacks('Gable', KNOWS_WAYS), { on: nameOf('Anvil'), why: 'chip' }] }), { rest: 120_000 }, over('418')), /^lease: job 418 waits, and no computer can run it now: Gable has an older Engine Room, which does not know "on" in lease\.json, and Anvil has another processor\. /m);
});
test('lease --red goes to the system where the job was red', async () => {
  const computer = invented(folderOn, cardsIn);
  await tidebook(computer, { 'lease.json': JSON.stringify({ form: 1, jobs: [{ command: 'npm run check *', system: 'any', on: { linux: { command: 'make check *' } } }] }) });
  const real = { code: typing(computer, { several: true }).code, folder: computer.path('tidebook') };
  const repeats = { words: ['cpu', '--', ...TYPED.split(' ')].map((one) => given(isCommandWord, one)), folder: given(isWholePath, real.folder), only: null };
  for (const [more, ways] of [[{ system: 'macos' }, ['macos']], [{ system: 'linux' }, ['linux']], [{}, ['linux', 'macos']]] as const) {
    const { handed } = await types(['--red', '418'], { real, repeats: { ...repeats, ...more }, says: [over('419')] });
    assert.deepEqual(Object.keys(handed[0]?.found.on ?? {}), ways);
  }
});
test('when nobody keeps the line the way of this system runs in the folder, with the words as they were typed', async () => {
  const ran = async (line: readonly string[], found: Found, system: 'linux' | 'macos') => (await types(['cpu', '--', ...line], { found, mine: { ...LONE, system }, says: [{ ends: 'no answer' }] })).ran;
  const typed = TYPED.split(' ');
  assert.deepEqual([await ran(typed, BOTH, 'linux'), await ran(typed, BOTH, 'macos')], [[wordsOf('sh tools/in-container.sh check --only tides')], [typed]]);
  // A job takes the file along under another name. In the folder it lies where it always did.
  const file = { brought: '0/quick.json' } as never;
  const along = (job: Found['job']) => ({ ...job, command: [...job.command.slice(0, -1), file] });
  const { linux, macos } = BOTH.on ?? {};
  assert.ok(linux && macos);
  const brings: Found = { ...BOTH, job: along(BOTH.job), on: { linux: { ...linux, job: along(linux.job) }, macos: { ...macos, job: along(macos.job) } } };
  const line = [...typed.slice(0, -1), '/tmp/quick.json'];
  assert.deepEqual([await ran(line, brings, 'linux'), await ran(line, brings, 'macos')], [[[...'sh tools/in-container.sh check --only'.split(' '), '/tmp/quick.json']], [line]]);
});
test('lease status --all names the system beside each job that has a way for each, and beside no other', async () => {
  const run = (number: string, more: object) => ({ number, project: 'brook/harbour', title: null, typed_on: 'Heron', typed_at: '2027-04-14T12:00:00Z', session: null, kind: null, own: false, shared_by: 1, gpu: false, run: `r${number}`, state: 'runs', since: '2027-04-14T12:05:00Z', cores: 2, expected_seconds: null, fewer_cores: null, ...more });
  const group = (name: string, computers: readonly string[], runs: readonly object[]) => ({ name, cores: 8, given: 4, limits: null, held: null, only_own_jobs: null, processors: 12, used_cores: null, used_by_jobs: null, ceiling: 8, used_at: null, mode: null, computers: computers.map((its) => ({ name: its, state: 'works', gpu: null, since: null })), runs, hidden: { jobs: 0, cores: 0, computers: 0, gpu_jobs: 0 } });
  const form = JSON.stringify({ form: 1, at: '2027-04-14T12:10:00Z', waiting: [], waiting_hidden: 0, rented: null, unusual: [], groups: [group('Anvil', ['Anvil'], [run('418', { on: 'Anvil', on_system: 'linux' }), run('419', { on: 'Anvil' })]), group('Harbour', ['Gable', 'Kettle'], [run('420', { on: 'Gable', on_system: 'macos' })])] });
  const out = (await types(['status', '--all'], { form })).screen.out;
  assert.match(out, /^Anvil cpu \(4 of 8 cores given\): runs on Linux, 2 cores: .*418/m);
  assert.match(out, /^Anvil cpu \(4 of 8 cores given\): runs, 2 cores: .*419/m);
  assert.match(out, /^Harbour cpu \(4 of 8 cores given\): runs on Gable \(macOS\), 2 cores: .*420/m);
});
