import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { chmod, cp, link, lstat, mkdir, mkdtemp, readdir, readFile, realpath, rename, rm, stat, symlink, writeFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test, { after, type TestContext } from 'node:test';
import { copyOf } from '../../../sim/ports/run/copy.ts';
import { given } from '../../../sim/worlds/one-job.ts';
import { copiesIn, takenBy } from '../../../src/run/adapters/copy/git.ts';
import type { Code } from '../../../src/passage/offers.ts';
import type { LeftRun } from '../../../src/run/domain/boxes.ts';
import { isCommitNumber, isFileName, isMark, isSum, type Bytes } from '../../../src/shared/domain/texts.ts';
import { closes, invented, isWhole, lacks, onDisk, putAway, sets, shortens, type Computer, type Lies, type Worker as Copy } from '../../driver/copies.ts';
import { NO_NAMESPACE, NOT_REAL } from '../../driver/real.ts';
import { IS_MAC } from '../../driver/system.ts';

const HOUR = 3_600_000;
const mark = (text: string) => given(isMark, text);
const [RUN, NEXT, COPY, SECOND] = [mark('m4k2x8s1'), mark('w7d3n5q2'), mark('c07be1d4'), mark('d18cf2e5')];
const [SUM, OTHER_SUM] = [given(isSum, 'a5'.repeat(32)), given(isSum, 'b6'.repeat(32))];
const name = (text: string) => given(isFileName, text);
/** The system shows no program of any run. */
const nobody = async () => 'no' as const;
const nothing: Bytes = { size: 0, async *pieces() {} };
/** What a worker does with what the receiver sends. */
const takes = async (copy: Copy, code: Code, bytes: Bytes) => { const how = await copy.gather(RUN, bytes); return how === 'whole' ? copy.take(RUN, code) : how; };
const fetches = async (copy: Copy, sum: typeof SUM, bytes: Bytes) => { const how = await copy.gather(RUN, bytes); return how === 'whole' ? copy.takePackages(RUN, sum) : how; };
const sorted = (files: Lies) => Object.fromEntries(Object.entries(files).toSorted(([a], [b]) => a < b ? -1 : 1));

function contract(side: string, open: (t: TestContext) => Promise<Computer>, skip: string | false) {
  const about = (what: string, does: (computer: Computer, copy: Copy, tmp: string) => Promise<void>, { small = false } = {}) => test(`${side} run/copy: ${what}`, { skip: skip || (side === 'real' && small && NO_NAMESPACE) }, async (t) => {
    const computer = await open(t);
    const copy = computer.worker();
    const begun = await copy.begin(RUN);
    assert.ok(typeof begun !== 'string');
    await does(computer, copy, begun.tmp);
  });

  about('takes the code of a job, and says what it has', async ({ one, other, bundle, broken }, copy) => {
    assert.deepEqual(await copy.has(one.store, 9), []);
    assert.equal(await takes(copy, one, nothing), 'no-code', 'nothing came, and nothing is here');
    assert.equal(await takes(copy, one, broken(bundle(one))), 'gone');
    assert.deepEqual(await copy.has(one.store, 9), [], 'half of it is nothing');
    assert.equal(await takes(copy, other, bundle(other, one)), 'no-code', 'it stands on a commit that is not here');
    assert.equal(await takes(copy, one, bundle(one)), 'taken');
    assert.deepEqual(await copy.has(one.store, 9), [one.work]);
    assert.equal(await takes(copy, one, nothing), 'taken', 'all of it is here');
    assert.equal(await takes(copy, other, bundle(one)), 'no-code', 'the code of another job came');
    assert.equal(await takes(copy, other, bundle(other, one)), 'taken');
    const has = await copy.has(one.store, 9);
    assert.deepEqual([has.length, ...[one.work, other.work, other.head, other.brought].map((commit) => commit && has.includes(commit))], [4, true, true, true, true]);
    assert.equal((await copy.has(one.store, 2)).length, 2);
  });

  about('lays a copy with exactly the files of a commit', async ({ one, other, bundle, lies, head }, copy, tmp) => {
    assert.equal(await copy.lay(COPY, { code: one, packages: null, keep: [], tmp }), 'no-code', 'before anything was fetched');
    await takes(copy, one, bundle(one));
    const laid = await copy.lay(COPY, { code: one, packages: null, keep: [], tmp });
    assert.deepEqual(laid, { folder: copy.where(COPY) });
    assert.deepEqual(await lies(copy.where(COPY)), { '.gitignore': 'dist\nnode_modules\n', 'package-lock.json': 'locked', 'src/a.ts': 'a', 'src/run.sh*': 'run' });
    assert.deepEqual(await head(COPY), { head: one.head, branches: { main: one.head, 'old/one': one.head } });
    await takes(copy, other, bundle(other, one));
    assert.deepEqual(await copy.lay(COPY, { code: other, packages: null, keep: [], tmp }), laid);
    assert.deepEqual(await lies(copy.where(COPY)), { '.gitignore': 'dist\nnode_modules\n', 'package-lock.json': 'locked', 'src/a.ts': 'another a', 'src/b c.ts': 'b', 'src/new.ts': 'in no commit', 'src/run.sh*': 'run' });
    assert.deepEqual(await head(COPY), { head: other.head, branches: { main: one.head } }, 'it stands on the last commit, and what is in none is a change');
    assert.deepEqual(await lies(tmp), { 'brought/0/probe.sh*': 'probe' });
  });

  about('takes away what the last job has done to a copy, but for the folders that stay', async (computer, copy, tmp) => {
    const { one, bundle, puts, lies } = computer;
    await takes(copy, one, bundle(one));
    const what = { code: one, packages: null, keep: [name('node_modules'), name('a[x]b')], tmp };
    await copy.lay(COPY, what);
    const laid = await lies(copy.where(COPY));
    await puts(copy.where(COPY), { 'src/a.ts': 'changed by a job', 'dist/out.js': 'built', 'node_modules/x/index.js': 'fetched', 'a[x]b/c': 'stays', 'axb/c': 'goes' });
    await copy.lay(COPY, what);
    assert.deepEqual(await lies(copy.where(COPY)), sorted({ ...laid, 'node_modules/x/index.js': 'fetched', 'a[x]b/c': 'stays' }));
  });

  about('knows what a copy was prepared with', async ({ one, bundle, puts }, copy, tmp) => {
    assert.equal(await copy.noted(COPY), null);
    await takes(copy, one, bundle(one));
    await copy.lay(COPY, { code: one, packages: null, keep: [], tmp });
    assert.equal(await copy.note(COPY, 'with this'), 'kept');
    assert.deepEqual([await copy.noted(COPY), await copy.noted(SECOND)], ['with this', null]);
    assert.equal(await copy.note(COPY, null), 'kept');
    assert.equal(await copy.noted(COPY), null);
    const names = [name('package-lock.json'), name('src/a.ts'), name('.npmrc')];
    const [locked, a, missing] = await copy.sums(COPY, names);
    assert.ok(locked && a && locked !== a);
    assert.equal(missing, null);
    await puts(copy.where(COPY), { 'src/a.ts': 'locked' });
    const again = await copy.sums(COPY, names);
    assert.deepEqual(again, [locked, locked === again[1] ? locked : again[1], null]);
    assert.notEqual(again[1], a);
  });

  about('lays the packages of a job beside its code, and fetches them once', async ({ one, bundle, archive, broken, lies, puts }, copy, tmp) => {
    const packages = await archive({ 'node_modules/a/index.js': 'a', 'node_modules/.bin/a*': 'runs a' });
    assert.equal(await copy.hasPackages(SUM), false);
    assert.equal(await fetches(copy, SUM, broken(packages)), 'gone');
    assert.equal(await copy.hasPackages(SUM), false);
    assert.equal(await fetches(copy, SUM, packages), 'taken');
    assert.deepEqual([await copy.hasPackages(SUM), await copy.hasPackages(OTHER_SUM)], [true, false]);
    await takes(copy, one, bundle(one));
    const plain = { code: one, packages: null, keep: [], tmp };
    await copy.lay(COPY, plain);
    const without = await lies(copy.where(COPY));
    for (const turn of [1, 2]) {
      await copy.lay(COPY, { ...plain, packages: SUM });
      const with_ = await lies(copy.where(COPY));
      assert.deepEqual([with_['node_modules/a/index.js'], with_['node_modules/.bin/a*'], Object.keys(with_).length], ['a', 'runs a', Object.keys(without).length + 2], `${turn}`);
      await puts(copy.where(COPY), { 'dist/x': 'x' });
    }
    await fetches(copy, OTHER_SUM, await archive({ 'node_modules/b.js': 'b' }));
    await copy.lay(COPY, { ...plain, packages: OTHER_SUM });
    assert.deepEqual(await lies(copy.where(COPY)), sorted({ ...without, 'node_modules/b.js': 'b' }), 'those of another lock file take their place');
    await copy.lay(COPY, plain);
    assert.deepEqual(await lies(copy.where(COPY)), without);
  });

  about('packs the files that are wanted, each by itself', async ({ one, bundle, puts, links, text }, copy, tmp) => {
    await takes(copy, one, bundle(one));
    await copy.lay(COPY, { code: one, packages: null, keep: [], tmp });
    const folder = copy.where(COPY);
    await puts(folder, { 'report/1.html': 'one', 'report/deep/2.html': 'two', 'report/again.sh*': 'again', 'report/empty': '', 'other/3.html': 'three' });
    await puts(tmp, { 'logs-1/a': 'log', 'report/1.html': 'the other one' });
    await links(`${folder}/report/link.html`, '/etc/hostname');
    const bring = ['report/*', '$TMPDIR/logs-*', '$TMPDIR/report/1.html'].map(name);
    const packed = await copy.pack(RUN, { copy: COPY, tmp }, bring);
    assert.ok(typeof packed !== 'string');
    assert.deepEqual(packed.behind, []);
    const got = await Promise.all(packed.files.map(async (file) => [file.name, file.length, file.runs, await text(file.bytes)] as const));
    assert.deepEqual(got.toSorted(([a], [b]) => a < b ? -1 : 1), [
      ['$TMPDIR/logs-1/a', 3, false, 'log'], ['$TMPDIR/report/1.html', 13, false, 'the other one'],
      ['report/1.html', 3, false, 'one'], ['report/again.sh', 5, true, 'again'], ...'report/deep/2.html' in Object.fromEntries(got.map(([one]) => [one, 1])) ? [['report/deep/2.html', 3, false, 'two']] : [], ['report/empty', 0, false, ''],
    ]);
    for (const { bytes } of packed.files) assert.equal(await text(bytes), await text(bytes), 'it can be sent a second time');
    assert.deepEqual(await copy.pack(RUN, { copy: null, tmp }, [name('report/*')]), { files: [], behind: [] }, 'a job in the folder of the person has only its temporary one');
    assert.deepEqual(await copy.pack(RUN, { copy: COPY, tmp }, []), { files: [], behind: [] });
  });

  about('names a file that is wanted and cannot go out', async ({ one, bundle, puts, shuts, text }, copy, tmp) => {
    await takes(copy, one, bundle(one));
    await copy.lay(COPY, { code: one, packages: null, keep: [], tmp });
    await puts(copy.where(COPY), { 'report/good': 'good', 'report/two\nlines': 'x', 'other/two\nlines': 'nobody wants it' });
    await shuts(COPY, 'report/shut');
    const packed = await copy.pack(RUN, { copy: COPY, tmp }, [name('report/*')]);
    assert.ok(typeof packed !== 'string');
    assert.deepEqual([packed.files.map((file) => file.name), packed.behind.toSorted()], [['report/good'], ['report/shut', 'report/two\nlines']]);
    for (const { bytes } of packed.files) assert.equal(await text(bytes), 'good');
  });

  about('gives the packages of a job whole, whatever happened to the ones before', async ({ one, bundle, archive, spoiled, killed, lies, worker }, copy, tmp) => {
    const all = (text: string) => Object.fromEntries(Array.from({ length: 600 }, (_, at) => [`node_modules/p${at}/index.js`, text]));
    await takes(copy, one, bundle(one));
    const theirs = await archive(all('of the second lock file'));
    assert.equal(await fetches(copy, OTHER_SUM, spoiled(theirs)), 'no-code', 'it came whole, and is none');
    assert.equal(await copy.hasPackages(OTHER_SUM), false);
    await fetches(copy, SUM, await archive(all('of the first')));
    await fetches(copy, OTHER_SUM, theirs);
    // Each by a worker of its own, because a copy belongs to whoever has laid it.
    const lay = async (packages: typeof SUM | null) => {
      const own = worker();
      await own.begin(NEXT);
      assert.deepEqual(await own.lay(COPY, { code: one, packages, keep: [], tmp }), { folder: copy.where(COPY) });
      await own.note(COPY, 'with this');
      await own.drop(NEXT);
      return lies(copy.where(COPY));
    };
    const [plain, first] = [await lay(null), await lay(SUM)];
    assert.deepEqual(first, sorted({ ...plain, ...all('of the first') }));
    for (const next of [SUM, OTHER_SUM]) {
      await killed(COPY, { code: one, packages: OTHER_SUM, keep: [], tmp });
      const other = worker();
      await other.lay(COPY, { code: one, packages: next, keep: [], tmp });
      assert.equal(await other.noted(COPY), null, 'nobody knows how much of the preparation is left');
      await other.drop(NEXT);
      const wanted = next === SUM ? first : { ...plain, ...all('of the second lock file') };
      assert.equal(JSON.stringify(sorted(await lies(copy.where(COPY)))) === JSON.stringify(sorted(wanted)), true, `after a worker that was ended while it copied, ${next === SUM ? 'others' : 'the same'}`);
    }
    assert.deepEqual(await lay(null), plain);
    assert.equal(JSON.stringify(await lay(SUM)) === JSON.stringify(first), true, 'after a job without packages');
  });

  about('leaves nothing of what a job did with the Git of its copy', async ({ one, other, bundle, git, uses, head, lies }, copy, tmp) => {
    await takes(copy, other, bundle(other));
    await takes(copy, one, nothing);
    const lay = (code: Code) => copy.lay(COPY, { code, packages: null, keep: [], tmp });
    await lay(other);
    const [stood, stands, laid] = [await git(COPY), await head(COPY), await lies(copy.where(COPY))];
    for (const between of [other, one]) {
      await uses(COPY);
      await lay(between);
      if (between === one) await lay(other);
      assert.deepEqual([await git(COPY), await head(COPY), await lies(copy.where(COPY))], [stood, stands, laid]);
    }
  });

  about('leaves no repository that a job has made in a copy, but for the folders that stay', async ({ one, bundle, nests, lies }, copy, tmp) => {
    await takes(copy, one, bundle(one));
    const what = { code: one, packages: null, keep: [name('kept')], tmp };
    await copy.lay(COPY, what);
    const laid = await lies(copy.where(COPY));
    for (const folder of ['src', 'fresh', 'kept/inner']) await nests(COPY, folder);
    await copy.lay(COPY, what);
    const after = Object.keys(await lies(copy.where(COPY)));
    assert.deepEqual(after.filter((file) => !file.startsWith('kept/')), Object.keys(laid));
    assert.ok(after.includes('kept/inner/.git/HEAD') && after.includes('kept/inner/in-it.txt'));
  });

  about('lays a copy in which a job has closed a folder, and keeps the folders that stay', async ({ one, bundle, puts, closes: shut, lies }, copy, tmp) => {
    await takes(copy, one, bundle(one));
    const what = { code: one, packages: null, keep: [name('kept')], tmp };
    await copy.lay(COPY, what);
    const laid = await lies(copy.where(COPY));
    await copy.note(COPY, 'with this');
    for (const folder of ['cache/mod', 'src']) {
      await puts(copy.where(COPY), { 'cache/mod/x': 'x', 'kept/y': 'y', 'src/a.ts': 'changed' });
      await shut(COPY, folder);
      assert.deepEqual(await copy.lay(COPY, what), { folder: copy.where(COPY), kept: { of: null, folders: ['kept'] } }, folder);
      assert.deepEqual(await lies(copy.where(COPY)), sorted({ ...laid, 'kept/y': 'y' }));
    }
    assert.equal(await copy.noted(COPY), 'with this', 'what the preparation made is still there');
  });

  about('does not count as prepared once other folders were kept', async ({ one, bundle, puts }, copy, tmp) => {
    await takes(copy, one, bundle(one));
    const lay = (...keep: string[]) => copy.lay(COPY, { code: one, packages: null, keep: keep.map(name), tmp });
    await lay('node_modules');
    await puts(copy.where(COPY), { 'node_modules/x.js': 'x' });
    await copy.note(COPY, 'with this');
    await lay('node_modules');
    assert.equal(await copy.noted(COPY), 'with this');
    await lay();
    assert.equal(await copy.noted(COPY), null);
    await copy.note(COPY, 'with that');
    await lay('node_modules');
    assert.equal(await copy.noted(COPY), null);
  });

  about('brings a damaged store whole again', async ({ one, other, bundle, damages, lies }, copy, tmp) => {
    await takes(copy, one, bundle(one));
    await damages(one.store);
    assert.deepEqual(await copy.has(one.store, 9), [], 'so that the receiver sends all of it');
    assert.equal(await takes(copy, other, bundle(other)), 'taken');
    assert.deepEqual(await copy.lay(COPY, { code: other, packages: null, keep: [], tmp }), { folder: copy.where(COPY) });
    assert.equal((await lies(copy.where(COPY)))['src/a.ts'], 'another a');
  });

  about('deletes what nobody needs any more, and never what somebody uses', async (computer, copy, tmp) => {
    const { one, bundle, archive, passes, tmps, worker, now } = computer;
    await takes(copy, one, bundle(one));
    await fetches(copy, SUM, await archive({ 'node_modules/b.js': 'b' }));
    /** Another worker of the same computer comes, tidies, and goes. */
    const tidied = async () => { const goes: string[] = []; const other = worker(); await other.begin(NEXT); await other.tidy(now(), async (folder) => { goes.push(folder); }, nobody); await other.drop(NEXT); return goes; };
    const lies = async (which: typeof COPY) => (await copy.sums(which, [name('src/a.ts')]))[0] !== null;
    const before = worker();
    await before.lay(SECOND, { code: one, packages: SUM, keep: [], tmp });
    await before.drop(NEXT);
    passes(HOUR);
    await copy.lay(COPY, { code: one, packages: SUM, keep: [], tmp });
    passes(22 * HOUR);
    assert.deepEqual(await tidied(), []);
    passes(HOUR);
    assert.deepEqual(await tidied(), [copy.where(SECOND)]);
    assert.deepEqual([await lies(SECOND), await lies(COPY)], [false, true]);
    // A job may run for longer than a copy, a store or a folder stays.
    for (let day = 0; day < 8; day += 1) { passes(24 * HOUR); assert.deepEqual(await tidied(), []); }
    assert.deepEqual([await lies(COPY), await tmps(), (await copy.has(one.store, 9)).length], [true, 1, 1], 'its worker is there');
    assert.equal(await worker().hasPackages(SUM), false, 'nobody has asked for them in a week');
    await copy.drop(RUN);
    assert.deepEqual([await tidied(), await lies(COPY), await tmps()], [[copy.where(COPY)], false, 0]);
    assert.deepEqual(await worker().has(one.store, 9), []);
  });

  about('deletes no copy on which another worker begins, and lets nobody begin on one that goes', async ({ one, bundle, archive, passes, now, worker, lies }, copy, tmp) => {
    await takes(copy, one, bundle(one));
    await fetches(copy, SUM, await archive({ 'node_modules/b.js': 'b' }));
    const [what, first, tidies, next] = [{ code: one, packages: SUM, keep: [name('kept')], tmp }, worker(), worker(), worker()];
    await first.lay(COPY, what);
    const laid = await lies(first.where(COPY));
    await first.note(COPY, 'with this');
    await first.drop(NEXT);
    await tidies.begin(NEXT);
    passes(24 * HOUR);
    const order: string[] = [];
    await tidies.tidy(now(), async (folder) => {
      order.push(`goes ${folder === copy.where(COPY)}`);
      order.push(String(await next.lay(COPY, what)), String(await next.picks(COPY)));
      order.push('gone');
    }, nobody);
    assert.deepEqual(order, ['goes true', 'no-code', `${COPY}2`, 'gone']);
    await next.lay(COPY, what);
    assert.deepEqual([await lies(copy.where(COPY)), await next.noted(COPY)], [laid, null], 'nothing is taken for ready that has gone');
  });

  about('lets no two workers have one copy, and nobody wait for one', async ({ one, bundle, worker }, copy, tmp) => {
    await takes(copy, one, bundle(one));
    const what = { code: one, packages: null, keep: [], tmp };
    const other = worker();
    await copy.lay(COPY, what);
    assert.equal(await other.lay(COPY, what), 'no-code');
    await copy.drop(RUN);
    assert.deepEqual(await other.lay(COPY, what), { folder: copy.where(COPY) });
  });

  about('gives a worker the first copy that nobody has, and keeps it for that one before anything is laid', async ({ worker }, copy) => {
    const [second, third, beside] = [worker(), worker(), given(isMark, `${COPY}2`)];
    assert.deepEqual([await copy.picks(COPY), await second.picks(COPY), await third.picks(COPY)], [COPY, beside, given(isMark, `${COPY}3`)]);
    await second.drop(SECOND);
    const fourth = worker();
    assert.equal(await fourth.picks(COPY), beside);
    const others = Array.from({ length: 96 }, () => worker());
    for (const one of others) await one.picks(COPY);
    assert.equal(await worker().picks(COPY), 'none');
    for (const one of [...others, fourth, copy]) await one.drop(RUN);
  });

  about('gives no copy beside another one on a disk that is short of room, and the first one again when that is free', async ({ worker, leaves }, copy) => {
    const [other, next] = [worker(), worker()];
    leaves(30 * 1024 ** 3 - 1);
    assert.deepEqual([await copy.picks(COPY), await other.picks(COPY)], [COPY, 'none']);
    await copy.drop(RUN);
    assert.equal(await other.picks(COPY), COPY);
    leaves(30 * 1024 ** 3);
    assert.equal(await next.picks(COPY), `${COPY}2`);
    for (const one of [other, next]) await one.drop(RUN);
  });

  about('deletes a copy that stands beside another one as soon as the disk is short of room, and the first one a day later', async ({ one, bundle, worker, passes, now, lies, leaves }, copy, tmp) => {
    await takes(copy, one, bundle(one));
    const [other, beside, what] = [worker(), given(isMark, `${COPY}2`), { code: one, packages: null, keep: [], tmp }];
    await copy.lay(await copy.picks(COPY) as typeof COPY, what);
    await other.lay(await other.picks(COPY) as typeof COPY, what);
    const gone: string[] = [];
    const tidies = async () => { const next = worker(); await next.tidy(now(), async (folder) => { gone.push(folder.split('/').at(-1) as string); }, nobody); };
    leaves(29 * 1024 ** 3);
    await tidies();
    assert.deepEqual(gone, [], 'somebody works on both');
    await other.drop(SECOND);
    await copy.drop(RUN);
    leaves(31 * 1024 ** 3);
    await tidies();
    assert.deepEqual(gone, [], 'there is room');
    leaves(29 * 1024 ** 3);
    for (let nth = 0; nth < 2; nth += 1) await tidies();
    assert.deepEqual([gone, Object.keys(await lies(copy.where(beside)).catch(() => ({})))], [[beside], []]);
    passes(24 * HOUR);
    await tidies();
    assert.deepEqual(gone, [beside, COPY]);
  });

  about('begins no run whose name is taken, and leaves the other one alone', async ({ worker, puts, lies, tmps }, copy, tmp) => {
    await puts(tmp, { 'of-the-first': 'x' });
    assert.equal(await worker().begin(RUN), 'taken');
    assert.deepEqual([await lies(tmp), await tmps()], [{ 'of-the-first': 'x' }, 1]);
    await copy.drop(RUN);
    assert.ok(typeof await copy.begin(RUN) !== 'string');
  });

  about('trusts the folders that stay only when the command has given its copy back', async ({ one, bundle, archive, puts, lies }, copy, tmp) => {
    await takes(copy, one, bundle(one));
    await fetches(copy, SUM, await archive({ 'node_modules/b.js': 'b' }));
    const lay = (packages: typeof SUM | null) => copy.lay(COPY, { code: one, packages, keep: packages ? [] : [name('kept')], tmp });
    for (const gives of [true, false]) {
      await lay(null);
      await copy.note(COPY, 'with this');
      await copy.hands(COPY);
      if (gives) await copy.back(COPY);
      await lay(null);
      assert.equal(await copy.noted(COPY), gives ? 'with this' : null);
      await lay(SUM);
      await copy.hands(COPY);
      await puts(copy.where(COPY), { 'node_modules/b.js': 'half changed' });
      if (gives) await copy.back(COPY);
      await lay(SUM);
      assert.equal((await lies(copy.where(COPY)))['node_modules/b.js'], gives ? 'half changed' : 'b');
    }
  });

  about('says what an earlier job has left in the folders that stay, and lays a copy without it when it is asked to', async ({ one, bundle, puts, lies }, copy, tmp) => {
    await takes(copy, one, bundle(one));
    const lay = async (more: object = {}) => {
      const laid = await copy.lay(COPY, { code: one, packages: null, keep: [name('kept'), name('never')], tmp, ...more });
      return typeof laid === 'string' ? laid : laid.kept;
    };
    const works = async (job?: number) => { await copy.hands(COPY, job); await puts(copy.where(COPY), { 'kept/x': 'made' }); await copy.back(COPY); };
    assert.equal(await lay(), undefined, 'nobody was here');
    await works(397);
    assert.deepEqual(await lay(), { of: 397, folders: ['kept'] });
    await works();
    assert.deepEqual(await lay(), { of: null, folders: ['kept'] }, 'a job without a number');
    for (const prepares of [false, true]) {
      await works(398);
      await copy.note(COPY, 'with this');
      assert.deepEqual([await lay({ clean: true, prepares }), await copy.noted(COPY), (await lies(copy.where(COPY)))['kept/x']], [undefined, null, undefined], 'clean');
      assert.equal(await lay(), undefined, 'and nothing came back');
    }
    assert.equal(await lay({ keep: [name('src')], clean: true }), undefined, 'what the commit brings is of no earlier job');
  });

  about('counts nothing that a preparation has made as left by an earlier job', async ({ one, bundle, puts }, copy, tmp) => {
    await takes(copy, one, bundle(one));
    const keep = [name('kept'), name('node_modules')];
    const lay = async (prepares = true) => { const laid = await copy.lay(COPY, { code: one, packages: null, keep, tmp, prepares }); return typeof laid === 'string' ? laid : laid.kept; };
    const works = async (job: number, files: Lies) => { await copy.hands(COPY, job); await puts(copy.where(COPY), files); };
    await lay();
    await works(397, { 'node_modules/a/index.js': 'a', 'node_modules/b/index.js': 'b' });
    assert.equal(await copy.made(COPY, keep), null);
    await copy.back(COPY);
    assert.equal(await lay(), undefined, 'only the preparation made something');
    await works(397, { 'kept/x': 'built' });
    await copy.back(COPY);
    assert.deepEqual(await lay(false), { of: 397, folders: ['kept'] }, 'a job without a preparation is told the same');
    assert.deepEqual(await lay(), { of: 397, folders: ['kept'] });
    await works(398, { 'node_modules/c/index.js': 'c' });
    assert.deepEqual(await copy.made(COPY, keep), { of: 397, folders: ['kept'] }, 'it ran anew and passed over what the command had built');
    await copy.back(COPY);
    await works(398, { 'node_modules/.cache/x': 'built' });
    await copy.back(COPY);
    assert.deepEqual(await lay(), { of: 398, folders: ['kept', 'node_modules'] }, 'a command left something beside what was prepared');
    await copy.hands(COPY, 399);
    await puts(copy.where(COPY), { 'kept/x': 'made anew' });
    await copy.made(COPY, keep);
    await copy.back(COPY);
    assert.deepEqual(await lay(), { of: 399, folders: ['node_modules'] }, 'what a preparation makes anew is its own');
  });

  about('keeps no folder that may be half changed, unless a preparation follows that makes it right', async ({ one, bundle, puts, lies }, copy, tmp) => {
    await takes(copy, one, bundle(one));
    const lay = (prepares: boolean) => copy.lay(COPY, { code: one, packages: null, keep: [name('kept')], tmp, prepares });
    const isThere = async () => (await lies(copy.where(COPY)))['kept/x'] !== undefined;
    const half = async () => { await lay(true); await copy.hands(COPY); await puts(copy.where(COPY), { 'kept/x': 'half' }); };
    await half();
    await lay(false);
    assert.equal(await isThere(), false, 'nobody gave it back');
    await half();
    await copy.back(COPY);
    await lay(false);
    assert.equal(await isThere(), true, 'it was given back');
    for (const gives of [true, false]) {
      await half();
      await lay(true);
      assert.equal(await isThere(), true, 'a preparation follows');
      if (gives) await copy.back(COPY);
      await lay(false);
      assert.equal(await isThere(), gives, 'the preparation decides, and not the lay before it');
    }
  });

  about('lays packages that lie in several folders, beside the files of the project', async ({ one, bundle, archive, lies, puts, loses }, copy, tmp) => {
    await takes(copy, one, bundle(one));
    const packages = { 'node_modules/a.js': 'a', 'src/node_modules/b.js': 'b', 'web/app/node_modules/c.js': 'c' };
    await fetches(copy, SUM, await archive(packages));
    await fetches(copy, OTHER_SUM, await archive({ 'src/node_modules/d.js': 'd' }));
    const lay = async (sum: typeof SUM | null) => { await copy.lay(COPY, { code: one, packages: sum, keep: [], tmp }); return lies(copy.where(COPY)); };
    const plain = await lay(null);
    for (const turn of [1, 2]) {
      assert.deepEqual(await lay(SUM), sorted({ ...plain, ...packages }), `turn ${turn}`);
      await puts(copy.where(COPY), { 'web/app/left.js': 'left by a job' });
    }
    await loses(COPY, 'src/node_modules');
    assert.deepEqual(await lay(SUM), sorted({ ...plain, ...packages }), 'a job has thrown one of them away');
    assert.deepEqual(await lay(OTHER_SUM), sorted({ ...plain, 'src/node_modules/d.js': 'd' }));
    // A job that names no packages, and keeps the folder in which they lay, may do there what it likes.
    await copy.lay(COPY, { code: one, packages: null, keep: [name('src/node_modules')], tmp });
    await puts(copy.where(COPY), { 'src/node_modules/d.js': 'its own' });
    assert.deepEqual(await lay(OTHER_SUM), sorted({ ...plain, 'src/node_modules/d.js': 'd' }), 'after a job without packages');
    assert.deepEqual(await lay(null), plain);
    // The project keeps the folder in which the packages come to lie.
    const keeps = async (packages: typeof SUM | null) => { await copy.lay(COPY, { code: one, packages, keep: [name('src/node_modules')], tmp }); return lies(copy.where(COPY)); };
    await keeps(null);
    await puts(copy.where(COPY), { 'src/node_modules/d.js': 'its own', 'src/node_modules/e.js': 'its own' });
    assert.deepEqual(await keeps(OTHER_SUM), sorted({ ...plain, 'src/node_modules/d.js': 'd' }));
  });

  about('lays packages beside the files of the project, however their archive names the folders', async ({ one, other, bundle, archive, lies }, copy, tmp) => {
    await takes(copy, one, bundle(one));
    await takes(copy, other, bundle(other, one));
    const packages = { 'src/a.ts': 'of the packages', 'src/lib/node_modules/c.js': 'c', 'src/node_modules/b.js': 'b' };
    await fetches(copy, SUM, await archive(packages, ['src']));
    await fetches(copy, OTHER_SUM, await archive({ 'src/node_modules/d.js': 'd', 'src/node_modules/e.js': 'e' }, ['src/node_modules/d.js', 'src']));
    const lay = async (code: Code, sum: typeof SUM | null) => { await copy.lay(COPY, { code: { ...code, brought: null }, packages: sum, keep: [], tmp }); return lies(copy.where(COPY)); };
    const [plain, theirs] = [await lay(one, null), { ...packages, 'src/a.ts': 'a' }];
    for (const turn of [1, 2]) assert.deepEqual(await lay(one, SUM), sorted({ ...plain, ...theirs }), `turn ${turn}`);
    assert.deepEqual(await lay(one, OTHER_SUM), sorted({ ...plain, 'src/node_modules/d.js': 'd', 'src/node_modules/e.js': 'e' }), 'it names a file first, and then the folder around it');
    // A commit without this folder, and all of it is that of the packages.
    const without = { ...other, work: other.brought as Code['work'], head: other.brought as Code['work'], branches: [] };
    for (const turn of [1, 2]) {
      assert.deepEqual(await lay(without, SUM), sorted({ '0/probe.sh*': 'probe', ...packages }), `turn ${turn} without it`);
      assert.deepEqual(await lay(one, SUM), sorted({ ...plain, ...theirs }), `turn ${turn} with it again`);
    }
    assert.deepEqual(await lay(one, null), plain);
  });

  about('tidies the others when something goes wrong at one, looks at each again before it goes, and says what went wrong', async ({ one, bundle, archive, passes, now, worker }, copy, tmp) => {
    const [first, used, last] = [COPY, SECOND, mark('e29d03f6')];
    await takes(copy, one, bundle(one));
    await fetches(copy, SUM, await archive({ 'node_modules/b.js': 'b' }));
    const what = { code: one, packages: null, keep: [], tmp };
    for (const which of [first, used, last]) { await copy.lay(which, what); passes(1); }
    await copy.drop(RUN);
    passes(8 * 24 * HOUR);
    const tidies = worker();
    await tidies.begin(NEXT);
    const goes: string[] = [];
    await assert.rejects(tidies.tidy(now(), async (folder) => {
      goes.push(folder.split('/').at(-1) as string);
      if (goes.length > 1) return;
      // Meanwhile another worker uses the next one, and is done with it.
      const other = worker();
      await other.lay(used, { ...what, tmp });
      await other.drop(RUN);
      throw new Error('it does not go');
    }, nobody), /it does not go/);
    assert.deepEqual(goes, [first, last]);
    assert.equal(await tidies.hasPackages(SUM), false, 'and what comes after the copies');
    const again: string[] = [];
    await tidies.tidy(now(), async (folder) => { again.push(folder.split('/').at(-1) as string); }, nobody);
    assert.deepEqual(again, [first]);
    await tidies.drop(NEXT);
  });

  about('keeps a copy in which containers can wait until somebody has asked Docker, and for no longer than a week', async ({ one, bundle, passes, now, worker }, copy, tmp) => {
    await takes(copy, one, bundle(one));
    const what = { code: one, packages: null, keep: [], tmp };
    const [first, used, last] = [mark('a0000001'), mark('a0000002'), mark('a0000003')];
    for (const which of [first, used, last]) { await copy.lay(which, what); assert.equal(await copy.mayHaveContainers(which), 'kept'); passes(1); }
    await copy.lay(COPY, what);
    await copy.drop(RUN);
    const tidied = async (how: string) => {
      const [goes, other]: [string[], Copy] = [[], worker()];
      await other.begin(NEXT);
      await other.tidy(now(), async (folder, mayHaveContainers) => { goes.push(`${folder.split('/').at(-1)} ${mayHaveContainers}`); return mayHaveContainers ? how : 'done'; }, nobody);
      await other.drop(NEXT);
      return goes;
    };
    const asked = (...some: readonly (typeof COPY)[]) => some.map((one) => `${one} ${one !== COPY}`);
    passes(25 * HOUR);
    assert.deepEqual(await tidied('could not ask'), asked(first, used, COPY), 'nobody waits for it a third time, and one without containers waits for nothing');
    assert.deepEqual(await tidied('could not ask'), asked(first, used));
    passes(6 * 24 * HOUR);
    assert.deepEqual(await tidied('could not ask'), asked(first, used));
    passes(24 * HOUR);
    assert.deepEqual(await tidied('could not ask'), asked(first, used), 'after a week they go without an answer');
    assert.deepEqual(await tidied('could not ask'), asked(last));
    assert.deepEqual(await tidied('could not ask'), []);
    // Whoever has the name next has had no Docker yet.
    const next = worker();
    await next.begin(RUN);
    await takes(next, one, bundle(one));
    await next.lay(last, what);
    await next.drop(RUN);
    passes(25 * HOUR);
    assert.deepEqual(await tidied('done'), [`${last} false`]);
  });

  const GB = 1024 ** 3;
  /** Lays so many copies one after the other, each as a job of its own would, and says what each tidying has taken. */
  async function laidCopies({ one, bundle, passes, now, worker, weighs }: Computer, copy: Copy, tmp: string, weights: readonly number[]) {
    await takes(copy, one, bundle(one));
    const marks = weights.map((_, at) => mark(`b00000${String(at).padStart(2, '0')}`));
    for (const [at, which] of marks.entries()) { await copy.lay(which, { code: one, packages: null, keep: [], tmp }); weighs(which, (weights[at] as number) * GB); passes(1_000); }
    await copy.drop(RUN);
    const tidies = async (ended: typeof COPY | null = null) => {
      const [gone, other]: [number[], Copy] = [[], worker()];
      await other.tidy(now(), async (folder) => { gone.push(marks.indexOf(folder.split('/').at(-1) as typeof COPY)); }, nobody, undefined, ended);
      return gone;
    };
    return { marks, tidies };
  }

  about('takes the copies that were used longest ago while all of them take more than six gigabytes', async (computer, copy, tmp) => {
    const { tidies } = await laidCopies(computer, copy, tmp, [3, 2, 2, 2]);
    assert.deepEqual([await tidies(), await tidies()], [[0], []]);
  });

  about('keeps the copy that was used last and the one on which a job has just ended, however much they take', async (computer, copy, tmp) => {
    const { marks, tidies } = await laidCopies(computer, copy, tmp, [7, 1, 8]);
    assert.deepEqual(await tidies(marks[0] as typeof COPY), [1]);
    assert.deepEqual(await tidies(), [0]);
  });

  about('takes no copy that a job has, also when the rest does not fit without it', async (computer, copy, tmp) => {
    const { marks, tidies } = await laidCopies(computer, copy, tmp, [5, 4, 3]);
    const busy = computer.worker();
    await busy.begin(NEXT);
    assert.equal(await busy.picks(marks[0] as typeof COPY), marks[0]);
    assert.deepEqual(await tidies(), [1]);
    await busy.drop(NEXT);
    assert.deepEqual(await tidies(), [0]);
  });

  about('takes no more for room when a second tidying begins while the first is at it', async (computer, copy, tmp) => {
    const { marks } = await laidCopies(computer, copy, tmp, [2.5, 2.5, 2.5]);
    const gone: string[] = [];
    const goes = async (folder: string) => { gone.push(folder.split('/').at(-1) as string); };
    await computer.worker().tidy(computer.now(), async (folder) => {
      await goes(folder);
      if (gone.length === 1) await computer.worker().tidy(computer.now(), goes, nobody);
    }, nobody);
    assert.deepEqual(gone, [marks[0]]);
  });

  about('takes after a day when nobody can say what is free, tidies the rest too, and then says so', async (computer, copy, tmp) => {
    await takes(copy, computer.one, computer.bundle(computer.one));
    await fetches(copy, SUM, await computer.archive({ 'node_modules/b.js': 'b' }));
    await copy.lay(COPY, { code: computer.one, packages: SUM, keep: [], tmp });
    await copy.drop(RUN);
    computer.passes(8 * 24 * HOUR);
    computer.leaves(NaN);
    const gone: string[] = [];
    const tidies = computer.worker();
    await assert.rejects(tidies.tidy(computer.now(), async (folder) => { gone.push(folder); }, nobody), /nobody can say/);
    assert.deepEqual([gone.length, await tidies.hasPackages(SUM)], [1, false]);
  });

  about('keeps what a copy takes, and measures it anew only after another job', async (computer, copy, tmp) => {
    const { marks, tidies } = await laidCopies(computer, copy, tmp, [1, 1]);
    const [first] = marks as [typeof COPY];
    assert.deepEqual(await tidies(), []);
    computer.weighs(first, 9 * GB);
    assert.deepEqual(await tidies(), []);
    const next = computer.worker();
    const begun = await next.begin(RUN);
    assert.ok(typeof begun !== 'string');
    await takes(next, computer.one, computer.bundle(computer.one));
    await next.lay(first, { code: computer.one, packages: null, keep: [], tmp: begun.tmp });
    await next.hands(first);
    computer.passes(1_000);
    await next.drop(RUN);
    assert.deepEqual(await tidies(), [1], 'it is the one used last now, and the other one makes room');
  });

  about('measures some of the copies that have no size in each tidying, those used last first', async (computer, copy, tmp) => {
    const { tidies } = await laidCopies(computer, copy, tmp, Array.from({ length: 14 }, () => 1));
    // The ten used last are measured first, and of them the four used longest ago make room. Then the other four are measured.
    assert.deepEqual([await tidies(), await tidies(), await tidies()], [[4, 5, 6, 7], [0, 1, 2, 3], []]);
  });

  about('takes a copy six hours after its last job while less than forty gigabytes are free, and after a day with more', async (computer, copy, tmp) => {
    const { tidies } = await laidCopies(computer, copy, tmp, [1]);
    computer.leaves(40 * GB);
    computer.passes(7 * HOUR);
    assert.deepEqual(await tidies(), []);
    computer.leaves(40 * GB - 1);
    assert.deepEqual(await tidies(), [0]);
  });

  about('counts the hours of a copy from the end of its last job', async (computer, copy, tmp) => {
    await takes(copy, computer.one, computer.bundle(computer.one));
    await copy.lay(COPY, { code: computer.one, packages: null, keep: [], tmp });
    await copy.hands(COPY);
    computer.passes(23 * HOUR);
    await copy.drop(RUN);
    computer.passes(23 * HOUR);
    const gone: string[] = [];
    const tidies = () => computer.worker().tidy(computer.now(), async (folder) => { gone.push(folder); }, nobody);
    await tidies();
    assert.deepEqual(gone, []);
    computer.passes(HOUR);
    await tidies();
    assert.equal(gone.length, 1);
  });

  about('makes room on a full disk, although it finds none for itself', async ({ full }) => {
    assert.deepEqual(await full(), [['no-room', []], ['no-room', [COPY, SECOND]], ['begun', []]]);
  }, { small: true });

  about('leaves a run alone whose worker holds it, also when the computer has slept and another job is over before that worker says a word', async ({ one, bundle, passes, now, tmps, puts, lies, worker }, copy, tmp) => {
    await takes(copy, one, bundle(one));
    await copy.lay(COPY, { code: one, packages: null, keep: [], tmp });
    await puts(tmp, { 'half-done': 'x' });
    passes(30 * 24 * HOUR);
    const other = worker();
    assert.ok(typeof await other.begin(NEXT) !== 'string');
    passes(2_000);
    const goes: string[] = [];
    await other.drop(NEXT);
    await other.tidy(now(), async (folder) => { goes.push(folder); }, nobody);
    assert.deepEqual([goes, await tmps(), await lies(tmp), (await copy.has(one.store, 9)).length], [[], 1, { 'half-done': 'x' }, 1]);
  });

  about('deletes a run whose worker is gone only when the system shows no program of it', async ({ one, bundle, killedIn, now, passes, tmps, worker }, copy) => {
    await takes(copy, one, bundle(one));
    await copy.drop(RUN);
    const tmp = await killedIn(RUN);
    assert.equal(await worker().begin(RUN), 'taken', 'and the name with it');
    passes(30 * 24 * HOUR);
    const other = worker();
    await other.begin(NEXT);
    const asked: string[] = [];
    const tidied = async (shows: 'yes' | 'no' | 'could not ask') => { await other.tidy(now(), async () => {}, async (run, its) => { asked.push(`${run} ${its === tmp}`); return shows; }); return [await tmps(), (await other.has(one.store, 9)).length]; };
    assert.deepEqual([await tidied('yes'), await tidied('could not ask')], [[2, 1], [2, 1]]);
    assert.deepEqual(await tidied('no'), [1, 0], 'and nobody else needs its history');
    assert.deepEqual(asked, Array(3).fill(`${RUN} true`));
    assert.deepEqual(await tidied('no'), [1, 0]);
    assert.equal(asked.length, 3, 'nothing of it is left to ask for');
  });

  about('a run that leaves nothing has its history, its packages and its copy for itself, and all of it goes with the run', async ({ one, bundle, archive, lies, tmps, worker }, copy) => {
    await takes(copy, one, bundle(one));
    const alone = worker();
    const begun = await alone.begin(NEXT, true);
    assert.ok(typeof begun !== 'string');
    assert.deepEqual([await alone.has(one.store, 9), await alone.hasPackages(SUM)], [[], false], 'what others have is not for it');
    assert.equal(await alone.gather(NEXT, bundle(one)), 'whole');
    assert.equal(await alone.take(NEXT, one), 'taken');
    assert.equal(await alone.gather(NEXT, await archive({ 'node_modules/b.js': 'b' })), 'whole');
    assert.equal(await alone.takePackages(NEXT, SUM), 'taken');
    const laid = await alone.lay(NEXT, { code: one, packages: SUM, keep: [], tmp: begun.tmp });
    assert.deepEqual(laid, { folder: alone.where(NEXT) });
    assert.match(alone.where(NEXT), new RegExp(`/runs/${NEXT}/`));
    const files = await lies(alone.where(NEXT));
    assert.deepEqual([files['src/a.ts'], files['node_modules/b.js']], ['a', 'b']);
    assert.deepEqual([await copy.hasPackages(SUM), (await copy.sums(NEXT, [name('src/a.ts')]))[0]], [false, null], 'nor has anybody else what is its own');
    const goes: string[] = [];
    await alone.mayHaveContainers(NEXT);
    const where = alone.where(NEXT);
    await alone.drop(NEXT, async (folder, mayHaveContainers) => { goes.push(`${folder} ${mayHaveContainers}`); });
    assert.deepEqual([goes, await lies(where).catch(() => ({})), await tmps(), await copy.has(one.store, 9)], [[`${where} true`], {}, 1, [one.work]]);
  });

  about('of a run with a door to Docker everything ends first, and it is asked for until that is done and nobody else has the copy', async ({ one, bundle, now, worker, tmps }, copy) => {
    await copy.drop(RUN);
    const [killed, clears] = [worker(), worker()];
    const begun = await killed.begin(NEXT);
    assert.ok(typeof begun === 'object');
    await killed.gather(NEXT, bundle(one));
    await killed.take(NEXT, one);
    await killed.lay(NEXT, { code: one, packages: null, keep: [], tmp: begun.tmp });
    assert.equal(await killed.notesDoor(NEXT, { copy: NEXT, folder: null }), 'kept');
    // Its worker could not hear from Docker, so it leaves the rest to whoever clears.
    await killed.drop(NEXT, undefined, async () => 'could not ask');
    const asks = async (how: 'done' | 'could not ask') => {
      const heard: (LeftRun & { readonly tmps: number })[] = [];
      const said = await clears.clear(now(), async () => 'done', async () => 'no', async (left) => { heard.push({ ...left, tmps: await tmps() }); return how; });
      return { said, heard };
    };
    const left = { run: NEXT, copy: copy.where(NEXT), folder: null, tmp: begun.tmp, isTaken: false };
    const flat = ({ noted, run, isTaken }: LeftRun) => { const { began = 0, ...rest } = noted ?? {}; return { run, isTaken, ...rest, isPast: began > 0 && began <= now() }; };
    const first = await asks('could not ask');
    assert.deepEqual([first.said, first.heard.map(flat)], ['left', [{ ...left, isPast: true }]]);
    const other = worker();
    const its = await other.begin(SECOND);
    assert.ok(typeof its === 'object');
    await other.lay(NEXT, { code: one, packages: null, keep: [], tmp: its.tmp });
    const taken = await asks('done');
    assert.deepEqual([taken.said, taken.heard.map(({ isTaken }) => isTaken)], ['left', [true]], 'one that waits in the copy may still be there');
    await other.drop(SECOND);
    const last = await asks('done');
    assert.deepEqual([last.said, last.heard.map(({ isTaken }) => isTaken)], ['cleared', [false]]);
    assert.deepEqual(await asks('done'), { said: 'cleared', heard: [] });
  });

  about('a run in the folder of a person says which one it was', async ({ now, worker }, copy) => {
    await copy.drop(RUN);
    const killed = worker();
    await killed.begin(NEXT);
    await killed.notesDoor(NEXT, { copy: null, folder: '/srv/person/a "b"' });
    await killed.drop(NEXT, undefined, async () => 'could not ask');
    const heard: LeftRun[] = [];
    assert.equal(await worker().clear(now(), async () => 'done', async () => 'no', async (left) => { heard.push(left); return 'done'; }), 'cleared');
    assert.deepEqual(heard.map(({ noted, isTaken }) => [noted?.copy, noted?.folder, isTaken]), [[null, '/srv/person/a "b"', false]]);
  });

  about('what a worker leaves that was ended by force is cleared without the next job, and its containers are asked for until somebody answers', async ({ one, bundle, killedIn, now, passes, lies, tmps, worker }, copy) => {
    await copy.drop(RUN);
    const killed = () => killedIn(NEXT, { code: one, packages: null, keep: [], tmp: '', bytes: bundle(one) });
    await killed();
    const other = worker();
    const clears = (docker: 'done' | 'could not ask', shows: 'yes' | 'no') => { const asked: string[] = []; return other.clear(now(), async (folder, mayHaveContainers) => { asked.push(`${folder} ${mayHaveContainers}`); return docker; }, async () => shows).then((how) => ({ how, asked })); };
    assert.deepEqual([await clears('done', 'yes'), await tmps()], [{ how: 'left', asked: [] }, 1], 'one of its programs still runs');
    const { how, asked: [first = ''] } = await clears('could not ask', 'no');
    assert.match(first, new RegExp(`^/.*/${NEXT} true$`));
    const folder = first.split(' ')[0] as string;
    assert.deepEqual([how, await lies(folder).catch(() => ({})), await tmps()], ['left', {}, 0], 'the code goes all the same');
    const beside = Object.keys(await lies(folder.slice(0, folder.lastIndexOf('/'))).catch(() => ({})));
    assert.deepEqual(beside.filter((file) => !file.endsWith('.containers')), [], 'nor does a list of its files stay');
    assert.deepEqual(await clears('done', 'no'), { how: 'cleared', asked: [first] });
    assert.deepEqual(await clears('done', 'no'), { how: 'cleared', asked: [] });
    await killed();
    assert.equal((await clears('could not ask', 'no')).how, 'left');
    passes(6 * 24 * HOUR);
    assert.equal((await clears('could not ask', 'no')).how, 'left');
    passes(2 * 24 * HOUR);
    assert.deepEqual([(await clears('could not ask', 'no')).how, await clears('done', 'no')], ['cleared', { how: 'cleared', asked: [] }], 'nobody waits longer than a week for a Docker that is gone');
  });

  about('asked for once more, packages stay another week', async ({ archive, passes, now, worker }, copy) => {
    await fetches(copy, SUM, await archive({ 'node_modules/b.js': 'b' }));
    passes(8 * 24 * HOUR);
    const other = worker();
    await other.begin(NEXT);
    assert.equal(await other.hasPackages(SUM), true);
    await other.tidy(now(), async () => {}, nobody);
    assert.equal(await other.hasPackages(SUM), true);
    await other.drop(NEXT);
  });

  about('lays nothing any more once it was told to stop', async ({ one, bundle }, copy, tmp) => {
    await takes(copy, one, bundle(one));
    copy.stop();
    assert.equal(await copy.lay(COPY, { code: one, packages: null, keep: [], tmp }), 'no-code');
    await copy.drop(RUN);
  });
}

contract('simulated', async () => invented(copyOf), false);
contract('real', (t) => onDisk(t, copiesIn), NOT_REAL);
after(putAway);

/** A run with the code of a job, whose worker is gone. */
const dead = async ({ one, bundle, killedIn }: Computer, run: typeof RUN) => killedIn(run, { code: one, packages: null, keep: [], tmp: '', bytes: bundle(one) });
const real = (what: string, does: (t: TestContext) => Promise<void>) => test(`real run/copy: ${what}`, { skip: NOT_REAL }, does);

real('writes only the files that differ, so a build sees what has really changed', async (t) => {
  const { one, other, bundle, puts, worker } = await onDisk(t, copiesIn);
  const copy = worker();
  const { tmp } = await copy.begin(RUN) as { tmp: string };
  await takes(copy, other, bundle(other));
  await takes(copy, one, nothing);
  await copy.lay(COPY, { code: one, packages: null, keep: [], tmp });
  const at = async (file: string) => (await stat(`${copy.where(COPY)}/${file}`, { bigint: true })).mtimeNs;
  const before = [await at('package-lock.json'), await at('src/a.ts'), await at('src/run.sh')];
  await puts(copy.where(COPY), { 'src/run.sh*': 'changed by a job' });
  await copy.lay(COPY, { code: other, packages: null, keep: [], tmp });
  assert.equal(await at('package-lock.json'), before[0]);
  assert.notEqual(await at('src/a.ts'), before[1]);
  assert.notEqual(await at('src/run.sh'), before[2]);
});

real('lays a copy anew whose Git is broken, and keeps the folders that stay', async (t) => {
  const { one, bundle, puts, lies, worker } = await onDisk(t, copiesIn);
  const copy = worker();
  const { tmp } = await copy.begin(RUN) as { tmp: string };
  await takes(copy, one, bundle(one));
  const what = { code: one, packages: null, keep: [name('node_modules')], tmp };
  await copy.lay(COPY, what);
  const laid = await lies(copy.where(COPY));
  for (const broken of [{ '.git/index.lock': '' }, { '.git': 'a file' }, { '../c07be1d4.index.lock': '' }, { '../c07be1d4.index': 'nonsense' }, { '../c07be1d4.laid': 'nonsense\n\n\n' }, { '.git/HEAD': 'nonsense' }, { '.git/config': '[core]\n\tbare = true\n\thooksPath = /srv\n' }]) {
    if ('.git' in broken) await rm(`${copy.where(COPY)}/.git`, { recursive: true });
    await puts(copy.where(COPY), { 'node_modules/x.js': 'stays', ...broken });
    assert.deepEqual(await copy.lay(COPY, what), { folder: copy.where(COPY), kept: { of: null, folders: ['node_modules'] } }, JSON.stringify(broken));
    assert.deepEqual(await lies(copy.where(COPY)), { ...Object.fromEntries(Object.entries(laid).filter(([one]) => one < 'n')), 'node_modules/x.js': 'stays', ...Object.fromEntries(Object.entries(laid).filter(([one]) => one > 'n')) });
  }
});

real('heeds no setting of Git that a job has left in its home or in its copy', async (t) => {
  const { one, other, bundle, puts, lies, worker } = await onDisk(t, copiesIn);
  const copy = worker();
  const { tmp } = await copy.begin(RUN) as { tmp: string };
  await takes(copy, other, bundle(other));
  await takes(copy, one, nothing);
  const [home, mine] = [`${copy.where(COPY)}/../..`, copy.where(COPY)];
  const lay = (code: typeof one) => copy.lay(COPY, { code, packages: null, keep: [], tmp });
  await lay(other);
  const wanted = await lies(mine);
  const planted = '[core]\n\tautocrlf = true\n';
  for (const [where, files] of [[home, { '.gitconfig': planted }], [mine, { '.git/config': planted }], [mine, { '.git/info/attributes': '* text eol=crlf\n' }]] as const) {
    await lay(one);
    await puts(where, files);
    // It holds line ends and is written anew, so other ones would show.
    await puts(mine, { '.gitignore': 'changed' });
    assert.deepEqual(await lay(other), { folder: mine });
    assert.deepEqual(await lies(mine), wanted, Object.keys(files).join());
  }
});

real('deletes the folders of a run also when a job has closed them', async (t) => {
  const { puts, tmps, worker } = await onDisk(t, copiesIn);
  const copy = worker();
  const { tmp } = await copy.begin(RUN) as { tmp: string };
  assert.equal((await stat(tmp)).mode & 0o777, 0o700, 'nobody else can look into it');
  await puts(tmp, { 'a/b/c': 'x' });
  await closes(`${tmp}/a/b`);
  await closes(`${tmp}/a`);
  await copy.drop(RUN);
  assert.equal(await tmps(), 0);
});

real('has the folder of its copies for itself again, whatever rights a job has given it', async (t) => {
  const { one, bundle, worker, home } = await onDisk(t, copiesIn);
  const copy = worker();
  const { tmp } = await copy.begin(RUN) as { tmp: string };
  await takes(copy, one, bundle(one));
  for (const mode of [0o500, 0o777]) {
    await chmod(`${home}/copies`, mode);
    assert.deepEqual(await copy.lay(COPY, { code: one, packages: null, keep: [], tmp }), { folder: copy.where(COPY) }, mode.toString(8));
    assert.equal((await stat(`${home}/copies`)).mode & 0o777, 0o700, mode.toString(8));
  }
});

real('writes nothing through a link that a job has put in the place of a folder', async (t) => {
  const { one, bundle, worker, home, lies, nests } = await onDisk(t, copiesIn);
  const copy = worker();
  const { tmp } = await copy.begin(RUN) as { tmp: string };
  await takes(copy, one, bundle(one));
  const mine = copy.where(COPY);
  const lay = () => copy.lay(COPY, { code: one, packages: null, keep: [], tmp });
  await lay();
  const wanted = await lies(mine);
  // Somebody else's repository, with changes that are in no commit.
  await mkdir(`${home}/copies/theirs/work`, { recursive: true });
  await nests(mark('theirs'), 'work');
  const theirs = `${home}/theirs`;
  await rename(`${home}/copies/theirs/work`, theirs);
  const all = async () => (await readdir(theirs, { recursive: true })).toSorted();
  const before = await all();
  for (const [at, to] of [[mine, theirs], [`${mine}/.git`, `${theirs}/.git`], [`${mine}/.git/objects`, `${theirs}/.git/objects`], [`${mine}/.git/refs`, `${theirs}/.git/refs`], [`${mine}/src`, theirs], [`${home}/copies`, theirs]] as const) {
    await rm(at, { recursive: true });
    await symlink(to, at);
    assert.deepEqual(await lay(), { folder: mine }, at.slice(home.length));
    assert.deepEqual([await all(), await lies(mine)], [before, wanted], at.slice(home.length));
  }
  assert.equal(await readFile(`${theirs}/in-it.txt`, 'utf8'), 'its own');
});

real('empties the place of another repository in a commit', async (t) => {
  const { module, bundle, worker, puts, lies } = await onDisk(t, copiesIn);
  const copy = worker();
  const { tmp } = await copy.begin(RUN) as { tmp: string };
  await takes(copy, module, bundle(module));
  const lay = (keep: readonly string[]) => copy.lay(COPY, { code: module, packages: null, keep: keep.map(name), tmp });
  await lay([]);
  await puts(copy.where(COPY), { 'module/left.txt': 'left by a job' });
  await lay(['module']);
  assert.equal((await lies(copy.where(COPY)))['module/left.txt'], 'left by a job');
  await lay([]);
  assert.equal((await lies(copy.where(COPY)))['module/left.txt'], undefined);
  assert.deepEqual(await readdir(`${copy.where(COPY)}/module`), []);
});

real('has a store that lacks a file brought anew for the next job', async (t) => {
  const { one, bundle, worker, home } = await onDisk(t, copiesIn);
  const copy = worker();
  const { tmp } = await copy.begin(RUN) as { tmp: string };
  await takes(copy, one, bundle(one));
  await lacks(home, one, 'src/a.ts');
  assert.equal((await copy.has(one.store, 9)).length, 1);
  const lay = () => copy.lay(COPY, { code: one, packages: null, keep: [], tmp });
  assert.equal(await lay(), 'no-code');
  assert.deepEqual(await copy.has(one.store, 9), []);
  await takes(copy, one, bundle(one));
  assert.deepEqual(await lay(), { folder: copy.where(COPY) });
});

real('the first jobs of a project that begin at once each find its store whole', async (t) => {
  const { one, bundle, worker, home } = await onDisk(t, copiesIn);
  for (const round of ['a', 'b', 'c']) {
    const all = await Promise.all(Array.from({ length: 6 }, async (_, nth) => {
      const [copy, run] = [worker(), given(isMark, `${round}${nth}`)];
      await copy.begin(run);
      assert.equal((await copy.has(one.store, 9)).every((commit) => [one.work, one.head].includes(commit)), true);
      await copy.gather(run, bundle(one));
      return copy.take(run, one);
    }));
    assert.deepEqual(all, Array(6).fill('taken'));
    assert.deepEqual((await readdir(`${home}/stores`)).toSorted(), [one.store, `${one.store}.used`]);
    await rm(`${home}/stores`, { recursive: true });
  }
});

real('a store comes to its place in one move, and one that another worker was stopped in the middle of is filled up', async (t) => {
  const { one, bundle, worker, home } = await onDisk(t, copiesIn);
  const takes = async (run: string) => {
    const [copy, mark] = [worker(), given(isMark, run)];
    await copy.begin(mark);
    await copy.gather(mark, bundle(one));
    return copy.take(mark, one);
  };
  assert.equal(await takes('first'), 'taken');
  assert.equal((await readdir(`${home}/runs/first`)).includes('store'), false, 'the whole of it has gone to its place, and nothing of it is left behind');
  // Git holds this while it writes the settings, and leaves it there when it is ended.
  await rm(`${home}/stores`, { recursive: true });
  await mkdir(`${home}/stores/${one.store}`, { recursive: true });
  await writeFile(`${home}/stores/${one.store}/config.lock`, '');
  assert.equal(await takes('second'), 'taken');
});

real('brings the history again that a job has cut off, and an object that it has thrown away', async (t) => {
  const { other, bundle, worker, head } = await onDisk(t, copiesIn);
  const copy = worker();
  const { tmp } = await copy.begin(RUN) as { tmp: string };
  await takes(copy, other, bundle(other));
  // No branch asks for the oldest commit by its name.
  const code = { ...other, branches: [] };
  const [mine, lay] = [copy.where(COPY), () => copy.lay(COPY, { code, packages: null, keep: [], tmp })];
  await lay();
  assert.equal(await isWhole(mine), true);
  await shortens(mine);
  assert.deepEqual([await lay(), await isWhole(mine), (await head(COPY)).head], [{ folder: mine }, true, other.head], 'cut off');
  await rm(`${mine}/.git/objects/pack`, { recursive: true });
  assert.deepEqual([await lay(), await isWhole(mine)], [{ folder: mine }, true], 'without its packs');
});

real('takes no setting of a store for the files of a copy', async (t) => {
  for (const what of ['another content', 'line ends', 'a program'] as const) {
    const { other, bundle, worker, lies, home } = await onDisk(t, copiesIn);
    const copy = worker();
    const { tmp } = await copy.begin(RUN) as { tmp: string };
    await takes(copy, other, bundle(other));
    await sets(home, other, what);
    assert.deepEqual(await copy.lay(COPY, { code: other, packages: null, keep: [], tmp }), { folder: copy.where(COPY) });
    const { 'src/a.ts': a, '.gitignore': ignored } = await lies(copy.where(COPY));
    assert.deepEqual([a, ignored], ['another a', 'dist\nnode_modules\n'], what);
  }
});

real('gives the folders of the project the rights of new ones again', async (t) => {
  const { one, bundle, worker, puts } = await onDisk(t, copiesIn);
  const copy = worker();
  const { tmp } = await copy.begin(RUN) as { tmp: string };
  await takes(copy, one, bundle(one));
  const [mine, lay] = [copy.where(COPY), () => copy.lay(COPY, { code: one, packages: null, keep: [name('kept')], tmp })];
  const rights = async (folder: string) => ((await stat(`${mine}/${folder}`)).mode & 0o7777).toString(8);
  await lay();
  await puts(mine, { 'kept/x': 'x' });
  await chmod(`${mine}/kept`, 0o711);
  for (const mode of [0o555, 0o700, 0o777]) {
    await chmod(`${mine}/src`, mode);
    await lay();
    assert.equal(await rights('src'), '755', `it had ${mode.toString(8)}`);
    if (mode !== 0o555) assert.equal(await rights('kept'), '711', 'a folder that stays is left as it is');
    await chmod(`${mine}/kept`, 0o711);
  }
});

real('lays the code of a repository whose commits have the longer numbers', async (t) => {
  const { one, other, bundle, worker, lies, head } = await onDisk(t, copiesIn, 'sha256');
  assert.equal(other.work.length, 64);
  const copy = worker();
  const { tmp } = await copy.begin(RUN) as { tmp: string };
  assert.equal(await takes(copy, one, bundle(one)), 'taken');
  assert.equal(await takes(copy, other, bundle(other, one)), 'taken');
  for (const code of [one, other, other]) {
    assert.deepEqual(await copy.lay(COPY, { code, packages: null, keep: [], tmp }), { folder: copy.where(COPY) });
    assert.equal((await head(COPY)).head, code.head);
  }
  assert.equal((await lies(copy.where(COPY)))['src/a.ts'], 'another a');
});

real('keeps no link in the place of a folder that stays when it lays a copy anew', async (t) => {
  const { one, bundle, worker, home } = await onDisk(t, copiesIn);
  const copy = worker();
  const { tmp } = await copy.begin(RUN) as { tmp: string };
  await takes(copy, one, bundle(one));
  const what = { code: one, packages: null, keep: [name('node_modules')], tmp };
  await copy.lay(COPY, what);
  await copy.note(COPY, 'prepared');
  await mkdir(`${home}/theirs`);
  await writeFile(`${home}/theirs/x.js`, 'theirs');
  await symlink(`${home}/theirs`, `${copy.where(COPY)}/node_modules`);
  await writeFile(`${copy.where(COPY)}.index`, 'nonsense');
  assert.deepEqual(await copy.lay(COPY, what), { folder: copy.where(COPY) });
  assert.deepEqual([(await readdir(copy.where(COPY))).includes('node_modules'), await copy.noted(COPY), await readdir(`${home}/theirs`)], [false, null, ['x.js']]);
});

real('a link in the place of a folder that stays goes at each lay when it leads out and is in no commit, and the copy is prepared anew', async (t) => {
  const { one, bundle, worker, home } = await onDisk(t, copiesIn);
  const copy = worker();
  const { tmp } = await copy.begin(RUN) as { tmp: string };
  await takes(copy, one, bundle(one));
  const at = copy.where(COPY);
  await mkdir(`${home}/theirs/node_modules`, { recursive: true });
  await writeFile(`${home}/theirs/node_modules/x.js`, 'theirs');
  const lay = (keep: readonly string[], code = one) => copy.lay(COPY, { code, packages: null, keep: keep.map(name), tmp, prepares: true });
  const ways: readonly (readonly [keep: string, link: string, leads: string, stays: boolean])[] = [
    ['node_modules', 'node_modules', `${home}/theirs/node_modules`, false], ['node_modules/', 'node_modules', '../../theirs/node_modules', false], ['node_modules', 'node_modules', `${home}/nowhere`, false], ['node_modules', 'node_modules', 'node_modules', false],
    ['web/node_modules', 'web', `${home}/theirs`, false], ['node_modules', 'node_modules', 'src', true],
  ];
  for (const [keep, link, leads, stays] of ways) {
    await lay([keep]);
    await copy.back(COPY);
    await copy.note(COPY, 'prepared');
    await symlink(leads, `${at}/${link}`);
    assert.deepEqual(await lay([keep]), { folder: at });
    assert.deepEqual([(await readdir(at)).includes(link), await copy.noted(COPY)], stays ? [true, 'prepared'] : [false, null], `${link} -> ${leads}`);
    await rm(`${at}/${link}`, { force: true });
  }
  assert.deepEqual(await readdir(`${home}/theirs/node_modules`), ['x.js']);

  // As an older version has taken it into the picture, and as Git has it when the project tracks it.
  const store = `${home}/stores/${one.store}`;
  const git = (args: readonly string[], input = '') => execFileSync('git', ['-C', store, ...args], { input, env: { ...process.env, GIT_AUTHOR_NAME: 'a', GIT_AUTHOR_EMAIL: 'a@example.com', GIT_COMMITTER_NAME: 'a', GIT_COMMITTER_EMAIL: 'a@example.com' } }).toString();
  const leads = git(['hash-object', '-w', '--stdin'], `${home}/theirs/node_modules`).trim();
  const tree = git(['mktree'], `${git(['ls-tree', one.work])}120000 blob ${leads}\tnode_modules\n`).trim();
  const linked = { ...one, work: given(isCommitNumber, git(['commit-tree', tree, '-p', one.head, '-m', 'linked']).trim()) };
  for (const turn of [1, 2]) {
    await lay(['node_modules'], linked);
    await copy.back(COPY);
    assert.ok((await readdir(at)).includes('node_modules'), `${turn}`);
    if (turn === 1) await copy.note(COPY, 'prepared'); else assert.equal(await copy.noted(COPY), 'prepared', 'a link of the commit is code');
  }
  assert.deepEqual(await lay(['node_modules']), { folder: at });
  assert.deepEqual([(await readdir(at)).includes('node_modules'), await copy.noted(COPY), await readdir(`${home}/theirs/node_modules`)], [false, null, ['x.js']]);
});

real('a link in the place of a folder that stays goes at once when what it leads to goes with the rest that a job has made', async (t) => {
  const { one, bundle, worker } = await onDisk(t, copiesIn);
  const copy = worker();
  const { tmp } = await copy.begin(RUN) as { tmp: string };
  await takes(copy, one, bundle(one));
  const at = copy.where(COPY);
  for (const keep of [['node_modules'], ['node_modules', 'dist']]) {
    const lay = () => copy.lay(COPY, { code: one, packages: null, keep: keep.map(name), tmp, prepares: true });
    await lay();
    await copy.back(COPY);
    await copy.note(COPY, 'prepared');
    await mkdir(`${at}/dist/node_modules`, { recursive: true });
    await writeFile(`${at}/dist/node_modules/x.js`, 'x');
    await symlink('dist/node_modules', `${at}/node_modules`);
    assert.deepEqual(await lay(), { folder: at });
    const stays = keep.includes('dist');
    assert.deepEqual([(await readdir(at)).includes('node_modules'), await copy.noted(COPY)], stays ? [true, 'prepared'] : [false, null], keep.join());
  }
});

real('lays packages again in whose place a job has put a link that leads out or to nothing', async (t) => {
  const { one, bundle, worker, archive, home } = await onDisk(t, copiesIn);
  const copy = worker();
  const { tmp } = await copy.begin(RUN) as { tmp: string };
  await takes(copy, one, bundle(one));
  await fetches(copy, SUM, await archive({ 'node_modules/a.js': 'a', 'web/node_modules/b.js': 'b' }));
  await mkdir(`${home}/theirs`);
  await writeFile(`${home}/theirs/x.js`, 'theirs');
  const at = copy.where(COPY);
  const lay = () => copy.lay(COPY, { code: one, packages: SUM, keep: [], tmp });
  await lay();
  for (const leads of [`${home}/theirs`, `${home}/nowhere`, 'dist/node_modules']) {
    await writeFile(`${at}/web/node_modules/mark`, 'left by a job');
    await mkdir(`${at}/dist/node_modules`, { recursive: true });
    await rm(`${at}/node_modules`, { recursive: true });
    await symlink(leads, `${at}/node_modules`);
    assert.deepEqual(await lay(), { folder: at });
    assert.deepEqual([(await lstat(`${at}/node_modules`)).isDirectory(), await readdir(`${at}/node_modules`), (await readdir(`${at}/web/node_modules`)).toSorted()], [true, ['a.js'], ['b.js', 'mark']], leads);
  }
  assert.deepEqual(await readdir(`${home}/theirs`), ['x.js']);
});

real('puts no packages through a link that leads out of the copy', async (t) => {
  const { one, bundle, worker, archive, home } = await onDisk(t, copiesIn);
  const copy = worker();
  const { tmp } = await copy.begin(RUN) as { tmp: string };
  await takes(copy, one, bundle(one));
  await fetches(copy, SUM, await archive({ 'web/node_modules/a.js': 'a' }));
  await mkdir(`${home}/theirs`);
  const lay = (keep: string[]) => copy.lay(COPY, { code: one, packages: SUM, keep: keep.map(name), tmp });
  await lay([]);
  await rm(`${copy.where(COPY)}/web`, { recursive: true });
  await symlink(`${home}/theirs`, `${copy.where(COPY)}/web`);
  assert.deepEqual([await lay([]), (await stat(`${copy.where(COPY)}/web/node_modules/a.js`)).isFile()], [{ folder: copy.where(COPY) }, true], 'the link is no part of the project and goes');
  await rm(`${copy.where(COPY)}/web`, { recursive: true });
  await symlink(`${home}/theirs`, `${copy.where(COPY)}/web`);
  // The project says that it stays.
  assert.deepEqual([await lay(['web']), await readdir(`${home}/theirs`)], [{ folder: copy.where(COPY) }, []]);
  assert.deepEqual(await readdir(`${copy.where(COPY)}/web/node_modules`), ['a.js'], 'the copy is laid anew, without the link');
});

real('takes a lock in whose place somebody has put something else, and trusts nothing of its copy', async (t) => {
  const { one, bundle, worker, puts, lies, passes, now, home } = await onDisk(t, copiesIn);
  const copy = worker();
  const { tmp } = await copy.begin(RUN) as { tmp: string };
  await takes(copy, one, bundle(one));
  const what = { code: one, packages: null, keep: [name('kept')], tmp };
  const at = `${home}/copies/${COPY}.lock`;
  const odd: Readonly<Record<string, () => Promise<unknown>>> = {
    'a folder': () => mkdir(`${at}/x`, { recursive: true }), 'a pipe': async () => { execFileSync('mkfifo', [at]); }, 'a link': () => symlink('/dev/null', at),
    'another file': () => writeFile(at, 'nonsense '.repeat(1_000)), 'a broken one': async () => { await rename(`${at}.was`, at); await writeFile(at, (await readFile(at)).fill(0x55, 100)); },
    'one that nobody may change': async () => { await rename(`${at}.was`, at); await chmod(at, 0o400); },
  };
  for (const [kind, places] of Object.entries(odd)) for (const does of ['lays', 'tidies']) {
    const before = worker();
    await before.lay(COPY, what);
    await before.note(COPY, 'prepared');
    await puts(copy.where(COPY), { 'kept/x': 'of nobody knows whom' });
    await before.drop(NEXT);
    await rename(at, `${at}.was`);
    await places();
    const next = worker();
    if (does === 'lays') {
      assert.deepEqual(await next.lay(COPY, what), { folder: copy.where(COPY) }, kind);
      assert.deepEqual([await next.noted(COPY), (await lies(copy.where(COPY)))['kept/x']], [null, undefined], kind);
      assert.equal(await worker().lay(COPY, what), 'no-code', `${kind}: it is a lock again`);
    } else {
      passes(25 * HOUR);
      await next.begin(NEXT);
      await next.tidy(now(), async () => {}, nobody);
      assert.deepEqual((await readdir(`${home}/copies`)).filter((one) => one === COPY), [], kind);
    }
    await next.drop(NEXT);
  }
});

real('takes a lock beside which a job has put what SQLite would look for, and keeps its copy', async (t) => {
  const { one, bundle, worker, puts, home } = await onDisk(t, copiesIn);
  const copy = worker();
  const { tmp } = await copy.begin(RUN) as { tmp: string };
  await takes(copy, one, bundle(one));
  const what = { code: one, packages: null, keep: [], tmp };
  await copy.lay(COPY, what);
  await copy.note(COPY, 'prepared');
  await puts(`${home}/copies`, { [`${COPY}.lock-journal/x`]: 'x', [`${COPY}.lock-wal/x`]: 'x', [`${COPY}.lock-shm`]: 'x' });
  assert.equal(await worker().lay(COPY, what), 'no-code');
  await copy.drop(RUN);
  const next = worker();
  assert.deepEqual([await next.lay(COPY, what), await next.noted(COPY)], [{ folder: copy.where(COPY) }, 'prepared']);
  await next.drop(NEXT);
  // The first two bytes tell SQLite to keep its locks in a file beside this one, and the other four make it a file that is no lock yet.
  const at = `${home}/copies/${COPY}.lock`;
  await writeFile(at, (await readFile(at)).fill(2, 18, 20).fill(0, 60, 64));
  const last = worker();
  assert.deepEqual(await last.lay(COPY, what), { folder: copy.where(COPY) });
  assert.equal(await worker().lay(COPY, what), 'no-code');
  await last.drop(NEXT);
});

real('unpacks an archive as tar has made it, and nothing beside its place', async (t) => {
  const { one, bundle, worker, odd, lies, home } = await onDisk(t, copiesIn);
  const copy = worker();
  const { tmp } = await copy.begin(RUN) as { tmp: string };
  await takes(copy, one, bundle(one));
  assert.equal(await fetches(copy, SUM, await odd()), 'taken');
  await copy.lay(COPY, { code: one, packages: SUM, keep: [], tmp });
  const files = Object.entries(await lies(copy.where(COPY))).filter(([file]) => file.startsWith('node_modules/'));
  assert.deepEqual(files, [[`node_modules/${'d'.repeat(90)}/${'e'.repeat(120)}.js`, 'long'], ['node_modules/one.js', 'one'], ['node_modules/two.js', 'one']]);
  assert.deepEqual((await readdir(`${home}/packages`, { recursive: true })).filter((file) => file.includes('evil')), []);
});

real('copies packages once, and leaves them where they are for the next job', async (t) => {
  const { one, bundle, worker, archive } = await onDisk(t, copiesIn);
  const copy = worker();
  const { tmp } = await copy.begin(RUN) as { tmp: string };
  await takes(copy, one, bundle(one));
  await fetches(copy, SUM, await archive({ 'node_modules/a.js': 'a' }));
  const lay = async () => { await copy.lay(COPY, { code: one, packages: SUM, keep: [], tmp }); return (await stat(`${copy.where(COPY)}/node_modules/a.js`)).ino; };
  assert.equal(await lay(), await lay());
});

real('passes over a file whose name is no text, and one that lends its rights', async (t) => {
  const { one, bundle, worker, puts } = await onDisk(t, copiesIn);
  const copy = worker();
  const { tmp } = await copy.begin(RUN) as { tmp: string };
  await takes(copy, one, bundle(one));
  await copy.lay(COPY, { code: one, packages: null, keep: [], tmp });
  const at = `${copy.where(COPY)}/report`;
  await puts(at, { a: 'a', 'lends*': 'x' });
  await chmod(`${at}/lends`, 0o4755);
  const latin = Buffer.concat([Buffer.from(`${at}/caf`), Buffer.from([0xe9])]);
  // The disk of a Mac takes no such name.
  if (!IS_MAC) { await writeFile(latin, 'x'); await mkdir(Buffer.concat([latin, Buffer.from('s')])); }
  const packed = await copy.pack(RUN, { copy: COPY, tmp }, [name('report/*')]);
  assert.ok(typeof packed !== 'string');
  assert.deepEqual([packed.files.map((file) => file.name), packed.behind.toSorted()], [['report/a'], [...IS_MAC ? [] : ['report/caf\u{fffd}', 'report/caf\u{fffd}s/'], 'report/lends']]);
});

real('clears all the rest of a dead run and every other one, whatever stands in the place of one thing in its folder', async (t) => {
  const computer = await onDisk(t, copiesIn);
  const { home, worker, now } = computer;
  const spoils: Readonly<Record<string, (at: string) => Promise<unknown>>> = {
    'a socket': async (at) => { const door = createServer(); t.after(() => door.close()); await new Promise<void>((resolve) => { door.listen(at, resolve); }); },
    'a folder': (at) => mkdir(`${at}/in/it`, { recursive: true }),
    'a closed folder': async (at) => { await mkdir(`${at}/in/it`, { recursive: true }); await chmod(at, 0); },
    'a closed file': (at) => writeFile(at, 'closed', { mode: 0 }),
    'a file with nothing in it': (at) => writeFile(at, ''),
    'a pipe': async (at) => { execFileSync('mkfifo', [at]); },
    'a link to itself': (at) => symlink(at, at),
  };
  await dead(computer, NEXT);
  const all = Object.entries(spoils).flatMap(([what, spoil]) => ['asks-docker', 'tmp', 'git', 'own', 'door'].map((name) => ({ what, spoil, name })));
  const runs = await Promise.all(all.map(async ({ spoil, name, ...one }, nth) => {
    const [run, tmp] = [mark(`w7d3n${String(nth).padStart(3, '0')}`), await realpath(await mkdtemp('/tmp/j-'))];
    t.after(() => rm(tmp, { recursive: true, force: true }));
    const folder = `${home}/runs/${run}`;
    await cp(`${home}/runs/${NEXT}`, folder, { recursive: true });
    await writeFile(`${folder}/tmp`, tmp, { mode: 0o600 });
    await rm(`${folder}/${name}`, { recursive: true, force: true });
    await spoil(`${folder}/${name}`);
    return { ...one, name, run, tmp };
  }));
  const asked: LeftRun[] = [];
  const said = await worker().clear(now(), async () => 'done', nobody, async (left) => { asked.push(left); return 'done'; });
  assert.deepEqual([said, await readdir(`${home}/runs`)], ['cleared', []]);
  // Whoever has noted that it asks Docker is asked for, also when nobody can read what the note says.
  assert.deepEqual(asked, runs.filter(({ name }) => name === 'asks-docker').map(({ run }) => ({ run, noted: null, isTaken: false })));
  const stays = await Promise.all(runs.map(({ tmp }) => stat(tmp).then(() => true, () => false)));
  assert.deepEqual(runs.filter((_, nth) => stays[nth]).map(({ name }) => name).filter((name) => name !== 'tmp'), [], 'only of a folder that nobody can name something stays');
});

real('has Docker give back the temporary folder of a run that it cannot delete, at its end and at a later tidying', async (t) => {
  const computer = await onDisk(t, copiesIn);
  const { home, worker, now } = computer;
  // Stands for the files of another account: `rm` gets to the end of this path, and Node does not.
  const shut = (tmp: string) => { execFileSync('sh', ['-c', 'cd "$1" && n=$(printf %0200d 0) && for i in 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16 17 18 19 20 21 22 23 24 25; do mkdir $n && cd -P ./$n || exit 1; done', 'sh', tmp]); t.after(() => { execFileSync('rm', ['-rf', tmp]); }); };
  const asked: string[] = [];
  const docker = (answers: 'done' | 'could not ask') => async (folder: string, mayHaveContainers: boolean, isShut?: boolean) => {
    if (folder.startsWith(home)) return answers;
    asked.push(`${folder} ${mayHaveContainers} ${isShut}`);
    if (answers === 'done') execFileSync('sh', ['-c', 'rm -rf "$1"/0*', 'sh', folder]);
    return answers;
  };
  const runs = async () => (await readdir(`${home}/runs`)).filter((one) => !one.endsWith('.lock'));

  const first = worker();
  const { tmp } = await first.begin(RUN) as { tmp: string };
  shut(tmp);
  await first.drop(RUN, docker('done'));
  assert.deepEqual([asked.splice(0), await runs(), await stat(tmp).then(() => 'there', () => 'gone')], [[`${tmp} true true`], [], 'gone']);

  const left = await dead(computer, NEXT);
  shut(left);
  await worker().tidy(now(), docker('could not ask'), nobody);
  assert.deepEqual([asked.splice(0), await runs()], [[`${left} true true`], [NEXT]], 'all stays for the next tidying');
  await worker().tidy(now(), docker('done'), nobody);
  assert.deepEqual([asked, await runs(), await stat(left).then(() => 'there', () => 'gone')], [[`${left} true true`], [], 'gone']);
});

real('deletes and ends nothing that only a damaged note names, and leaves a lock without a folder for a day', async (t) => {
  const computer = await onDisk(t, copiesIn);
  const { home, worker, now, passes, puts } = computer;
  const theirs = `${home}/theirs`;
  await puts(theirs, { 'a/b': 'stays' });
  await dead(computer, NEXT);
  await writeFile(`${home}/runs/${NEXT}/tmp`, theirs, { mode: 0o600 });
  await writeFile(`${home}/runs/${NEXT}/asks-docker`, JSON.stringify({ began: 1, copy: theirs, folder: null }), { mode: 0o600 });
  await writeFile(`${home}/runs/${SECOND}.lock`, '', { mode: 0o600 });
  const asked: LeftRun[] = [];
  const clears = () => worker().clear(now(), async () => 'done', nobody, async (left) => { asked.push(left); return 'done'; });
  assert.deepEqual([await clears(), await readdir(`${home}/runs`)], ['cleared', [`${SECOND}.lock`]], 'a worker may just be making its folder');
  assert.deepEqual([asked, await readFile(`${theirs}/a/b`, 'utf8')], [[{ run: NEXT, noted: null, isTaken: false }], 'stays']);
  passes(25 * HOUR);
  assert.deepEqual([await clears(), await readdir(`${home}/runs`)], ['cleared', []]);
});

real('takes away all that it can of a dead run when one part stays, and goes on to the next run', async (t) => {
  const computer = await onDisk(t, copiesIn);
  const { home, worker, now, lies } = computer;
  // They have their turn in the order of their names.
  assert.ok(SECOND < NEXT);
  const tmp = await dead(computer, SECOND);
  // Nobody can say the path of the last one, so Node does not get there. `rm` goes step by step.
  execFileSync('sh', ['-c', 'cd "$1" && n=$(printf %0200d 0) && for i in 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16 17 18 19 20 21 22 23 24 25; do mkdir $n && cd -P ./$n || exit 1; done', 'sh', tmp]);
  t.after(() => { execFileSync('rm', ['-rf', tmp]); });
  await dead(computer, NEXT);
  const other = worker();
  await other.tidy(now(), async () => 'done', nobody);
  assert.deepEqual([await readdir(`${home}/runs`).then((all) => all.filter((one) => !one.endsWith('.lock'))), await lies(`${home}/runs/${SECOND}/own`)], [[SECOND], { [`copies/${SECOND}.containers`]: '' }], 'the next one goes in the same tidying');
  assert.equal(await other.clear(now(), async () => 'done', nobody), 'left');
  execFileSync('rm', ['-rf', tmp]);
  assert.deepEqual([await other.clear(now(), async () => 'done', nobody), await readdir(`${home}/runs`)], ['cleared', []]);
});

real('hears of a fault at one run after everything else has gone', async (t) => {
  const computer = await onDisk(t, copiesIn);
  const { home, worker, now, lies } = computer;
  await dead(computer, NEXT);
  await dead(computer, SECOND);
  const breaks = async (folder: string) => { if (folder.includes(NEXT)) throw new Error('nobody knows this one'); return 'done' as const; };
  assert.equal(await worker().clear(now(), breaks, nobody), 'left');
  const left = await readdir(`${home}/runs`);
  assert.deepEqual([left.filter((one) => !one.endsWith('.lock')), await lies(`${home}/runs/${NEXT}/own/copies`)], [[NEXT], { [`${NEXT}.containers`]: '' }]);
  await assert.rejects(worker().tidy(now(), breaks, nobody), /nobody knows this one/);
  assert.equal(await worker().clear(now(), async () => 'done', nobody), 'cleared');
});

test('real run/copy: what a folder takes counts a file with two names once, and follows no link', { skip: NOT_REAL }, async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'takes-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const [in_, out] = [join(root, 'copy'), join(root, 'outside')];
  for (const path of [in_, out]) await mkdir(path);
  await writeFile(join(out, 'big'), Buffer.alloc(1 << 20, 1));
  const alone = await takenBy(in_);
  await writeFile(join(in_, 'one'), Buffer.alloc(1 << 20, 1));
  await link(join(in_, 'one'), join(in_, 'two'));
  await symlink(out, join(in_, 'led'));
  const bytes = await takenBy(in_) - alone;
  assert.ok(bytes >= 1 << 20 && bytes < 3 << 19, `${bytes}`);
});

test('real run/copy: a size that is negative or no number counts as none, and the copy is measured anew', { skip: NOT_REAL }, async (t) => {
  const computer = await onDisk(t, copiesIn);
  const copy = computer.worker();
  const { tmp } = await copy.begin(RUN) as { tmp: string };
  await takes(copy, computer.one, computer.bundle(computer.one));
  await copy.lay(COPY, { code: computer.one, packages: null, keep: [], tmp });
  await copy.drop(RUN);
  const note = `${computer.home}/copies/${COPY}.size`;
  for (const wrong of ['-5', 'much', '']) {
    await writeFile(note, `${wrong} ${computer.now()}`);
    await computer.worker().tidy(computer.now(), async () => {}, nobody);
    assert.match(await readFile(note, 'utf8'), /^\d+ \d+$/, wrong);
  }
});
