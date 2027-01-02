import assert from 'node:assert/strict';
import test from 'node:test';
import { cardsIn } from '../../../sim/ports/code/cards.ts';
import { folderOn } from '../../../sim/ports/code/folder.ts';
import { clockOf } from '../../../sim/ports/shared/clock.ts';
import { inventedClock } from '../../../sim/things/clock.ts';
import { passes } from '../../../sim/things/passing.ts';
import { markOf } from '../../../sim/things/person.ts';
import { given } from '../../../sim/worlds/one-job.ts';
import type { Folder } from '../../../src/code/ports/folder.ts';
import { mayGoOut } from '../../../src/passage/offers.ts';
import { isCommitNumber, isMark } from '../../../src/shared/domain/texts.ts';
import { KNOWS_VOLUMES } from '../../../src/shared/domain/volumes.ts';
import { invented } from '../../driver/people.ts';
import { finds, lays, OWN, pictures, refusal, SETTINGS, staysHome, tidebook, typing } from '../../driver/typing.ts';

const alice = () => invented(folderOn, cardsIn);
const words = (text: string) => text.split(' ');

test('what cannot be a job is refused, and says what stands in its way', async () => {
  const computer = alice();
  await tidebook(computer, { '.gitignore': 'big\n', 'big/a': 'x'.repeat(21_000_000), 'b/c.ts': 'c' });
  await computer.puts({ 'notes/mine.txt': 'mine', '/tmp/x/probe.sh': 'cat /home/alice/notes/mine.txt', '/tmp/x/fine.sh': 'cat /home/alice/notes/none.txt /tmp/x/probe.sh', '/tmp/large/a': 'x'.repeat(21_000_000), '/tmp/one': '1', '.ssh/config': 'x' });
  await computer.shuts('/tmp/shut/a.sh');
  const typed = typing(computer);
  const table: readonly (readonly [string, unknown])[] = [
    ['git push', { refused: 'acts-outside', words: 'git push' }], ['npm run deploy', { refused: 'acts-outside', words: 'deploy' }], ['docker exec web npm test', { refused: 'command-in-a-container' }],
    ['cat /home/alice/notes/mine.txt', { refused: 'nobody-gets-it', path: '/home/alice/notes/mine.txt' }], ['cat ../notes/mine.txt', { refused: 'nobody-gets-it', path: '/home/alice/notes/mine.txt' }], ['cat --at=/home/alice/notes/mine.txt', { refused: 'nobody-gets-it', path: '/home/alice/notes/mine.txt' }],
    ['ls /home/alice/.ssh', { refused: 'not-one-job', path: '/home/alice/.ssh' }], ['ls /home/alice', { refused: 'not-one-job', path: '/home/alice' }], ['ls /tmp', { refused: 'not-one-job', path: '/tmp' }],
    ['cat /tmp/none', { refused: 'not-there', path: '/tmp/none' }], ['cat /tmp/large/a', { refused: 'large-file', path: '/tmp/large/a' }], ['cat big/a', { refused: 'large-file', path: '/home/alice/tidebook/big/a' }],
    ['sh /tmp/x/probe.sh', { refused: 'names-a-place', path: '/home/alice/notes/mine.txt' }], ['sh /tmp/shut/a.sh', { refused: 'cannot-read', path: '/tmp/shut/a.sh' }],
  ];
  for (const [text, expected] of table) assert.deepEqual(await refusal(typed, computer, words(text)), expected, text);
  assert.deepEqual(await refusal(typed, computer, ['sh', '-c', 'cat /home/alice/notes/mine.txt | wc']), { refused: 'names-a-place', path: '/home/alice/notes/mine.txt' });
  assert.deepEqual(await refusal(typed, computer, []), { refused: 'no-command' });
  assert.deepEqual(await refusal(typed, computer, ['x'], 'nowhere'), { refused: 'not-there', path: '/home/alice/nowhere' });
  assert.deepEqual(await refusal(typed, computer, ['x'], 'tidebook/.git'), { refused: 'no-files' });
  assert.deepEqual(await refusal(typed, computer, ['x'], '/tmp'), { refused: 'not-one-job', path: '/tmp' });
  assert.deepEqual(await refusal(typed, computer, ['npm', 'test'], 'tidebook', { system: 'macos' }), { refused: 'another-system', needs: 'linux', asked: 'macos' });
  assert.deepEqual(await refusal(typing(computer, { several: true }), computer, ['make']), { refused: 'no-system' });
  computer.person.unsure.add('/home/alice/tidebook');
  assert.deepEqual(await refusal(typed, computer), { refused: 'could-not-ask', what: 'git' });
});

