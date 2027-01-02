// The folder of the person, read with Git. Nothing in it is written, its index included: Git works on a copy of that index and
// puts what it makes into a repository of its own, which lives for one picture. From there the store takes what it lacks.
import { createHash } from 'node:crypto';
import { lstat, readdir, readFile, readlink, realpath, stat } from 'node:fs/promises';
import { copyOne, folder as makes, isNoRoom, move, remove, touch, wholeFolder, write } from '../../../careful/files.ts';
import { lock } from '../../../careful/kept.ts';
import { behind, endsTogether, prints, start, together, type Ended } from '../../../careful/programs.ts';
import { BARE } from '../../../shared/domain/bare.ts';
import { fault } from '../../../shared/domain/fault.ts';
import { filesIn } from '../../../shared/domain/held.ts';
import { isCommitNumber, isFileName, isFolderName, isMark, isWholePath, type CommitNumber, type FileName, type FolderName, type Mark, type WholePath } from '../../../shared/domain/texts.ts';
import { hostOf, withHost } from '../../domain/address.ts';
import type { Note } from '../../domain/found.ts';
import { hasPackages, packagesOf } from '../../domain/packages.ts';
import { ALIKE_FROM } from '../../domain/strangers.ts';
import { isIn } from '../../domain/folders.ts';
import { folderOf, nameOf, staysInside } from '../../domain/paths.ts';
import type { Lying } from '../../domain/whose.ts';
import type { Along, Folder, NotTaken, Part, Repository, Taken, ToTake, Unseen, Where } from '../../ports/folder.ts';
import { LOOK_MOST, looksApart, packsApart } from './asks.ts';
import { filesBelow, repositoriesBelow, type Loose, type Named } from './lying.ts';
import { halfOf, known, looked, packed } from './packages.ts';

const NOTHING = { around: [], outside: [] } as const;
/** A large repository on a slow disk, or one that the store sees for the first time. */
const GIT_MOST = 10 * 60_000;
/** A folder that still changes after so many looks belongs to a program at work. */
const LOOKS_MOST = 5;
const STORES_STAY = 7 * 24 * 3_600_000;
/** So many names go to Git at once. The system takes about two million signs. */
const NAMES_AT_ONCE = 500;
/** So many repositories are asked at once. */
const ASKED_AT_ONCE = 16;
/** What is larger leaves this computer in no picture. */
const ALIKE_TO = 2_000_000_000;
/** What was counted so long ago is counted anew. */
const COUNTED_STAYS = 7 * 24 * 3_600_000;

const codeOf = (error: unknown) => (error as NodeJS.ErrnoException).code ?? '';
const isMissing = (error: unknown) => ['ENOENT', 'ENOTDIR'].includes(codeOf(error));
const isShut = (error: unknown) => ['EACCES', 'EPERM', 'ELOOP', 'EIO', 'ENAMETOOLONG', 'EISDIR', 'EINVAL'].includes(codeOf(error));
/** Nothing can ever stand at such a path. */
const orNoPath = (error: unknown): null => { if (['ENAMETOOLONG', 'ENOTDIR', 'ELOOP'].includes(codeOf(error))) return null; throw error; };
async function there<T>(ask: Promise<T>): Promise<T | 'not there' | 'could not ask'> {
  try { return await ask; } catch (error) { if (isMissing(error)) return 'not there'; if (isShut(error)) return 'could not ask'; throw error; }
}

/** What Git answered when it did not do what it was told. */
class No extends Error { readonly how: Ended; constructor(how: Ended) { super(how.bad); this.how = how; } }
/** Ends the picture with an answer. */
class Stop extends Error { readonly why: NotTaken | 'again'; constructor(why: NotTaken | 'again') { super('stop'); this.why = why; } }
const linesOf = (text: string) => text.split('\n').filter((line) => line !== '');
const namesOf = (text: string) => text.split('\0').filter((name) => name !== '');
const shown = (names: readonly string[]): readonly FileName[] => names.map((name) => name.replace(/\p{Cc}/gu, '?')).filter(isFileName);
const commitOf = (text: string): CommitNumber => { const number = text.trim(); if (!isCommitNumber(number)) throw fault('Git says something else than a number'); return number; };

/** Only what decides which files Git sees and how it stores them comes from the person: their settings, and the programs that these name. */
export type Person = { readonly PATH: string; readonly HOME: string; readonly XDG_CONFIG_HOME?: string };

