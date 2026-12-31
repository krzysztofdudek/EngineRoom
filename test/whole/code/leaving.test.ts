// A command from the folder in which it was typed to the bundle that leaves. Every case runs on the invented computer and on this one.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import test, { type TestContext } from 'node:test';
import { cardsIn } from '../../../sim/ports/code/cards.ts';
import { folderOn } from '../../../sim/ports/code/folder.ts';
import { cardsOn } from '../../../src/code/adapters/cards/disk.ts';
import { foldersOf } from '../../../src/code/adapters/folder/git.ts';
import type { Folder } from '../../../src/code/ports/folder.ts';
import { invented, onDisk, type Computer } from '../../driver/people.ts';
import { NOT_REAL } from '../../driver/real.ts';
import { savedOf } from '../../driver/saved.ts';
import { bundled, CLIENT, finds, KEY, lays, OWN, pictures, refusal, SETTINGS, staysHome, tidebook, typing, URL } from '../../driver/typing.ts';


function suite(side: string, open: (t: TestContext) => Promise<Computer>, skip: string | false) {
  const about = (what: string, does: (computer: Computer) => Promise<void>) => test(`${side} code: ${what}`, { skip }, async (t) => does(await open(t)));

  about('a job of a project with a card and settings leaves as it lies there', async (computer) => {
    await tidebook(computer, { '.gitignore': 'node_modules\n', 'package-lock.json': '{}', 'node_modules/x.js': 'x' });
    await computer.puts({ 'tidebook/a.ts': 'changed', 'tidebook/new.ts': 'new' });
    const typed = typing(computer);
    const before = await computer.untouched('tidebook');
    const { found, picture } = await pictures(typed, computer, ['npm', 'test', '--', 'a.ts']);
    assert.deepEqual([found.project, found.repository, found.area, found.runs, found.system, found.settings], ['brook/tidebook', 'example.com/brook/tidebook', 'Own work', 'copy', 'linux', 'repository']);
    assert.deepEqual(found.job, { prepare: { text: 'npm ci', again_for: ['package-lock.json'] }, keep: ['node_modules'], command: ['npm', 'test', '--', 'a.ts'], folder: '', variables: [], docker: false, bring: [] });
    assert.deepEqual([picture.may_go, picture.stays, picture.changed, picture.branch], [{ computers: ['Anvil', 'Heron'], rented: false }, null, 2, 'main']);
    const file = await bundled(typed, picture);
    assert.deepEqual(await computer.unpacks([file], picture.work), { '.gitignore': 'node_modules\n', 'a.ts': 'changed', 'lease.json': JSON.stringify(SETTINGS), 'new.ts': 'new', 'package-lock.json': '{}' });
    assert.equal(await computer.untouched('tidebook'), before);
    assert.equal((await computer.commits('tidebook')).tree, picture.tree);
    await typed.code.drop(picture);
    assert.deepEqual(await typed.code.bundle(picture, [], 'away'), { refused: 'gone' });
  });

  const stays: readonly (readonly [what: string, cards: Readonly<Record<string, unknown>>, expected: unknown])[] = [
    ['no card', {}, { why: 'no-card' }],
    ['a card of somebody else', { client: CLIENT }, { why: 'no-card' }],
    ['a card that names no other computer', { own: { ...OWN, heavy_on: ['heron'] } }, { why: 'names-no-computer' }],
    ['a card that says nothing of computers', { client: { ...CLIENT, recognise: OWN.recognise } }, { why: 'names-no-computer' }],
    ['a card that keeps this one', { own: { ...OWN, stays: ['example.com/brook/tide*'] } }, { why: 'stays' }],
    ['two cards for one repository', { own: OWN, other: { ...CLIENT, recognise: OWN.recognise } }, { why: 'two-cards', cards: ['Osprey', 'Own work'] }],
  ];
  for (const [what, cards, expected] of stays) about(`it stays with ${what}`, async (computer) => {
    await tidebook(computer, {}, cards);
    assert.deepEqual(await staysHome(typing(computer), computer), expected);
  });
  about('a card that keeps repositories by their short names keeps them, on every host, and lets the others go', async (computer) => {
    await tidebook(computer, {}, { own: savedOf('code/card', '1.short names') });
    const typed = typing(computer);
    assert.deepEqual((await pictures(typed, computer)).picture.may_go, { computers: ['Heron', 'Kettle', 'Anvil', 'Skiff', 'Gable'], rented: true });
    for (const [name, url] of [['letters', 'git@example.com:brook/letters.git'], ['diary', 'https://example.com/Brook/Diary']] as const) {
      await computer.repository(name, { origin: url });
      await computer.puts({ [`${name}/a.ts`]: 'a' });
      await computer.commits(name);
      assert.deepEqual(await staysHome(typed, computer, ['make'], name), { why: 'stays' }, name);
    }
    await computer.repository('mirror', { origin: URL, copy: 'https://example.net/brook/letters' });
    await computer.puts({ 'mirror/a.ts': 'a', '/tmp/x/fine.sh*': 'some letters', '/tmp/y/clone.sh*': 'git clone git@example.com:brook/letters.git' });
    assert.deepEqual(await staysHome(typed, computer, ['make'], 'mirror'), { why: 'stays' });
    assert.equal((await pictures(typed, computer, ['sh', computer.path('/tmp/x/fine.sh')])).picture.stays, null, 'half of a name is a word like any other');
    assert.deepEqual(await staysHome(typed, computer, ['sh', computer.path('/tmp/y/clone.sh')]), { why: 'taken-along-stays', path: computer.path('/tmp/y') });
  });
  about('the card alone lets code go to a rented computer, and the settings say only which command cannot work there', async (computer) => {
    await tidebook(computer);
    const rent = async (said: unknown, card: object, words = ['npm', 'test']) => {
      await lays(computer, { own: { ...OWN, ...card } });
      await computer.puts({ 'tidebook/lease.json': JSON.stringify({ ...SETTINGS, jobs: [{ ...SETTINGS.jobs[0], rent: said }] }) });
      const { to_rented, rent: older, may_go, stays } = await finds(typing(computer), computer, words);
      return [to_rented, older, may_go === 'home' ? stays : may_go.rented];
    };
    const [yes, only] = [{ rented: true }, { rented: true, heavy_on: [] }];
    // The second word is what a queue from before 0.9.5 goes by.
    assert.deepEqual([await rent(undefined, yes), await rent(false, yes), await rent(true, yes), await rent('large', yes)], [['default', 'no', true], ['no', 'no', false], ['default', 'default', true], ['large', 'large', true]]);
    for (const card of [{}, { rented: false }, { rented: 'yes' }, { rented: true, kind: 'client' }, { rented: true, kind: undefined }]) assert.deepEqual([await rent(true, card), await rent('large', card)], [['default', 'default', false], ['large', 'large', false]], JSON.stringify(card));
    assert.deepEqual(await rent(false, yes, ['make']), ['default', 'no', true], 'a command that the settings do not name');
    assert.deepEqual([await rent(undefined, only), await rent(false, only)], [['default', 'no', true], ['no', 'no', { why: 'names-no-computer' }]]);
    await computer.puts({ 'tidebook/lease.json': JSON.stringify({ form: 1, jobs: [{ command: '*', rent: false }] }) });
    assert.equal((await pictures(typing(computer), computer)).found.to_rented, 'default', 'no entry speaks for a whole project');
    await computer.deletes('tidebook/lease.json');
    const { found, picture } = await pictures(typing(computer), computer);
    assert.deepEqual([found.to_rented, picture.may_go], ['default', { computers: [], rented: true }], 'a project without settings');
  });
  const RENTS = { own: { ...OWN, rented: true }, client: CLIENT };
  const rented = ({ picture }: Awaited<ReturnType<typeof pictures>>) => picture.may_go !== 'home' && picture.may_go.rented;
  about('a command that cannot work on a rented computer is known in every folder and behind a shell', async (computer) => {
    await tidebook(computer, { 'tools/labels.mjs': '1', 'web/a.ts': 'a' }, RENTS);
    const jobs = [{ command: 'npm run labels *', system: 'linux', rent: false }, { command: './tools/labels.mjs', system: 'linux', rent: false }, { command: 'npm run all *', system: 'linux', rent: true }, { command: '*', system: 'linux', rent: false }];
    await computer.puts({ 'tidebook/lease.json': JSON.stringify({ form: 1, jobs }) });
    for (const [words, at, says] of [
      [['npm', 'run', 'labels'], '', 'no'], [['npm', 'run', 'labels', '--', 'x'], 'web', 'no'], [['npm', '--silent', 'run', 'labels'], '', 'no'], [['sh', '-c', 'cd web && npm run labels'], '', 'no'], [['bash', '-lc', 'A=1 npm  run "labels"; true'], 'web', 'no'],
      [['sh', '-c', "sh -c 'npm run labels'"], '', 'no'], [['./labels.mjs'], 'tools', 'no'], [['../tools/labels.mjs'], 'web', 'no'], [['sh', '-c', 'cd tools; ./labels.mjs'], '', 'no'],
      [['npm', 'run', 'all', 'labels'], '', 'default'], [['npm', 'run', 'label'], '', 'default'], [['sh', '-c', 'npm run build; echo labels'], '', 'default'], [['./labels.mjs'], 'web', 'default'], [['make'], 'web', 'default'],
    ] as const) {
      const { to_rented, may_go } = await finds(typing(computer), computer, words, at === '' ? 'tidebook' : `tidebook/${at}`);
      assert.deepEqual([to_rented, may_go !== 'home' && may_go.rented], [says, says !== 'no'], `${words.join(' ')} in ${at}`);
    }
  });
  about('packages of the folder go to no rented computer, which makes its own where a lock file says how', async (computer) => {
    await tidebook(computer, { '.gitignore': 'node_modules\n', 'package-lock.json': '{}', 'node_modules/osprey-tools/index.js': 'of a client' }, RENTS);
    await computer.deletes('tidebook/lease.json');
    const made_there = { prepare: { text: 'npm ci', again_for: ['package-lock.json'] }, keep: ['node_modules'] };
    const locked = await pictures(typing(computer), computer, ['npm', 'test']);
    assert.ok(locked.picture.packages);
    assert.deepEqual([locked.found.to_rented, locked.found.made_there, locked.found.job.prepare, rented(locked)], ['default', made_there, null, true], 'the own computers get those of the folder');
    await computer.puts({ 'tidebook/tools/package-lock.json': '{}', 'tidebook/tools/node_modules/x/index.js': 'x' });
    const other = await pictures(typing(computer), computer, ['npm', 'test']);
    assert.deepEqual([other.found.to_rented, other.found.made_there, other.picture.may_go], ['packages', undefined, { computers: ['Anvil', 'Heron'], rented: false }], 'the one in the root does not make them all');
    for (const name of ['tools', 'package-lock.json']) await computer.deletes(`tidebook/${name}`);
    const bare = await pictures(typing(computer), computer, ['npm', 'test']);
    assert.deepEqual([bare.found.to_rented, bare.found.made_there, rented(bare)], ['packages', undefined, false]);
    await lays(computer, { own: OWN });
    assert.equal((await pictures(typing(computer), computer, ['npm', 'test'])).found.to_rented, 'default', 'the card says no already');
  });
  about('one file of a client keeps it from rented computers, and what every project has says nothing', async (computer) => {
    const long = (text: string) => `${text}\n`.repeat(60);
    await tidebook(computer, {}, { own: { ...RENTS.own, recognise: { ...OWN.recognise, folders: [computer.path('/tmp/x')] } }, client: { ...CLIENT, recognise: { ...CLIENT.recognise, words: ['Osprey'] } } });
    await computer.repository('booking', { origin: 'https://example.com/osprey/booking' });
    await computer.puts({ 'booking/fares.ts': long('fares'), 'booking/old.ts': long('old'), 'booking/tsconfig.json': long('{}'), 'booking/LICENSE.md': long('MIT'), 'booking/short.ts': 'short' });
    await computer.commits('booking');
    await computer.deletes('booking/old.ts');
    await computer.puts({ 'booking/new.ts': long('new') });
    const goes = async (words = ['make']) => { const got = await pictures(typing(computer), computer, words); return [rented(got), got.picture.to_rented, ...got.picture.notes]; };
    for (let at = 0; at < 20; at += 1) await computer.puts({ [`tidebook/own/${at}.ts`]: long(`own ${at}`) });
    await computer.puts({ 'tidebook/web/tsconfig.json': long('{}'), 'tidebook/LICENSE': long('MIT'), 'tidebook/short.ts': 'short' });
    assert.deepEqual(await goes(), [true, undefined]);
    const met = (name: string) => [false, 'client-file', { what: 'client-file', name }];
    for (const [name, text] of [['fares.ts', 'fares'], ['deep/x.ts', 'old'], ['y.ts', 'new']] as const) {
      await computer.puts({ [`tidebook/${name}`]: long(text) });
      assert.deepEqual(await goes(), met(name), name);
      await computer.deletes(`tidebook/${name}`);
    }
    await computer.puts({ '/tmp/x/run.sh*': long('fares') });
    assert.deepEqual(await goes(['sh', computer.path('/tmp/x/run.sh')]), met('run.sh'), 'and what the command takes along');
    await computer.puts({ 'tidebook/gone.ts': long('fares') });
    await computer.commits('tidebook');
    await computer.deletes('tidebook/gone.ts');
    await computer.commits('tidebook');
    assert.deepEqual(await goes(), met('gone.ts'), 'the history goes along too');
    await lays(computer, { own: { ...OWN, rented: true, heavy_on: [] } });
    assert.deepEqual(await staysHome(typing(computer), computer, ['make']), { why: 'names-no-computer' });
  });
  about('it stays while any card cannot be read', async (computer) => {
    await tidebook(computer, {}, { own: OWN, broken: '{ "area": 1,\n "name": "Osprey"\n "kind": "client" }' });
    assert.deepEqual(await staysHome(typing(computer), computer), { why: 'broken-card', file: computer.path('config/areas/broken.json'), wrong: { why: 'not-json', field: null, line: 2, wants: 'comma' } });
    await computer.deletes('config/areas/broken.json');
    await computer.shuts('config/areas/shut.json');
    assert.deepEqual(await staysHome(typing(computer), computer), { why: 'broken-card', file: computer.path('config/areas/shut.json'), wrong: { why: 'not-json', field: null } });
  });
  about('it stays while nobody can read what its card keeps, and the card is named', async (computer) => {
    await tidebook(computer, {}, { own: { ...OWN, stays: ['brook/letters', 'tidebook'] } });
    assert.deepEqual(await staysHome(typing(computer), computer), { why: 'broken-card', file: computer.path('config/areas/own.json'), wrong: { why: 'wrong-value', field: 'stays', wants: 'addresses' } });
  });
  about('it stays when one of its addresses belongs to a client', async (computer) => {
    await tidebook(computer, {}, { own: OWN, client: CLIENT });
    await computer.repository('fork', { origin: URL, upstream: 'https://example.com/osprey/tidebook' });
    await computer.puts({ 'fork/a.ts': 'a' });
    assert.deepEqual(await staysHome(typing(computer), computer, ['make'], 'fork'), { why: 'two-cards', cards: ['Osprey', 'Own work'] });
    await computer.repository('unclear', { mine: URL, theirs: 'https://example.com/other/tidebook' });
    await computer.puts({ 'unclear/a.ts': 'a' });
    assert.deepEqual(await staysHome(typing(computer), computer, ['make'], 'unclear'), { why: 'no-card' });
    await computer.repository('booking', { origin: 'https://example.com/osprey/booking' });
    await computer.repository('booking/lib/tides', { origin: 'https://example.com/brook/tides' });
    await computer.puts({ 'booking/lib/tides/a.ts': 'a' });
    assert.equal((await staysHome(typing(computer), computer, ['make'], 'booking/lib/tides')).why, 'two-cards');
  });
  about('it stays when it is a working copy of a client\'s repository, wherever it lies and also for the own computers', async (computer) => {
    await lays(computer, { own: { ...OWN, rented: true, recognise: { ...OWN.recognise, folders: [computer.path('films')] } }, client: { ...CLIENT, recognise: { ...CLIENT.recognise, folders: [computer.path('ferries')] } } });
    for (const name of ['ferries/booking', 'films/tidebook']) { await computer.repository(name); await computer.puts({ [`${name}/a.ts`]: name }); await computer.commits(name); }
    await computer.copies('films/side', 'ferries/booking');
    await computer.copies('films/more', 'films/tidebook');
    assert.deepEqual(await staysHome(typing(computer), computer, ['make'], 'films/side'), { why: 'two-cards', cards: ['Osprey', 'Own work'] });
    assert.deepEqual((await pictures(typing(computer), computer, ['make'], 'films/more')).picture.may_go, { computers: ['Anvil', 'Heron'], rented: true }, 'one of its own goes');
  });
  about('it stays when it has no address, or lies in no repository', async (computer) => {
    await lays(computer, { own: OWN, client: CLIENT });
    await computer.repository('nameless');
    await computer.puts({ 'nameless/a.ts': 'a', 'loose/a.ts': 'a' });
    assert.deepEqual(await staysHome(typing(computer), computer, ['make'], 'nameless'), { why: 'no-card' });
    assert.deepEqual(await staysHome(typing(computer), computer, ['make'], 'loose'), { why: 'no-repository', cards: 2 });
  });

  about('it says whether its folder lies in a repository, and one without an address goes when its card names the folder', async (computer) => {
    await lays(computer, { own: { ...OWN, recognise: { ...OWN.recognise, folders: [computer.path('nameless')] } } });
    await computer.repository('nameless');
    await computer.puts({ 'nameless/a.ts': 'a', 'loose/a.ts': 'a' });
    const { found, picture } = await pictures(typing(computer), computer, ['make'], 'nameless');
    assert.deepEqual([found.in_repository, found.repository, found.project, picture.stays], [true, null, 'nameless', null]);
    assert.equal((await finds(typing(computer), computer, ['make'], 'loose')).in_repository, false);
  });

  about('a password keeps it at home, wherever in it that lies, and only its file is named', async (computer) => {
    await tidebook(computer, { '.gitignore': 'out\n' });
    const typed = typing(computer);
    const says = async (files: Readonly<Record<string, string>>, file: string, kind: string, words = ['npm', 'test']) => {
      await computer.puts(files);
      const said = await staysHome(typed, computer, words);
      assert.deepEqual(said, { why: 'looks-like-password', file, kind }, Object.keys(files).join());
      assert.ok(!JSON.stringify(said).includes(KEY));
      for (const name of Object.keys(files)) await computer.deletes(name);
    };
    await says({ 'tidebook/deep/a.txt': `one\ntoken ${KEY} two` }, 'deep/a.txt', 'token');
    await says({ 'tidebook/deep/a.bin': `\0\0${[...KEY].join('\0')}` }, 'deep/a.bin', 'token');
    await says({ 'tidebook/.env': 'A=1' }, '.env', 'file-of-passwords');
    await says({ 'tidebook/deploy.p12': '' }, 'deploy.p12', 'key-file');
    await says({ 'tidebook/out/probe.js': KEY }, 'out/probe.js', 'token', ['node', 'out/probe.js']);
    await says({ '/tmp/x/probe.js': '1', '/tmp/x/beside.txt': KEY }, '0/beside.txt', 'token', ['node', computer.path('/tmp/x/probe.js')]);
    await says({ 'config/secrets.env': 'A=short\nexport B="ferry-harbour-19"\n', 'tidebook/a.txt': 'x ferry-harbour-19' }, 'a.txt', 'value-of-this-computer');
    const { picture } = await pictures(typed, computer);
    assert.equal(picture.stays, null, 'and without them it goes');
  });
  about('a password that was deleted long ago keeps it too', async (computer) => {
    await tidebook(computer, { 'old.txt': KEY });
    await computer.deletes('tidebook/old.txt');
    await computer.commits('tidebook');
    assert.deepEqual(await staysHome(typing(computer), computer), { why: 'looks-like-password', file: 'old.txt', kind: 'token' });
    assert.deepEqual(await staysHome(typing(computer), computer), { why: 'looks-like-password', file: 'old.txt', kind: 'token' }, 'and the second time');
  });
  about('the settings can say that a file holds no password, and they do not say it for the rest', async (computer) => {
    await tidebook(computer, { 'test/keys/a.txt': KEY, 'lease.json': JSON.stringify({ ...SETTINGS, notSecret: ['test/keys/*'] }) });
    assert.equal((await pictures(typing(computer), computer)).picture.stays, null);
    await computer.puts({ 'tidebook/test/b.txt': KEY });
    assert.deepEqual(await staysHome(typing(computer), computer), { why: 'looks-like-password', file: 'test/b.txt', kind: 'token' });
  });
  about('a password in the command itself stays with it', async (computer) => {
    await tidebook(computer);
    assert.deepEqual(await staysHome(typing(computer), computer, ['npm', 'test', '--', '--token', 'abc']), { why: 'command-looks-like-password' });
  });

  about('what it takes along decides too', async (computer) => {
    await tidebook(computer, {}, { own: { ...OWN, stays: ['example.com/brook/letters'] } });
    await computer.repository('letters', { origin: 'git@example.com:brook/letters.git' });
    await computer.puts({ 'letters/one.json': '1', '/tmp/x/probe.sh*': 'probe', '/tmp/x/beside': 'b', 'notes/mine.txt': 'mine' });
    const [one, probe, mine] = ['letters/one.json', '/tmp/x/probe.sh', 'notes/mine.txt'].map((name): string => computer.path(name)) as [string, string, string];
    const typed = typing(computer);
    assert.deepEqual(await staysHome(typed, computer, ['npm', 'test', '--', one]), { why: 'taken-along-stays', path: one });
    const { found, picture } = await pictures(typed, computer, ['npm', 'test', '--', `--with=${probe}`]);
    assert.deepEqual(found.job.command, ['npm', 'test', '--', { before: '--with=', brought: '0/probe.sh' }]);
    assert.ok(picture.brought && picture.may_go !== 'home');
    assert.deepEqual(await computer.unpacks([await bundled(typed, picture)], picture.brought), { '0/beside': 'b', '0/probe.sh*': 'probe' });
    assert.deepEqual(await refusal(typed, computer, ['npm', 'test', '--', mine]), { refused: 'nobody-gets-it', path: mine });
  });
  about('a job says whether any of its code is a client\'s, and code of a second area goes only where both cards allow', async (computer) => {
    const client = { ...CLIENT, recognise: { ...CLIENT.recognise, words: ['gull-19'] }, heavy_on: ['Gable', 'Anvil'], seen_outside: 'counts' };
    await tidebook(computer, {}, { own: { ...OWN, rented: true, seen_outside: 'all' }, client });
    await computer.repository('booking', { origin: 'https://example.com/osprey/booking' });
    await computer.puts({ 'booking/plan.json': '1' });
    const typed = typing(computer);
    const [alone, with_plan, theirs] = [await pictures(typed, computer), await pictures(typed, computer, ['npm', 'test', '--', computer.path('booking/plan.json')]), await pictures(typed, computer, ['make'], 'booking')];
    assert.deepEqual([alone, with_plan, theirs].map(({ found, picture }) => [found.of_client, found.seen_outside, picture.may_go]), [
      [false, 'all', { computers: ['Anvil', 'Heron'], rented: true }], [true, 'counts', { computers: ['Anvil'], rented: false }], [true, 'counts', { computers: ['Gable', 'Anvil'], rented: false }],
    ]);
    await lays(computer, { client: { ...client, heavy_on: ['Gable'] } });
    assert.deepEqual(await staysHome(typed, computer, ['npm', 'test', '--', computer.path('booking/plan.json')]), { why: 'taken-along-stays', path: computer.path('booking/plan.json') }, 'no computer stands on both');
  });
  about('what lies in no repository goes with the only card, unless it says the name of what stays', async (computer) => {
    await lays(computer, { own: { ...OWN, rented: true, stays: ['example.com/brook/letters'] } });
    await computer.puts({ 'loose/a.ts': 'a' });
    const typed = typing(computer);
    assert.deepEqual(await staysHome(typed, computer, ['make'], 'loose'), { why: 'not-compared', repositories: ['example.com/brook/letters'], path: null }, 'and it says which one does not lie here');
    await computer.repository('post', { origin: 'git@example.com:brook/letters.git' });
    assert.deepEqual((await pictures(typed, computer, ['make'], 'loose')).picture.may_go, { computers: ['Anvil', 'Heron'], rented: false });
    await lays(computer, { own: { ...OWN, rented: true, recognise: { ...OWN.recognise, folders: [computer.path('loose')] } } });
    assert.deepEqual((await pictures(typed, computer, ['make'], 'loose')).picture.may_go, { computers: ['Anvil', 'Heron'], rented: true }, 'its card names the folder');
    await lays(computer, { own: { ...OWN, rented: true, stays: ['example.com/brook/letters'] } });
    await computer.puts({ 'loose/readme.md': 'git clone git@example.com:Brook/Letters.git' });
    assert.deepEqual(await staysHome(typed, computer, ['make'], 'loose'), { why: 'stays', file: 'readme.md' });
    await tidebook(computer, { 'readme.md': 'see brook/letters' }, {});
    assert.equal((await pictures(typed, computer)).picture.stays, null, 'a repository is known by its address');
    await computer.puts({ '/tmp/x/probe.sh*': 'cd brook/letters' });
    assert.deepEqual(await staysHome(typed, computer, ['sh', computer.path('/tmp/x/probe.sh')]), { why: 'taken-along-stays', path: computer.path('/tmp/x') });
  });
  const TWO = { own: OWN, client: { ...CLIENT, recognise: { ...CLIENT.recognise, words: ['Osprey', 'gull-19'] } } };
  about('with two cards a script from a temporary folder goes with the work for which it was typed, unless it is of the other one', async (computer) => {
    await tidebook(computer, { 'about.md': 'for Osprey' }, TWO);
    await computer.puts({ '/tmp/x/probe.sh*': 'probe', '/tmp/x/beside': 'b' });
    const typed = typing(computer);
    const [folder, script] = [computer.path('/tmp/x'), computer.path('/tmp/x/probe.sh')];
    const { picture } = await pictures(typed, computer, ['sh', script]);
    assert.deepEqual([picture.may_go, picture.stays], [{ computers: ['Anvil', 'Heron'], rented: false }, null], 'the repository may say the name of the other one');
    for (const [name, text] of [['probe.sh*', 'cd OSPREY'], ['beside', 'a gull-19'], ['beside', `\0${[...'osprey'].join('\0')}\0`], ['deep/osprey.txt', ''], ['beside', 'PK\x03\x04'], ['plan.pdf', '']] as const) {
      await computer.puts({ [`/tmp/x/${name}`]: text });
      assert.deepEqual(await staysHome(typed, computer, ['sh', script]), { why: 'taken-along-stays', path: folder }, name);
      await computer.deletes('/tmp/x');
      await computer.puts({ '/tmp/x/probe.sh*': 'probe', '/tmp/x/beside': 'b' });
    }
    assert.equal((await pictures(typed, computer, ['sh', script])).picture.stays, null);
    assert.deepEqual(await staysHome(typed, computer, ['sh', script, '--for=osprey']), { why: 'taken-along-stays', path: folder });
    await computer.puts({ '/tmp/osprey/probe.sh*': 'probe' });
    assert.deepEqual(await staysHome(typed, computer, ['sh', computer.path('/tmp/osprey/probe.sh')]), { why: 'taken-along-stays', path: computer.path('/tmp/osprey') });
    await lays(computer, { client: { ...TWO.client, stays: 'letters' } });
    assert.deepEqual(await staysHome(typed, computer, ['sh', script]), { why: 'not-compared', repositories: [], path: folder }, 'nobody can read what that card keeps');
    await lays(computer, { client: CLIENT });
    assert.deepEqual(await staysHome(typed, computer, ['sh', script]), { why: 'taken-along-stays', path: folder }, 'a card without words: nobody can look for them');
    assert.equal((await pictures(typed, computer)).picture.stays, null, 'and without the script it goes');
  });
  about('a copy of what a card keeps is known by its files, whatever it is called', async (computer) => {
    const long = (text: string) => `${text}\n`.repeat(60);
    const stays = { own: { ...OWN, stays: ['example.com/brook/letters'] } };
    await tidebook(computer, {}, stays);
    await computer.puts({ '/tmp/x/probe.sh*': 'probe', 'loose/b.ts': 'b' });
    const typed = typing(computer);
    const script = ['sh', computer.path('/tmp/x/probe.sh')];
    assert.equal((await pictures(typed, computer)).picture.stays, null, 'a repository goes, although the kept one does not lie here');
    assert.deepEqual(await staysHome(typed, computer, script), { why: 'not-compared', repositories: ['example.com/brook/letters'], path: computer.path('/tmp/x') });
    await computer.repository('post', { origin: 'git@example.com:brook/letters.git' });
    await computer.puts({ 'post/a.ts': long('a letter'), 'post/LICENSE': long('for all') });
    await computer.commits('post');
    assert.equal((await pictures(typed, computer, script)).picture.stays, null);
    await computer.puts({ '/tmp/x/other.ts': long('a letter') });
    assert.deepEqual(await staysHome(typed, computer, script), { why: 'taken-along-stays', path: computer.path('/tmp/x') });
    await computer.puts({ 'loose/other.ts': long('a letter') });
    assert.deepEqual(await staysHome(typed, computer, ['make'], 'loose'), { why: 'stays', file: 'other.ts' });
  });
  about('a repository is a copy of a kept one by a quarter of its files or by one commit, and one page in it keeps nothing', async (computer) => {
    const long = (text: string) => `${text}\n`.repeat(60);
    const goes = async (why: string) => assert.equal((await pictures(typed, computer)).picture.stays, null, why);
    const own = (count: number) => Object.fromEntries(Array.from({ length: count }, (_, at) => [`tidebook/own/${at}.ts`, long(`own ${at}`)]));
    await tidebook(computer, {}, { own: { ...OWN, stays: ['example.com/brook/letters'] } });
    await computer.repository('post', { origin: 'git@example.com:brook/letters.git' });
    await computer.puts({ 'post/a.ts': long('a letter'), 'post/b.ts': long('another'), 'post/LICENSE': long('for all') });
    await computer.commits('post');
    const typed = typing(computer);
    await computer.puts({ 'tidebook/LICENSE': long('for all') });
    await goes('a licence lies everywhere');
    await computer.puts({ ...own(3), 'tidebook/src/other.ts': long('a letter') });
    assert.deepEqual(await staysHome(typed, computer), { why: 'files-of-kept', shared: 1, of: 4, files: ['src/other.ts'] }, 'a quarter, in no commit yet');
    await computer.puts(own(4));
    await goes('one of five, in no commit yet');
    await computer.commits('tidebook');
    await goes('and in a commit');
    await computer.puts({ 'tidebook/src/third.ts': long('another') });
    assert.deepEqual(await staysHome(typed, computer), { why: 'files-of-kept', shared: 2, of: 6, files: ['src/other.ts', 'src/third.ts'] });
    await computer.commits('tidebook');
    await computer.deletes('tidebook/src');
    await goes('what only the history has does not count');

    await computer.grows('logs', 'post', { origin: 'git@example.com:brook/logs.git' });
    await computer.puts({ 'logs/own.ts': long('own') });
    const part = typing(computer, {}, { folder: { ...computer.folder, held: async (...of) => { const got = await computer.folder.held(...of); return got === 'could not ask' ? got : { ...got, commits: [] }; } } });
    assert.deepEqual(await staysHome(part, computer, ['make'], 'logs'), { why: 'history-of-kept' }, 'the last commit, where the clone has no history to give');
    await computer.commits('logs');
    assert.deepEqual(await staysHome(typed, computer, ['make'], 'logs'), { why: 'history-of-kept' });
  });
  about('without settings the packages of the folder go along, or are made new when they fit one system', async (computer) => {
    await tidebook(computer, { '.gitignore': 'node_modules\n', 'package-lock.json': '{}', 'node_modules/x.js': 'x' });
    await computer.deletes('tidebook/lease.json');
    const typed = typing(computer);
    const one = await pictures(typed, computer);
    assert.deepEqual([one.found.job.prepare, one.found.settings, one.picture.stays], [null, null, null]);
    const { packages } = one.picture;
    assert.ok(packages);
    const made = await typed.code.packages({ ...one.picture, packages }, 'away');
    assert.ok(!('refused' in made) && made.bytes > 0);
    assert.deepEqual(await typed.code.packages({ ...one.picture, packages, may_go: 'home' }, 'away'), { refused: 'stays' });
    await computer.puts({ 'tidebook/node_modules/x.js': 'y' });
    const two = await pictures(typed, computer);
    assert.equal(two.picture.tree, one.picture.tree);
    assert.notEqual(two.picture.exactly, one.picture.exactly, 'other packages can give another result');
    await computer.puts({ 'config/secrets.env': 'B=ferry-harbour-19\n', 'tidebook/node_modules/.npmrc': 'ferry-harbour-19' });
    assert.deepEqual(await staysHome(typed, computer), { why: 'looks-like-password', file: 'node_modules/.npmrc', kind: 'value-of-this-computer' });
    await computer.puts({ 'tidebook/node_modules/x.node': 'x' });
    const three = await pictures(typed, computer);
    assert.deepEqual([three.picture.packages, three.found.job.prepare, three.found.job.keep], [null, { text: 'npm ci', again_for: ['package-lock.json'] }, ['node_modules']]);
  });
  about('settings that changed after they were read are read again', async (computer) => {
    await tidebook(computer);
    const typed = typing(computer);
    const found = await finds(typed, computer);
    await computer.puts({ 'tidebook/lease.json': JSON.stringify({ form: 1 }) });
    assert.deepEqual(await typed.code.picture(found), { refused: 'still-changes', names: ['lease.json'] });
  });
  about('a folder has the same stamp while its files are the same, and nothing in it is touched', async (computer) => {
    await tidebook(computer, { '.gitignore': 'out\n' });
    const { code } = typing(computer);
    const stamp = (name = 'tidebook') => code.stamp(computer.path(name));
    const before = await computer.untouched('tidebook');
    const one = await stamp();
    assert.deepEqual([one === 'could not ask', await stamp(), await computer.untouched('tidebook')], [false, one, before]);
    await computer.puts({ 'tidebook/out/x': 'made', 'tidebook/a.ts': 'a' });
    assert.equal(await stamp(), one, 'ignored files, and one that was written again as it was');
    await computer.puts({ 'tidebook/new.ts': 'new' });
    const two = await stamp();
    await computer.puts({ 'tidebook/a.ts': 'b' });
    assert.equal(new Set([one, two, await stamp()]).size, 3);
    await computer.commits('tidebook');
    await computer.deletes('tidebook/new.ts');
    await computer.puts({ 'tidebook/a.ts': 'a', 'loose/a.ts': 'a' });
    assert.equal(await stamp(), one, 'commits do not count, only the files');
    assert.deepEqual([await stamp('loose'), await stamp('nowhere')], ['could not ask', 'could not ask']);
  });
  about('the same code has the same number, and one more letter another', async (computer) => {
    await tidebook(computer);
    const typed = typing(computer);
    const { picture: one } = await pictures(typed, computer);
    typed.at.now += 60_000;
    const { picture: two } = await pictures(typed, computer);
    assert.deepEqual([two.exactly, two.tree, two.work === one.work], [one.exactly, one.tree, false]);
    const { picture: other } = await pictures(typed, computer, ['npm', 'test', 'a']);
    await computer.puts({ 'tidebook/a.ts': 'a ' });
    const { picture: three } = await pictures(typed, computer);
    assert.equal(new Set([one, other, three].map(({ exactly }) => exactly)).size, 3);
  });
}
suite('simulated', async () => invented(folderOn, cardsIn), false);
suite('real', async (t) => onDisk(t, foldersOf, cardsOn), NOT_REAL);

test('real code: when the program that looks is ended in the middle, nothing leaves', { skip: NOT_REAL, timeout: 20_000 }, async (t) => {
  const computer = await onDisk(t, foldersOf, cardsOn);
  await tidebook(computer);
  const large = `blob\nmark :1\ndata 9000000\n${'words '.repeat(1_500_000)}\ncommit refs/x\nmark :2\noriginal-oid ${'a1'.repeat(20)}\ndata 0\nM 100644 :1 b.ts\n\nblob\n`;
  const folder: Folder = {
    ...computer.folder,
    // The rest never comes, and whoever looks must not wait for it.
    async *leaving() { yield new TextEncoder().encode(large); await new Promise(() => {}); },
    async passed() {
      const lines = execFileSync('ps', ['-A', '-o', 'pid=,ppid=,args=']).toString().split('\n').map((line) => line.trim().split(/\s+/));
      const mine = lines.filter(([, parent, ...words]) => parent === `${process.pid}` && words.join(' ').includes('apart.ts'));
      assert.equal(mine.length, 1);
      process.kill(Number(mine[0]?.[0]), 'SIGKILL');
    },
  };
  assert.deepEqual(await staysHome(typing(computer, {}, { folder }), computer), { why: 'could-not-look' });
});