test('a word at whose place no file can ever lie is a word, however long it is', async () => {
  const computer = alice();
  await tidebook(computer, { 'a.ts': 'a' });
  await computer.puts({ 'notes/mine.txt': 'mine' });
  await computer.links('round', '/home/alice/round');
  const long = 'q'.repeat(300);
  for (const word of [long, `--name=${long}`, `./${long}`, `../${long}`, `/${long}`, `${'deep/'.repeat(900)}a`, `/tmp/${'deep/'.repeat(900)}a`, 'a.ts/b', '../notes/mine.txt/b', '/home/alice/notes/mine.txt/b', '/home/alice/round', '../round/b']) {
    assert.deepEqual((await finds(typing(computer), computer, ['echo', word])).job.command, ['echo', word], word.slice(0, 30));
  }
});

test('the volumes that a project names go with its job, as something that older versions hand on and look for', async () => {
  const computer = alice();
  const jobOf = async (more: object, command = ['npm', 'test']) => {
    await computer.puts({ 'tidebook/lease.json': JSON.stringify({ form: 1, jobs: [{ command: 'npm test', programs: ['node', 'docker'], ...more }] }) });
    const { needs, job } = await finds(typing(computer), computer, command);
    return [needs.programs.map(({ name }) => name), needs.docker, job.variables];
  };
  await tidebook(computer);
  assert.deepEqual(await jobOf({ volumes: ['store', 'more'], env: { A: 'b' } }), [['node', KNOWS_VOLUMES], true, ['A=b', 'LEASE_VOLUMES=store,more']]);
  assert.deepEqual(await jobOf({ volumes: [] }), [['node'], true, []]);
  assert.deepEqual(await jobOf({ env: { LEASE_VOLUMES: 'store' } }), [['node'], true, []], 'only the field names them');
  assert.deepEqual(await jobOf({ volumes: ['store'] }, ['npm', 'run', 'lint']), [[], false, []], 'and only for its own command');
});

test('a job says whether the settings of its project name its system, or whoever typed it', async () => {
  const computer = alice();
  await tidebook(computer);
  await computer.puts({ 'tidebook/lease.json': JSON.stringify({ form: 1, jobs: [{ command: 'npm test *', system: 'linux' }, { command: 'make', system: 'any' }] }) });
  const by = async (text: string, system: 'any' | 'linux' | 'macos') => { const its = await finds(typing(computer), computer, words(text), 'tidebook', { system }); return [its.system, its.system_by]; };
  assert.deepEqual(await by('npm test', 'linux'), ['linux', 'settings']);
  assert.deepEqual(await by('npm test', 'any'), ['linux', 'settings'], 'any changes nothing there');
  assert.deepEqual(await by('make', 'linux'), ['linux', 'typed']);
  assert.deepEqual(await by('npm run lint', 'macos'), ['macos', 'typed']);
});
test('the shares that a project names go with its job, unless somebody typed a share, or it stays in the folder', async () => {
  const computer = alice();
  await tidebook(computer);
  const shares = { words: '--share {k}/{n}', most: 10 };
  await computer.puts({ 'tidebook/lease.json': JSON.stringify({ form: 1, jobs: [{ command: 'npm test *', shares }, { command: 'make', system: 'any' }] }) });
  const sharesOf = async (text: string, asked: Parameters<typeof finds>[4] = {}) => (await finds(typing(computer), computer, words(text), 'tidebook', asked)).shares;
  assert.deepEqual(await sharesOf('npm test'), shares);
  assert.deepEqual(await sharesOf('npm test -- --quick'), shares);
  assert.equal(await sharesOf('npm test -- --share 3/10'), undefined);
  assert.equal(await sharesOf('make'), undefined);
  assert.equal(await sharesOf('npm test', { here: true }), undefined);
});

