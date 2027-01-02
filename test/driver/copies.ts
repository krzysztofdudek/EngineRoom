// Two computers for the contract of run/copy: an invented one, and this one in a folder of its own with an invented repository.
import { spawn } from 'node:child_process';
import { chmod, link, lstat, mkdir, mkdtemp, readdir, readFile, rename, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import type { TestContext } from 'node:test';
import { setTimeout as pause } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';
import type { copyOf } from '../../sim/ports/run/copy.ts';
import { copyAt, emptyShelf, frees, lying, type Bundle, type Commit, type Folder, type LyingCopy, type Packages } from '../../sim/things/shelf.ts';
import { given } from '../../sim/worlds/one-job.ts';
import { IS_MAC, smallDisk } from './system.ts';
import type { Code } from '../../src/passage/offers.ts';
import { takenBy, type copiesIn } from '../../src/run/adapters/copy/git.ts';
import { realClock } from '../../src/shared/adapters/clock/node.ts';
import type { Copy, ToLay } from '../../src/run/ports/copy.ts';
import { isCommitNumber, isFolderName, isMark, type Bytes, type CommitNumber, type Mark } from '../../src/shared/domain/texts.ts';

/** The files of a commit, or what lies in a folder, with their texts. */
export type Lies = Readonly<Record<string, string>>;
export type Worker = Copy;
export type Computer = {
  /** What one worker has. A new one is another worker on the same computer. */
  worker(): Worker;
  passes(ms: number): void;
  /** From now on so many bytes are free on the disk, for whoever asks. With no number nobody can say it. */
  leaves(free: number): void;
  /** From now on whoever measures this copy finds that it takes so many bytes. */
  weighs(copy: Mark, bytes: number): void;
  now(): number;
  /** Two commits with the changes that lay in the folder of the person: `work` stands on `head`. */
  readonly one: Code; readonly other: Code;
  /** What the receiver sends of a job, all of it or only what is missing after the first. */
  bundle(of: Code, after?: Code): Bytes;
  /** `names` are the places that it names outermost, when they are others than the folders of packages in it. */
  archive(files: Lies, names?: readonly string[]): Promise<Bytes>;
  /** The same bytes, but the connection is gone in the middle of them. */
  broken(whole: Bytes): Bytes;
  /** All of it comes, and it is still not what it should be. */
  spoiled(whole: Bytes): Bytes;
  /** What lies below a folder. A program ends with `*`. The folder of Git at its root is left out, and links are. */
  lies(folder: string): Promise<Lies>;
  puts(folder: string, files: Lies): Promise<void>;
  links(path: string, to: string): Promise<void>;
  text(packed: Bytes): Promise<string>;
  /** On which commit a copy stands, and what its branches are. */
  head(copy: Mark): Promise<{ readonly head: string; readonly branches: Lies }>;
  /** What stands in the Git of a copy beside its objects. */
  git(copy: Mark): Promise<Lies>;
  /** Does with the Git of a copy whatever a job may do with it. */
  uses(copy: Mark): Promise<void>;
  /** Makes a repository in this folder of a copy. */
  nests(copy: Mark, folder: string): Promise<void>;
  /** A job closes this folder of a copy, or this one file, to its own account. */
  closes(copy: Mark, folder: string): Promise<void>;
  shuts(copy: Mark, file: string): Promise<void>;
  /** A job deletes this folder of a copy. */
  loses(copy: Mark, folder: string): Promise<void>;
  /** Git cannot say any more what this store holds. */
  damages(store: Mark): Promise<void>;
  /** A worker lays this and is ended while it copies the packages. */
  killed(copy: Mark, what: ToLay): Promise<void>;
  /** A worker begins this run and is ended by force, and this is its temporary folder. With `lays` it has laid that in the folder of the run, for a job with containers. */
  killedIn(run: Mark, lays?: ToLay & { readonly bytes: Bytes }): Promise<string>;
  /** How many temporary folders there are. */
  tmps(): Promise<number>;
  /** What `onFullDisk` finds on a small computer of this kind. */
  full(): Promise<Awaited<ReturnType<typeof onFullDisk>>>;
};

/** What workers hear on a full disk with two copies that nobody has used for a day: one lays a new copy, and two come after each other. */
export async function onFullDisk({ worker, bundle, one, puts, passes, now }: Omit<Computer, 'full'>, fills: () => Promise<void>): Promise<readonly (readonly [begins: string, goes: readonly string[]])[]> {
  const [old, unused, lays] = [['c07be1d4', 'd18cf2e5', 'e29d03f6'].map((text) => given(isMark, text)), given(isMark, 'm4k2x8s1'), given(isMark, 'w7d3n5q2')];
  const [first, second, fresh] = old as [Mark, Mark, Mark];
  const before = worker();
  const { tmp } = await before.begin(unused) as { tmp: string };
  await before.gather(unused, bundle(one));
  await before.take(unused, one);
  const what = { code: one, packages: null, keep: [], tmp };
  for (const copy of [first, second]) { await before.lay(copy, what); await puts(before.where(copy), { large: 'x'.repeat(3_000_000) }); passes(1_000); }
  await before.drop(unused);
  passes(25 * 3_600_000);
  const stays = worker();
  const mine = await stays.begin(lays) as { tmp: string };
  await fills();
  const heard: (readonly [string, readonly string[]])[] = [[String(await stays.lay(fresh, { ...what, tmp: mine.tmp })), []]];
  for (const run of ['a1b2c3d4', 'b2c3d4e5'].map((text) => given(isMark, text))) {
    const next = worker();
    const [begun, gone] = [await next.begin(run), [] as string[]];
    await next.drop(run);
    await next.tidy(now(), async (folder) => { gone.push(folder.split('/').at(-1) as string); }, async () => 'no');
    heard.push([typeof begun === 'string' ? begun : 'begun', gone]);
  }
  await stays.drop(lays);
  return heard;
}

const STORE = given(isMark, '51be09aa');
const FIRST: Lies = { 'package-lock.json': 'locked', 'src/a.ts': 'a', 'src/run.sh*': 'run', '.gitignore': 'dist\nnode_modules\n' };
const SECOND: Lies = { ...FIRST, 'src/a.ts': 'another a', 'src/b c.ts': 'b' };
const WORK: Lies = { ...SECOND, 'src/new.ts': 'in no commit' };
const BROUGHT: Lies = { '0/probe.sh*': 'probe' };

async function all(bytes: Bytes): Promise<Buffer> {
  const out: Uint8Array[] = [];
  for await (const piece of bytes.pieces()) { if (piece === 'gone') throw new Error('it broke off'); out.push(piece); }
  return Buffer.concat(out);
}
const spoiled = (whole: Bytes): Bytes => { const size = Math.ceil(whole.size / 2); return { size, async *pieces() { let left = size; for await (const piece of whole.pieces()) { if (piece === 'gone' || !left) return; yield piece.subarray(0, left); left -= Math.min(left, piece.length); } } }; };
const broken = (whole: Bytes): Bytes => ({ size: whole.size, async *pieces() { for await (const piece of whole.pieces()) { if (piece !== 'gone') yield piece.subarray(0, Math.ceil(piece.length / 2)); break; } yield 'gone'; } });

export function invented(sideOf: typeof copyOf): Computer {
  const shelf = emptyShelf();
  let [now, free] = [1_000_000, Infinity];
  const filesOf = (some: Lies): Folder => new Map(Object.entries(some).map(([name, text]) => [name.replace('*', ''), lying(text, { runs: name.endsWith('*') })]));
  const number = (digit: string) => given(isCommitNumber, digit.repeat(40));
  const commits: Readonly<Record<string, Commit>> = {
    '1': { files: filesOf(FIRST), needs: [] }, '2': { files: filesOf(SECOND), needs: [number('1')] }, '3': { files: filesOf(WORK), needs: [number('2')] }, b: { files: filesOf(BROUGHT), needs: [] },
  };
  const code = (work: string, head: string, brought: string | null, branches: readonly string[]): Code => ({ store: STORE, work: number(work), head: number(head), brought: brought === null ? null : number(brought), branches: branches.map((name) => ({ name: given(isFolderName, name), commit: number('1') })) });
  type Sent = { readonly bundle: Bundle } | Packages | 'spoiled';
  const sent = new Map<Bytes, Sent>();
  const sends = (what: Sent): Bytes => { const bytes: Bytes = { size: 10, async *pieces() { yield new Uint8Array(10); } }; sent.set(bytes, what); return bytes; };
  const digitsOf = ({ work, brought }: Code) => work === number('1') ? ['1'] : ['1', '2', '3', ...brought ? ['b'] : []];
  const folderAt = (path: string): Folder | undefined => copyAt(shelf, path.split('/').at(-1) as Mark)?.files ?? shelf.tmps.get(path);
  const account: Omit<Parameters<typeof sideOf>[0], 'program'> = { shelf, now: () => now, room: () => shelf.copies.size < most, free: () => { if (Number.isNaN(free)) throw new Error('nobody can say what is free'); return free; }, step: async () => {}, async opens(bytes) { const what = sent.get(bytes); for await (const piece of bytes.pieces()) if (piece === 'gone') return 'gone'; return what ?? 'gone'; } };
  const mine = (copy: Mark) => shelf.copies.get(copy) as LyingCopy;
  /** So many copies fill the disk. */
  let most = Infinity;
  const computer: Omit<Computer, 'full'> = {
    one: code('1', '1', null, ['main', 'old/one']), other: code('3', '2', 'b', ['main']),
    worker: () => sideOf({ ...account, program: {} }),
    async killed(copy, what) {
      const is = Promise.withResolvers<void>();
      let steps = 0;
      const program = {};
      void sideOf({ ...account, program, step: (at) => at === 'packages' && (steps += 1) === 5 ? new Promise(() => { is.resolve(); }) : Promise.resolve() }).lay(copy, what);
      await is.promise;
      frees(shelf, program);
    },
    async killedIn(run, lays) {
      const program = {};
      const side = sideOf({ ...account, program });
      const begun = await side.begin(run, lays !== undefined);
      if (lays && typeof begun !== 'string') { await side.gather(run, lays.bytes); await side.take(run, lays.code); await side.mayHaveContainers(run); await side.lay(run, { ...lays, tmp: begun.tmp }); }
      frees(shelf, program);
      return typeof begun === 'string' ? begun : begun.tmp;
    },
    passes(ms) { now += ms; },
    leaves(bytes) { free = bytes; },
    weighs(copy, bytes) { mine(copy).weight = bytes; },
    now: () => now,
    bundle: (of, after) => sends({ bundle: new Map(digitsOf(of).filter((one) => !after || !digitsOf(after).includes(one)).map((one) => [number(one), commits[one] as Commit])) }),
    archive: async (files, names) => sends({ files: filesOf(files), ...names && { names } }),
    broken, spoiled: () => sends('spoiled'),
    lies: async (folder) => Object.fromEntries([...folderAt(folder) ?? []].filter(([, { kind }]) => kind !== 'link').map(([name, { text, runs }]) => [`${name}${runs ? '*' : ''}`, text])),
    async puts(folder, files) { for (const [name, file] of filesOf(files)) folderAt(folder)?.set(name, file); },
    async links(path, to) { const root = [...shelf.tmps.keys(), ...[...shelf.copies.keys()].map((copy) => `/srv/jobs/copies/${copy}`)].find((one) => path.startsWith(`${one}/`)) as string; folderAt(root)?.set(path.slice(root.length + 1), lying(`-> ${to}`, { kind: 'link' })); },
    text: async (packed) => (await all(packed)).toString(),
    async head(copy) { const one = shelf.copies.get(copy); return { head: one?.head ?? '', branches: Object.fromEntries(one?.branches ?? []) }; },
    git: async (copy) => Object.fromEntries([...mine(copy).git].map((one) => [one, 'left'])),
    async uses(copy) { for (const one of ['refs/tags/v1', 'MERGE_HEAD', 'config']) mine(copy).git.add(one); mine(copy).files.set('src/a.ts', lying('in place of a')); },
    async nests(copy, folder) { mine(copy).files.set(`${folder}/.git/HEAD`, lying('ref: refs/heads/main')).set(`${folder}/in-it.txt`, lying('its own')); },
    async closes(copy) { mine(copy).closed = true; },
    async shuts(copy, file) { mine(copy).files.set(file, lying('x', { kind: 'shut' })); },
    async loses(copy, folder) { for (const name of [...mine(copy).files.keys()]) if (name.startsWith(`${folder}/`)) mine(copy).files.delete(name); },
    async damages(store) { (shelf.stores.get(store) as { damaged: boolean }).damaged = true; },
    tmps: async () => shelf.tmps.size,
  };
  return { ...computer, full: () => onFullDisk(computer, async () => { most = shelf.copies.size; }) };
}

/** Runs Git as its own person, with an input, and gives what it printed. */
const git = (folder: string, args: readonly string[], input = ''): Promise<Buffer> => new Promise((resolve, reject) => {
  const who = { GIT_AUTHOR_NAME: 'Ada', GIT_AUTHOR_EMAIL: 'ada@example.com', GIT_COMMITTER_NAME: 'Ada', GIT_COMMITTER_EMAIL: 'ada@example.com', GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' };
  const child = spawn('git', ['-C', folder, ...args], { env: { PATH: process.env.PATH, ...who }, stdio: ['pipe', 'pipe', 'pipe'] });
  const [out, bad]: [Buffer[], Buffer[]] = [[], []];
  child.stdout.on('data', (part: Buffer) => out.push(part));
  child.stderr.on('data', (part: Buffer) => bad.push(part));
  child.once('error', reject);
  child.once('close', (exit) => { if (exit === 0) resolve(Buffer.concat(out)); else reject(new Error(`git ${args.join(' ')}\n${Buffer.concat(bad)}`)); });
  child.stdin.on('error', () => { /* it has ended without reading, and says how */ });
  child.stdin.end(input);
});
async function puts(folder: string, files: Lies) {
  for (const [name, text] of Object.entries(files)) {
    const path = join(folder, name.replace('*', ''));
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, text, { mode: name.endsWith('*') ? 0o755 : 0o644 });
  }
}
async function liesIn(folder: string, below = ''): Promise<Lies> {
  const out: Record<string, string> = {};
  for (const one of (await readdir(join(folder, below), { withFileTypes: true })).toSorted((a, b) => a.name < b.name ? -1 : 1)) {
    const name = `${below}${one.name}`;
    if (name === '.git') continue;
    if (one.isFile() && (await lstat(join(folder, name))).mode % 0o1000 === 0) { out[name] = 'nobody may read it'; continue; }
    if (one.isDirectory()) Object.assign(out, await liesIn(folder, `${name}/`));
    else if (one.isFile()) { const { mode } = await lstat(join(folder, name)); out[`${name}${mode & 0o100 ? '*' : ''}`] = await readFile(join(folder, name), 'utf8'); }
  }
  return out;
}
const inBytes = (bytes: Uint8Array): Bytes => ({ size: bytes.length, async *pieces() { for (let from = 0; from < bytes.length; from += 700) yield bytes.subarray(from, from + 700); } });
/** The repository of the person with its bundles, made once for all tests. Each bundle sets the same refs, so they are made one after the other. */
async function repository(form = 'sha1'): Promise<{ readonly folder: string; readonly one: Code; readonly other: Code; readonly module: Code; readonly bundles: ReadonlyMap<string, Bytes> }> {
  const folder = await mkdtemp(join(tmpdir(), 'person-'));
  await git(folder, ['init', '-q', '-b', 'main', `--object-format=${form}`]);
  async function commit(files: Lies, parent?: string, module?: string): Promise<CommitNumber> {
    await git(folder, ['rm', '-rqf', '--ignore-unmatch', '.']);
    await puts(folder, files);
    await git(folder, ['add', '-Af']);
    if (module) await git(folder, ['update-index', '--add', '--cacheinfo', `160000,${parent},${module}`]);
    const tree = (await git(folder, ['write-tree'])).toString().trim();
    return given(isCommitNumber, (await git(folder, ['commit-tree', tree, ...parent ? ['-p', parent] : []], 'one\n')).toString().trim());
  }
  const first = await commit(FIRST);
  const second = await commit(SECOND, first);
  const work = await commit(WORK, second);
  const brought = await commit(BROUGHT);
  const holds = await commit(FIRST, first, 'module');
  const branch = (name: string) => ({ name: given(isFolderName, name), commit: first });
  const one: Code = { store: STORE, work: first, head: first, brought: null, branches: [branch('main'), branch('old/one')] };
  const other: Code = { store: STORE, work, head: second, brought, branches: [branch('main')] };
  const module: Code = { store: STORE, work: holds, head: holds, brought: null, branches: [] };
  const bundles = new Map<string, Bytes>();
  for (const [of, after] of [[one, undefined], [other, undefined], [other, one], [module, undefined]] as const) {
    const refs = [of.work, ...of.brought ? [of.brought] : []].map((commit, at) => [`refs/sent/${at}`, commit] as const);
    for (const [ref, commit] of refs) await git(folder, ['update-ref', ref, commit]);
    bundles.set(`${of.work} ${after?.work}`, inBytes(await git(folder, ['bundle', 'create', '-q', '-', ...refs.map(([ref]) => ref), ...after ? [`^${after.work}`] : []])));
  }
  return { folder, one, other, module, bundles };
}
const made = new Map<string, ReturnType<typeof repository>>();
/** Goes after the last test of the file. */
export async function putAway(): Promise<void> { for (const one of made.values()) await rm((await one).folder, { recursive: true, force: true }); }

/** `form` is that of the commit numbers: `sha256` makes them 64 digits long. */
export async function onDisk(t: TestContext, sideOf: typeof copiesIn, form = 'sha1'): Promise<Computer & { readonly home: string; readonly module: Code; /** An archive as `tar` makes it, with a second name for a file, a long name, and one that leads up. */ odd(): Promise<Bytes> }> {
  const person = made.get(form) ?? repository(form);
  made.set(form, person);
  const { one, other, module, bundles } = await person;
  const home = await mkdtemp(join(tmpdir(), 'jobs-'));
  let [now, free] = [Date.now(), Infinity];
  const tmps: string[] = [];
  const weights = new Map<string, number>();
  const measure = async (folder: string) => weights.get(folder) ?? takenBy(folder);
  t.after(async () => { for (const path of [home, ...tmps]) await rm(path, { recursive: true, force: true }); });
  const clock = { now: () => now, awake: () => now, ring: realClock.ring };
  const fileAt = async (write: (path: string) => Promise<unknown>): Promise<Bytes> => { const at = join(home, `sent-${now += 1}`); await write(at); const bytes = await readFile(at); await rm(at); return inBytes(bytes); };
  /** The `tar` of a Mac puts a second file beside each that carries something of the system, unless it hears this word. */
  const packs = (args: readonly string[]) => fileAt((at) => new Promise<void>((resolve, reject) => { spawn('tar', ['-czf', at, ...args], { stdio: 'ignore', env: { ...process.env, COPYFILE_DISABLE: '1' } }).once('close', (exit) => exit === 0 ? resolve() : reject(new Error('tar'))); }));
  const inCopy = (copy: Mark, ...names: string[]) => join(home, 'copies', copy, ...names);
  return {
    one, other, module, home,
    async odd() {
      const from = await mkdtemp(join(home, 'packs-'));
      await puts(from, { 'in/node_modules/one.js': 'one', [`in/node_modules/${'d'.repeat(90)}/${'e'.repeat(120)}.js`]: 'long', 'evil.js': 'evil' });
      await link(join(from, 'in/node_modules/one.js'), join(from, 'in/node_modules/two.js'));
      return packs(['-P', '-C', join(from, 'in'), 'node_modules', '../evil.js']);
    },
    async git(copy) {
      const all = async (below: string): Promise<Lies> => Object.assign({}, ...await Promise.all((await readdir(inCopy(copy, '.git', below), { withFileTypes: true })).map(async (it) => {
        const name = `${below}${it.name}`;
        if (/^objects\/([0-9a-f]{2}|pack)$/.test(name)) return {};
        // The index holds the moments of files, and a log that of each line.
        return it.isDirectory() ? all(`${name}/`) : { [name]: name === 'index' ? '' : (await readFile(inCopy(copy, '.git', name), 'utf8')).replaceAll(/> \d+ [+-]\d{4}\t?/g, '> then ') };
      })));
      return all('');
    },
    async uses(copy) {
      const at = inCopy(copy);
      const old = (await git(at, ['rev-parse', 'HEAD:src/a.ts'])).toString().trim();
      const evil = (await git(at, ['hash-object', '-w', '--stdin'], 'in place of a')).toString().trim();
      await git(at, ['replace', old, evil]);
      await git(at, ['tag', 'v1']);
      await puts(at, { 'src/a.ts': 'in place of a' });
      await git(at, ['stash']);
      await git(at, ['config', 'core.autocrlf', 'true']);
      await puts(at, { 'src/a.ts': 'in place of a', '.git/MERGE_HEAD': `${old}\n`, '.git/passed-trees': `${old}\n`, '.git/hooks/post-checkout*': '#!/bin/sh\nexit 1\n', '.git/info/attributes': '* text eol=crlf\n', '.git/objects/info/alternates': '/nowhere\n', '.git/shallow': `${one.head}\n` });
    },
    async nests(copy, folder) { await puts(inCopy(copy, folder), { 'in-it.txt': 'its own' }); await git(inCopy(copy, folder), ['init', '-q', '-b', 'main']); await git(inCopy(copy, folder), ['commit', '-q', '--allow-empty', '-m', 'one']); },
    closes: (copy, folder) => closes(inCopy(copy, folder)),
    shuts: async (copy, file) => { await puts(inCopy(copy), { [file]: 'x' }); await chmod(inCopy(copy, file), 0); },
    loses: (copy, folder) => rm(inCopy(copy, folder), { recursive: true }),
    damages: async (named) => { await writeFile(join(home, 'stores', named, 'HEAD'), ''); },
    async killed(copy, what) {
      const child = spawn(process.execPath, [fileURLToPath(new URL('copy-beside.ts', import.meta.url)), home, copy, JSON.stringify(what)], { stdio: 'inherit' });
      const ended = new Promise((resolve) => { child.once('close', resolve); });
      const [lies, comes] = [inCopy(copy, 'node_modules'), join(home, 'packages', what.packages as string, 'files', 'node_modules')];
      const [first] = await readdir(comes);
      const wanted = await readFile(join(comes, first as string, 'index.js'), 'utf8');
      // Some of the new ones are there, and not all of them.
      while (child.exitCode === null && await readFile(join(lies, first as string, 'index.js'), 'utf8').catch(() => '') !== wanted) await pause(1);
      if (child.exitCode !== null) throw new Error('it was done before anybody could end it');
      child.kill('SIGKILL');
      await ended;
      if ((await readdir(lies)).length === (await readdir(comes)).length) throw new Error('all of them were there already');
    },
    async killedIn(run, lays) {
      const sent = join(home, 'sent-to-killed');
      if (lays) await writeFile(sent, await all(lays.bytes));
      const child = spawn(process.execPath, [fileURLToPath(new URL('copy-beside.ts', import.meta.url)), home, run, ...lays ? ['', sent, JSON.stringify({ ...lays, bytes: undefined })] : []], { stdio: ['ignore', 'pipe', 'inherit'] });
      const tmp = await new Promise<string>((resolve, reject) => { child.stdout.once('data', (said: Buffer) => { resolve(said.toString()); }); child.once('exit', (code) => { reject(new Error(`the worker ended by itself: ${code}`)); }); });
      const ended = new Promise((resolve) => { child.once('close', resolve); });
      child.kill('SIGKILL');
      await ended;
      tmps.push(tmp);
      return tmp;
    },
    worker() {
      const side = sideOf(home, clock, async () => { if (Number.isNaN(free)) throw new Error('nobody can say what is free'); return free; }, measure);
      return { ...side, async begin(run, alone) { const begun = await side.begin(run, alone); if (typeof begun !== 'string') tmps.push(begun.tmp); return begun; } };
    },
    passes(ms) { now += ms; },
    leaves(bytes) { free = bytes; },
    weighs(copy, bytes) { weights.set(`${home}/copies/${copy}`, bytes); },
    now: () => now,
    bundle: (of, after) => bundles.get(`${of.work} ${after?.work}`) as Bytes,
    async archive(files, named) {
      const from = await mkdtemp(join(home, 'packs-'));
      await puts(from, files);
      const names = named ?? [...new Set(Object.keys(files).map((name) => /^(?:.*?\/)??node_modules(?=\/)/.exec(name)?.[0] ?? name.split('/')[0] as string))];
      return packs(['-C', from, ...names]);
    },
    broken, spoiled,
    lies: liesIn, puts,
    async links(path, to) { await mkdir(dirname(path), { recursive: true }); await symlink(to, path); },
    text: async (packed) => gunzipSync(await all(packed)).toString(),
    async head(copy) {
      const at = join(home, 'copies', copy);
      const branches = (await git(at, ['for-each-ref', '--format=%(refname:short) %(objectname)', 'refs/heads/'])).toString().trim().split('\n').filter(Boolean).map((line) => line.split(' '));
      return { head: (await git(at, ['rev-parse', 'HEAD'])).toString().trim(), branches: Object.fromEntries(branches) };
    },
    async tmps() { let sum = 0; for (const path of tmps) try { await lstat(path); sum += 1; } catch { /* it has gone */ } return sum; },
    async full() {
      const small = await mkdtemp(join(home, 'small-'));
      const program = [process.execPath, fileURLToPath(new URL('copy-on-full-disk.ts', import.meta.url))] as const;
      const away = IS_MAC ? await smallDisk(small, 16_384) : async () => {};
      const child = IS_MAC ? spawn(program[0], [program[1]], { stdio: ['ignore', 'pipe', 'inherit'], env: { ...process.env, TMPDIR: small } })
        : spawn('unshare', ['-rm', 'sh', '-c', 'mount -t tmpfs -o size=16m none "$1" && TMPDIR="$1" exec "$2" "$3"', 'sh', small, ...program], { stdio: ['ignore', 'pipe', 'inherit'] });
      let out = '';
      child.stdout.on('data', (part: Buffer) => { out += part; });
      const exit = await new Promise((resolve) => { child.once('close', resolve); });
      await away();
      if (exit !== 0) throw new Error(`the small computer ended with ${exit}`);
      return JSON.parse(out);
    },
  };
}
export const closes = (path: string): Promise<void> => chmod(path, 0o500);

/** Takes one file out of a store that still knows all its commits. */
export async function lacks(home: string, { store, work }: Code, file: string): Promise<void> {
  const at = join(home, 'stores', store);
  const [packs, aside] = [join(at, 'objects', 'pack'), join(home, 'aside')];
  await rename(packs, aside);
  await mkdir(packs);
  for (const name of await readdir(aside)) if (name.endsWith('.pack')) await new Promise<void>((resolve, reject) => {
    const child = spawn('git', ['-C', at, 'unpack-objects', '-q'], { stdio: ['pipe', 'ignore', 'ignore'] });
    child.once('close', (exit) => exit === 0 ? resolve() : reject(new Error('unpack-objects')));
    void readFile(join(aside, name)).then((bytes) => child.stdin.end(bytes));
  });
  const number = (await git(at, ['rev-parse', `${work}:${file}`])).toString().trim();
  await rm(join(at, 'objects', number.slice(0, 2), number.slice(2)));
}

/** What a job leaves that keeps only its newest commit: Git still finds that one, and nothing before it. */
export async function shortens(copy: string): Promise<void> {
  const head = (await git(copy, ['rev-parse', 'HEAD'])).toString();
  await writeFile(join(copy, '.git', 'shallow'), head);
  for (const ref of (await git(copy, ['for-each-ref', '--format=%(refname)'])).toString().split('\n').filter(Boolean)) await git(copy, ['update-ref', '-d', ref]);
  await git(copy, ['read-tree', 'HEAD']);
  await git(copy, ['-c', 'gc.reflogExpire=now', '-c', 'gc.reflogExpireUnreachable=now', 'gc', '-q', '--prune=now']);
}
/** Whether everything that the commits of a copy need is there. */
export const isWhole = (copy: string): Promise<boolean> => git(copy, ['fsck', '--full', '--no-dangling']).then(() => true, () => false);
/** Gives a store settings that change the files of whatever is laid from it: another content, other line ends, or a program of its own. */
export async function sets(home: string, { store, work }: Code, what: 'another content' | 'line ends' | 'a program'): Promise<void> {
  const at = join(home, 'stores', store);
  if (what === 'another content') await git(at, ['replace', (await git(at, ['rev-parse', `${work}:src/a.ts`])).toString().trim(), (await git(at, ['hash-object', '-w', '--stdin'], 'not what the person has')).toString().trim()]);
  if (what === 'line ends') await git(at, ['config', 'core.autocrlf', 'true']);
  if (what === 'a program') { await git(at, ['config', 'filter.x.smudge', 'echo changed']); await puts(at, { 'info/attributes': '*.ts filter=x\n' }); }
}
