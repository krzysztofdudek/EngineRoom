// What cost time, and what would become of a command.
import assert from 'node:assert/strict';
import test from 'node:test';
import { FOUND, LONE, nameOf, onDay, PICTURE, types, type Evening } from '../../../sim/things/typing.ts';
import type { Found } from '../../../src/code/offers.ts';
import { given } from '../../../sim/worlds/one-job.ts';
import { isCommandWord, isVolumeName, isWholePath } from '../../../src/shared/domain/texts.ts';
import { KNOWS_VOLUMES, withVolumes } from '../../../src/shared/domain/volumes.ts';
import { endedForm } from '../../../src/telling/forms/ended.ts';
import type { Ended, Known } from '../../../src/telling/offers.ts';
import { typed, type Typed, type WrongWords } from '../../../src/words/offers.ts';
import { over, WORDS } from '../../driver/evening.ts';
import { AT_HOME, ended } from '../../driver/ended.ts';

const at = (line: string): Typed => typed(line.split(' '));
const wrong = (line: string, what: WrongWords) => assert.deepEqual(at(line), { do: 'wrong', wrong: what }, line);
const formOf = (all: readonly Ended[]) => all.map((one) => `${JSON.stringify(endedForm(one))}\n`).join('');
const said = async (line: string, evening: Evening = {}) => { const { exit, screen } = await types(line.split(' '), { time: '14:10', ...evening }); assert.deepEqual([exit, screen.err], [0, '']); return screen.out; };
const command = (text: string) => given(isCommandWord, text);
const [HARBOUR, ANVIL] = [nameOf('brook/harbour'), nameOf('Anvil')];
const job = (number: number, known: Partial<Known>) => ended(number, '10:04:30', known);

test('a report is asked for by days, by project, or by a program since a moment', () => {
  assert.deepEqual(at('report'), { do: 'report', days: 1, project: null });
  assert.deepEqual(at('report --days 7 --project brook/tidebook'), { do: 'report', days: 7, project: 'brook/tidebook' });
  assert.deepEqual(at('report --json --since 2027-04-14T00:00:00Z'), { do: 'report-lines', since: Date.parse('2027-04-14T00:00:00Z') });
  for (const days of ['0', '91', 'x']) wrong(`report --days ${days}`, { why: 'days', said: days });
  for (const since of ['yesterday', '5', '2027-13-40']) wrong(`report --json --since ${since}`, { why: 'since', said: since });
  for (const line of ['report --json', 'report --since 2027-04-14']) wrong(line, { why: 'json-needs-since' });
  for (const line of ['report x', 'report --key x', 'report --json --since 2027-04-14 --days 2']) wrong(line, { why: 'usage', of: 'report' });
});
test('the rows say who waited for what, the longest first, and what came to no result', async () => {
  const waits = (seconds: number): Partial<Known> => ({ waited: [{ why: 'no-free-cores', seconds, on: ANVIL }] });
  const all = [
    job(1, {}), job(2, { how: 'hung', exit: null }), job(3, { how: 'hung', exit: null }),
    job(4, { project: HARBOUR, command: command('make check'), waited: [{ why: 'one-computer-only', seconds: 3_850, on: ANVIL }], how: 'did-not-run', because: 'no-program', exit: null, runs: [] }),
    ...[50, 40, 30, 20].map((seconds, nth) => job(10 + nth, { command: command(`npm run part${nth}`), ...waits(seconds) })),
    job(20, { command: null, what: null, ...waits(10) }), job(21, { command: command('npm run pages'), how: 'short-disk', exit: null, waited: [] }),
  ];
  assert.equal(await said('report', { form: formOf(all) }), `Own work, today until 14:10: 10 jobs, 19 min of work. They waited 1 h 10 min in all.

Who waited                          in all   for what
  make check      brook/harbour    1:04:10   1:04:10 for Anvil, the only one that could run it
  npm test        brook/tidebook      3:00   2:00 for a computer that can run it; 1:00 for free cores on Anvil
  npm run part0   brook/tidebook      0:50   0:50 for free cores on Anvil
  npm run part1   brook/tidebook      0:40   0:40 for free cores on Anvil
  npm run part2   brook/tidebook      0:30   0:30 for free cores on Anvil
  2 others                            0:30

Ended without a result                    times   how
  npm test               brook/tidebook       2   hung
  make check             brook/harbour        1   a program was missing
  npm run pages          brook/tidebook       1   a disk was almost full
`);
});
test('one project alone, and what is only known by its times', async () => {
  const form = formOf([job(1, {}), job(2, { project: HARBOUR }), AT_HOME]);
  const all = await said('report --days 7', { form });
  assert.match(all, /^Own work, the last 7 days until 14:10: 2 jobs, /);
  assert.match(all, /\n\nOf 1 more job only the times are known: 3 min from its start to its end\.\n$/);
  assert.match(await said('report --project brook/harbour', { form }), /^Own work, today until 14:10: 1 job, 2 min of work\. It waited 60 s\.\n(?!.*times are known)/s);
  assert.equal(await said('report --project brook/kestrel', { form }), 'No job of brook/kestrel has ended, today until 14:10\n');
  assert.equal(await said('report', { form: '' }), 'No job has ended, today until 14:10\n');
});
test('a program gets the lines as they came, and none when there are none', async () => {
  const form = formOf([job(1, {}), AT_HOME]);
  assert.equal(await said('report --json --since 2027-04-14', { form }), form);
  assert.equal(await said('report --json --since 2027-04-14', { form: '' }), '');
  assert.equal((await types(['report'], { form: 'no answer' })).exit, 1);
});
test('days begin at midnight here', async () => {
  const asked: number[] = [];
  const evening = (days: string) => types(['report', '--days', days], { time: '14:10', reports: asked, form: '' });
  await evening('1');
  await evening('2');
  assert.deepEqual(asked, [onDay('00:00'), onDay('00:00') - 86_400_000]);
});