test('a job says whether its code is a client\'s, and code of which nobody knows whose it is counts as that', async () => {
  for (const [card, client] of [[OWN, false], [{ ...OWN, kind: 'client' }, true], [{ ...OWN, kind: undefined }, true], [{ ...OWN, recognise: { repositories: ['example.com/other/*'] } }, true]] as const) {
    const computer = alice();
    await tidebook(computer, {}, { own: card });
    assert.equal((await finds(typing(computer), computer)).of_client, client, JSON.stringify(card));
  }
});

test('each word of a command arrives so that it means the same in the copy', async () => {
  const computer = alice();
  await tidebook(computer, { '.gitignore': 'out\n', 'out/probe.js': 'x', 'b/c.ts': 'c', 'run.sh': 'x' });
  await computer.puts({ '.tools/bin/check': 'x', '/tmp/one.json': '1', '/tmp/x/fine.sh': 'cat /tmp/x/beside', '/tmp/x/beside': 'b' });
  const typed = typing(computer);
  const table: readonly (readonly [string, readonly unknown[], at?: string])[] = [
    ['node b/c.ts --flag', ['node', 'b/c.ts', '--flag']], ['node /home/alice/tidebook/b/c.ts', ['node', 'b/c.ts']], ['node --in=/home/alice/tidebook/b/c.ts', ['node', '--in=b/c.ts']], ['/home/alice/tidebook/run.sh', ['./run.sh']],
    ['node /home/alice/tidebook/run.sh', ['node', '../run.sh'], 'tidebook/b'], ['/usr/bin/env node', ['/usr/bin/env', 'node']], ['/home/alice/.tools/bin/check x', ['check', 'x']], ['node out/new.txt', ['node', 'out/new.txt']],
    ['cat /tmp/one.json', ['cat', { brought: '0/one.json' }]], ['sh /tmp/x/fine.sh /tmp/x/beside', ['sh', { brought: '0/fine.sh' }, { brought: '0/beside' }]], ['grep / a.ts', ['grep', '/', 'a.ts']],
  ];
  for (const [text, expected, at] of table) assert.deepEqual((await finds(typed, computer, words(text), at)).job.command, expected, text);
  assert.deepEqual((await pictures(typed, computer, words('node out/probe.js'))).picture.along.map(({ name }) => name), ['out/probe.js']);
  assert.equal((await finds(typed, computer, ['npm', 'test'], 'tidebook/b')).kind.command, null, 'the settings name what is typed in the root');
  assert.equal((await finds(typed, computer, ['npm', 'test'], 'tidebook/b')).job.folder, 'b');
});

test('a plain word is no folder that Git ignores, however large that one is', async () => {
  const computer = alice();
  await tidebook(computer, { '.gitignore': 'build\nout\none.json\n', 'build/a': 'x'.repeat(21_000_000), 'out/a.js': 'a', 'one.json': '1', 'tests/a.py': 'a' });
  await computer.puts({ 'tidebook/tests/new.py': 'new' });
  const typed = typing(computer);
  const takes = async (text: string) => { const { found, picture } = await pictures(typed, computer, words(text)); return [found.job.command.join(' '), picture.along.map(({ name }) => name)]; };
  for (const [text, along] of [['npm run build', []], ['make build', []], ['pytest tests', []], ['node --dir=build', []], ['node --test out/', ['out']], ['node --test ./out', ['out']], ['node out/a.js', ['out/a.js']], ['cat one.json', ['one.json']]] as const) assert.deepEqual(await takes(text), [text, along], text);
  const left = async (text: string, at?: string) => (await pictures(typed, computer, words(text), at)).picture.notes;
  await computer.puts({ 'tidebook/tests/out/x': 'x' });
  for (const text of ['npm run build', 'npm run --silent build', 'make tests build', 'pytest tests', 'node --dir=build', 'node --test ./out', 'build']) assert.deepEqual(await left(text), [], text);
  assert.deepEqual([await left('node --test tests out out'), await left('npm test -- out build'), await left('pytest out', 'tidebook/tests')], [['out'], ['out', 'build'], ['out']].map((names) => [{ what: 'ignored-folder', names }]), 'nothing says so otherwise');
  assert.deepEqual(await refusal(typed, computer, words('ls ./build')), { refused: 'large-file', path: '/home/alice/tidebook/build' });
});

