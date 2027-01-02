// Two computers of a person for the contracts of `code`: an invented one, and this one in a folder of its own with invented repositories.
import { spawn } from 'node:child_process';
import { chmod, lstat, mkdir, mkdtemp, readdir, readFile, readlink, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import type { TestContext } from 'node:test';
import type { cardsIn } from '../../sim/ports/code/cards.ts';
import type { folderOn } from '../../sim/ports/code/folder.ts';
import { commit, filesBelow, isIgnored, linesBack, personOf, treeOf, type Person } from '../../sim/things/person.ts';
import { given } from '../../sim/worlds/one-job.ts';
import type { cardsOn } from '../../src/code/adapters/cards/disk.ts';
import type { foldersOf } from '../../src/code/adapters/folder/git.ts';
import type { Cards } from '../../src/code/ports/cards.ts';
import type { Folder } from '../../src/code/ports/folder.ts';
import { isCommitNumber, isWholePath, type CommitNumber, type WholePath } from '../../src/shared/domain/texts.ts';

/** Files with their texts. A name that ends with `*` can be run. */
export type Lies = Readonly<Record<string, string>>;
export type Computer = {
  readonly folder: Folder;
  /** Reads the cards and the rest below `config`, and `config/secrets.env`. */
  readonly cards: Cards;
  /** A name below the home of the person, or with `/` in front one outside of it. */
  path(name: string): WholePath;
  puts(files: Lies): Promise<void>;
  links(name: string, to: string): Promise<void>;
  deletes(name: string): Promise<void>;
  shuts(name: string): Promise<void>;
  /** A repository in this folder, without a commit. */
  repository(name: string, remotes?: Readonly<Record<string, string>>): Promise<void>;
  /** Commits all that lies there, and gives the number of the commit and that of its tree. */
  commits(name: string): Promise<{ readonly commit: CommitNumber; readonly tree: CommitNumber }>;
  /** A further working copy of a repository that has a commit, as `git worktree add` makes one. */
  copies(name: string, of: string): Promise<void>;
  /** A repository that goes on from the last commit of another one, without its files. */
  grows(name: string, from: string, remotes: Readonly<Record<string, string>>): Promise<void>;
  branches(name: string, branch: string): Promise<void>;
  /** `git add -f` for a file that a `.gitignore` names. */
  stages(name: string, file: string): Promise<void>;
  /** What the person has set for SSH: this name stands for that host. */
  hosts(name: string, real: string): Promise<void>;
  /** This file changes after each of the first looks at it. */
  changes(name: string, times: number): Promise<void>;
  /** All that Git and the disk hold of a folder. */
  untouched(name: string): Promise<string>;
  /** The files of a commit, out of a store that took these bundles one after the other. */
  unpacks(files: readonly string[], of: CommitNumber): Promise<Lies>;
};

export function invented(sideOf: typeof folderOn, cardsOf: typeof cardsIn): Computer & { readonly person: Person } {
  const person = personOf();
  const path = (name: string) => given(isWholePath, (name.startsWith('/') ? name : `/home/alice/${name}`).replace(/\/$/, ''));
  const at = (name: string) => person.repositories.get(path(name)) as NonNullable<ReturnType<Person['repositories']['get']>>;
  const all = (name: string) => filesBelow(person, path(name), (file) => !isIgnored(person, path(name), file));
  let left = 0;
  return {
    person, folder: sideOf(person), cards: cardsOf(person, { areas: [path('config/areas'), path('config/older')], projects: path('config/projects'), secrets: [path('config/secrets.env')] }), path,
    async puts(files) { for (const [name, text] of Object.entries(files)) person.files.set(path(name.replace(/\*$/, '')), { text, ...name.endsWith('*') && { runs: true } }); },
    async links(name, to) { person.files.set(path(name), { text: '', leads: to }); },
    async deletes(name) { for (const file of [...person.files.keys()]) if (file === path(name) || file.startsWith(`${path(name)}/`)) person.files.delete(file); },
    async shuts(name) { person.files.set(path(name), { text: '', shut: true }); },
    async repository(name, remotes = {}) { person.repositories.set(path(name), { head: null, branch: 'main', branches: new Map(), remotes: Object.entries(remotes), staged: new Set() }); },
    async commits(name) {
      const one = at(name);
      one.head = commit(person, all(name), one.head);
      if (one.branch) one.branches.set(one.branch, one.head);
      return { commit: one.head, tree: treeOf(all(name)) };
    },
    async copies(name, of) {
      const its = at(of);
      person.repositories.set(path(name), { ...its, branch: name.replaceAll('/', '-'), staged: new Set(), main: path(of) });
      for (const [file, thing] of its.head ? person.commits.get(its.head)?.files ?? [] : []) person.files.set(`${path(name)}/${file}`, thing);
    },
    async grows(name, from, remotes) { await this.repository(name, remotes); at(name).head = at(from).head; },
    async branches(name, branch) { const one = at(name); if (one.head) one.branches.set(branch, one.head); },
    async stages(name, file) { at(name).staged.add(file); },
    async hosts(name, real) { person.hosts.set(name, real); },
    async changes(name, times) { left = times; person.meanwhile = () => { if (left > 0) { left -= 1; person.files.set(path(name), { text: `change ${left}` }); } }; },
    async untouched(name) { return JSON.stringify([at(name), [...at(name).branches], [...filesBelow(person, path(name))]]); },
    async unpacks(files, of) {
      const has = new Set(files.flatMap((file) => person.bundles.get(file) ?? []));
      if ([...linesBack(person, [of])].some((one) => !has.has(one))) throw new Error('something of the history is missing');
      return Object.fromEntries([...person.commits.get(of)?.files ?? []].map(([name, { text, runs, leads }]) => [`${name}${runs ? '*' : ''}`, leads === undefined ? text : `-> ${leads}`]));
    },
  };
}

const WHO = { GIT_AUTHOR_NAME: 'Alice', GIT_AUTHOR_EMAIL: 'alice@example.com', GIT_COMMITTER_NAME: 'Alice', GIT_COMMITTER_EMAIL: 'alice@example.com', GIT_CONFIG_NOSYSTEM: '1' };
/** Git has the disk take each pack for good before it goes on. No test cuts the power, and on a slow disk that is what they would wait for. */
const HASTY = { GIT_CONFIG_COUNT: '1', GIT_CONFIG_KEY_0: 'core.fsync', GIT_CONFIG_VALUE_0: 'none' };
export type RealComputer = Computer & { readonly root: string; git(name: string, args: readonly string[]): Promise<string>; /** What the person has set for all repositories. */ sets(text: string): Promise<void>; lies(path: string): Promise<Lies>; shutsCache(): Promise<void> };

export async function onDisk(t: TestContext, sideOf: typeof foldersOf, cardsOf: typeof cardsOn): Promise<RealComputer> {
  const root = await realpath(await mkdtemp(join(tmpdir(), 'alice-')));
  t.after(async () => { await run('chmod', ['-R', 'u+rwX', root]); await rm(root, { recursive: true, force: true }); });
  const place = (name: string) => join(root, name.startsWith('/') ? '' : 'home', name).replace(/\/$/, '');
  const path = (name: string) => given(isWholePath, place(name));
  const PATH = `${root}/bin:${process.env.PATH}`;
  const env = { PATH, HOME: join(root, 'home'), ...WHO, ...HASTY };
  const run = (program: string, args: readonly string[]): Promise<string> => new Promise((resolve, reject) => {
    const child = spawn(program, args, { env, stdio: ['ignore', 'pipe', 'pipe'] });
    let [out, bad] = ['', ''];
    child.stdout.setEncoding('utf8').on('data', (part: string) => { out += part; });
    child.stderr.setEncoding('utf8').on('data', (part: string) => { bad += part; });
    child.once('error', reject);
    child.once('close', (exit) => { if (exit === 0) resolve(out); else reject(new Error(`${program} ${args.join(' ')}\n${bad}`)); });
  });
  const git = (name: string, args: readonly string[]) => run('git', ['-C', path(name), ...args]);
  const program = async (name: string, text: string) => { await writeFile(join(root, 'bin', name), `#!/bin/sh\n${text}\n`, { mode: 0o755 }); };
  await mkdir(join(root, 'bin'));
  await mkdir(path(''), { recursive: true });
  const hosts: string[] = [];
  /** Never the settings of whoever runs this. */
  const says = () => program('ssh', `case "$3" in\n${hosts.join('\n')}\n*) echo "hostname $3";;\nesac`);
  await says();
  const real = (await run('sh', ['-c', 'command -v git'])).trim();
  const lies = async (at: string, below = ''): Promise<Lies> => {
    const out: Record<string, string> = {};
    for (const one of (await readdir(join(at, below), { withFileTypes: true })).toSorted((a, b) => a.name < b.name ? -1 : 1)) {
      const name = `${below}${one.name}`;
      if (one.isDirectory()) Object.assign(out, await lies(at, `${name}/`));
      else if (one.isSymbolicLink()) out[name] = `-> ${await readlink(join(at, name))}`;
      else if (one.isFile()) { const { mode } = await lstat(join(at, name)); out[`${name}${mode & 0o100 ? '*' : ''}`] = await readFile(join(at, name), 'latin1'); }
    }
    return out;
  };
  const cache = given(isWholePath, join(root, 'cache'));
  const computer: RealComputer = {
    root, path, git, lies,
    // At its limit a look says no, and that would prove nothing. Here the runner has the only limit.
    folder: sideOf(cache, { PATH, HOME: join(root, 'home'), ...HASTY }, 60 * 60_000),
    cards: cardsOf({ areas: [path('config/areas'), path('config/older')], projects: path('config/projects'), secrets: [path('config/secrets.env')] }),
    async puts(files) { for (const [name, text] of Object.entries(files)) { const at = place(name.replace(/\*$/, '')); await mkdir(dirname(at), { recursive: true }); await writeFile(at, text, { mode: name.endsWith('*') ? 0o755 : 0o644 }); } },
    async links(name, to) { await mkdir(dirname(path(name)), { recursive: true }); await symlink(to, path(name)); },
    deletes: (name) => rm(path(name), { recursive: true }),
    async shuts(name) { await mkdir(dirname(path(name)), { recursive: true }); await writeFile(path(name), 'x'); await chmod(path(name), 0); },
    async repository(name, remotes = {}) { await mkdir(path(name), { recursive: true }); await git(name, ['init', '-q', '-b', 'main']); for (const [one, url] of Object.entries(remotes)) await git(name, ['remote', 'add', one, url]); },
    async commits(name) {
      await git(name, ['add', '-A']);
      await git(name, ['commit', '-q', '--allow-empty', '-m', 'one']);
      const [number = '', tree = ''] = (await git(name, ['rev-parse', 'HEAD', 'HEAD^{tree}'])).split('\n');
      return { commit: given(isCommitNumber, number), tree: given(isCommitNumber, tree) };
    },
    async copies(name, of) { await git(of, ['worktree', 'add', '-q', '-b', name.replaceAll('/', '-'), path(name)]); },
    async grows(name, from, remotes) { await computer.repository(name, remotes); await git(name, ['fetch', '-q', path(from), 'HEAD']); await git(name, ['update-ref', 'HEAD', 'FETCH_HEAD']); },
    async branches(name, branch) { await git(name, ['branch', branch]); },
    async stages(name, file) { await git(name, ['add', '-f', file]); },
    async hosts(name, to) { hosts.push(`${name}) echo "hostname ${to}";;`); await says(); },
    async changes(name, times) {
      await writeFile(join(root, 'left'), `${times}`);
      // It stands in front of Git and changes the file when Git has just read it.
      await program('git', `PATH='${process.env.PATH}' ${real} "$@"; code=$?\ncase " $* " in *" add "*) left=$(cat '${root}/left'); if [ "$left" -gt 0 ]; then echo $((left - 1)) > '${root}/left'; echo "change $left" > '${path(name)}'; fi;; esac\nexit $code`);
    },
    untouched: async (name) => JSON.stringify(await lies(path(name))),
    async unpacks(files, of) {
      const store = await mkdtemp(join(root, 'store-'));
      const own = ['-c', 'core.autocrlf=false'];
      await run('git', ['init', '-q', '--bare', `--object-format=${of.length === 64 ? 'sha256' : 'sha1'}`, store]);
      for (const file of files) await run('git', ['-C', store, 'bundle', 'unbundle', file]);
      await run('git', ['-C', store, 'rev-list', '--objects', '--quiet', of]);
      const to = await mkdtemp(join(root, 'laid-'));
      await run('git', [...own, `--git-dir=${store}`, `--work-tree=${to}`, 'read-tree', of]);
      await run('git', [...own, `--git-dir=${store}`, `--work-tree=${to}`, 'checkout-index', '-a']);
      return lies(to);
    },
    async sets(text) { await writeFile(join(root, 'home', '.gitconfig'), text); },
    async shutsCache() { await mkdir(cache, { recursive: true }); await chmod(cache, 0o500); },
  };
  return computer;
}
