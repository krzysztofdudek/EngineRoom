// One command that is done in another way on each system: what its project may say, and what comes of it before a job is handed in.
import assert from 'node:assert/strict';
import test from 'node:test';
import { cardsIn } from '../../../sim/ports/code/cards.ts';
import { folderOn } from '../../../sim/ports/code/folder.ts';
import { ownCommand } from '../../../src/code/domain/ways.ts';
import { settingsOf } from '../../../src/code/domain/settings.ts';
import { KNOWS_VOLUMES } from '../../../src/shared/domain/volumes.ts';
import { KINDS, KNOWS_WAYS, QUEUE_KNOWS_WAYS } from '../../../src/shared/domain/ways.ts';
import { invented } from '../../driver/people.ts';
import { finds, lays, OWN, pictures, refusal, tidebook, typing } from '../../driver/typing.ts';

const ENTRY = {
  command: 'npm run check *', system: 'any', minutes: 20,
  on: {
    linux: { command: 'sh tools/in-container.sh check *', programs: ['git', 'docker'], volumes: ['harbour-npm'] },
    macos: { programs: ['node>=24', 'swift'], prepare: 'npm ci', prepareAgainFor: ['package-lock.json'], keep: ['node_modules'] },
  },
};
type Entry = { readonly [field: string]: unknown };
const alice = async (entry: Entry = ENTRY) => {
  const computer = invented(folderOn, cardsIn);
  await tidebook(computer, { '.gitignore': 'node_modules/\n', 'tools/in-container.sh': 'x', 'package-lock.json': '{}', 'lease.json': JSON.stringify({ form: 1, jobs: [entry] }) });
  return computer;
};
const TYPED = ['npm', 'run', 'check', '--only', 'high tide'];
const names = (programs: readonly { readonly name: string }[] | undefined) => programs?.map(({ name }) => name);