test('a program of the environment that is made anew keeps its name, wherever its link leads', async () => {
  const computer = alice();
  await tidebook(computer, { '.gitignore': '.venv\n', 'lease.json': '{ "form": 1 }' });
  await computer.puts({ '/usr/bin/python3': 'x', 'tidebook/.venv/pyvenv.cfg': 'home = /usr/bin', 'notes/bin/mine': 'mine' });
  await computer.links('tidebook/tools/bin/mine', '/home/alice/notes/bin/mine');
  await computer.links('tidebook/.venv/bin/python', '/usr/bin/python3');
  const typed = typing(computer);
  const python = computer.path('tidebook/.venv/bin/python');
  assert.deepEqual(await refusal(typed, computer, words('.venv/bin/python -m pytest')), { refused: 'nobody-gets-it', path: '/usr/bin/python3' }, 'nobody makes it there');
  await computer.puts({ 'tidebook/uv.lock': 'x' });
  for (const word of ['.venv/bin/python', python]) assert.deepEqual((await pictures(typed, computer, [word, '-m', 'pytest'])).found.job.command, ['.venv/bin/python', '-m', 'pytest']);
  assert.deepEqual(await refusal(typed, computer, words('cat .venv/bin/python')), { refused: 'nobody-gets-it', path: '/usr/bin/python3' }, 'only as the program');
  assert.deepEqual(await refusal(typed, computer, words('tools/bin/mine')), { refused: 'nobody-gets-it', path: '/home/alice/notes/bin/mine' }, 'and no other link');
});

test('settings outside of the repository count only when it has none', async () => {
  const computer = alice();
  await tidebook(computer);
  const other = JSON.stringify({ form: 1, jobs: [{ command: 'make', minutes: 5 }] });
  await computer.puts({ 'config/projects/example.com/brook/tidebook.json': other });
  const typed = typing(computer);
  assert.deepEqual([(await finds(typed, computer)).settings, (await finds(typed, computer, ['make'])).limits.minutes], ['repository', null]);
  await computer.deletes('tidebook/lease.json');
  const found = await finds(typed, computer, ['make']);
  assert.deepEqual([found.settings, found.limits.minutes], ['computer', 5]);
  assert.equal((await finds(typed, computer, ['make'], 'tidebook', { minutes: 9 })).limits.minutes, 9);
  await computer.puts({ 'tidebook/lease.json': '{ "form": 1, "jobs": [{ "command": "x", "system": "windows" }] }' });
  assert.deepEqual(await refusal(typed, computer), { refused: 'settings-wrong', file: '/home/alice/tidebook/lease.json', wrong: [{ job: 1, command: 'x', field: 'system', why: 'wrong-value', wants: 'system' }] });
  await computer.shuts('tidebook/lease.json');
  assert.deepEqual(await refusal(typed, computer), { refused: 'cannot-read', path: '/home/alice/tidebook/lease.json' });
});

test('behind a clone of a folder the one other address names the settings, and nothing of it may leave that could not before', async () => {
  const [SSH, HTTPS, OTHER] = ['git@example.com:brook/tidebook.git', 'https://example.com/brook/tidebook.git', 'https://example.com/brook/letters.git'];
  const TIDEBOOK = 'example.com/brook/tidebook';
  const outside = JSON.stringify({ form: 1, jobs: [{ command: 'make', minutes: 5, rent: true }] });
  const free = { ...OWN, rented: true, as_you: [TIDEBOOK] };
  const table: readonly (readonly [remotes: Readonly<Record<string, string>>, settings: 'computer' | null, at?: string | null])[] = [
    [{ origin: '/srv/git/tidebook', hub: SSH }, 'computer', TIDEBOOK], [{ hub: SSH, origin: '../tidebook.git' }, 'computer', TIDEBOOK], [{ origin: 'file:///srv/git/tidebook', hub: SSH, web: HTTPS }, 'computer', TIDEBOOK],
    [{ origin: '/srv/git/tidebook', disk: '/srv/disk/tidebook', hub: HTTPS }, 'computer', TIDEBOOK], [{ origin: '/srv/git/tidebook', hub: OTHER }, null, 'example.com/brook/letters'],
    [{ origin: '/srv/git/tidebook', hub: SSH, other: OTHER }, null, null], [{ origin: '/srv/git/tidebook' }, null, null], [{ origin: '/srv/git/tidebook', disk: '/srv/disk/tidebook' }, null, null], [{ origin: '/srv/git/letters' }, null, null],
    [{ origin: '/srv/git/tidebook', hub: OTHER, other: 'https://example.com/brook/kiln-log.git' }, null],
    [{ origin: 'git@example.com:', hub: SSH }, null], [{ hub: SSH, web: OTHER }, null], [{}, null], [{ origin: OTHER, hub: SSH }, null],
  ];
  for (const [remotes, settings, at] of table) {
    const computer = alice();
    await lays(computer, { own: free });
    await computer.repository('tidebook', remotes);
    await computer.puts({ 'tidebook/a.ts': 'a', 'config/projects/example.com/brook/tidebook.json': outside });
    await computer.commits('tidebook');
    const typed = typing(computer);
    const found = await finds(typed, computer, ['make']);
    const what = JSON.stringify(remotes);
    assert.deepEqual([found.settings, found.limits.minutes, found.settings_at], [settings, settings && 5, at], what);
    if (remotes.origin === OTHER) continue;
    assert.deepEqual([found.may_go, found.runs, found.repository, found.area, found.of_client, found.project], ['home', 'copy', null, null, true, 'tidebook'], what);
    assert.deepEqual(await staysHome(typed, computer, ['make']), { why: 'no-card' }, what);
  }
});

