import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import { chmod, cp, mkdir, readdir, readFile, rename, rm, utimes, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import test, { type TestContext } from 'node:test';
import { pathToFileURL } from 'node:url';
import { cardsIn } from '../../../sim/ports/code/cards.ts';
import { folderOn } from '../../../sim/ports/code/folder.ts';
import { given } from '../../../sim/worlds/one-job.ts';
import { cardsOn } from '../../../src/code/adapters/cards/disk.ts';
import { foldersOf } from '../../../src/code/adapters/folder/git.ts';
import { leavingIn, type Printed } from '../../../src/code/domain/exported.ts';
import type { Forbidden } from '../../../src/code/domain/looked.ts';
import type { Folder, Taken, ToTake, Where } from '../../../src/code/ports/folder.ts';
import { isCommitNumber, isFileName, isFolderName, isMark, isSum, isWholePath, type CommitNumber } from '../../../src/shared/domain/texts.ts';
import { inTime } from '../../driver/in-time.ts';
import { invented, onDisk, type Computer, type RealComputer } from '../../driver/people.ts';
import { NOT_REAL } from '../../driver/real.ts';

const [STORE, ONE, TWO, RULES] = ['51be09aa', 'm4k2x8s1', 'w7d3n5q2', 'c07be1d4'].map((text) => given(isMark, text)) as [ToTake['store'], ToTake['mark'], ToTake['mark'], ToTake['mark']];
const file = (name: string) => given(isFileName, name);
const SIDE = 'Worktrees/tidebook/side';
/** After a second it says no, whatever is true. */
const STAYS_WITHIN = 1_000;
const AT = 1_792_000_000_000;
const URL = 'git@example.com:brook/tidebook.git';

async function from(folder: Folder, computer: Computer, name: string): Promise<Exclude<Where, { kind: 'no-files' }>> {
  const where = await folder.where(computer.path(name));
  assert.ok(typeof where !== 'string' && where.kind !== 'no-files', JSON.stringify(where));
  return where;
}
const takes = async (computer: Computer, name: string, more: Partial<ToTake> = {}) => computer.folder.take({ mark: ONE, store: STORE, from: await from(computer.folder, computer, name), ignored: [], along: [], history: [], at: AT, ...more });
async function taken(computer: Computer, name: string, more: Partial<ToTake> = {}): Promise<Taken> {
  const got = await takes(computer, name, more);
  assert.ok(typeof got !== 'string' && !('not' in got), JSON.stringify(got));
  return got;
}
async function laid(computer: Computer, mark = ONE, of?: Taken) {
  const bundle = await computer.folder.bundle(STORE, mark, []);
  assert.ok(typeof bundle !== 'string' && of, JSON.stringify(bundle));
  return computer.unpacks([bundle.file], of.work);
}
const leaves = async (computer: Computer, mark = ONE) => {
  const [out, texts] = [new Map<string, string[]>(), new Map<number, string>()];
  for await (const one of leavingIn(computer.folder.leaving(STORE, mark, RULES))) {
    assert.ok(typeof one !== 'string');
    if ('through' in one) continue;
    if ('piece' in one) texts.set(one.file, (texts.get(one.file) ?? '') + Buffer.from(one.piece).toString('latin1'));
    else if (one.lies !== '') out.set(one.lies, [...out.get(one.lies) ?? [], texts.get(one.file) ?? '']);
  }
  return Object.fromEntries([...out].toSorted(([a], [b]) => a < b ? -1 : 1).map(([name, all]) => [name, all.toSorted()]));
};

function contract(side: string, open: (t: TestContext) => Promise<Computer>, skip: string | false) {
  const about = (what: string, does: (computer: Computer) => Promise<void>) => test(`${side} code/folder: ${what}`, { skip }, async (t) => does(await open(t)));

  about('a clone of a folder names that folder first, and then the address of its other remote', async (computer) => {
    await computer.repository('tidebook', { hub: URL, origin: '/srv/git/tidebook' });
    const at = await computer.folder.where(computer.path('tidebook'));
    assert.deepEqual(typeof at === 'object' && 'remotes' in at && at.remotes, ['/srv/git/tidebook', URL]);
  });
  about('says which repository a folder belongs to', async (computer) => {
    const { folder, path } = computer;
    await computer.repository('tidebook', { upstream: 'https://example.com/other/tidebook.git', origin: URL });
    await computer.puts({ 'tidebook/src/a.ts': 'a', 'loose/a.ts': 'a' });
    await computer.links('short', path('tidebook/src'));
    const root = { kind: 'repository', top: path('tidebook'), main: path('tidebook'), inside: '', remotes: [URL, 'https://example.com/other/tidebook.git'], around: [], outside: [] };
    assert.deepEqual(await folder.where(path('tidebook')), root);
    assert.deepEqual(await folder.where(path('short')), { ...root, inside: 'src' }, 'through a link');
    assert.deepEqual(await folder.where(path('loose')), { kind: 'folder', top: path('loose') });
    assert.equal(await folder.where(path('nowhere')), 'not there');
    assert.deepEqual(await folder.where(path('tidebook/.git')), { kind: 'no-files' });
  });
  about('names no first address when nobody knows which counts', async (computer) => {
    await computer.repository('none');
    await computer.repository('one', { upstream: URL });
    await computer.repository('two', { mine: URL, theirs: 'https://example.com/osprey/booking' });
    const remotes = async (name: string) => { const where = await from(computer.folder, computer, name); return where.kind === 'repository' ? where.remotes : null; };
    assert.deepEqual([await remotes('none'), await remotes('one')], [[], [URL]]);
    assert.deepEqual(await remotes('two'), ['', URL, 'https://example.com/osprey/booking']);
  });
  about('asks SSH what a host is really called', async (computer) => {
    await computer.hosts('work', 'example.com');
    await computer.repository('tidebook', { origin: 'work@work:brook/tidebook.git' });
    const where = await from(computer.folder, computer, 'tidebook');
    assert.deepEqual(where.kind === 'repository' && where.remotes, ['work@example.com:brook/tidebook.git']);
  });
  about('sees a repository inside another one', async (computer) => {
    await computer.repository('booking', { origin: 'git@example.com:osprey/booking.git' });
    await computer.repository('booking/lib/tides', { origin: URL });
    await computer.puts({ 'booking/a.ts': 'a', 'booking/lib/tides/b.ts': 'b' });
    await computer.commits('booking/lib/tides');
    const where = await from(computer.folder, computer, 'booking/lib/tides');
    assert.deepEqual(where.kind === 'repository' && [where.top, where.remotes, where.around], [computer.path('booking/lib/tides'), [URL], ['git@example.com:osprey/booking.git']]);
    const { notes } = await taken(computer, 'booking');
    assert.deepEqual(notes, [{ what: 'repository-inside', names: ['lib/tides'] }]);
  });

  about('takes all that lies there, and gives the number that a commit of it gets', async (computer) => {
    await computer.repository('tidebook', { origin: URL });
    await computer.puts({ 'tidebook/.gitignore': 'dist\n', 'tidebook/a.ts': 'a', 'tidebook/old.ts': 'old', 'tidebook/run.sh*': 'run' });
    const first = await computer.commits('tidebook');
    await computer.puts({ 'tidebook/a.ts': 'another a', 'tidebook/src/new.ts': 'new', 'tidebook/dist/out.js': 'made', 'tidebook/Übung/Zażółć': 'x' });
    await computer.deletes('tidebook/old.ts');
    const before = await computer.untouched('tidebook');
    const got = await taken(computer, 'tidebook');
    assert.equal(await computer.untouched('tidebook'), before, 'nothing in the folder has changed, its index included');
    assert.deepEqual([got.commit, got.head, got.branch, got.changed, got.brought, got.notes], [first.commit, first.commit, 'main', 4, null, []]);
    assert.deepEqual(await laid(computer, ONE, got), { '.gitignore': 'dist\n', 'a.ts': 'another a', 'run.sh*': 'run', 'src/new.ts': 'new', 'Übung/Zażółć': 'x' });
    assert.equal((await computer.commits('tidebook')).tree, got.tree);
  });
  about('takes a repository that has no commit yet', async (computer) => {
    await computer.repository('new');
    await computer.puts({ 'new/a.ts': 'a' });
    const got = await taken(computer, 'new');
    assert.deepEqual([got.commit, got.head === got.work, got.changed], [null, true, 1]);
    assert.deepEqual(await laid(computer, ONE, got), { 'a.ts': 'a' });
    assert.equal((await computer.commits('new')).tree, got.tree);
  });
  about('takes a folder that lies in no repository, with all in it', async (computer) => {
    await computer.puts({ 'loose/.gitignore': 'b.ts\n', 'loose/a.ts': 'a', 'loose/b.ts': 'b' });
    const got = await taken(computer, 'loose');
    assert.deepEqual([got.commit, got.branch, got.changed], [null, null, 0]);
    assert.deepEqual(await laid(computer, ONE, got), { '.gitignore': 'b.ts\n', 'a.ts': 'a', 'b.ts': 'b' });
  });
  about('takes what Git ignores only when it is named, and a file that was added in spite of that', async (computer) => {
    await computer.repository('tidebook');
    await computer.puts({ 'tidebook/.gitignore': 'out\n.env\n', 'tidebook/a.ts': 'a', 'tidebook/out/probe.js': 'probe', 'tidebook/out/other.js': 'other', 'tidebook/.env': 'KEY=1' });
    await computer.commits('tidebook');
    const where = await from(computer.folder, computer, 'tidebook');
    assert.ok(where.kind === 'repository');
    assert.deepEqual(await computer.folder.ignored(where, [file('a.ts'), file('out/probe.js'), file('nothing.js')]), ['out/probe.js']);
    const plain = await taken(computer, 'tidebook', { mark: TWO });
    const got = await taken(computer, 'tidebook', { ignored: [file('out/probe.js')] });
    assert.equal(got.tree, plain.tree, 'the number is still that of the project');
    assert.deepEqual(got.numbers.map(({ name }) => name), ['out/probe.js']);
    assert.deepEqual(await laid(computer, ONE, got), { '.gitignore': 'out\n.env\n', 'a.ts': 'a', 'out/probe.js': 'probe' });
    await computer.stages('tidebook', 'out/other.js');
    assert.deepEqual(await laid(computer, ONE, await taken(computer, 'tidebook')), { '.gitignore': 'out\n.env\n', 'a.ts': 'a', 'out/other.js': 'other' });
  });
  about('counts what is not committed beside an ignored file, also where nothing was asked before', async (computer) => {
    await computer.repository('tidebook');
    const files = { '.gitignore': 'out\ndist\n', 'a.ts': 'a', 'b.ts': 'b' };
    await computer.puts({ 'tidebook/.gitignore': files['.gitignore'], 'tidebook/a.ts': 'a', 'tidebook/out/probe.js': 'probe', 'tidebook/dist/old.js': 'old' });
    const first = await taken(computer, 'tidebook', { mark: TWO, ignored: [file('out/probe.js')] });
    assert.deepEqual([first.commit, first.changed], [null, 2], 'before the first commit');
    await computer.commits('tidebook');
    await computer.puts({ 'tidebook/a.ts': 'changed', 'tidebook/b.ts': 'b' });
    await computer.deletes('tidebook/dist/old.js');
    const got = await taken(computer, 'tidebook', { ignored: [file('out/probe.js'), file('dist')] });
    assert.equal(got.changed, 2);
    assert.deepEqual(got.numbers.map(({ name }) => name), ['out/probe.js'], 'Git keeps no empty folder');
    assert.deepEqual(await laid(computer, ONE, got), { ...files, 'a.ts': 'changed', 'out/probe.js': 'probe' });
  });
  about('takes along a file and a folder from elsewhere', async (computer) => {
    await computer.repository('tidebook');
    await computer.puts({ 'tidebook/a.ts': 'a', 'x/probe.sh*': 'probe', 'x/beside.txt': 'beside', 'y/one.json': '1' });
    await computer.commits('tidebook');
    const got = await taken(computer, 'tidebook', { along: [{ path: computer.path('x'), kind: 'folder' }, { path: computer.path('y/one.json'), kind: 'file' }] });
    assert.deepEqual(got.numbers.map(({ name }) => name), ['x', 'one.json']);
    const bundle = await computer.folder.bundle(STORE, ONE, []);
    assert.ok(typeof bundle !== 'string' && got.brought);
    assert.deepEqual(await computer.unpacks([bundle.file], got.brought), { '0/beside.txt': 'beside', '0/probe.sh*': 'probe', '1/one.json': '1' });
  });

  about('takes the files of one moment', async (computer) => {
    await computer.repository('tidebook');
    await computer.puts({ 'tidebook/a.ts': 'a', 'tidebook/b.ts': 'b' });
    await computer.commits('tidebook');
    await computer.changes('tidebook/a.ts', 2);
    const got = await taken(computer, 'tidebook');
    assert.equal((await computer.commits('tidebook')).tree, got.tree, 'what lies there when it came to rest');
    await computer.changes('tidebook/a.ts', 99);
    assert.deepEqual(await takes(computer, 'tidebook'), { not: 'still-changes', names: ['a.ts'] });
    assert.equal(await computer.folder.bundle(STORE, TWO, []), 'gone');
  });
  about('leaves out a new link that leads out of its folder, and keeps one that stays inside or that Git tracks', async (computer) => {
    const { path, folder } = computer;
    await computer.repository('tidebook');
    await computer.puts({ 'tidebook/.gitignore': 'out\n', 'tidebook/lib/a.ts': 'a', 'other/keep/b.ts': 'b', 'x/one.ts': '1' });
    await computer.links('tidebook/tracked', path('other/keep'));
    await computer.commits('tidebook');
    await computer.links('tidebook/node_modules', path('other/keep'));
    await computer.links('tidebook/lib/deep/far', path('other/keep'));
    await computer.links('tidebook/file.ts', path('other/keep/b.ts'));
    await computer.links('tidebook/up', '../other/keep');
    await computer.links('tidebook/lib/round', 'deep/../../../other');
    await computer.links('tidebook/whole', path('tidebook/lib'));
    await computer.links('tidebook/lib/near', '../lib/a.ts');
    await computer.links('tidebook/out/far', path('other/keep'));
    await computer.puts({ 'tidebook/out/c.ts': 'c' });
    await computer.links('x/far', path('other/keep'));
    await computer.links('x/near', 'one.ts');
    const before = await computer.untouched('tidebook');
    const got = await taken(computer, 'tidebook', { ignored: [file('out')], along: [{ path: path('x'), kind: 'folder' }] });
    assert.deepEqual(got.notes.map((one) => one.what === 'link-out' ? [...one.names].toSorted() : one), [['file.ts', 'lib/deep/far', 'lib/round', 'node_modules', 'out/far', 'up', 'whole', 'x/far']]);
    const lies = { '.gitignore': 'out\n', 'lib/a.ts': 'a', 'lib/near': '-> ../lib/a.ts', 'out/c.ts': 'c', tracked: `-> ${path('other/keep')}` };
    assert.deepEqual(await laid(computer, ONE, got), lies);
    const bundle = await folder.bundle(STORE, ONE, []);
    assert.ok(typeof bundle !== 'string' && got.brought);
    assert.deepEqual(await computer.unpacks([bundle.file], got.brought), { '0/near': '-> one.ts', '0/one.ts': '1' });
    assert.equal(await folder.stamp({ mark: TWO, store: STORE, from: await from(folder, computer, 'tidebook') }), got.tree);
    assert.equal(await computer.untouched('tidebook'), before);
  });
  about('takes linked packages of the same repository as files, and packs no link that leads out', async (computer) => {
    const { path, folder } = computer;
    for (const name of ['tidebook', 'stranger']) { await computer.repository(name); await computer.puts({ [`${name}/a.ts`]: 'a' }); await computer.commits(name); }
    await computer.copies('side', 'tidebook');
    await computer.puts({ 'side/node_modules/x/x.js': 'x', 'stranger/node_modules/y/y.js': 'y' });
    await computer.links('side/node_modules/.bin/x', '../x/x.js');
    await computer.links('tidebook/node_modules', path('side/node_modules'));
    await computer.links('tidebook/web/node_modules', path('stranger/node_modules'));
    const packages = async () => { const where = await from(folder, computer, 'tidebook'); assert.ok(where.kind === 'repository'); const got = await folder.packages(where); assert.ok(typeof got !== 'string'); return { where, got }; };
    const { where, got } = await packages();
    assert.deepEqual(got, { folders: ['node_modules'], moves: true, out: [] }, 'whose the others are nobody knows');
    const packs = async () => { const made = await folder.pack(STORE, where, got.folders, RULES, [], AT); assert.ok(typeof made === 'object' && 'sum' in made); return made.sum; };
    const sum = await packs();
    await computer.links('side/node_modules/lib', path('stranger'));
    assert.deepEqual((await packages()).got, { folders: ['node_modules'], moves: false, out: ['node_modules/lib'] });
    assert.equal(await packs(), sum);
  });
  about('takes a link to packages of the same working copy as a link or not at all, never as files', async (computer) => {
    const { path, folder } = computer;
    await computer.repository('tidebook');
    await computer.puts({ 'tidebook/.gitignore': 'node_modules\n', 'tidebook/a.ts': 'a', 'tidebook/node_modules/x/x.js': 'x' });
    await computer.commits('tidebook');
    await computer.links('tidebook/apps/one/node_modules', '../../node_modules');
    const where = await from(folder, computer, 'tidebook');
    assert.ok(where.kind === 'repository');
    const packages = async () => { const got = await folder.packages(where); assert.ok(typeof got !== 'string'); return { ...got, folders: got.folders.toSorted() }; };
    const got = await packages();
    assert.deepEqual(got, { folders: ['apps/one/node_modules', 'node_modules'], moves: true, out: [] });
    const packs = async (folders: typeof got.folders) => { const made = await folder.pack(STORE, where, folders, RULES, [], AT); assert.ok(typeof made === 'object' && 'sum' in made); return made.sum; };
    const link = [file('apps/one/node_modules')];
    const [all, alone] = [await packs(got.folders), await packs(link)];
    await computer.puts({ 'tidebook/node_modules/x/x.js': 'another x' });
    assert.notEqual(await packs(got.folders), all);
    assert.equal(await packs(link), alone, 'no file behind it is packed in its place');
    await computer.links('tidebook/apps/two/node_modules', path('tidebook/node_modules'));
    assert.deepEqual(await packages(), { folders: ['apps/one/node_modules', 'node_modules'], moves: false, out: ['apps/two/node_modules'] });
    // Git takes them by itself when no line means them.
    await computer.puts({ 'tidebook/.gitignore': 'node_modules/\n' });
    await computer.deletes('tidebook/apps/two/node_modules');
    if (side === 'real') assert.deepEqual(await packages(), { folders: ['node_modules'], moves: true, out: [] });
  });
  about('refuses a file that it cannot read', async (computer) => {
    await computer.repository('tidebook');
    await computer.puts({ 'tidebook/a.ts': 'a' });
    await computer.shuts('tidebook/shut.ts');
    assert.deepEqual(await takes(computer, 'tidebook'), { not: 'cannot-read', path: computer.path('tidebook/shut.ts') });
  });

  about('sends only what the other side lacks', async (computer) => {
    await computer.repository('tidebook');
    await computer.puts({ 'tidebook/a.ts': 'a' });
    const { commit: first } = await computer.commits('tidebook');
    await computer.branches('tidebook', 'old');
    await computer.puts({ 'tidebook/a.ts': 'two' });
    await computer.commits('tidebook');
    const got = await taken(computer, 'tidebook', { history: [given(isFolderName, 'old'), given(isFolderName, 'gone')] });
    assert.deepEqual([got.branches, got.notes], [[{ name: 'old', commit: first }], [{ what: 'no-such-branch', names: ['gone'] }]]);
    const whole = await computer.folder.bundle(STORE, ONE, []);
    assert.ok(typeof whole !== 'string' && whole.bytes > 0);
    await computer.unpacks([whole.file], got.work);
    await computer.puts({ 'tidebook/b.ts': 'b' });
    const next = await taken(computer, 'tidebook', { mark: TWO, at: AT + 1000 });
    const unknown = given(isCommitNumber, 'ab'.repeat(20));
    const rest = await computer.folder.bundle(STORE, TWO, [unknown, got.work, got.head]);
    assert.ok(typeof rest !== 'string' && rest.bytes > 0);
    await assert.rejects(computer.unpacks([rest.file], next.work), 'it stands on the first one');
    assert.deepEqual(await computer.unpacks([whole.file, rest.file], next.work), { 'a.ts': 'two', 'b.ts': 'b' });
    const none = await computer.folder.bundle(STORE, TWO, [next.work]);
    assert.ok(typeof none !== 'string' && none.bytes === 0, 'nothing is missing');
  });
  about('shows each file that would leave, those of the history too, and those that were clean only once', async (computer) => {
    await computer.repository('tidebook');
    await computer.puts({ 'tidebook/a.ts': 'one', 'tidebook/key.txt': 'was here' });
    await computer.commits('tidebook');
    await computer.deletes('tidebook/key.txt');
    await computer.puts({ 'tidebook/a.ts': 'two' });
    await computer.commits('tidebook');
    await computer.puts({ 'tidebook/odd "name".ts': 'three', 'x/probe.sh': 'four' });
    const along = [{ path: computer.path('x/probe.sh'), kind: 'file' as const }];
    await taken(computer, 'tidebook', { along });
    const all = { '0/probe.sh': ['four'], 'a.ts': ['one', 'two'], 'key.txt': ['was here'], 'odd "name".ts': ['three'] };
    assert.deepEqual(await leaves(computer), all);
    assert.deepEqual(await leaves(computer), all, 'nobody has said yet that it is clean');
    await computer.folder.clean(STORE, ONE, RULES);
    await taken(computer, 'tidebook', { mark: TWO });
    assert.deepEqual(await leaves(computer, TWO), { 'odd "name".ts': ['three'] });
    const others: unknown[] = [];
    for await (const one of leavingIn(computer.folder.leaving(STORE, TWO, given(isMark, 'other')))) others.push(one);
    assert.ok(others.length > 2, 'under other rules all of it is looked at again');
  });
  about('goes on from the commits up to which all was looked through', async (computer) => {
    await computer.repository('tidebook');
    const commits = [];
    for (const text of ['one', 'two', 'three']) { await computer.puts({ 'tidebook/a.ts': text }); commits.push((await computer.commits('tidebook')).commit); }
    await taken(computer, 'tidebook');
    await computer.folder.passed(STORE, RULES, commits.slice(1, 2));
    assert.deepEqual(await leaves(computer), { 'a.ts': ['three'] });
    const through = [];
    for await (const one of leavingIn(computer.folder.leaving(STORE, ONE, given(isMark, 'other')))) if (typeof one !== 'string' && 'through' in one) through.push(one.through);
    assert.deepEqual(through, commits.slice(0, through.length).map((one) => [one]), 'Git says them the oldest first');
    assert.ok(through.length >= 2);
  });
  about('looks through what Git prints, and says how far it is only of what has come whole', async ({ folder }) => {
    const [first, second] = [given(isCommitNumber, 'a1'.repeat(20)), given(isCommitNumber, 'b2'.repeat(20))];
    const large = 'plain words\n'.repeat(700_000);
    const blob = (mark: number, text: string) => `blob\nmark :${mark}\ndata ${text.length}\n${text}\n`;
    const commit = (mark: number, number: string, more: string) => `commit refs/x\nmark :${mark}\noriginal-oid ${number}\ndata 0\n${more}\n`;
    const [one, two] = [`${blob(1, large)}${commit(2, first, 'M 100644 :1 a.ts\n')}`, `${blob(3, `${large}harbour-`)}${commit(4, second, 'from :2\nM 100644 :3 b.ts\n')}`];
    const looks = async (texts: readonly string[], forbidden: Forbidden, breaks = false) => {
      const passed: (readonly string[])[] = [];
      async function* printed(): Printed & AsyncGenerator<Uint8Array | 'could not ask'> { for (const text of texts) yield new TextEncoder().encode(text); if (breaks) yield 'could not ask'; }
      return [await folder.look(printed(), forbidden, async (through) => { passed.push(through); }), passed];
    };
    const nothing = { secrets: { values: [], not_secret: [] } };
    assert.deepEqual(await looks([one, two], nothing), [null, [[first]]]);
    assert.deepEqual(await looks([one, two], nothing, true), [{ what: 'could-not-look' }, [[first]]], 'the second may lack something');
    const third = `${blob(5, large)}${commit(6, 'c3'.repeat(20), 'M 100644 :5 c.ts\n')}`;
    assert.deepEqual(await looks([one, third, two], nothing), [null, [[first], ['c3'.repeat(20)]]], 'each only once, though nothing stands on the first one yet');
    assert.deepEqual(await looks([one, two.slice(0, -40)], nothing), [{ what: 'could-not-look' }, [[first]]]);
    assert.deepEqual(await looks([one, two], { secrets: { values: ['harbour-'], not_secret: [file('a.ts')] } }), [{ what: 'looks-like-password', lies: 'b.ts', kind: 'value-of-this-computer' }, [[first]]]);
    assert.deepEqual(await looks([one, two], { words: { all: ['harbour'], packed: false } }), [{ what: 'of-others', lies: 'b.ts' }, [[first]]]);
  });
  about('gives the turn for heavy work to one at a time', async ({ folder }) => {
    const turn = await folder.turn();
    assert.ok(turn !== 'held');
    assert.deepEqual([await folder.turn(), await folder.turn()], ['held', 'held']);
    turn.free();
    const next = await folder.turn();
    assert.ok(next !== 'held');
    next.free();
  });
  about('packs the packages once, and gives the same sum for the same files', async (computer) => {
    for (const name of ['tidebook', 'beside']) {
      await computer.repository(name);
      await computer.puts({ [`${name}/.gitignore`]: 'node_modules\nout\n', [`${name}/a.ts`]: 'a', [`${name}/node_modules/x/run.js*`]: '#!/usr/bin/env node', [`${name}/web/node_modules/y/y.js`]: 'y', [`${name}/hidden/node_modules/.cache/made.json`]: '{}', [`${name}/out/node_modules-old/z.js`]: 'z' });
      await computer.links(`${name}/node_modules/.bin/x`, '../x/run.js');
    }
    const of = async (name: string) => { const where = await from(computer.folder, computer, name); assert.ok(where.kind === 'repository'); return where; };
    const [one, beside] = [await of('tidebook'), await of('beside')];
    const got = await computer.folder.packages(one);
    assert.ok(typeof got !== 'string');
    assert.deepEqual([got.folders.toSorted(), got.moves], [['node_modules', 'web/node_modules'], true]);
    const packs = (where = one, rules = RULES, value = 'nowhere to be seen') => computer.folder.pack(STORE, where, got.folders, rules, [value], AT);
    const known = (rules = RULES) => computer.folder.known(STORE, one, got.folders, rules, AT);
    assert.equal(await known(), null);
    const first = await packs();
    assert.ok(typeof first === 'object' && 'sum' in first);
    assert.deepEqual([await known(), await known(given(isMark, 'other'))], [first, null], 'under other rules nobody has looked');
    assert.deepEqual([await packs(), await packs(beside)], [first, first]);
    const file = await computer.folder.packed(STORE, first.sum);
    assert.ok(typeof file !== 'string' && file.bytes > 0);
    assert.equal(await computer.folder.packed(STORE, given(isSum, 'ab'.repeat(32))), 'gone');
    assert.deepEqual(await packs(one, given(isMark, 'other'), 'env node'), { found: 'node_modules/x/run.js' });
    await computer.puts({ 'tidebook/web/node_modules/y/y.js': 'Y' });
    assert.equal(await known(), null);
    const changed = await packs();
    assert.ok(typeof changed === 'object' && 'sum' in changed && changed.sum !== first.sum);
    await computer.puts({ 'tidebook/node_modules/x/x.node': '' });
    const built = await computer.folder.packages(one);
    assert.equal(typeof built !== 'string' && built.moves, false, 'it was built for one system');
  });
  about('a further working copy says whose repository it is, and so does whatever lies around either of the two', async (computer) => {
    const whose = async (name: string) => { const at = await from(computer.folder, computer, name); assert.ok(at.kind === 'repository'); return [at.top, at.main, at.remotes, at.around, [...at.outside].toSorted()]; };
    const { path } = computer;
    await computer.repository('ferries', { origin: 'https://example.com/osprey/ferries' });
    await computer.puts({ 'ferries/x.ts': 'x' });
    await computer.commits('ferries');
    await computer.repository('ferries/tidebook');
    await computer.puts({ 'ferries/tidebook/a.ts': 'a' });
    await computer.commits('ferries/tidebook');
    await computer.copies('films/side', 'ferries/tidebook');
    assert.deepEqual(await whose('ferries/tidebook'), [path('ferries/tidebook'), path('ferries/tidebook'), [], ['https://example.com/osprey/ferries'], [path('ferries')]]);
    assert.deepEqual(await whose('films/side'), [path('films/side'), path('ferries/tidebook'), [], ['https://example.com/osprey/ferries'], [path('ferries')]]);
    await computer.copies('films/port', 'ferries');
    await computer.repository('films/port/lib/tides');
    await computer.puts({ 'films/port/lib/tides/t.ts': 't' });
    assert.deepEqual(await whose('films/port/lib/tides'), [path('films/port/lib/tides'), path('films/port/lib/tides'), [], ['https://example.com/osprey/ferries'], [path('ferries'), path('films/port')]]);
    const { lying } = await computer.folder.repositories([path('')]);
    assert.deepEqual(lying.find(({ main }) => main === path('ferries'))?.folders.toSorted(), [path('ferries'), path('films/port')]);
  });
  about('finds the repositories that lie here, and knows a copy of a file of theirs', async (computer) => {
    const { folder, path } = computer;
    const long = (text: string) => `${text}\n`.repeat(60);
    await computer.repository('work/brook/letters', { origin: 'git@example.com:brook/letters.git' });
    await computer.repository('.hidden/tides', { origin: URL });
    await computer.repository('/srv/post');
    await computer.puts({ 'work/brook/letters/.gitignore': 'out\n', 'work/brook/letters/a.ts': long('first'), 'work/brook/letters/short.ts': 'short', '.hidden/tides/a.ts': 'a' });
    const letters = await computer.commits('work/brook/letters');
    await computer.puts({ 'work/brook/letters/a.ts': long('second'), 'work/brook/letters/new.ts': long('new'), 'work/brook/letters/out/made.js': long('made') });
    const { lying, missed } = await folder.repositories([path(''), path('/srv'), path('nowhere')]);
    assert.deepEqual(missed, []);
    assert.deepEqual(lying.map(({ main, folders, remotes }) => [main, folders, remotes]).toSorted(), [
      [path('/srv/post'), [path('/srv/post')], []], [path('work/brook/letters'), [path('work/brook/letters')], ['git@example.com:brook/letters.git']],
    ].toSorted());
    const numbers = await folder.numbers(lying);
    assert.ok(numbers !== 'could not ask');
    assert.deepEqual([numbers.files.size, numbers.commits], [3, new Set([letters.commit])], 'what it held once, what it holds, and what is in no commit yet');

    await computer.repository('tidebook');
    await computer.puts({ 'tidebook/a.ts': 'a', 'tidebook/b.ts': long('second'), 'x/one.ts*': long('first'), 'x/short.ts': 'short', 'x/made.js': long('made'), 'x/deep/two.ts': long('new') });
    const one = await computer.commits('tidebook');
    await computer.deletes('tidebook/b.ts');
    const two = await computer.commits('tidebook');
    await computer.puts({ 'tidebook/new.ts': long('second') });
    await taken(computer, 'tidebook', { along: [{ path: path('x'), kind: 'folder' }] });
    const held = async (part: 'work' | 'brought') => { const got = await folder.held(STORE, ONE, part); assert.ok(got !== 'could not ask'); return got; };
    const [work, brought] = [await held('work'), await held('brought')];
    assert.deepEqual([work, brought].map(({ files }) => files.map(({ name, bytes, number }) => [name, bytes, numbers.files.has(number)]).toSorted()), [
      [['a.ts', 1, false], ['new.ts', 420, true]], [['0/deep/two.ts', 240, true], ['0/made.js', 300, false], ['0/one.ts', 360, true], ['0/short.ts', 5, false]],
    ], 'only what lies there now, with its size');
    assert.deepEqual([work.commits.includes(one.commit), work.commits.includes(two.commit), brought.commits.length], [true, true, 1], 'and all commits behind it');
    assert.equal(await folder.held(STORE, TWO, 'work'), 'could not ask');
    const parts = async (part: 'work' | 'brought') => { const names = new Set<string>(); for await (const one of leavingIn(folder.leaving(STORE, ONE, RULES, part))) if (typeof one !== 'string' && 'lies' in one && one.lies !== '') names.add(one.lies); return [...names].toSorted(); };
    assert.deepEqual([await parts('work'), await parts('brought')], [['a.ts', 'b.ts', 'new.ts'], ['0/deep/two.ts', '0/made.js', '0/one.ts', '0/short.ts']]);
  });
  about('counts what lies in no repository, what a repository ever held at one place, and says what a file of a picture says', async (computer) => {
    const { folder, path } = computer;
    const long = (text: string) => `${text}\n`.repeat(60);
    await computer.repository('work');
    await computer.puts({ 'work/harbour/a.ts': long('first'), 'work/own.ts': long('own') });
    await computer.commits('work');
    await computer.puts({ 'work/harbour/a.ts': long('second') });
    const { lying } = await folder.repositories([path('')]);
    const only = await folder.numbers(lying.map((one) => ({ ...one, only: ['harb*'] })));
    await computer.puts({ 'notes/deep/b.ts': long('second'), 'notes/short.ts': 'short', 'notes/node_modules/x.js': long('x'), 'other/c.ts': long('own') });
    const loose = await folder.loose({ root: path(''), lies: (at) => at === path('notes') || at.startsWith(`${path('notes')}/`) ? 'in' : at === path('') ? 'above' : 'beside' }, [path('work')]);
    assert.ok(only !== 'could not ask' && loose !== 'could not ask' && !('missed' in loose));
    assert.deepEqual([loose.files.size, loose.commits.size, only.commits.size], [1, 0, 0]);

    await computer.repository('tidebook');
    await computer.puts({ 'tidebook/a/tsconfig.json': long('first'), 'tidebook/b.ts': long('second'), 'tidebook/c.ts': long('own') });
    await computer.commits('tidebook');
    await taken(computer, 'tidebook');
    const ever = async (but?: readonly string[]) => { const got = await folder.ever(STORE, ONE, 'work', but); assert.ok(got !== 'could not ask'); return got.files; };
    const all = await ever();
    const [first, second, own] = ['a/tsconfig.json', 'b.ts', 'c.ts'].map((name) => all.find((one) => one.name === name)?.number as string) as [string, string, string];
    assert.deepEqual([only.files.has(first), only.files.has(second), only.files.has(own), loose.files.has(second)], [true, false, false, true]);
    assert.deepEqual([(await ever(['tsconfig.json'])).some(({ number }) => number === first), (await ever(['tsconfig.json'])).some(({ number }) => number === second)], [false, true]);
    assert.deepEqual([await folder.written(STORE, first, 1_000), await folder.written(STORE, first, 10)], [{ bytes: 360, text: long('first') }, { bytes: 360, text: null }]);
    assert.equal(await folder.written(STORE, 'ab'.repeat(20), 10), 'could not ask');
  });
  about('forgets a picture', async (computer) => {
    await computer.repository('tidebook');
    await computer.puts({ 'tidebook/a.ts': 'a' });
    await taken(computer, 'tidebook');
    await taken(computer, 'tidebook', { mark: TWO, at: AT + 10_000 });
    await computer.folder.tidy(AT + 20_000, [ONE, TWO].map((mark) => ({ store: STORE, mark, packages: null })));
    await computer.folder.tidy(AT + 5_000, [{ store: RULES, mark: ONE, packages: null }]);
    const state = async () => [await computer.folder.bundle(STORE, ONE, []), await computer.folder.bundle(STORE, TWO, [])].map((one) => typeof one === 'string' ? one : 'there');
    assert.deepEqual(await state(), ['gone', 'there']);
    await computer.folder.drop(STORE, TWO);
    assert.deepEqual(await state(), ['gone', 'gone']);
    const seen: unknown[] = [];
    for await (const one of computer.folder.leaving(STORE, TWO, RULES)) seen.push(one);
    assert.deepEqual(seen, ['could not ask'], 'what is not there was not looked through');
  });
  about('gives up all that it has begun, and begins nothing more', async (computer) => {
    await computer.repository('tidebook');
    await computer.puts({ 'tidebook/a.ts': 'a' });
    const where = await from(computer.folder, computer, 'tidebook');
    await taken(computer, 'tidebook');
    await computer.folder.stops();
    assert.equal(await computer.folder.where(computer.path('tidebook')), 'could not ask');
    assert.equal(await computer.folder.take({ mark: TWO, store: STORE, from: where, ignored: [], along: [], history: [], at: AT }), 'could not ask');
    await computer.folder.stops();
  });
  about('keeps the code of a job for as long as that waits, and lets a store go that nobody has used for a week', async (computer) => {
    await computer.repository('tidebook');
    await computer.puts({ 'tidebook/a.ts': 'a' });
    await taken(computer, 'tidebook');
    const lies = async () => { const one = await computer.folder.bundle(STORE, ONE, []); return typeof one === 'string' ? one : 'there'; };
    // The disk of this computer writes down the real day, so the look comes long after it.
    const later = Date.UTC(2100, 0);
    await computer.folder.tidy(later, [{ store: STORE, mark: ONE, packages: null }]);
    assert.equal(await lies(), 'there');
    await computer.folder.tidy(later, []);
    assert.equal(await lies(), 'gone');
  });
  about('says whether names stay in their folder, also when nothing lies there, and whether folders lie in no repository', async (computer) => {
    const { folder, path } = computer;
    await computer.puts({ 'x/a.ts': 'a', 'x/deep/b.ts': 'b', 'y/c.ts': 'c', 'z/in/d.ts': 'd' });
    for (const [name, to] of [['x/near', 'deep'], ['x/nearly', 'deep/b.ts'], ['x/out', path('y')], ['x/file', path('y/c.ts')], ['x/later', path('y/none')], ['x/deep/later', path('y/none')], ['x/round', path('x/again')], ['x/again', path('x/round')], ['y/way', path('z/in')]] as const) await computer.links(name, to);
    await computer.repository('z');
    const stays = (names: readonly string[], folders: readonly string[] = []) => inTime(STAYS_WITHIN, () => folder.staysIn(path('x'), names.map(path), folders.map(path)), (is) => !is);
    const inside = ['x/a.ts', 'x/deep', 'x/deep/b.ts', 'x/near', 'x/near/b.ts', 'x/nearly', 'x/none', 'x/none/at/all', 'x/near/none', 'x/a.ts/b'];
    assert.deepEqual([await stays(inside), await stays([]), await stays(inside, ['y'])], [true, true, true]);
    const outside = ['x/out', 'x/out/c.ts', 'x/out/none', 'x/file', 'x/later', 'x/later/none', 'x/near/later', 'x/round', 'y/c.ts', `x/${'q'.repeat(300)}`];
    assert.deepEqual(await Promise.all(outside.map((one) => stays(['x/a.ts', one]))), outside.map(() => false));
    assert.deepEqual(await Promise.all(['z', 'z/in', 'z/.git', 'y/way', 'none'].map((one) => stays([], ['y', one]))), [false, false, false, false, false]);
  });
  about('says what stands at a path, and whether a folder is light', async (computer) => {
    const { folder, path } = computer;
    await computer.puts({ 'x/a.ts': 'four', 'x/deep/b.ts': 'b' });
    await computer.links('x/link', path('x/a.ts'));
    await computer.shuts('x/shut');
    assert.deepEqual(await folder.lies(path('x/link')), { path: path('x/a.ts'), kind: 'file', bytes: 4 });
    const lies = await folder.lies(path('x/deep'));
    assert.deepEqual(typeof lies !== 'string' && [lies.path, lies.kind], [path('x/deep'), 'folder']);
    assert.equal(await folder.lies(path('x/none')), 'not there');
    await computer.links('x/round', path('x/again'));
    await computer.links('x/again', path('x/round'));
    for (const name of [`x/${'q'.repeat(300)}`, 'x/a.ts/b', 'x/link/b', 'x/round', 'x/again/b']) assert.equal(await folder.lies(path(name)), 'no path', name.slice(0, 20));
    assert.deepEqual(await folder.text(path('x/a.ts'), 4), { text: 'four' });
    assert.deepEqual([await folder.text(path('x/a.ts'), 3), await folder.text(path('x/none'), 9), await folder.text(path('x/shut'), 9), await folder.text(path('x/deep'), 9)], ['too large', 'not there', 'could not ask', 'could not ask']);
    assert.deepEqual([await folder.light(path('x'), { files: 9, bytes: 99 }), await folder.light(path('x'), { files: 2, bytes: 99 }), await folder.light(path('x'), { files: 9, bytes: 3 })], ['light', 'too large', 'too large']);
    await computer.repository('x/deep');
    assert.equal(await folder.light(path('x'), { files: 99, bytes: 9999 }), 'holds a repository');
  });
}
contract('simulated', async () => invented(folderOn, cardsIn), false);
contract('real', async (t) => onDisk(t, foldersOf, cardsOn), NOT_REAL);

const real = (what: string, does: (computer: RealComputer) => Promise<void>) => test(`real code/folder: ${what}`, { skip: NOT_REAL }, async (t) => does(await onDisk(t, foldersOf, cardsOn)));
const base = async (computer: RealComputer, files: Record<string, string> = { 'tidebook/a.ts': 'a\n' }) => { await computer.repository('tidebook'); await computer.puts(files); return computer.commits('tidebook'); };
/** The next commit has the number, and nobody has touched the folder. */
async function sameAsCommit(computer: RealComputer, name = 'tidebook'): Promise<Taken> {
  const before = await computer.untouched(name);
  const got = await taken(computer, name);
  assert.equal(await computer.untouched(name), before);
  assert.equal((await computer.commits(name)).tree, got.tree);
  return got;
}

real('the program that looks comes after all others, and nobody can read in the list of programs what it looks for', async ({ folder }) => {
  const text = new TextEncoder();
  let listed = '';
  const passed = Promise.withResolvers<void>();
  async function* printed() {
    yield text.encode(`blob\nmark :1\ndata 9000000\n${'words '.repeat(1_500_000)}\ncommit refs/x\nmark :2\noriginal-oid ${'a1'.repeat(20)}\ndata 0\nM 100644 :1 a.ts\n\nblob\n`);
    await passed.promise;
    yield text.encode('mark :3\ndata 0\n');
  }
  // It has spoken, so it runs, and it waits for the rest.
  const seen = await folder.look(printed(), { secrets: { values: ['harbour-19'], not_secret: [] } }, async () => { listed = execFileSync('ps', ['-A', '-o', 'ppid=,ni=,args=']).toString(); passed.resolve(); });
  assert.equal(seen, null);
  const mine = listed.split('\n').map((line) => line.trim().split(/\s+/)).filter(([parent, , ...words]) => parent === `${process.pid}` && words.join(' ').includes('apart.ts'));
  assert.deepEqual(mine.map(([, nice]) => nice), ['19']);
  assert.ok(!JSON.stringify(mine).includes('harbour-19'));
});
real('the program that looks where names lead ends itself when a folder never answers and nobody is left to end it', async ({ path }) => {
  const silent = `import fs from 'node:fs'; import { syncBuiltinESMExports } from 'node:module'; fs.lstatSync = () => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0); fs.promises.lstat = () => new Promise(() => {}); syncBuiltinESMExports(); process.stdin.resume();`;
  const stays = join(import.meta.dirname, '../../../src/code/adapters/folder/stays.ts');
  const program = spawn(process.execPath, [...process.execArgv.filter((one) => !one.startsWith('--test')), '--import', `data:text/javascript,${encodeURIComponent(silent)}`, stays, JSON.stringify([path('x'), [path('x/a')], []])], { stdio: ['pipe', 'ignore', 'ignore'], timeout: 10_000, killSignal: 'SIGTERM' });
  const [, signal] = await once(program, 'exit');
  assert.equal(signal, 'SIGKILL');
});
real('a folder is found also where a repository above it says that its files lie in this very folder', async (computer) => {
  const { folder, path, git } = computer;
  await base(computer);
  await computer.repository('work', { origin: 'git@example.com:osprey/booking.git' });
  // One commit without a parent, in a working copy of its own, as a snapshot is.
  const [snapshot = ''] = (await git('tidebook', ['commit-tree', '-m', 'snapshot', 'HEAD^{tree}'])).split('\n');
  await git('tidebook', ['worktree', 'add', '-q', '--detach', path('work/side'), snapshot]);
  await git('work', ['config', 'core.worktree', path('work/side')]);
  const where = await folder.where(path('work/side'));
  assert.ok(typeof where !== 'string' && where.kind === 'repository', JSON.stringify(where));
  assert.deepEqual([where.top, where.main, where.around], [path('work/side'), path('tidebook'), ['git@example.com:osprey/booking.git']]);
  assert.equal((await taken(computer, 'work/side')).commit, snapshot);
});
real('where a repository above says that its files lie in another one, the addresses of both count, also when each names the other', async (computer) => {
  const { folder, path, git } = computer;
  await computer.repository('host', { origin: 'git@example.com:osprey/booking.git' });
  await computer.repository('far', { origin: 'git@example.com:brook/letters.git' });
  await computer.repository('host/in', { origin: URL });
  await computer.puts({ 'far/else/a.ts': 'a', 'host/deep/a.ts': 'a' });
  await git('host', ['config', 'core.worktree', path('far/else')]);
  const around = async () => { const where = await from(folder, computer, 'host/in'); return where.kind === 'repository' && where.around.toSorted(); };
  const both = ['git@example.com:brook/letters.git', 'git@example.com:osprey/booking.git'];
  assert.deepEqual(await around(), both);
  await git('far', ['config', 'core.worktree', path('host/deep')]);
  assert.deepEqual(await around(), both);
});
real('whoever gives up ends Git with the filter that hangs in it, and takes the unfinished copy away', async (computer) => {
  const { root, folder, git, puts } = computer;
  await base(computer);
  const [store, opens] = [join(root, 'cache/code', STORE), join(root, 'opens')];
  execFileSync('mkfifo', [opens]);
  await puts({ '/hangs*': `#!/bin/sh\necho $$ >'${opens}'\nexec tail -f /dev/null\n`, 'tidebook/.gitattributes': '*.log filter=slow\n', 'tidebook/kiln.log': 'warm\n' });
  await git('tidebook', ['config', 'filter.slow.clean', `'${root}/hangs'; true`]);
  const taking = folder.take({ mark: ONE, store: STORE, from: await from(folder, computer, 'tidebook'), ignored: [], along: [], history: [], at: AT });
  const hangs = Number(await readFile(opens, 'utf8'));
  assert.ok((await readdir(store)).includes(ONE));
  await folder.stops();
  assert.equal(await taking, 'could not ask');
  assert.deepEqual(await readdir(store), ['store.git']);
  const lives = () => execFileSync('ps', ['-A', '-o', 'pid=', '-o', 'stat=']).toString().split('\n').some((line) => { const [number, state = ''] = line.trim().split(/\s+/); return Number(number) === hangs && !state.startsWith('Z'); });
  // The system says so a moment after it was told.
  for (let looks = 0; lives(); looks += 1) if (looks > 200) { process.kill(hangs, 'SIGKILL'); assert.fail('the filter goes on'); }
});
real('a limit on Git holds also when a program that Git has started lives on', async ({ root }) => {
  await cp('src', join(root, 'src'), { recursive: true });
  const adapter = join(root, 'src/code/adapters/folder/git.ts');
  const text = await readFile(adapter, 'utf8');
  assert.ok(text.includes('const GIT_MOST = 10 * 60_000;'));
  await writeFile(adapter, text.replace('const GIT_MOST = 10 * 60_000;', "const GIT_MOST = Number(new URL(import.meta.url).searchParams.get('most'));"));
  await mkdir(join(root, 'hangs'));
  // It never ends, and what it has started holds its output open.
  await writeFile(join(root, 'hangs/git'), `#!/bin/sh\ntail -f '${root}/hangs/git' &\nwait\n`, { mode: 0o755 });
  const lives = () => execFileSync('ps', ['-A', '-ww', '-o', 'pid=,args=']).toString().split('\n').filter((line) => line.includes(`${root}/hangs/git`)).map((line) => Number.parseInt(line, 10));
  // On a busy computer the limit can come before that Git has started anything, and then it has shown nothing. So the next one is longer.
  for (let [most, left] = [300, 0]; left === 0; most *= 2) {
    const { foldersOf: hasty } = await import(`${pathToFileURL(adapter)}?most=${most}`) as typeof import('../../../src/code/adapters/folder/git.ts');
    const where = await hasty(given(isWholePath, root), { PATH: `${root}/hangs:/usr/bin:/bin`, HOME: root }).where(given(isWholePath, root));
    const those = lives();
    for (const one of those) process.kill(one, 'SIGKILL');
    assert.equal(where, 'could not ask');
    left = those.length;
  }
});
real('a program that each question to Git leaves behind holds nobody up, and nothing of the answers is lost', async (computer) => {
  const { root, path } = computer;
  await base(computer, { 'tidebook/a.ts': 'a\n', 'tidebook/long.txt': 'words '.repeat(500_000) });
  await cp('src', join(root, 'src'), { recursive: true });
  const careful = join(root, 'src/careful/programs.ts');
  const text = await readFile(careful, 'utf8');
  assert.ok(text.includes('QUIET_LOOKS] = [250, 8];'));
  await writeFile(careful, text.replace('QUIET_LOOKS] = [250, 8];', 'QUIET_LOOKS] = [1, 8];'));
  await mkdir(join(root, 'leaves'));
  await writeFile(join(root, 'leaves/git'), `#!/bin/sh\nPATH=/usr/bin:/bin\ngit "$@"\ncode=$?\ntail -f /dev/null &\necho $! >>'${root}/started'\nexit $code\n`, { mode: 0o755 });
  const { foldersOf: hasty } = await import(pathToFileURL(join(root, 'src/code/adapters/folder/git.ts')).href) as typeof import('../../../src/code/adapters/folder/git.ts');
  const leaving = { ...computer, folder: hasty(path('leaving'), { PATH: `${root}/leaves:/usr/bin:/bin`, HOME: path('') }) };
  try {
    assert.equal((await taken(leaving, 'tidebook')).tree, (await taken(computer, 'tidebook')).tree);
    assert.deepEqual(await leaves(leaving), await leaves(computer));
    const reads = async (slow: (come: number) => Promise<void> = async () => {}) => {
      let come = 0;
      for await (const one of leaving.folder.leaving(STORE, ONE, RULES)) { assert.ok(typeof one !== 'string'); come += one.length; await slow(come); }
      return come;
    };
    const all = await reads();
    let held = 0;
    // The rest lies in the pipe, so Git ends while nobody reads. Meanwhile others are let go of.
    assert.equal(await reads(async (come) => { if (come < all - 60_000 || held > 0) return; held += 1; for (const _ of [1, 2, 3]) await leaving.folder.where(path('tidebook')); }), all);
    assert.equal(held, 1);
  } finally {
    const left = (await readFile(join(root, 'started'), 'utf8')).split('\n').filter(Boolean).map(Number);
    assert.ok(left.length > 0);
    for (const one of left) assert.ok(process.kill(one, 'SIGKILL'), 'it still lives');
  }
});
real('a look counts as clean only when its program has read all and says so', async ({ root, folder, puts }) => {
  const [own, text] = [process.execPath, new TextEncoder()];
  const blob = `blob\nmark :1\ndata 6000000\n${'words '.repeat(1_000_000)}\ncommit refs/x\nmark :2\noriginal-oid ${'a1'.repeat(20)}\ndata 0\nM 100644 :1 a.ts\n\n`;
  async function* printed() { yield text.encode(blob); yield text.encode(blob.replaceAll(':1', ':3')); }
  const nothing = { secrets: { values: [], not_secret: [] } };
  const looks = async (does: string | null) => {
    if (does !== null) await puts({ '/other*': `#!/bin/sh\n${does}\n` });
    process.execPath = `${root}/${does === null ? 'nowhere' : 'other'}`;
    try { return await folder.look(printed(), nothing); } finally { process.execPath = own; }
  };
  const not = { what: 'could-not-look' };
  assert.equal(await folder.look(printed(), nothing), null);
  for (const does of [null, 'exit 1', 'head -c 9 >/dev/null', 'kill -9 $$', 'cat >/dev/null', `echo '{"seen":null}'`, `head -c 7000000 >/dev/null; printf '{"seen":'`, `cat >/dev/null; printf '{"seen":null}'`]) assert.deepEqual(await looks(does), not, `${does}`);
  // Longer than any system takes.
  process.execPath = `/${'x'.repeat(3_000_000)}`;
  try { assert.deepEqual(await folder.look(printed(), nothing), not); } finally { process.execPath = own; }
  assert.deepEqual(await looks(`echo '{"seen":{"what":"of-others","lies":"a.ts"}}'`), { what: 'of-others', lies: 'a.ts' }, 'what was found is found');
});
real('words that are longer than any system takes are no answer from Git, and no error', async (computer) => {
  await base(computer);
  await taken(computer, 'tidebook');
  assert.equal(await computer.folder.bundle(STORE, ONE, ['a'.repeat(3_000_000) as CommitNumber]), 'could not ask');
});
real('many commands in one folder at once each get their picture, on a store and on none', async (computer) => {
  await base(computer);
  const { root, folder } = computer;
  const store = `${root}/cache/code/${STORE}/store.git`;
  const atOnce = async (what: string) => {
    const marks = Array.from({ length: 8 }, (_, nth) => given(isMark, `${what}${nth}`));
    const all = await Promise.all(marks.map(async (mark) => {
      const got = await takes(computer, 'tidebook', { mark });
      await folder.clean(STORE, mark, RULES);
      return got;
    }));
    assert.deepEqual(all.filter((got) => typeof got === 'string' || 'not' in got), [], what);
    for (const lies of await Promise.all(marks.map((mark, nth) => laid(computer, mark, all[nth] as Taken)))) assert.deepEqual(lies, { 'a.ts': 'a\n' }, what);
    await Promise.all(marks.map((mark) => folder.drop(STORE, mark)));
  };
  await atOnce('none');
  // What Git holds while it writes the settings of a store, and what it leaves when it is ended then.
  await writeFile(`${store}/config.lock`, '');
  await atOnce('held');
  for (const left of [[], ['HEAD'], ['HEAD', 'refs'], ['HEAD', 'refs', 'config'], ['config', 'refs', 'objects']]) {
    for (const one of await readdir(store)) if (!left.includes(one)) await rm(`${store}/${one}`, { recursive: true });
    if (left.length < 4) await writeFile(`${store}/config.lock`, '');
    await atOnce(`half${left.length}`);
  }
  assert.deepEqual(await readdir(`${root}/cache/code/${STORE}`), ['store.git']);
});
real('of commands that come at once to a repository without a store, one brings its history there and the others wait for it', async (computer) => {
  await base(computer);
  const [first, ...others] = [Promise.withResolvers<void>(), 'b1b1b1b1', 'c2c2c2c2'] as const;
  const held = Promise.withResolvers<void>();
  /** Holds the turn until the others have asked for theirs. */
  const one = takes(computer, 'tidebook', { async first(asks) { const turn = await asks(); assert.ok(turn !== 'held'); held.resolve(); await first.promise; return turn; } });
  await held.promise;
  const refused: string[] = [];
  const all = others.map((mark) => takes(computer, 'tidebook', { mark: given(isMark, mark), async first(asks) {
    assert.equal(await asks(), 'held');
    if (refused.push(mark) === others.length) first.resolve();
    await one;
    for (;;) { const turn = await asks(); if (turn !== 'held') return turn; }
  } }));
  for (const got of [await one, ...await Promise.all(all)]) assert.ok(typeof got !== 'string' && !('not' in got), JSON.stringify(got));
  const got = await takes(computer, 'tidebook', { mark: TWO, first: () => assert.fail('the history is there') });
  assert.ok(typeof got !== 'string' && !('not' in got));
  assert.deepEqual(await laid(computer, TWO, got), { 'a.ts': 'a\n' });
});
real('a store whose deletion breaks off is gone for the next command, and never half there', async (computer) => {
  await base(computer);
  await taken(computer, 'tidebook');
  const { root, folder } = computer;
  const at = `${root}/cache/code/${STORE}`;
  await chmod(`${at}/store.git/objects/info`, 0o700);
  await writeFile(`${at}/store.git/objects/info/stays`, '');
  await chmod(`${at}/store.git/objects/info`, 0o500);
  await folder.drop(STORE, ONE);
  await utimes(`${at}/store.git`, 1, 1);
  await folder.tidy(AT, []);
  assert.deepEqual(await readdir(at), ['gone']);
  await chmod(`${at}/gone/objects/info`, 0o700);
  assert.deepEqual(await laid(computer, TWO, await taken(computer, 'tidebook', { mark: TWO })), { 'a.ts': 'a\n' });
});
real('a mistake in what prints is no end of what is printed', async ({ folder }) => {
  const text = new TextEncoder();
  // As the system says it of a pipe, and at a place where all that came is whole.
  async function* printed(): AsyncGenerator<Uint8Array> { yield text.encode('blob\nmark :1\ndata 1\nx\ncommit refs/x\nmark :2\ndata 0\nM 100644 :1 a.ts\n\n'); throw Object.assign(new Error('write'), { code: 'EPIPE' }); }
  await assert.rejects(folder.look(printed(), { secrets: { values: [], not_secret: [] } }), { code: 'EPIPE' });
});
real('nobody has to hear that there was no room for a note', async (computer) => {
  await base(computer);
  await taken(computer, 'tidebook');
  const refs = `${computer.root}/cache/code/${STORE}/store.git/refs`;
  await chmod(refs, 0o500);
  await computer.folder.clean(STORE, ONE, RULES);
  await computer.folder.passed(STORE, RULES, [(await computer.commits('tidebook')).commit]);
  await chmod(refs, 0o700);
  assert.deepEqual(await leaves(computer), { 'a.ts': ['a\n'] }, 'it is looked through once more');
});
real('the turn comes back when the program that has it is gone, however it ended', async ({ root, folder }) => {
  const git = import.meta.resolve('../../../src/code/adapters/folder/git.ts');
  const other = spawn(process.execPath, ['--input-type=module', '-e', `const { foldersOf } = await import(${JSON.stringify(git)}); console.log(typeof await foldersOf(${JSON.stringify(`${root}/cache`)}, { PATH: '', HOME: '/' }).turn()); process.stdin.resume();`], { stdio: ['pipe', 'pipe', 'inherit'] });
  const [said] = await once(other.stdout, 'data') as [Buffer];
  assert.equal(said.toString().trim(), 'object');
  assert.equal(await folder.turn(), 'held');
  other.kill('SIGKILL');
  await once(other, 'close');
  const turn = await folder.turn();
  assert.ok(turn !== 'held');
  turn.free();
});
real('packages with long names, large files, and programs of one system', async (computer) => {
  const [long, large] = [`${'deep/'.repeat(30)}${'n'.repeat(120)}.js`, 'x'.repeat(200_001)];
  await base(computer, { 'tidebook/.gitignore': 'node_modules\n', 'tidebook/a.ts': 'a' });
  await computer.puts({ [`tidebook/node_modules/${long}`]: 'long', 'tidebook/node_modules/large.js': large, 'tidebook/node_modules/Übung/Zażółć': '', 'tidebook/node_modules/.cache/made': 'made' });
  await computer.links('tidebook/node_modules/far', `./${long}`);
  const where = await from(computer.folder, computer, 'tidebook');
  assert.ok(where.kind === 'repository');
  const pack = () => computer.folder.pack(STORE, where, [file('node_modules')], RULES, [], AT);
  const got = await pack();
  assert.ok(typeof got === 'object' && 'sum' in got);
  const packed = await computer.folder.packed(STORE, got.sum);
  assert.ok(typeof packed !== 'string');
  await computer.puts({ 'laid/x': '' });
  await computer.deletes('laid/x');
  execFileSync('tar', ['-xzf', packed.file, '-C', computer.path('laid')]);
  assert.deepEqual(await computer.lies(computer.path('laid')), { [`node_modules/${long}`]: 'long', 'node_modules/far': `-> ./${long}`, 'node_modules/large.js': large, 'node_modules/Übung/Zażółć': '' });
  await computer.links('tidebook/web/node_modules', '../node_modules');
  const linked = await computer.folder.packages(where);
  assert.ok(typeof linked !== 'string');
  const both = await computer.folder.pack(STORE, where, linked.folders, RULES, [], AT);
  assert.ok(typeof both === 'object' && 'sum' in both);
  const archive = await computer.folder.packed(STORE, both.sum);
  assert.ok(typeof archive !== 'string');
  assert.deepEqual(execFileSync('tar', ['-tzf', archive.file], { encoding: 'utf8' }).split('\n').filter((name) => name.startsWith('web')), ['web/node_modules'], 'one link, and no file behind it');
  await computer.deletes('tidebook/web/node_modules');
  const moves = async () => { const now = await computer.folder.packages(where); return typeof now !== 'string' && now.moves; };
  assert.equal(await moves(), true);
  for (const [name, put] of [['esbuild', () => computer.puts({ 'tidebook/node_modules/esbuild*': '\x7fELF' })], ['out', () => computer.links('tidebook/node_modules/out', '../../elsewhere')], ['whole', () => computer.links('tidebook/node_modules/whole', computer.path('tidebook/a.ts'))]] as const) {
    await put();
    assert.equal(await moves(), false, name);
    await computer.deletes(`tidebook/node_modules/${name}`);
  }
  await computer.folder.tidy(AT + 1, [{ store: STORE, mark: ONE, packages: got.sum }]);
  assert.notEqual(await computer.folder.packed(STORE, got.sum), 'gone', 'a job still needs them');
  await computer.folder.tidy(AT + 1, []);
  assert.equal(await computer.folder.packed(STORE, got.sum), 'gone');
});
real('odd names, links, rights and empty files', async (computer) => {
  await base(computer);
  await computer.puts({ 'tidebook/a\nb': 'line', 'tidebook/-rf': 'dash', 'tidebook/:(top)x': 'magic', 'tidebook/*.ts': 'star', 'tidebook/ space ': '', 'tidebook/tab\t"q"\\': 'q' });
  await computer.links('tidebook/out', '/etc/hostname');
  await computer.stages('tidebook', 'out');
  await computer.links('tidebook/nowhere', 'gone/for/good');
  await chmod(computer.path('tidebook/a.ts'), 0o755);
  const got = await sameAsCommit(computer);
  const lies = await laid(computer, ONE, got);
  assert.equal(lies.out, '-> /etc/hostname', 'where it leads, and not what lies there');
  assert.equal(lies.nowhere, '-> gone/for/good');
  // The helper writes a name that ends with a star as one that runs.
  assert.deepEqual([lies['a.ts*'], lies['a\nb'], lies['-rf'], lies[':(top)x'], lies['tab\t"q"\\']], ['a\n', 'line', 'dash', 'magic', 'q']);
});
real('line ends and what the person has set for them', async (computer) => {
  await computer.sets('[core]\n\tautocrlf = input\n\texcludesFile = ~/ignores\n[core]\n\tsafecrlf = true\n');
  await computer.puts({ ignores: 'mine.txt\n' });
  await base(computer, { 'tidebook/.gitattributes': '*.bat text eol=crlf\n', 'tidebook/a.ts': 'a\n' });
  await computer.puts({ 'tidebook/run.bat': 'one\r\ntwo\r\n', 'tidebook/mine.txt': 'notes' });
  assert.ok(!('mine.txt' in await laid(computer, ONE, await taken(computer, 'tidebook'))));
  await computer.sets('[core]\n\tautocrlf = input\n\texcludesFile = ~/ignores\n');
  await sameAsCommit(computer);
});
real('a file that kept its size and its time', async (computer) => {
  await base(computer, { 'tidebook/a.ts': 'aaaa' });
  const old = new Date(AT - 9_000_000);
  await utimes(computer.path('tidebook/a.ts'), old, old);
  await computer.git('tidebook', ['config', 'core.checkStat', 'minimal']);
  await computer.git('tidebook', ['config', 'core.trustctime', 'false']);
  await computer.git('tidebook', ['update-index', '--refresh']);
  await writeFile(computer.path('tidebook/new'), 'bbbb');
  await rename(computer.path('tidebook/new'), computer.path('tidebook/a.ts'));
  await utimes(computer.path('tidebook/a.ts'), old, old);
  assert.equal(await computer.git('tidebook', ['status', '--porcelain']), '', 'as this person has set it, Git does not see it');
  assert.equal((await laid(computer, ONE, await taken(computer, 'tidebook')))['a.ts'], 'bbbb');
});
real('files that Git was told not to look at', async (computer) => {
  await base(computer, { 'tidebook/a.ts': 'a', 'tidebook/b.ts': 'b', 'tidebook/far/c.ts': 'c' });
  await computer.git('tidebook', ['update-index', '--assume-unchanged', 'a.ts']);
  await computer.git('tidebook', ['update-index', '--skip-worktree', 'b.ts', 'far/c.ts']);
  await computer.puts({ 'tidebook/a.ts': 'A', 'tidebook/b.ts': 'B' });
  await computer.deletes('tidebook/far');
  const before = await computer.untouched('tidebook');
  assert.deepEqual(await laid(computer, ONE, await taken(computer, 'tidebook')), { 'a.ts': 'A', 'b.ts': 'B', 'far/c.ts': 'c' });
  assert.equal(await computer.untouched('tidebook'), before);
});
real('a working copy of a repository, a merge in the middle, and a split index', async (computer) => {
  await base(computer, { 'tidebook/a.ts': 'a\n' });
  await computer.git('tidebook', ['remote', 'add', 'origin', URL]);
  await computer.git('tidebook', ['worktree', 'add', '-q', '-b', 'side', computer.path(SIDE)]);
  await computer.puts({ [`${SIDE}/a.ts`]: 'side\n' });
  const where = await from(computer.folder, computer, SIDE);
  assert.deepEqual(where.kind === 'repository' && [where.top, where.main, where.remotes], [computer.path(SIDE), computer.path('tidebook'), [URL]]);
  await sameAsCommit(computer, SIDE);
  await computer.git('tidebook', ['config', 'core.splitIndex', 'true']);
  await computer.puts({ 'tidebook/a.ts': 'main\n', 'tidebook/b.ts': 'b\n' });
  await computer.commits('tidebook');
  await assert.rejects(computer.git('tidebook', ['merge', 'side']));
  const got = await sameAsCommit(computer);
  assert.match((await laid(computer, ONE, got))['a.ts'] ?? '', /^<<<<<<< /);
});
real('a repository inside, clean and changed', async (computer) => {
  await computer.repository('tides');
  await computer.puts({ 'tides/t.ts': 't' });
  await computer.commits('tides');
  await base(computer);
  await computer.git('tidebook', ['-c', 'protocol.file.allow=always', 'submodule', '--quiet', 'add', computer.path('tides'), 'lib/tides']);
  await computer.commits('tidebook');
  assert.deepEqual((await sameAsCommit(computer)).notes, [{ what: 'repository-inside', names: ['lib/tides'] }]);
  await computer.git('tidebook', ['config', 'submodule.lib/tides.ignore', 'all']);
  await computer.git('tidebook', ['config', 'diff.ignoreSubmodules', 'all']);
  await computer.puts({ 'tidebook/lib/tides/t.ts': 'changed' });
  assert.deepEqual(await takes(computer, 'tidebook'), { not: 'changed-inside', names: ['lib/tides'] });
});
real('files that a filter stores otherwise', async (computer) => {
  await computer.sets('[filter "upper"]\n\tclean = tr a-z A-Z\n\tsmudge = cat\n');
  await base(computer, { 'tidebook/.gitattributes': '*.big filter=upper\n', 'tidebook/a.ts': 'a', 'tidebook/film.big': 'film' });
  const got = await sameAsCommit(computer);
  assert.deepEqual(got.notes, [{ what: 'stored-otherwise', names: ['film.big'] }]);
});
real('a clone with a part of the history', async (computer) => {
  await base(computer);
  await computer.puts({ 'tidebook/b.ts': 'b' });
  await computer.commits('tidebook');
  execFileSync('git', ['clone', '-q', '--depth', '1', `file://${computer.path('tidebook')}`, computer.path('part')]);
  await computer.puts({ 'part/c.ts': 'c' });
  const got = await taken(computer, 'part');
  assert.deepEqual([got.changed, got.notes], [1, [{ what: 'no-history' }]]);
  assert.deepEqual(await laid(computer, ONE, got), { 'a.ts': 'a\n', 'b.ts': 'b', 'c.ts': 'c' });
  assert.equal((await taken(computer, 'part', { mark: TWO })).head, got.head, 'the same files stand on the same commit');
});
real('numbers of 64 digits', async (computer) => {
  await computer.puts({ 'long/a.ts': 'a' });
  await computer.git('long', ['init', '-q', '--object-format=sha256']);
  const got = await taken(computer, 'long');
  assert.equal(got.tree.length, 64);
  assert.deepEqual(await laid(computer, ONE, got), { 'a.ts': 'a' });
});
real('a repository that Git will not open is never a folder without one', async (computer) => {
  await base(computer);
  await writeFile(computer.path('tidebook/.git/HEAD'), '');
  assert.equal(await computer.folder.where(computer.path('tidebook')), 'could not ask');
  await computer.puts({ 'lost/.git': 'gitdir: /nowhere\n', 'lost/a.ts': 'a' });
  assert.equal(await computer.folder.where(computer.path('lost')), 'could not ask');
  await computer.puts({ 'bare/x': '' });
  await computer.git('bare', ['init', '-q', '--bare', computer.path('bare/it.git')]);
  assert.deepEqual(await computer.folder.where(computer.path('bare/it.git')), { kind: 'no-files' });
});
real('a folder in it that does not open', async (computer) => {
  await base(computer);
  await computer.puts({ 'tidebook/shut/b.ts': 'b' });
  await chmod(computer.path('tidebook/shut'), 0);
  assert.deepEqual(await takes(computer, 'tidebook'), { not: 'cannot-read', path: computer.path('tidebook/shut') });
});
real('what the shell of a hook has set changes nothing', async (computer) => {
  await base(computer);
  await computer.repository('other');
  const old = process.env.GIT_DIR;
  process.env.GIT_DIR = computer.path('other/.git');
  try { await sameAsCommit({ ...computer, folder: computer.folder }); } finally { if (old === undefined) delete process.env.GIT_DIR; else process.env.GIT_DIR = old; }
});
real('what a repository in an ignored folder holds is never left out in silence', async (computer) => {
  await base(computer);
  await computer.repository('tidebook/vendor/w');
  await computer.puts({ 'tidebook/.gitignore': 'vendor\n', 'tidebook/vendor/w/tools/run.js': 'run' });
  await computer.commits('tidebook/vendor/w');
  for (const name of ['vendor/w/tools', 'vendor/w/tools/run.js']) assert.deepEqual(await takes(computer, 'tidebook', { ignored: [file(name)] }), { not: 'cannot-read', path: computer.path(`tidebook/${name}`) });
});
real('a store that nobody may write into', async (computer) => {
  await base(computer);
  await computer.shutsCache();
  assert.equal(await takes(computer, 'tidebook'), 'could not ask');
});
real('working copies, a bare repository, and one that Git cannot read', async (computer) => {
  const long = (text: string) => `${text}\n`.repeat(60);
  await base(computer, { 'tidebook/a.ts': 'a\n' });
  await computer.git('tidebook', ['remote', 'add', 'origin', URL]);
  await computer.git('tidebook', ['worktree', 'add', '-q', computer.path(SIDE)]);
  await computer.puts({ [`${SIDE}/new.ts`]: long('new'), 'broken/.git/x': '', 'node_modules/x/.git/x': '', 'Library/x/.git/x': '', 'OrbStack/skiff/x/.git/x': '' });
  await computer.git('', ['clone', '-q', '--bare', computer.path('tidebook'), computer.path('bare.git')]);
  const { lying, missed } = await computer.folder.repositories([computer.path('')]);
  const unread = (expected: boolean) => [{ why: 'cannot-read', path: computer.path('broken'), expected }];
  assert.deepEqual(missed, unread(false));
  const closely = await computer.folder.repositories([computer.path('')], [{ root: computer.path('broken'), lies: () => 'in' }]);
  assert.deepEqual(closely.missed, unread(true));
  assert.deepEqual(lying.map(({ main, folders, remotes }) => [main, [...folders].toSorted(), remotes]).toSorted(), [
    [computer.path('bare.git'), [], [computer.path('tidebook')]], [computer.path('broken'), [computer.path('broken')], []], [computer.path('tidebook'), [computer.path(SIDE), computer.path('tidebook')].toSorted(), [URL]],
  ].toSorted());
  const numbers = await computer.folder.numbers(lying.filter(({ main }) => main !== computer.path('broken')));
  assert.deepEqual(numbers !== 'could not ask' && [...numbers.files], [(await computer.git(SIDE, ['hash-object', 'new.ts'])).trim()]);
  assert.equal(await computer.folder.numbers(lying), 'could not ask');
});