test('each system has its own command, programs, preparation and folders, and what it leaves out holds from the entry', async () => {
  const computer = await alice({ ...ENTRY, env: { TIDE: 'high' }, bring: ['report/*'], on: { ...ENTRY.on, macos: { ...ENTRY.on.macos, env: { TIDE: 'low' }, bring: [] } } });
  const { on } = await finds(typing(computer, { several: true }), computer, TYPED);
  assert.ok(on?.linux && on.macos);
  const { linux, macos } = on;
  assert.deepEqual(linux.job.command, ['sh', 'tools/in-container.sh', 'check', '--only', 'high tide']);
  assert.deepEqual([names(linux.programs), linux.docker, linux.job.docker, linux.job.prepare, linux.job.keep, linux.job.variables, linux.job.bring], [[KNOWS_WAYS, 'git', KNOWS_VOLUMES], true, true, null, [], ['TIDE=high', 'LEASE_VOLUMES=harbour-npm'], ['report/*']]);
  assert.deepEqual(macos.job.command, TYPED);
  assert.deepEqual([macos.programs, macos.docker, macos.job.docker, macos.job.prepare, macos.job.keep, macos.job.variables, macos.job.bring], [
    [{ name: KNOWS_WAYS, least: null }, { name: 'node', least: '24' }, { name: 'swift', least: null }], false, false, { text: 'npm ci', again_for: ['package-lock.json'] }, ['node_modules'], ['TIDE=low'], [],
  ]);
  assert.notEqual(linux.copy, macos.copy, 'no copy is used for both');
});
test('a system that is not named runs as the entry says', async () => {
  const computer = await alice({ command: 'npm run check', system: 'any', programs: ['node'], prepare: 'npm ci', on: { linux: { command: 'make check' } } });
  const { on } = await finds(typing(computer, { several: true }), computer, ['npm', 'run', 'check']);
  assert.deepEqual(KINDS.map((kind) => on?.[kind]?.job.command.join(' ')), ['make check', 'npm run check']);
  assert.deepEqual(KINDS.map((kind) => [names(on?.[kind]?.programs), on?.[kind]?.job.prepare?.text]), [[[KNOWS_WAYS, 'node'], 'npm ci'], [[KNOWS_WAYS, 'node'], 'npm ci']]);
});
test('whoever passes over the ways finds a job that no computer can take, and nothing of either way in it', async () => {
  const computer = await alice();
  const { needs, job, copy, system } = await finds(typing(computer, { several: true }), computer, TYPED);
  assert.deepEqual([system, names(needs.programs), needs.docker, copy], ['any', [QUEUE_KNOWS_WAYS], false, null]);
  assert.deepEqual(job, { prepare: null, keep: [], command: TYPED, folder: '', variables: ['LEASE_WAYS=gone'], docker: false, bring: [] });
});
test('a job of a project without ways carries nothing of them', async () => {
  const { on: _, ...plain } = ENTRY;
  const computer = await alice(plain);
  const { found, picture } = await pictures(typing(computer, { several: true }), computer, TYPED);
  assert.ok(!JSON.stringify([found, picture]).includes('ways') && !('on' in found));
});
test('the system that is typed leaves only its way, and so does a folder that somebody works in', async () => {
  const computer = await alice();
  const typed = typing(computer, { several: true });
  const of = async (asked: Parameters<typeof finds>[4]) => Object.keys((await finds(typed, computer, TYPED, 'tidebook', asked)).on ?? {});
  assert.deepEqual([await of({ system: 'linux' }), await of({ system: 'macos' }), await of({ system: 'any' }), await of({ here: true })], [['linux'], ['macos'], ['linux', 'macos'], ['linux']]);
  const here = (await finds(typed, computer, TYPED, 'tidebook', { here: true })).on?.linux;
  assert.deepEqual([here?.job.command.slice(0, 2), here?.job.keep, here?.job.bring], [['sh', 'tools/in-container.sh'], [], []], 'in the own folder nothing is prepared, kept or brought');
});
test('code that stays at home runs in the way of its own computer', async () => {
  const computer = await alice();
  await lays(computer, { own: { ...OWN, heavy_on: [], stays: ['example.com/brook/*'] } });
  const { found, picture } = await pictures(typing(computer, { several: true, system: 'macos' }), computer, TYPED);
  assert.deepEqual([picture.may_go, Object.keys(found.on ?? {})], ['home', ['macos']]);
});
test('what either system keeps is missed in the picture of none', async () => {
  const computer = await alice();
  await computer.puts({ 'tidebook/node_modules/tides/index.js': 'x' });
  const { picture } = await pictures(typing(computer, { several: true }), computer, [...TYPED, 'node_modules/tides']);
  assert.deepEqual(picture.notes.map(({ what }) => what), []);
});
test('what is wrong in a way is named with its system', () => {
  const on = (linux: unknown, entry: Entry = {}, macos?: unknown) => {
    const read = settingsOf({ form: 1, jobs: [{ command: 'npm run check *', system: 'any', ...entry, on: { linux, ...macos !== undefined && { macos } } }] });
    return 'wrong' in read ? read.wrong.map(({ why, field, on: kind }) => [why, field, kind].filter((one) => one != null).join(' ')) : [];
  };
  const table: readonly (readonly [readonly string[], readonly string[]])[] = [
    [on({ command: 'make check' }), ['ends-with-star command linux']], [on({ command: 'make check *' }, { command: 'npm run check' }), ['ends-without-star command linux']],
    [on({ command: 'make check > out *' }), ['needs-a-shell command linux']], [on({ command: 'git push *' }), ['acts-outside command linux']],
    [on({ command: 7 }), ['wrong-value command linux']], [on({ programs: 'git' }), ['wrong-value programs linux']],
    [on({ minutes: 5 }), ['no-such-field minutes linux']], [on({ system: 'linux' }), ['no-such-field system linux']],
    [on({ volumes: ['store'] }), ['without-docker volumes linux']], [on({ volumes: ['store'] }, { programs: ['docker'] }, { programs: [] }), []],
    [on({}, {}, { rent: false }), ['no-such-field rent macos']], [on({ rent: false }), []],
    [on({}, {}, { programs: ['docker'] }), ['docker-on-a-mac programs macos']],
    [on({}, { programs: ['docker'] }), ['docker-on-a-mac programs macos']],
    [on({ command: '*' }), []], [on({}, { system: 'linux' }), ['only-with-any on']], [on({}, { system: undefined }), []],
    [on('sh x'), ['wrong-value linux']],
  ];
  for (const [at, [got, expected]] of table.entries()) assert.deepEqual(got, expected, `line ${at}`);
});
test('the command of a way is split at its blanks and quotes, and what only a shell reads is refused', () => {
  const own = (text: string, entry = 'x *') => { const its = ownCommand(text, entry); return its !== null && typeof its === 'object' ? its.words : its; };
  assert.deepEqual([own('sh a.sh  --name "high tide" \'$HOME\' a"b c"d *'), own("sh -c 'npm run build && npm test -- \"$@\"' sh *"), own('*')], [['sh', 'a.sh', '--name', 'high tide', '$HOME', 'ab cd'], ['sh', '-c', 'npm run build && npm test -- "$@"', 'sh'], null]);
  for (const text of ['a && b', 'a | b', 'a > b', 'a; b', 'a $HOME', 'a "$HOME"', 'a `b`', 'a "`b`"', 'CI=1 a', '~/a', 'a ~/b', 'a \\b', 'a b?', 'a *.ts', 'a [b]', 'a # b', 'a "b', "a 'b", '"" a']) assert.equal(own(`${text} *`), 'needs-a-shell', text);
});
test('a way does nothing outside, and no word of it is a password', async () => {
  const computer = await alice({ command: 'npm run check', system: 'any', on: { linux: { command: 'docker exec web npm test', programs: ['docker'] } } });
  assert.deepEqual(await refusal(typing(computer, { several: true }), computer, ['npm', 'run', 'check']), { refused: 'command-in-a-container' });
});
test('a password in the command of a way keeps the job at home, as one that is typed does', async () => {
  for (const secret of ['--password=abcd1234', '--password abcd1234', '--token abcd1234']) for (const kind of KINDS) {
    const computer = await alice({ command: 'make check', system: 'any', on: { [kind]: { command: `make check ${secret}` } } });
    const { found, picture } = await pictures(typing(computer, { several: true }), computer, ['make', 'check']);
    assert.deepEqual([found.may_go, found.stays, picture.may_go], ['home', { why: 'command-looks-like-password' }, 'home'], `${kind} ${secret}`);
  }
});
test('a way that names what lies outside the repository is refused, as the same words typed are', async () => {
  const of = async (path: string) => {
    const computer = await alice({ command: 'make check', system: 'any', on: { linux: { command: `make check ${path}` } } });
    await computer.puts({ '/tmp/there.json': '{}' });
    return { way: await refusal(typing(computer, { several: true }), computer, ['make', 'check']), computer };
  };
  const gone = await of('/tmp/gone.json');
  assert.deepEqual(gone.way, await refusal(typing(gone.computer, { several: true }), gone.computer, ['make', 'check', '/tmp/gone.json'], 'tidebook', { system: 'linux' }));
  assert.equal(gone.way.refused, 'not-there');
  assert.deepEqual((await of('/tmp/there.json')).way, { refused: 'way-takes-nothing', path: '/tmp/there.json' });
});
test('a way that goes on in a container is refused on a copy only, and runs in the folder of whoever asks for that', async () => {
  const computer = await alice({ command: 'npm run check', system: 'any', on: { linux: { command: 'docker exec web npm test', programs: ['docker'] } } });
  const { on } = await finds(typing(computer, { several: true }), computer, ['npm', 'run', 'check'], 'tidebook', { here: true });
  assert.deepEqual(on?.linux?.job.command, ['docker', 'exec', 'web', 'npm', 'test']);
});
test('the name of a green result never changes from one version to the next', async () => {
  const computer = invented(folderOn, cardsIn);
  await tidebook(computer, { '.gitignore': 'node_modules/\n', 'package-lock.json': '{}' });
  const { found, picture } = await pictures(typing(computer, { several: true }), computer, ['npm', 'test', '--only', 'high tide']);
  // Both are as 0.18.0 makes them. With another one no result of before would be found, nor any copy that is prepared already.
  assert.deepEqual([picture.exactly, found.copy], ['b077fc095643ad6774ff29ed', '47c533365c38fc057682c570']);
});