test('behind a clone of a folder nothing is said of settings when none stand there that can be meant', async () => {
  for (const [file, at] of [[null, undefined], ['example.com/brook/letters', undefined], ['example.com/brook/tidebook', null]] as const) {
    const computer = alice();
    await computer.repository('tide-copy', { origin: '/srv/git/tidebook.git' });
    await computer.puts({ 'tide-copy/a.ts': 'a', ...file && { [`config/projects/${file}.json`]: '{"form":1,"jobs":[]}' } });
    await computer.commits('tide-copy');
    const { settings, settings_at } = await finds(typing(computer), computer, ['make'], 'tide-copy', { here: true });
    assert.deepEqual([settings, settings_at], [null, at], `${file}`);
  }
});

test('what runs in the folder of the person has no picture and never leaves', async () => {
  const computer = alice();
  const typed = typing(computer);
  for (const [as_you, asked, runs] of [[['example.com/brook/tidebook'], {}, 'card'], [[], { here: true }, 'asked']] as const) {
    await tidebook(computer, {}, { own: { ...OWN, as_you } });
    const found = await finds(typed, computer, ['git', 'push', '/home/alice/x'], 'tidebook', asked);
    assert.deepEqual([found.runs, found.may_go, found.copy, found.job.folder, found.job.command], [runs, 'home', null, '/home/alice/tidebook', ['git', 'push', '/home/alice/x']]);
    await assert.rejects(typed.code.picture(found));
  }
  const found = await finds(typed, computer, ['npm', 'test'], 'tidebook', { here: true });
  await assert.rejects(typing(computer).code.picture(found), 'what another program has found');
});

test('what stays runs where it was typed, unless this computer gives no cores or has another system', async () => {
  const computer = alice();
  await tidebook(computer, {}, {});
  const stays = { why: 'no-card' };
  const said = { refused: 'runs-nowhere', project: 'brook/tidebook', stays };
  const none = typing(computer, { gives_cores: false });
  assert.deepEqual(await refusal(typing(computer, { system: 'macos' }), computer), { ...said, here: 'another-system' });
  assert.deepEqual(await refusal(none, computer), { ...said, here: 'runs-none' });
  await tidebook(computer, {}, { own: { ...OWN, stays: ['brook/tidebook'], heavy_on: ['Anvil'] } });
  assert.deepEqual(await staysHome(typing(computer), computer), { why: 'stays' }, 'no card names this computer, and it runs here all the same');
  await lays(computer, { own: { ...OWN, heavy_on: ['Anvil'] } });
  assert.equal((await pictures(none, computer)).picture.stays, null, 'what may leave needs no cores here');
  await tidebook(computer, { 'key.pfx': 'x' }, { own: { ...OWN, heavy_on: ['Anvil'] } });
  const key = { why: 'looks-like-password', file: 'key.pfx', kind: 'key-file' };
  assert.deepEqual(await staysHome(typing(computer), computer), key);
  computer.person.pictures.clear();
  assert.deepEqual(await refusal(none, computer), { ...said, stays: key, here: 'runs-none' }, 'found only in the picture');
  assert.equal(computer.person.pictures.size, 0, 'and the picture is gone');
});