const inQueue = (names: readonly string[], computers = 0) => JSON.stringify({ form: 1, groups: names.map((name) => ({ name, computers: [{ name }], runs: [], hidden: { jobs: 0, cores: 0, computers } })) });
test('trying a command names of the card only the computers that the queue knows', async () => {
  const where = async (form: Evening['form'], more: Evening = {}) => /, and (may go to .*)$/m.exec(await said('project try npm test', { ...form !== undefined && { form }, ...more }))?.[1];
  const RENTS = { ...FOUND, rent: 'default' } as const;
  const asCard = 'may go to Anvil or Heron, as the card names them, and the queue does not say which are there';
  assert.equal(await where(inQueue(['Heron', 'Kettle'])), 'may go to Heron');
  assert.equal(await where(inQueue(['Anvil', 'Heron', 'Kettle'])), 'may go to Anvil or Heron');
  assert.equal(await where(inQueue(['Gable', 'Kettle'])), 'may go to none of the computers in the queue: the card names Anvil and Heron');
  assert.equal(await where(inQueue(['Gable', 'Kettle']), { found: RENTS, picture: { ...PICTURE, may_go: { computers: [ANVIL], rented: true } } }), 'may go to a rented computer');
  assert.equal(await where(inQueue(['Heron'])), asCard, 'a receiver whose queue is silent knows only its own computer');
  assert.equal(await where(inQueue(['Heron', 'Kettle'], 1)), asCard, 'one that is hidden may be one of them');
  assert.equal(await where('no answer'), asCard);
});
test('trying says where a command may go, and a rented computer only when the command can work there', async () => {
  const where = async (computers: readonly (typeof ANVIL)[], to_rented: Found['to_rented'] = 'no') => /, and (.*)$/m.exec(await said('project try npm test', { found: { ...FOUND, to_rented }, form: inQueue(['Anvil', 'Heron']), picture: { ...PICTURE, may_go: { computers, rented: true } } }))?.[1];
  assert.deepEqual([await where([ANVIL]), await where([])], ['may go to Anvil', 'stays on Heron']);
  assert.deepEqual([await where([ANVIL], 'default'), await where([], 'large')], ['may go to Anvil or a rented computer', 'may go to a rented computer']);
  assert.match(await said('project try npm test', { found: { ...FOUND, to_rented: 'packages' }, form: inQueue(['Anvil', 'Heron']) }), /^  goes to no rented computer, because it runs with the packages from its folder$/m);
  assert.match(await said('project try npm test', { found: { ...FOUND, to_rented: 'no' }, form: inQueue(['Anvil', 'Heron']) }), /^  cannot work on a rented computer, as its "rent": false says$/m);
});
test('trying waits for the queue no longer than 5 seconds', async () => {
  const { took, exit } = await types(['project', 'try', 'npm', 'test'], { form: 'never' });
  assert.deepEqual([took, exit], [5_000, 0]);
});
test('trying a command says what would become of it, and hands nothing in', async () => {
  const found = { ...FOUND, system: 'linux', needs: { ...FOUND.needs, programs: [{ name: nameOf('node'), least: nameOf('24') }], docker: true }, limits: { minutes: 20, quiet_minutes: null } } as const;
  const { exit, screen, handed, words, dropped } = await types(['project', 'try', '--', 'npm', 'test'], { found, form: inQueue(['Anvil', 'Heron']) });
  assert.deepEqual([exit, handed, words, dropped, screen.err], [0, [], [['npm', 'test']], [PICTURE.mark], '']);
  assert.equal(screen.out, `Project brook/tidebook, job "npm test *", settings in lease.json
  runs on a copy of your code, prepared with "npm ci"
  needs Linux, and may go to Anvil or Heron
  needs node 24 or newer and docker
  is ended after 20 min
Nothing ran
`);
});
test('trying names the volumes that the job shares, and what it gets away from this computer when the code is a client\'s', async () => {
  const of = (of_client: boolean, ...names: readonly string[]) => ({ ...FOUND, of_client, needs: { ...FOUND.needs, programs: [{ name: KNOWS_VOLUMES, least: null }] }, job: { ...FOUND.job, variables: withVolumes([], names.map((name) => given(isVolumeName, name))) } });
  const told = async (of_client: boolean, ...names: readonly string[]) => (await said('project try npm test', { found: of(of_client, ...names), form: 'no answer' })).split('\n').filter((line) => /volume|needs/i.test(line)).map((line) => line.trim());
  assert.deepEqual((await told(false, 'store', 'more')).slice(-1), ['shares the Docker volumes store and more']);
  assert.deepEqual((await told(true, 'store')).slice(-1), ['shares the Docker volume store; away from this computer it gets its own, which go with it']);
  assert.ok((await told(true, 'store')).every((line) => !line.includes(KNOWS_VOLUMES)));
});
test('settings beside the repository are named with their place, and a computer alone speaks of no other', async () => {
  const found = { ...FOUND, project: nameOf('osprey/booking'), repository: 'example.com/osprey/booking' as never, settings: 'computer' } as const;
  assert.match(await said('project try npm test', { found, form: 'no answer' }), /^Project osprey\/booking, job "npm test \*", settings in ~\/\.oma\/engine-room\/config\/projects\/example\.com\/osprey\/booking\.json\n/);
  const alone = await said('project try npm test', { mine: LONE, found: { ...FOUND, settings: null, kind: { command: null, name: null } } });
  assert.equal(alone, 'Project brook/tidebook, without settings\n  runs on a copy of your code, prepared with "npm ci"\nNothing ran\n');
});
test('a clone of a folder says that no settings were found because of that, and runs all the same', async () => {
  const none = { ...FOUND, project: nameOf('kiln-log'), repository: null, settings: null, settings_at: null, kind: { command: null, name: null } } as const;
  const why = 'because its origin is a folder and no address';
  const copy = await types(WORDS, { found: none, says: [over('412')] });
  const lines = copy.screen.err.split('\n').filter((line) => line.includes('settings'));
  assert.deepEqual([copy.handed.length, lines], [1, [`lease: no settings were found for kiln-log, ${why}, so it runs on a copy of your code, prepared with npm ci because there is a package-lock.json; only its output comes back, not the files it makes`]]);
  const folder = await types(['--here', ...WORDS], { found: { ...none, runs: 'asked', copy: null, may_go: 'home' }, says: [over('412')] });
  assert.deepEqual(folder.screen.err.split('\n').filter((line) => line.includes('settings')), [`lease: no settings were found for kiln-log, ${why}`]);
  assert.match(await said('project try npm test', { mine: LONE, found: none }), new RegExp(`^Project kiln-log, without settings, ${why}\n`));
  const by_other = { ...FOUND, project: nameOf('kiln-log'), repository: null, settings: 'computer', settings_at: 'example.com/oduya/kiln-log' as never } as const;
  assert.match(await said('project try npm test', { mine: LONE, found: by_other }), /settings in ~\/\.oma\/engine-room\/config\/projects\/example\.com\/oduya\/kiln-log\.json\n/);
  const read = await types(WORDS, { found: { ...none, settings_at: 'example.com/oduya/kiln-log' as never }, says: [over('412')] });
  assert.match(read.screen.err, /lease: kiln-log has no settings, so it runs/);
});
test('trying says why code stays, and refuses what a job would be refused for', async () => {
  const stays = await types(['project', 'try', ...WORDS.slice(1)], { picture: { ...PICTURE, may_go: 'home', stays: { why: 'could-not-look' } } });
  assert.match(stays.screen.err, /could not be searched for passwords/);
  assert.match(stays.screen.out, /, and stays on Heron\n/);
  const refused = await types(['project', 'try', '--', 'x'], { found: { refused: 'no-files' } });
  assert.deepEqual([refused.exit, refused.screen.out], [2, '']);
});
test('a card and settings of a kind that nobody knows here are refused by the field that says so', async () => {
  const file = given(isWholePath, '/Users/alice/.oma/engine-room/config/areas/own.json');
  const card = await types(WORDS, { picture: { ...PICTURE, may_go: 'home', stays: { why: 'broken-card', file, wrong: { why: 'unknown-form', field: nameOf('area') } } }, says: [over('412')] });
  assert.match(card.screen.err, /own\.json cannot be read \("area" is of a kind that this Engine Room does not know\)/);
  const version = await types(WORDS, { found: { refused: 'settings-wrong', file, wrong: [{ why: 'version-of-path', field: nameOf('programs'), job: 1, command: nameOf('npm test *') }] } });
  assert.equal(version.screen.err.split('\n')[1], '  job 1 (npm test *): "programs" gives a whole path a version, and a whole path takes none: name the program alone, or leave the version out');
  const volumes = await types(WORDS, { found: { refused: 'settings-wrong', file, wrong: [{ why: 'without-docker', field: nameOf('volumes'), job: 1 }, { why: 'wrong-value', field: nameOf('volumes'), job: 2, wants: 'volumes' }] } });
  assert.deepEqual(volumes.screen.err.split('\n').slice(1, 3), ['  job 1: "volumes" needs "docker" among the "programs"', '  job 2: "volumes" is a list of names of Docker volumes, and never a path']);
  const settings = await types(WORDS, { found: { refused: 'settings-wrong', file, wrong: [{ why: 'unknown-form', field: nameOf('form') }] } });
  assert.match(settings.screen.err, /"form" is of a kind that this Engine Room does not know/);
});
test('the fields of lease.json, without those that a computer alone has no use for', async () => {
  const [among, alone] = [await said('project format'), await said('project format', { mine: LONE })];
  for (const field of ['system', 'rent']) assert.deepEqual([among, alone].map((text) => new RegExp(`^ +${field} `, 'm').test(text)), [true, false], field);
  assert.match(alone, /^ +volumes +names of Docker volumes that jobs share and that stay, such as a store of packages$/m);
  assert.match(alone, /^ +prepareAgainFor +files after whose change it runs again$/m);
});