/** `cache` is where pictures lie until their jobs are over. */
export function foldersOf(cache: WholePath, person: Person): Folder {
  /** All that is started here, all that is being made here, and the notes of the pictures that were made. */
  const [those, works, noted] = [together(), new Set<Promise<unknown>>(), new Set<string>()];
  async function making<T>(does: () => Promise<T>): Promise<T> { const work = does(); works.add(work); try { return await work; } finally { works.delete(work); } }
  const ALWAYS = {
    ...person, LC_ALL: 'C', GIT_OPTIONAL_LOCKS: '0', GIT_NO_REPLACE_OBJECTS: '1', GIT_TERMINAL_PROMPT: '0', GIT_NO_LAZY_FETCH: '1', GIT_DISCOVERY_ACROSS_FILESYSTEM: '1',
    GIT_AUTHOR_NAME: 'lease', GIT_AUTHOR_EMAIL: 'lease@localhost', GIT_COMMITTER_NAME: 'lease', GIT_COMMITTER_EMAIL: 'lease@localhost',
  };
  const SET = [
    'core.hooksPath=/dev/null', 'core.fsmonitor=false', 'core.splitIndex=false', 'core.untrackedCache=false', 'core.trustctime=true', 'core.checkStat=default', 'core.safecrlf=false', 'core.logAllRefUpdates=false',
    'add.ignoreErrors=false', 'advice.addEmbeddedRepo=false', 'gc.auto=0', 'maintenance.auto=false', 'fetch.fsckObjects=false', 'transfer.fsckObjects=false', 'fetch.recurseSubmodules=false', 'fetch.writeCommitGraph=false',
  ].flatMap((one) => ['-c', one]);
  /** What has no repository is taken byte for byte, so nothing that the person has set may change it. */
  const RAW = { GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' };
  const asks = (args: readonly string[], variables: Readonly<Record<string, string>> = {}) => start('git', [...SET, ...args], GIT_MOST, { ...ALWAYS, ...variables }, undefined, those);
  async function git(args: readonly string[], variables: Readonly<Record<string, string>> = {}): Promise<string> { return said(await asks(args, variables)); }
  const said = (how: Ended) => { if (how.code !== 0) throw new No(how); return how.out; };
  /** For what is much work the first time, in a store. It holds nobody up. */
  const gently = (args: readonly string[]) => start(...behind('git', [...SET, ...args]), GIT_MOST, { ...ALWAYS, ...RAW }, undefined, those);
  const at = (store: Mark) => `${cache}/code/${store}`;
  const storeOf = (store: Mark) => `${at(store)}/store.git`;
  /** Its time is that of the picture. A commit in it can have none, so that the same files are the same commit. */
  const takenAt = (store: Mark, picture: Mark) => `${at(store)}/${picture}.taken`;

  /** Answers of Git that are none of those a caller waits for. */
  async function orNot<T>(work: Promise<T>): Promise<T | 'no-room' | 'could not ask'> {
    try { return await work; } catch (error) {
      if (isNoRoom(error) || (error instanceof No && /No space left|Disk quota exceeded/.test(error.how.bad))) return 'no-room';
      if (error instanceof No || isShut(error) || isMissing(error)) return 'could not ask';
      throw error;
    }
  }

  /** The same where nothing is written. */
  async function unlessAsked<T>(work: () => Promise<T>): Promise<T | 'could not ask'> { const got = await orNot(work()); return got === 'no-room' ? 'could not ask' : got; }

  type Beside = Pick<Repository, 'around' | 'outside'>;
  async function repositoryAt(path: WholePath): Promise<Omit<Repository, keyof Beside> | 'no-files' | 'none' | 'could not ask'> {
    const [about, remotes] = await Promise.all([
      asks(['-C', path, 'rev-parse', '--path-format=absolute', '--show-toplevel', '--git-common-dir', '--show-prefix']), asks(['-C', path, 'remote', '-v']),
    ]);
    if (about.code !== 0) {
      if (/must be run in a work tree/.test(about.bad)) return 'no-files';
      return /not a git repository/.test(about.bad) && await above(path) === 'none' ? 'none' : 'could not ask';
    }
    const [top, common, prefix, ...rest] = about.out.split('\n');
    const inside = (prefix ?? '').replace(/\/$/, '');
    const main = common?.endsWith('/.git') ? folderOf(common) : common;
    if (rest.length !== 1 || remotes.code !== 0 || !top || !main || !isWholePath(top) || !isWholePath(main) || !isFolderName(inside)) return 'could not ask';
    const said = await addresses(remotes.out);
    return said === 'could not ask' ? said : { kind: 'repository', top, main, inside, remotes: said };
  }
  /** Out of what `git remote -v` says, the one that counts first. */
  async function addresses(text: string): Promise<readonly string[] | 'could not ask'> {
    const all = await Promise.all(written(text).map(resolved));
    return all.includes('could not ask') ? 'could not ask' : all;
  }
  /** The same as they are written, with whatever name a host has in the SSH settings of this person. */
  function written(text: string): readonly string[] {
    const all = linesOf(text).map((line) => /^(\S+)\t(.*?) ?\((?:fetch|push)\)(?: \[.*\])?$/.exec(line) ?? []);
    const urls = [...new Set(all.map(([, , url = '']) => url))];
    // Without an `origin` nobody says which of several is meant.
    const origin = all.find(([, name]) => name === 'origin')?.[2] ?? (urls.length > 1 ? '' : urls[0]);
    return [...origin === undefined ? [] : [origin], ...urls.filter((url) => url !== origin)];
  }
  /** The host of an address may be a name that only the SSH settings of this person know. */
  async function resolved(url: string): Promise<string> {
    const host = hostOf(url);
    if (host === null) return url;
    const { code, out } = await start('ssh', ['-G', '--', host], 10_000, ALWAYS, undefined, those);
    const [, real] = /^hostname (\S+)$/m.exec(out) ?? [];
    return code === 0 && real ? withHost(url, real) : 'could not ask';
  }
  /** Whether a folder on the way up has something of Git in it. Git itself says "no repository" also when it may not look. */
  async function above(path: string): Promise<'none' | 'some'> {
    for (let one = path; ; one = folderOf(one)) {
      if (await there(lstat(`${one === '/' ? '' : one}/.git`)) !== 'not there') return 'some';
      if (one === '/') return 'none';
    }
  }
  /** `seen` are the folders that were asked already. Two repositories can each say that their files lie in the other one. */
  async function aboveOf(top: WholePath, seen: Set<string>): Promise<Beside | 'could not ask'> {
    const outer = folderOf(top) as WholePath;
    if (top === '/' || seen.has(outer) || await above(outer) === 'none') return NOTHING;
    seen.add(outer);
    const one = await repositoryAt(outer);
    if (one === 'could not ask') return one;
    if (typeof one === 'string') return NOTHING;
    // A repository can say that its files lie in another folder. Then whatever lies around either place says whose they are.
    const further = await beside(one, isIn(outer, one.top) ? [] : [outer], seen);
    return further === 'could not ask' ? further : { around: [...one.remotes, ...further.around], outside: [...new Set([one.top, one.main, ...further.outside])] };
  }
  /** What lies around it, and around the repository itself when this is a further working copy. Each of the two can have addresses of its own. */
  async function beside({ top, main, remotes }: Omit<Repository, keyof Beside>, also: readonly WholePath[] = [], seen = new Set<string>()): Promise<Beside | 'could not ask'> {
    const out: { around: string[]; outside: WholePath[] } = { around: [], outside: [] };
    if (main !== top) {
      const { code, out: text } = await asks(['-C', main, 'remote', '-v']);
      const own = code === 0 ? await addresses(text) : 'could not ask';
      if (own === 'could not ask') return own;
      out.around.push(...own.filter((one) => !remotes.includes(one)));
    }
    for (const way of new Set([top, main, ...also])) {
      const further = await aboveOf(way, seen);
      if (further === 'could not ask') return further;
      out.around.push(...further.around);
      out.outside.push(...further.outside);
    }
    return out;
  }
  async function where(path: WholePath): Promise<Where | 'could not ask' | 'not there'> {
    const real = await there(realpath(path));
    if (real === 'not there' || real === 'could not ask') return real;
    if (!isWholePath(real)) return 'could not ask';
    const found = await repositoryAt(real);
    if (found === 'none') return { kind: 'folder', top: real };
    if (typeof found === 'string') return found === 'no-files' ? { kind: found } : found;
    const further = await beside(found);
    return further === 'could not ask' ? further : { ...found, ...further };
  }

  /** One look at everything that belongs into the picture. Two that are the same say that it is of one moment. */
  type Look = { readonly head: CommitNumber | null; readonly tree: CommitNumber; readonly full: CommitNumber; readonly brought: CommitNumber | null; /** The links that stay behind. */ readonly out: readonly string[] };

  async function isBare(folder: string): Promise<boolean> {
    const all = await there(readdir(folder, { recursive: true, withFileTypes: true }));
    return typeof all !== 'string' && all.every((one) => one.isDirectory());
  }
  type Looks = Pick<ToTake, 'mark' | 'store' | 'from' | 'ignored' | 'along'>;
  /** Makes the repository of one picture, with a copy of the index of the person. `inside` are the repositories that theirs knows. */
  async function opens({ mark, store, from, ignored, along }: Looks): Promise<{ readonly own: string; readonly mine: Readonly<Record<string, string>>; readonly inside: ReadonlySet<string>; readonly isShallow: boolean; look(): Promise<Look> }> {
    const own = `${at(store)}/${mark}`;
    const [about = '', theirs = '', form = 'sha1', shallow = ''] = from.kind === 'repository' ? linesOf(await git(['-C', from.top, 'rev-parse', '--path-format=absolute', '--git-dir', '--git-path', 'objects', '--show-object-format', '--is-shallow-repository'])) : [];
    const theirIndex = `${about}/index`;
    await makes(at(store), 0o700);
    const begins = async (path: string) => { await git(['init', '-q', '--bare', '--template=', `--object-format=${form}`, path], RAW); return path; };
    await begins(own);
    // Git writes the settings of a repository also when it is there, and of two that do it at once one fails.
    await wholeFolder(storeOf(store), BARE, () => begins(`${own}/store`));
    if (from.kind === 'repository') { await makes(`${own}/objects/info`); await write(`${own}/objects/info/alternates`, `${theirs}\n`, 0o600); }

    const index = `${own}/taking`;
    const mine = from.kind === 'repository'
      ? { GIT_DIR: about, GIT_WORK_TREE: from.top, GIT_INDEX_FILE: index, GIT_OBJECT_DIRECTORY: `${own}/objects`, GIT_LITERAL_PATHSPECS: '1' }
      : { ...RAW, GIT_DIR: own, GIT_WORK_TREE: from.top, GIT_INDEX_FILE: index, GIT_LITERAL_PATHSPECS: '1' };
    const top = from.top;
    const headNow = async () => {
      if (from.kind !== 'repository') return null;
      const how = await asks(['-C', top, 'rev-parse', '--verify', '-q', 'HEAD^{commit}']);
      if (how.code === 1 && how.out === '') return null;
      if (how.code !== 0) throw new No(how);
      return commitOf(how.out);
    };
    async function adds(variables: Readonly<Record<string, string>>, folder: string, args: readonly string[]): Promise<void> {
      const how = await asks(['-C', folder, 'add', '-A', ...args], variables);
      const [, shut] = /(?:could not open directory|open\(")\s?'?"?(.+?)\/?(?:'|"\)): (?:Permission denied|Operation not permitted)/.exec(how.bad) ?? [];
      if (shut !== undefined) { const path = `${folder}/${shut}`; throw new Stop({ not: 'cannot-read', path: isWholePath(path) ? path : from.top }); }
      const [, empty] = /'(.+?)\/?' does not have a commit checked out/.exec(how.bad) ?? [];
      if (empty !== undefined) throw new Stop({ not: 'changed-inside', names: shown([empty]) });
      // Whoever was ended by the limit would only take as long once more.
      if (how.code !== 0) throw how.code === null || /No space left|Disk quota exceeded/.test(how.bad) ? new No(how) : new Stop('again');
    }

    /** Has an index forget each new link that leads out of its folder: through it a job could change what lies outside of its copy. */
    async function withoutLinksOut(folder: string, variables: Readonly<Record<string, string>>, tracked: ReadonlySet<string> = new Set()): Promise<readonly string[]> {
      const out: string[] = [];
      for (const line of namesOf(await git(['-C', folder, 'ls-files', '-s', '-z'], variables))) {
        const name = /^120000 \S+ \d\t([\s\S]*)$/.exec(line)?.[1];
        if (name === undefined || tracked.has(name)) continue;
        // One that is no link any more has changed since Git read it.
        const leads = await there(readlink(`${folder}/${name}`));
        if (leads === 'not there' || leads === 'could not ask') throw new Stop('again');
        if (!staysInside(name, leads)) out.push(name);
      }
      for (let one = 0; one < out.length; one += NAMES_AT_ONCE) await git(['-C', folder, 'update-index', '--force-remove', '--', ...out.slice(one, one + NAMES_AT_ONCE)], variables);
      return out;
    }

    const [inside, links] = [new Set<string>(), new Set<string>()];
    if (from.kind === 'repository') await begin();
    /** The index of the person knows which files have not changed. In the copy no file is marked as one that nobody has to look at. */
    async function begin() {
      const lies = await there(stat(theirIndex));
      if (lies === 'could not ask') throw new Stop({ not: 'cannot-read', path: theirIndex as WholePath });
      if (lies === 'not there') return;
      await copyOne(theirIndex, index);
      // What changed in the very moment in which the index was written is read again, unless the copy looks younger.
      await touch(index, Math.floor(lies.mtimeMs));
      const marked: string[] = [];
      for (const line of namesOf(await git(['-C', top, 'ls-files', '-v', '-s', '-z'], mine))) {
        const [, tag = '', mode, name = ''] = /^(\S) (\d+) \S+ \d\t([\s\S]*)$/.exec(line) ?? [];
        if (mode === '160000') inside.add(name);
        if (mode === '120000') links.add(name);
        if (/[a-z]/.test(tag) || (tag === 'S' && typeof await there(lstat(`${top}/${name}`)) !== 'string')) marked.push(name);
      }
      for (let one = 0; one < marked.length; one += NAMES_AT_ONCE) {
        const some = marked.slice(one, one + NAMES_AT_ONCE);
        for (const flag of ['--no-assume-unchanged', '--no-skip-worktree']) await git(['-C', top, 'update-index', flag, '--', ...some], mine);
      }
    }
    async function look(): Promise<Look> {
      const head = await headNow();
      await adds(mine, top, from.kind === 'repository' ? [] : ['-f', '--', '.']);
      const out = [...await withoutLinksOut(top, mine, links)];
      const tree = commitOf(await git(['-C', top, 'write-tree'], mine));
      let full = tree;
      if (ignored.length) {
        // Apart from the other index, or the next look would take these for files of the project.
        const beside = { ...mine, GIT_INDEX_FILE: `${index}-full` };
        await copyOne(index, `${index}-full`);
        await adds(beside, top, ['-f', '--', ...ignored]);
        out.push(...await withoutLinksOut(top, beside, links));
        full = commitOf(await git(['-C', top, 'write-tree'], beside));
      }
      return { head, tree, full, brought: along.length ? await bring(along, out) : null, out };
    }
    async function bring(all: readonly Along[], out: string[]): Promise<CommitNumber> {
      const whole = { ...RAW, GIT_DIR: own, GIT_WORK_TREE: own, GIT_INDEX_FILE: `${index}-brought` };
      await remove(`${index}-brought`);
      for (const [place, { path, kind }] of all.entries()) {
        if (kind === 'file') {
          const { mode } = await stat(path);
          const number = commitOf(await git(['hash-object', '-w', '--no-filters', '--', path], { ...RAW, GIT_DIR: own }));
          await git(['update-index', '--add', '--cacheinfo', `${mode & 0o111 ? '100755' : '100644'},${number},${place}/${nameOf(path)}`], whole);
        } else {
          const one = { ...whole, GIT_WORK_TREE: path, GIT_INDEX_FILE: `${index}-${place}` };
          await adds(one, path, ['-f', '--', '.']);
          out.push(...(await withoutLinksOut(path, one)).map((name) => `${nameOf(path)}/${name}`));
          await git(['read-tree', `--prefix=${place}/`, commitOf(await git(['-C', path, 'write-tree'], one))], whole);
        }
      }
      return commitOf(await git(['write-tree'], whole));
    }

    return { own, mine, inside, isShallow: shallow === 'true', look };
  }

  async function take(what: ToTake): Promise<Taken> {
    const { mark, store, from, ignored, along, history, at: moment, first } = what;
    const { own, mine, inside, isShallow, look } = await opens(what);
    const top = from.top;
    const seconds = `@${Math.floor(moment / 1000)} +0000`;
    const now = { GIT_AUTHOR_DATE: seconds, GIT_COMMITTER_DATE: seconds };
    let last: Look | undefined;
    let changed: readonly string[] = [];
    let rests = false;
    for (let looks = 0; looks < LOOKS_MOST && !rests; looks += 1) {
      let next: Look;
      // A file that went away while Git read it. What is there now is seen the next time.
      try { next = await look(); } catch (error) { if (error instanceof Stop && error.why === 'again') { last = undefined; continue; } throw error; }
      rests = last !== undefined && last.head === next.head && last.full === next.full && last.brought === next.brought;
      if (last && !rests) changed = last.full === next.full ? [] : namesOf(await git(['-C', own, 'diff-tree', '-r', '-z', '--name-only', last.full, next.full]));
      last = next;
    }
    if (!last || !rests) throw new Stop({ not: 'still-changes', names: shown(changed) });
    const { head: commit, tree, full, brought: along_, out } = last;

    const notes: Note[] = out.length ? [{ what: 'link-out', names: shown(out) }] : [];
    const commits = async (of: CommitNumber, parent: CommitNumber | null, when: Readonly<Record<string, string>>) => commitOf(await git(['-C', own, 'commit-tree', of, ...parent ? ['-p', parent] : [], '-m', 'picture'], { ...RAW, ...when }));
    /** The same files give the same commit, so nothing is sent twice. */
    const always = { GIT_AUTHOR_DATE: '@0 +0000', GIT_COMMITTER_DATE: '@0 +0000' };
    let head = commit;
    const branches: { name: FolderName; commit: CommitNumber }[] = [];
    let branch: FolderName | null = null;
    if (from.kind === 'repository') {
      const set = await asks(['-C', top, 'config', '-z', '--get-regexp', '^(filter\\..*\\.(clean|process)|extensions\\.partialclone|remote\\..*\\.promisor)$']);
      if (set.code !== 0 && set.code !== 1) throw new No(set);
      const keys = namesOf(set.out).map((one) => one.split('\n', 1)[0] as string);
      const isPart = isShallow || keys.some((key) => !key.startsWith('filter.'));
      if (commit && isPart) { head = await commits(commitOf(await git(['-C', own, 'rev-parse', `${commit}^{tree}`])), null, always); notes.push({ what: 'no-history' }); }
      const missing: FolderName[] = [];
      for (const name of isPart ? [] : history) {
        const found = (await Promise.all([`refs/heads/${name}`, `refs/remotes/origin/${name}`].map((ref) => asks(['-C', top, 'rev-parse', '--verify', '-q', `${ref}^{commit}`])))).find(({ code }) => code === 0);
        if (found) branches.push({ name, commit: commitOf(found.out) }); else missing.push(name);
      }
      if (missing.length) notes.push({ what: 'no-such-branch', names: missing });
      const on = await asks(['-C', top, 'symbolic-ref', '-q', '--short', 'HEAD']);
      const called = on.out.trim();
      if (on.code === 0 && called !== '' && isFolderName(called)) branch = called;
      const drivers = [...new Set(keys.map((key) => /^filter\.(.*)\.(?:clean|process)$/.exec(key)?.[1]).filter((name) => name !== undefined && /^[\w.-]+$/.test(name)))];
      const filtered = drivers.length ? namesOf(await git(['-C', top, 'ls-files', '-z', '--', ...drivers.map((name) => `:(top,attr:filter=${name})`)], { ...mine, GIT_LITERAL_PATHSPECS: '0' })) : [];
      if (filtered.length) notes.push({ what: 'stored-otherwise', names: shown(filtered) });
      await within();
    }
    /** What lies in a repository inside this one is in no picture. What is in no commit of it either could not even be fetched by the job. */
    async function within() {
      const all = namesOf(await git(['-C', top, 'ls-files', '-s', '-z'], mine)).map((line) => /^160000 \S+ \d\t([\s\S]*)$/.exec(line)?.[1]).filter((name) => name !== undefined);
      const open: string[] = [];
      for (const name of all) if (await there(lstat(`${top}/${name}/.git`)) !== 'not there') open.push(name);
      if (!open.length) return;
      const states = namesOf(await git(['-C', top, 'status', '--porcelain=v2', '-z', '--no-renames', '--ignore-submodules=none', '--untracked-files=no', '--', ...open], mine));
      const dirty = states.map((line) => /^1 \S+ S.(?:M.|.U) (?:\S+ ){5}([\s\S]*)$/.exec(line)?.[1]).filter((name) => name !== undefined && inside.has(name)) as string[];
      if (dirty.length) throw new Stop({ not: 'changed-inside', names: shown(dirty) });
      notes.push({ what: 'repository-inside', names: shown(open) });
    }

    // Before the first commit, and for what is in no repository, there is nothing to stand on.
    const work = await commits(full, head, head ? now : always);
    const brought = along_ && await commits(along_, null, always);
    const sends = { work, head: head ?? work, ...brought && { brought }, ...Object.fromEntries(branches.map(({ commit: one }, place) => [`branch-${place}`, one])) };
    // A picture without it has been forgotten, and whoever tidies up takes its refs away.
    noted.add(takenAt(store, mark));
    await write(takenAt(store, mark), '', 0o600);
    await touch(takenAt(store, mark), moment);
    // Refs that go into the store name only what lies there whole, so what stands on them can be left out later.
    const isNew = async () => commit !== null && linesOf(await git(['-C', storeOf(store), 'for-each-ref', '--count=1', 'refs/pictures', 'refs/clean'])).length === 0;
    const turn = first && await isNew() ? await first(async () => { if (those.isOver) throw new No({ code: null, out: '', bad: 'over' }); return lock(`${storeOf(store)}/first`); }) : null;
    // Whoever waited finds the history there, and Git brings only what is missing.
    try { said(await gently(['-C', storeOf(store), 'fetch', '-q', '--no-tags', '--no-write-fetch-head', own, ...Object.entries(sends).map(([name, one]) => `+${one}:refs/pictures/${mark}/${name}`)])); } finally { turn?.free(); }
    await touch(storeOf(store), moment);

    const numbers: { name: FileName; number: CommitNumber }[] = [];
    for (const name of ignored) {
      const [, number] = /^\d+ \w+ (\S+)\t/.exec(await git(['-C', own, 'ls-tree', '-z', full, '--', name])) ?? [];
      if (number !== undefined) numbers.push({ name, number: commitOf(number) });
      // A folder without a file is in no tree. What Git left out for another reason, such as a repository in between, would be missed.
      else if (!out.some((one) => isIn(one, name)) && !await isBare(`${top}/${name}`)) throw new Stop({ not: 'cannot-read', path: `${top}/${name}` as WholePath });
    }
    for (const [place, { path, kind }] of along.entries()) {
      const name = nameOf(path);
      if (isFileName(name)) numbers.push({ name, number: commitOf(await git(['-C', own, 'rev-parse', `${along_}:${place}${kind === 'file' ? `/${name}` : ''}`])) });
    }
    // The store has only what goes into a commit, and the files without the ignored ones are in none.
    const files = namesOf(await git(['-C', own, ...commit ? ['diff-tree', '-r', '-z', '--name-only', `${head}^{tree}`, tree] : ['ls-tree', '-r', '-z', '--name-only', tree]]));
    const added = namesOf(await git(['-C', own, ...commit ? ['diff-tree', '-r', '-z', '--name-only', '--diff-filter=A', `${head}^{tree}`, full] : ['ls-tree', '-r', '-z', '--name-only', full]]));
    const packages = [...added, ...along.map(({ path }) => path), ...along_ ? namesOf(await git(['-C', own, 'ls-tree', '-r', '-z', '--name-only', along_])).map((name) => name.replace(/^\d+\//, '')) : []].map(packagesOf).find((one) => one !== null);
    return { work, head: head ?? work, brought: brought ?? null, branches, tree, commit, branch, changed: from.kind === 'repository' ? files.length : 0, numbers, notes, packages: packages ?? null };
  }

  const refsOf = async (store: Mark, below: string) => linesOf(await git(['-C', storeOf(store), 'for-each-ref', '--format=%(refname) %(objectname)', below])).map((line) => line.split(' ')) as [string, string][];
  const partOf = async (store: Mark, picture: Mark, part?: Part): Promise<readonly string[]> =>
    [...new Set((await refsOf(store, `refs/pictures/${picture}/`)).filter(([ref]) => !part || ref.endsWith('/brought') === (part === 'brought')).map(([, number]) => number))];
  async function drop(store: Mark, picture: Mark): Promise<void> {
    if (await there(lstat(storeOf(store))) === 'not there') return;
    for (const [ref] of await refsOf(store, `refs/pictures/${picture}/`)) await git(['-C', storeOf(store), 'update-ref', '-d', ref]);
    for (const one of [`${at(store)}/${picture}.bundle`, takenAt(store, picture)]) await remove(one);
  }

  /** What is much work to count, as it was counted before while `said` was the same. Without room for it, it is counted each time. */
  async function counted(of: string, said: string, counts: () => Promise<readonly string[]>): Promise<readonly string[]> {
    const file = `${cache}/counted/${createHash('sha256').update(of).digest('hex')}`;
    const [mark, before] = [createHash('sha256').update(said).digest('hex'), await there(readFile(file, 'utf8'))];
    if (before.startsWith(`${mark}\n`) && before.endsWith('\n')) return linesOf(before).slice(1);
    const all = await counts();
    await orNot((async () => { await makes(`${cache}/counted`, 0o700); const half = `${file}.${process.pid}`; await write(half, `${[mark, ...all].join('\n')}\n`, 0o600); await move(half, file); })());
    return all;
  }
  /** The numbers of all files that a repository ever held, and those of its commits behind a `+`. Git writes a new file or takes one away for each change there. */
  async function everIn(about: string): Promise<readonly string[]> {
    const counts = async () => linesOf(await git(['--git-dir', about, 'cat-file', '--batch-all-objects', '--unordered', '--batch-check=%(objecttype) %(objectname) %(objectsize)'])).flatMap((line) => {
      const [kind, number = '', size] = line.split(' ');
      return kind === 'commit' ? [`+${number}`] : kind === 'blob' && Number(size) > ALIKE_FROM ? [number] : [];
    });
    const objects = `${about}/objects`;
    const names = await there(readdir(objects));
    // What it borrows from another one can change there.
    if (typeof names === 'string' || typeof await there(lstat(`${objects}/info/alternates`)) !== 'string') return counts();
    const said = await Promise.all(names.toSorted().map(async (name) => { const it = await there(stat(`${objects}/${name}`, { bigint: true })); return typeof it === 'string' ? name : `${name} ${it.mtimeNs} ${it.ctimeNs}`; }));
    return counted(objects, said.join('\n'), counts);
  }
  /** Whether a folder that Git lists as a working copy still is one. Somebody can have deleted it and laid something else there. */
  async function isCopyOf(about: string, folder: string): Promise<boolean> {
    const { code, out, bad } = await asks(['-C', folder, 'rev-parse', '--path-format=absolute', '--git-common-dir']);
    return code === 0 ? await there(realpath(out.replace(/\n$/, ''))) === await there(realpath(about)) : !/not a git repository/.test(bad);
  }
  /** Whether a link leads to the packages of this working copy, or of another one of the same repository. Those of another repository may be somebody else's. */
  async function leadsToOwn(top: string, name: string): Promise<'here' | 'beside' | false> {
    const real = await there(realpath(`${top}/${name}`));
    if (nameOf(real) !== 'node_modules') return false;
    const its = await there(readdir(real));
    if (typeof its === 'string' || !hasPackages(its)) return false;
    const [own, theirs] = await Promise.all([top, real].map(async (folder) => { const how = await asks(['-C', folder, 'rev-parse', '--path-format=absolute', '--git-common-dir', '--show-toplevel']); return how.code === 0 ? linesOf(how.out) : []; }));
    if (!own?.[0] || own[0] !== theirs?.[0]) return false;
    return own[1] === theirs[1] ? 'here' : 'beside';
  }
  /** The files of a folder that are in no commit as they lie there. Where Git knows no files, as beside a repository without any or in a copy of which it has forgotten, all count. */
  async function changedIn(about: string, folder: string, places: ReadonlySet<string>): Promise<readonly string[]> {
    if (await there(lstat(folder)) === 'not there') return [];
    const how = await asks(['-C', folder, 'ls-files', '-m', '-o', '--exclude-standard', '-z']);
    // Git goes on without a folder that does not open, and only says so.
    if (how.code === 0 && /could not open directory/.test(how.bad)) throw new No(how);
    if (how.code === 0) {
      const files: Loose[] = [];
      for (const name of new Set(namesOf(how.out))) {
        const it = await there(lstat(`${folder}/${name}`));
        if (typeof it !== 'string' && it.isFile()) files.push({ path: `${folder}/${name}`, bytes: it.size, said: `${it.size} ${it.mtimeMs} ${it.ctimeMs} ${it.ino}` });
      }
      return numbersOf(files, { GIT_DIR: about });
    }
    if (!/must be run in a work tree|not a git repository/.test(how.bad)) throw new No(how);
    const { files, missed } = await filesBelow({ root: folder, lies: () => 'in' }, new Set([...places].filter((one) => one !== folder)));
    if (missed !== null) throw new No(how);
    return numbersOf(files, { GIT_DIR: about });
  }
  async function numbersOf(all: readonly Loose[], variables: Readonly<Record<string, string>>): Promise<readonly string[]> {
    const files = all.filter(({ bytes }) => bytes > ALIKE_FROM && bytes < ALIKE_TO);
    if (!files.length) return [];
    return counted(JSON.stringify([variables, files.map(({ path }) => path)]), JSON.stringify(files.map(({ said }) => said)), async () => {
      const out: string[] = [];
      for (let one = 0; one < files.length; one += NAMES_AT_ONCE) out.push(...linesOf(await git(['-C', '/', 'hash-object', '--no-filters', '--', ...files.slice(one, one + NAMES_AT_ONCE).map(({ path }) => path)], variables)));
      return out;
    });
  }

  /** Without the note it is looked through once more, so nobody has to hear that there was no room for it. */
  const notes = (store: Mark, rules: Mark, commit: string) => orNot(git(['-C', storeOf(store), 'update-ref', `refs/clean/${rules}/${commit}`, commit]));

  return {
    sum(text) { const sum = createHash('sha256').update(text).digest('hex').slice(0, 24); if (!isMark(sum)) throw fault('a sum has a sign that no mark has'); return sum; },
    where,
    async staysIn(top, path) {
      for (let at: string = path; isIn(at, top); at = folderOf(at)) {
        const real = await there(realpath(at).catch(orNoPath));
        if (real === 'could not ask') return real;
        if (real !== null && real !== 'not there') return isIn(real, top) ? 'yes' : 'no';
        const link = await there(lstat(at).catch(orNoPath));
        if (link === 'could not ask') return link;
        if (link !== null && link !== 'not there') return 'no';
      }
      return 'no';
    },
    async lies(path) {
      const real = await there(realpath(path).catch(orNoPath));
      if (real === null) return 'no path';
      if (real === 'not there' || real === 'could not ask') return real;
      const it = await there(stat(real));
      if (typeof it === 'string') return it;
      return isWholePath(real) ? { path: real, kind: it.isFile() ? 'file' : it.isDirectory() ? 'folder' : 'other', bytes: it.size } : 'could not ask';
    },
    async text(path, most) {
      const it = await there(stat(path));
      if (typeof it === 'string') return it;
      if (!it.isFile()) return 'could not ask';
      if (it.size > most) return 'too large';
      const text = await there(readFile(path));
      return typeof text === 'string' ? text : { text: text.toString() };
    },
    async ignored({ top }, names) {
      const out: FileName[] = [];
      for (const name of names) {
        // With the dot in front, no name says anything else than a name.
        const { code, bad } = await asks(['-C', top, 'check-ignore', '-q', '--', `./${name}`]);
        if (code === 0) out.push(name);
        // Its own repository says what is ignored there, and nothing of it is in the picture.
        else if (code !== 1 && !/is in submodule/.test(bad)) return 'could not ask';
      }
      return out;
    },
    async light(path, most) {
      let [files, bytes] = [0, 0];
      const all: string[] = [path];
      for (let folder = all.pop(); folder !== undefined; folder = all.pop()) {
        const lie = await there(readdir(folder, { withFileTypes: true }));
        if (lie === 'could not ask') return lie;
        if (lie === 'not there') continue;
        for (const one of lie) {
          if (one.name === '.git') return 'holds a repository';
          if ((files += 1) > most.files) return 'too large';
          if (one.isDirectory()) all.push(`${folder}/${one.name}`);
          else if (one.isFile()) { const it = await there(lstat(`${folder}/${one.name}`)); if (typeof it !== 'string' && (bytes += it.size) > most.bytes) return 'too large'; }
        }
      }
      return 'light';
    },
    take: (what) => making(async () => {
      const own = `${at(what.store)}/${what.mark}`;
      try { return await orNot(take(what)); } catch (error) { if (error instanceof Stop && error.why !== 'again') return error.why; throw error; } finally { await remove(own); }
    }),
    stamp: (what) => making(async () => {
      const looks = { ...what, ignored: [], along: [] };
      try { return await unlessAsked(async () => (await (await opens(looks)).look()).tree); } catch (error) { if (error instanceof Stop) return 'could not ask'; throw error; } finally { await remove(`${at(what.store)}/${what.mark}`); }
    }),
    async repositories(below, closely = []) {
      const { found, missed: unseen } = await repositoriesBelow(below, closely as readonly Named[]);
      const out: Lying[] = [];
      const missed: Unseen[] = unseen.flatMap(({ path, ...one }) => isWholePath(path) ? [{ ...one, path }] : []);
      const all = [...Map.groupBy(found, ({ about }) => about)];
      for (let at_ = 0; at_ < all.length; at_ += ASKED_AT_ONCE) out.push(...(await Promise.all(all.slice(at_, at_ + ASKED_AT_ONCE).map(async ([about, places]) => {
        const { code, out: text } = await asks(['--git-dir', about, 'remote', '-v']);
        // One that Git cannot read may still have its addresses in its settings. Without an answer of SSH an address counts as it is written.
        const settings = code === 0 ? '' : await there(readFile(`${about}/config`, 'utf8'));
        const remotes = code === 0 ? await Promise.all(written(text).map(async (url) => { const real = await resolved(url); return real === 'could not ask' ? url : real; })) : [...settings.matchAll(/^\s*url\s*=\s*"?([^"\s]+)/gm)].map(([, url]) => url as string);
        const main = about.replace(/\/\.git$/, '');
        if (!isWholePath(main)) return [];
        const folders = places.map(({ folder }) => folder).filter((one) => one !== null).filter(isWholePath);
        if (code !== 0) missed.push({ why: 'cannot-read', path: folders[0] ?? main, expected: places.some(({ expected }) => expected) });
        return [{ main, folders, called: places.flatMap(({ called }) => called).filter(isWholePath), remotes }];
      }))).flat());
      return { lying: out, missed };
    },
    numbers: (of) => unlessAsked(async () => {
      const [out, commits] = [new Set<string>(), new Set<string>()];
      for (const { main, folders, only } of of) {
        const about = typeof await there(lstat(`${main}/.git`)) === 'string' ? main : `${main}/.git`;
        if (only) {
          const { out: refs } = await asks(['--git-dir', about, 'show-ref', '--head']);
          const counts = async () => {
            // Git names the folders there too, and two projects can have the same small one.
            const files = new Set(await everIn(about));
            return linesOf(await git(['--git-dir', about, 'rev-list', '--objects', '--all', '--full-history', '--', ...only.flatMap((one) => [`:(top,glob)${one}`, `:(top,glob)${one}/**`])])).map((line) => line.split(' ')[0] as string).filter((number) => files.has(number));
          };
          for (const one of await counted(JSON.stringify([about, only]), refs, counts)) out.add(one);
          continue;
        }
        for (const one of await everIn(about)) if (one.startsWith('+')) commits.add(one.slice(1)); else out.add(one);
        const places = new Set(linesOf(await git(['--git-dir', about, 'worktree', 'list', '--porcelain'])).flatMap((line) => line.startsWith('worktree ') ? [line.slice('worktree '.length)] : []));
        const all = new Set(folders.filter((one) => one !== about) as readonly string[]);
        for (const place of places) if (place !== about && !all.has(place) && await isCopyOf(about, place)) all.add(place);
        for (const folder of all) for (const number of await changedIn(about, folder, all)) out.add(number);
      }
      return { files: out, commits };
    }),
    loose: (place, but) => unlessAsked(async () => {
      const { files, missed } = await filesBelow(place as Named, new Set(but));
      if (missed !== null) return { missed: { why: missed.why, path: isWholePath(missed.path) ? missed.path : place.root } };
      return { files: new Set(await numbersOf(files, RAW)), commits: new Set<string>() };
    }),
    written: (store, number, most) => unlessAsked(async () => {
      const bytes = Number(await git(['-C', storeOf(store), 'cat-file', '-s', number]));
      return { bytes, text: bytes > most ? null : await git(['-C', storeOf(store), 'cat-file', 'blob', number]) };
    }),
    held: (store, picture, part) => unlessAsked(async () => {
      const mine = await partOf(store, picture, part);
      if (!mine.length) return 'could not ask';
      const [files, commits] = await Promise.all([['ls-tree', '-r', '-l', '-z', `refs/pictures/${picture}/${part}`], ['rev-list', ...mine]].map((args) => git(['-C', storeOf(store), ...args]))) as [string, string];
      return { files: filesIn(files), commits: linesOf(commits) };
    }),
    ever: (store, picture, part, but = []) => unlessAsked(async () => {
      const mine = await partOf(store, picture, part);
      if (!mine.length) return 'could not ask';
      const [files, commits]: [{ name: string; number: string }[], string[]] = [[], []];
      // A commit stands alone, and a file or a folder before its path. The number of a folder is that of no file.
      for (const line of linesOf(await git(['-C', storeOf(store), 'rev-list', '--objects', ...but.length ? ['--full-history'] : [], ...mine, ...but.length ? ['--', '.', ...but.map((name) => `:(exclude,glob)**/${name}`)] : []]))) { const at_ = line.indexOf(' '); if (at_ < 0) commits.push(line); else files.push({ number: line.slice(0, at_), name: line.slice(at_ + 1) }); }
      return { files, commits };
    }),
    async *leaving(store, picture, rules, part) {
      const refs = await orNot(Promise.all([partOf(store, picture, part), part === 'brought' ? [] : refsOf(store, `refs/clean/${rules}/`)]));
      if (typeof refs === 'string' || !refs[0].length) { yield 'could not ask'; return; }
      const [mine, clean] = [refs[0], new Set(refs[1].map(([, number]) => number))];
      const words = ['-C', storeOf(store), 'fast-export', '--reference-excluded-parents', '--signed-tags=strip', '--reencode=no', '--show-original-ids', ...mine, ...[...clean].map((one) => `^${one}`)];
      for await (const one of prints(...behind('git', [...SET, ...words]), LOOK_MOST, { ...ALWAYS, ...RAW }, those)) if (!('code' in one)) yield one; else if (one.code !== 0) yield 'could not ask';
    },
    async turn() {
      try { await makes(cache, 0o700); return await lock(`${cache}/heavy`); } catch (error) {
        // To come one after the other is a courtesy. Without room for its file they all come at once.
        if (isNoRoom(error) || isShut(error)) return { free() {} };
        throw error;
      }
    },
    look: (printed, forbidden, passed = async () => {}) => looksApart(printed, forbidden, passed, those),
    async clean(store, picture, rules) {
      // Only what stays the same from picture to picture. The commit of a picture itself is never seen again.
      for (const [ref, number] of await refsOf(store, `refs/pictures/${picture}/`)) if (/\/(head|branch-\d+)$/.test(ref)) await notes(store, rules, number);
    },
    async passed(store, rules, through) { for (const one of through) await notes(store, rules, one); },
    async bundle(store, picture, has) {
      const made = await orNot((async () => {
        if (await there(lstat(storeOf(store))) === 'not there') return 'gone';
        const refs = (await refsOf(store, `refs/pictures/${picture}/`)).map(([ref]) => ref);
        if (!refs.length) return 'gone';
        const known = has.length ? linesOf(await git(['-C', storeOf(store), 'rev-list', '--no-walk', '--ignore-missing', ...has])) : [];
        const file = `${at(store)}/${picture}.bundle`;
        if (!isWholePath(file)) throw fault('the place of a bundle has a sign that no path has');
        const how = await gently(['-C', storeOf(store), 'bundle', 'create', '-q', file, ...refs, ...known.map((one) => `^${one}`)]);
        if (/empty bundle/.test(how.bad)) return { file, bytes: 0 };
        if (how.code !== 0) throw new No(how);
        return { file, bytes: (await stat(file)).size };
      })());
      return made === 'gone' ? 'gone' : made;
    },
    packages: ({ top }) => unlessAsked(async () => {
      const [names, others] = (await Promise.all([['-i', '--directory'], []].map((more) => git(['-C', top, 'ls-files', '-o', ...more, '--exclude-standard', '-z'])))).map(namesOf) as [string[], string[]];
      const all = names.filter((name) => /(^|\/)node_modules\/$/.test(name)).map((name) => name.slice(0, -1)).filter(isFileName);
      const [folders, behind]: [FileName[], string[]] = [[], []];
      for (const name of all) { const its = await there(readdir(`${top}/${name}`)); if (typeof its === 'string' || hasPackages(its)) folders.push(name); }
      // Git sees a link as a file, and a line of `.gitignore` that ends with `/` does not mean it.
      for (const [seen, isIgnored] of [[names, true], [others, false]] as const) for (const name of seen) if (/(^|\/)node_modules$/.test(name) && isFileName(name)) {
        const [own, leads] = [await leadsToOwn(top, name), await there(readlink(`${top}/${name}`))];
        // One that Git sees and that stays inside is in the picture already. Packages of this working copy go once, and never as files for each link.
        if (!own || (!isIgnored && staysInside(name, leads))) continue;
        if (own === 'beside' || staysInside(name, leads)) folders.push(name); else behind.push(name);
      }
      const { moves, out } = await looked(top, folders);
      return { folders, moves: moves && !behind.length, out: shown([...behind, ...out]) };
    }),
    known: (store, { top }, folders, rules, moment) => unlessAsked(() => known(at(store), top, folders, rules, moment)),
    pack: (store, { top }, folders, rules, values, now) => making(async () => {
      // Its program takes this away itself, unless it was ended.
      try { return await packsApart({ at: at(store), top, folders, rules, values, now }, those); } finally { if (those.isOver) await remove(halfOf(at(store), rules, now)); }
    }),
    packed: (store, sum) => unlessAsked(() => packed(at(store), sum)),
    drop,
    async stops() {
      await endsTogether(those);
      // Each of them hears now that Git could not be asked, and takes away what it has made.
      await Promise.allSettled(works);
      for (const one of noted) await remove(one);
    },
    async tidy(before, stay) {
      const all = await there(readdir(`${cache}/counted`));
      for (const name of typeof all === 'string' ? [] : all) { const it = await there(stat(`${cache}/counted/${name}`)); if (typeof it !== 'string' && it.mtimeMs < before - COUNTED_STAYS) await remove(`${cache}/counted/${name}`); }
      const stores = await there(readdir(`${cache}/code`));
      for (const store of typeof stores === 'string' ? [] : stores.filter(isMark)) await orNot((async () => {
        const stays = stay.filter((one) => one.store === store);
        const isKept = (name: string) => stays.some(({ mark, packages }) => name === `${packages}.packages` || name === mark || name.startsWith(`${mark}.`));
        const left = await there(readdir(at(store), { withFileTypes: true }));
        for (const one of typeof left === 'string' ? [] : left) if (one.name !== 'store.git' && !isKept(one.name) && (await stat(`${at(store)}/${one.name}`)).mtimeMs < before) await remove(`${at(store)}/${one.name}`);
        const lies = await there(stat(storeOf(store)));
        if (typeof lies === 'string') return;
        for (const mark of new Set((await refsOf(store, 'refs/pictures/')).map(([ref]) => ref.split('/')[2] as string))) if (isMark(mark) && typeof await there(lstat(takenAt(store, mark))) === 'string') await drop(store, mark);
        if (!stays.length && lies.mtimeMs < before - STORES_STAY) {
          // In one move, or a deletion that is broken off would leave a store that lacks some of its commits.
          await move(storeOf(store), `${at(store)}/gone`);
          await remove(at(store));
        } else said(await gently(['-C', storeOf(store), 'gc', '-q', '--prune=1.day.ago']));
      })());
    },
  };
}