test('what could not be looked through stays', async () => {
  const computer = alice();
  await tidebook(computer);
  const breaks = (folder: Folder, after: number): Folder => ({ ...folder, async *leaving(...what) { let at = 0; for await (const one of folder.leaving(...what)) { if ((at += 1) > after) { yield 'could not ask' as const; return; } yield one; } } });
  for (const after of [0, 1, 3]) assert.deepEqual(await staysHome(typing(computer, {}, { folder: breaks(computer.folder, after) }), computer), { why: 'could-not-look' }, `${after}`);
  assert.equal((await pictures(typing(computer), computer)).picture.stays, null, 'and nothing was noted as clean before');
  await computer.shuts('config/secrets.env');
  assert.deepEqual(await staysHome(typing(computer), computer), { why: 'could-not-look' });
  const shut = cardsIn(computer.person, { areas: [computer.path('config/areas')], projects: '/x', secrets: [], isShut: true });
  assert.deepEqual(await staysHome(typing(computer, {}, { cards: shut }), computer), { why: 'could-not-look' });
  await computer.deletes('config/secrets.env');
  await computer.puts({ 'tidebook/lease.json': JSON.stringify({ ...SETTINGS, history: ['gone'] }) });
  assert.deepEqual((await pictures(typing(computer), computer)).picture.notes, [{ what: 'no-such-branch', names: ['gone'] }]);
});

/** Four commits of five million signs each, as Git would print them, but for those up to which all was looked through. `stops` prints no more after so many. */
function history(folder: Folder) {
  const [numbers, noted] = [['a1', 'b2', 'c3', 'd4'].map((two) => given(isCommitNumber, two.repeat(20))), new Set<string>()];
  /** How many it printed each time that somebody asked. */
  const seen = { printed: [] as number[], stops: Infinity, passed: () => {} };
  const large = new TextEncoder().encode('words '.repeat(850_000));
  const printed: Folder = {
    ...folder,
    async passed(_store, _rules, through) { for (const one of through) noted.add(one); seen.passed(); },
    async *leaving() {
      const [text, stops, mine] = [new TextEncoder(), seen.stops, seen.printed.push(0) - 1];
      for (const [nth, number] of numbers.entries()) {
        if (numbers.slice(nth).some((one) => noted.has(one))) continue;
        if (nth >= stops) await new Promise(() => {});
        yield text.encode(`blob\nmark :${2 * nth + 1}\ndata ${large.length}\n`);
        yield large;
        yield text.encode(`\ncommit refs/x\nmark :${2 * nth + 2}\noriginal-oid ${number}\ndata 0\n${nth ? `from :${2 * nth}\n` : ''}M 100644 :${2 * nth + 1} ${nth}.txt\n\n`);
        seen.printed[mine] = (seen.printed[mine] ?? 0) + 1;
      }
    },
  };
  return { printed, seen };
}
test('a first look that is cut in the middle goes on from there with the next command', async () => {
  const computer = alice();
  await tidebook(computer);
  const { printed, seen } = history(computer.folder);
  const passed = new Promise<void>((resolve) => { seen.passed = resolve; });
  seen.stops = 3;
  void pictures(typing(computer, {}, { folder: printed }), computer);
  await passed;
  // The first command is gone, and with it its turn.
  computer.person.hasTurn = false;
  seen.stops = Infinity;
  assert.equal((await pictures(typing(computer, {}, { folder: printed }), computer)).picture.stays, null);
  assert.equal(seen.printed.at(-1), 2, 'the first two were looked through');
});
test('one project is looked through at a time, and whoever waits for long says so once', async () => {
  const computer = alice();
  await tidebook(computer);
  const { printed, seen } = history(computer.folder);
  const clock = inventedClock();
  computer.person.hasTurn = true;
  const typed = typing(computer, {}, { folder: printed, clock: clockOf(clock) });
  const found = await finds(typed, computer);
  const said: number[] = [];
  const picture = typed.code.picture(found, () => said.push(clock.now()));
  const began = clock.now();
  await passes(clock, 20_000);
  assert.deepEqual([said.length, seen.printed], [1, [0]]);
  assert.ok((said[0] ?? 0) - began >= 5_000 && (said[0] ?? 0) - began < 6_000);
  // Whoever had the turn has looked through the same project.
  await printed.passed(markOf('store'), markOf('rules'), [given(isCommitNumber, 'c3'.repeat(20))]);
  computer.person.hasTurn = false;
  await passes(clock, 1_000);
  assert.ok('mark' in await picture);
  assert.deepEqual([said.length, seen.printed, computer.person.hasTurn], [1, [0, 1], false]);
});
test('a command that no worker could take is refused before anything is asked, and every other one can go to a worker', async () => {
  const computer = alice();
  await tidebook(computer);
  const typed = typing(computer);
  const run = given(isMark, 'z'.repeat(26));
  const ends = (last: number) => ['npm', 'test', ...Array(7).fill('x'.repeat(119_000)), 'x'.repeat(last)];
  const room = 900_000 - JSON.stringify(ends(0)).length;
  for (const here of [false, true]) {
    for (const long of [['npm', 'test', 'x'.repeat(120_000)], ['npm', 'test', '\u{fc}'.repeat(60_000)], ends(room)]) {
      const { job, copy } = await finds(typed, computer, long, 'tidebook', { here });
      assert.ok(mayGoOut({ ...job, run, copy: copy ?? run, code: null, packages: null, seconds: 1, leaves_nothing: false }));
    }
    for (const longer of [['npm', 'test', 'x'.repeat(120_001)], ['npm', 'test', '\u{fc}'.repeat(60_001)], ends(room + 1)]) assert.deepEqual(await refusal(typed, computer, longer, 'tidebook', { here }), { refused: 'long-words' });
  }
  computer.person.unsure.add('/home/alice/tidebook');
  assert.deepEqual(await refusal(typed, computer, ends(room + 1)), { refused: 'long-words' });
});
test('packages that are packed by now wait for nobody', async () => {
  const computer = alice();
  await tidebook(computer, { '.gitignore': 'node_modules\n', 'node_modules/x.js': 'x' });
  await computer.deletes('tidebook/lease.json');
  const [first, second] = [await pictures(typing(computer), computer), (computer.person.hasTurn = true, await pictures(typing(computer), computer))];
  assert.ok(first.picture.packages !== null);
  assert.equal(second.picture.packages, first.picture.packages);
});

test('linked packages serve the job as files or are made anew, and a link that is missing in the copy is named', async () => {
  const computer = alice();
  await tidebook(computer, { '.gitignore': 'node_modules/\n' });
  await computer.copies('side', 'tidebook');
  await computer.puts({ 'side/node_modules/x.js': 'x' });
  await computer.links('tidebook/node_modules', computer.path('side/node_modules'));
  const typed = typing(computer);
  const made = await pictures(typed, computer);
  assert.deepEqual([made.found.job.prepare?.text, made.picture.packages, made.picture.notes], ['npm ci', null, []]);
  await computer.links('tidebook/tools', '/home/alice/side');
  assert.deepEqual((await pictures(typed, computer)).picture.notes, [{ what: 'link-out', names: ['tools'] }]);
  await computer.deletes('tidebook/lease.json');
  await computer.links('side/node_modules/far', '/home/alice/side');
  const carried = await pictures(typed, computer);
  assert.ok(carried.picture.packages !== null);
  assert.deepEqual([carried.found.job.prepare, carried.picture.notes], [null, [{ what: 'link-out', names: ['tools', 'node_modules/far'] }]]);
});

test('a bundle that the passage cannot carry is refused, and pictures are forgotten after three days', async () => {
  const computer = alice();
  await tidebook(computer);
  const large: Folder = { ...computer.folder, bundle: async (...what) => { const made = await computer.folder.bundle(...what); return typeof made === 'string' ? made : { ...made, bytes: 2_000_000_001 }; } };
  const { picture } = await pictures(typing(computer, {}, { folder: large }), computer);
  assert.deepEqual(await typing(computer, {}, { folder: large }).code.bundle(picture, [], 'away'), { refused: 'too-large' });
  const typed = typing(computer);
  typed.at.now += 3 * 24 * 3_600_000;
  await typed.code.tidy([]);
  assert.ok(!('refused' in await typed.code.bundle(picture, [], 'away')));
  typed.at.now += 1;
  await typed.code.tidy([]);
  assert.deepEqual(await typed.code.bundle(picture, [], 'away'), { refused: 'gone' });
  computer.person.room = false;
  assert.deepEqual(await refusal(typed, computer), { refused: 'no-room' });
});
