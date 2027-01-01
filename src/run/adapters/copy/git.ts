// The copies of an account, laid with Git. A store holds the commits of one repository, a copy has objects of its own, because a
// container sees nothing but the copy. What the job before has left never decides what the next one gets: a note that says what a
// copy is goes before anything of the copy is touched, and comes back when it is right again.
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { lstat, readdir, readFile, realpath, statfs } from 'node:fs/promises';
import { copyAll, firmFolder, folder, gather, isNoRoom, move, newFolder, openFolder, ownFolder, pack, remove, removeLocked, secretIn, unlock, unpack, wholeFolder, write, writeFirm } from '../../../careful/files.ts';
import { lock, type Lock } from '../../../careful/kept.ts';
import { start, type Ended } from '../../../careful/programs.ts';
import { brings, mayGo, type Files } from '../../../passage/offers.ts';
import { BARE } from '../../../shared/domain/bare.ts';
import { inRun } from '../../../shared/domain/run-folder.ts';
import type { KeptFrom } from '../../../shared/domain/noted.ts';
import { isCommitNumber, isFileName, isMark, type Bytes, type CommitNumber, type FileName, type Mark } from '../../../shared/domain/texts.ts';
import type { Clock } from '../../../shared/ports/clock.ts';
import { IN_TMPDIR, isBelow, mayHold } from '../../domain/files.ts';
import { doorIn, doorNote } from '../../domain/left.ts';
import { besidesOf } from '../../domain/prepared.ts';
import { isOfRoom } from '../../domain/room.ts';
import { COPY_STAYS, fit, MEASURED_MOST, SHORT_OF_ROOM, staysFor, type Weighed } from '../../domain/tidied.ts';
import { broughtTo } from '../../domain/variables.ts';
import type { Copy, Ends, Goes, NotLaid, Shows } from '../../ports/copy.ts';

const DAY = 24 * 3_600_000;
/** So much longer a copy waits for a Docker that does not answer. It may be gone for good, and the disk would fill up. */
const WAITS_FOR_DOCKER = 7 * DAY;
/** A Docker that does not answer takes its time each time, so one tidying does not ask more often. */
const UNHEARD_MOST = 2;
const PACKAGES_STAY = 7 * DAY;
const STORES_STAY = 7 * DAY;
/** Each job brings one, and with many of them every look takes longer. A store that goes is brought whole the next time. */
const PACKS_MOST = 500;
/** A large repository on a slow disk. The receiver ends the job long before when its limit is shorter. */
const GIT_MOST = 30 * 60_000;
/** The only folders outside its own that a worker deletes. On a Mac `/tmp` is a link, and a job gets the name behind it: many a test compares its folder with `TMPDIR`. */
const TMP = /^(\/private)?\/tmp\/j-[A-Za-z0-9]{6}$/;
/** Runs with the rights of its owner or its group, wherever it lies. */
const LENDS_RIGHTS = 0o6000;
/** The path of a folder of a person can stand in one. */
const NOTE_MOST = 16_384;
/** What is on its way out. Its name fits no copy, no store and no sum. */
const GOES = '.goes';

const numbered = (text: string | null) => text !== null && /^[1-9]\d{0,14}$/.test(text) ? Number(text) : null;
const codeOf = (error: unknown) => (error as NodeJS.ErrnoException).code ?? '';
const isMissing = (error: unknown) => ['ENOENT', 'ENOTDIR'].includes(codeOf(error));
async function there<T>(ask: Promise<T>): Promise<T | null> {
  try { return await ask; } catch (error) { if (isMissing(error)) return null; throw error; }
}
const textIn = (path: string) => there(readFile(path, 'utf8'));
const namesIn = async (path: string): Promise<readonly string[]> => await there(readdir(path)) ?? [];
/** Also in a folder that a job has closed to this account. */
async function opened(path: string): Promise<readonly string[]> {
  const names = await unlessShut(namesIn(path));
  if (names !== 'could not ask') return names;
  await unlock(path);
  return namesIn(path);
}
const roomFor = async <T>(work: Promise<T>): Promise<T | 'no-room'> => {
  try { return await work; } catch (error) { if (isNoRoom(error)) return 'no-room'; throw error; }
};
/** What a job or a container has left may be closed to this account, or deeper than anybody can name. */
async function unlessShut<T>(work: Promise<T>): Promise<T | 'could not ask'> {
  try { return await work; } catch (error) { if (['EACCES', 'EPERM', 'ENOTEMPTY', 'ENAMETOOLONG'].includes(codeOf(error))) return 'could not ask'; throw error; }
}
const goes = async (work: Promise<unknown>) => await unlessShut(work) !== 'could not ask';
async function sumOf(path: string): Promise<string | null> {
  const sum = createHash('sha256');
  try { for await (const piece of createReadStream(path)) sum.update(piece as Uint8Array); } catch (error) { if (isMissing(error) || ['EISDIR', 'EACCES'].includes(codeOf(error))) return null; throw error; }
  return sum.digest('hex');
}
const bytesIn = (path: string, size: number): Bytes => ({ size, pieces: () => createReadStream(path) });
/** Has a folder hold nothing but the folders that stay. */
async function clear(path: string, stays: (name: string) => boolean): Promise<void> {
  await firmFolder(path);
  for (const one of await readdir(path, { withFileTypes: true })) if (!one.isDirectory() || !stays(one.name)) await removeLocked(`${path}/${one.name}`);
}
/** Takes something from its place in one move. What a broken deletion leaves is never taken for the whole. */
async function aside(path: string): Promise<void> {
  await removeLocked(`${path}${GOES}`);
  await there(move(path, `${path}${GOES}`));
}
async function away(path: string): Promise<void> { await aside(path); await removeLocked(`${path}${GOES}`); }
/** Whether a link on the way to this name leads out of the folder. */
async function leadsOut(root: string, name: string): Promise<boolean> {
  const [real, parts] = [await realpath(root), name.split('/').slice(0, -1)];
  for (let to = parts.length; to > 0; to -= 1) {
    const at = await there(realpath(`${root}/${parts.slice(0, to).join('/')}`));
    if (at !== null) return at !== real && !at.startsWith(`${real}/`);
  }
  return false;
}

/** Whether what this link leads to lies in the folder. One that leads nowhere, or round in a circle, does not. */
async function staysIn(root: string, link: string): Promise<boolean> {
  try { return (await realpath(link)).startsWith(`${await realpath(root)}/`); } catch (error) { if (isMissing(error) || ['ELOOP', 'EACCES', 'EPERM'].includes(codeOf(error))) return false; throw error; }
}

/** Git numbers the commits of a repository in one of two forms, and a store and a copy have that of the commits that come. */
const formOf = (commit: CommitNumber) => commit.length === 64 ? 'sha256' : 'sha1';
/** What a store is, and nothing else: whatever else stood in its settings could change the files of every copy. */
const SETTINGS = {
  sha1: '[core]\n\trepositoryformatversion = 0\n\tbare = true\n',
  sha256: '[core]\n\trepositoryformatversion = 1\n\tbare = true\n[extensions]\n\tobjectformat = sha256\n',
};
/** A job shares the account, and could have changed them. */
async function plain(store: string, form: keyof typeof SETTINGS): Promise<void> {
  for (const name of ['info', 'commondir', 'shallow']) await removeLocked(`${store}/${name}`);
  // Another worker may write the same at this moment, and one of the two then finds that its file has gone to its place already.
  if (await textIn(`${store}/config`) !== SETTINGS[form]) await there(write(`${store}/config`, SETTINGS[form], 0o600));
}

/**
 * What a copy is, as its last lay noted it: the packages in it and where they lie, the commits that its Git holds, and the folders that it kept.
 * When a command had the copy and did not give it back, only the commits count.
 */
type Last = { readonly packages: string; readonly has: readonly string[]; readonly keep: string | null };
const noteOf = ({ packages, has, keep }: Last) => `${packages}\n${has.join(' ')}\n${keep}`;
function lastOf(text: string): Last {
  const [packages = '', has = '', ...keep] = text.split('\n');
  return { packages, has: has.split(' ').filter(isCommitNumber), keep: keep.join('\n') };
}

/** What lies directly in each of some folders, by its path in the copy, with what tells it from another one of that name. */
type Lying = ReadonlyMap<FileName, ReadonlyMap<string, string>>;
/** The folders with something that no preparation has made. */
function leftBy(of: number | null, lying: Lying, made: ReadonlySet<string>): KeptFrom | null {
  const folders = [...lying].filter(([, all]) => [...all.keys()].some((one) => !made.has(one))).map(([name]) => name);
  return folders.length ? { of, folders } : null;
}

const freeAt = async (path: string) => { const { bavail, bsize } = await statfs(path); return bavail * bsize; };

/** The room that a folder takes on the disk. A file with several names in it counts once, and one that is linked from outside counts whole. What is closed to this account is left out. */
export async function takenBy(folder: string): Promise<number> {
  const counted = new Set<string>();
  async function walk(path: string): Promise<number> {
    const found = await unlessShut(there(lstat(path)));
    if (found === null || found === 'could not ask') return 0;
    const is = `${found.dev}:${found.ino}`;
    if (counted.has(is)) return 0;
    if (found.nlink > 1) counted.add(is);
    let bytes = found.blocks * 512;
    if (!found.isDirectory()) return bytes;
    const names = await unlessShut(namesIn(path));
    if (names !== 'could not ask') for (const name of names) bytes += await walk(`${path}/${name}`);
    return bytes;
  }
  return walk(folder);
}

/** `home` holds everything of this account's jobs but their temporary folders. */
export function copiesIn(home: string, clock: Clock, free: (path: string) => Promise<number> = freeAt, measure: (folder: string) => Promise<number> = takenBy): Copy {
  const stops = new AbortController();
  const [atWork, ...ofAll] = ['runs', 'stores', 'copies', 'packages'].map((name) => `${home}/${name}`) as [string, string, string, string];
  let [stores, copies, packages] = ofAll;
  const ownOf = (run: Mark) => ['stores', 'copies', 'packages'].map((name) => `${inRun(atWork, run, 'own')}/${name}`) as [string, string, string];
  /** A job shares the account, and can have put a link in the place of each of them. */
  const ground = async () => { for (const path of [stores, copies, packages, atWork]) await firmFolder(path); };
  /** The run of this worker, for as long as it holds it. */
  let mine: { readonly run: Mark; readonly held: Lock } | undefined;
  /** The copies that this worker holds. Whoever lets go of the lock itself has lost it. */
  const held = new Map<Mark, Lock>();
  /** Those of them that a preparation or a command has had. Their last job is over when the run is dropped. */
  const had = new Set<Mark>();
  /** `false`: another worker holds it. */
  async function takes(copy: Mark): Promise<boolean> {
    const mine = `${copies}/${copy}`;
    const got = await lock(`${mine}.lock`);
    if (got === 'held') return false;
    held.set(copy, got);
    if (got.isAnew) { await forgets(mine); await goes(removeLocked(mine)); }
    return true;
  }
  /** Stores of which Git cannot even say what they hold. */
  const damaged = new Set<Mark>();
  /** What Git takes over for this run, in place of what a person has set for their own work. */
  let settings = '/dev/null';
  const git = (args: readonly string[], variables: Readonly<Record<string, string>> = {}): Promise<Ended> =>
    start('git', ['-c', 'core.hooksPath=/dev/null', '-c', 'core.fsmonitor=false', ...args], GIT_MOST, { GIT_CONFIG_GLOBAL: settings, GIT_CONFIG_NOSYSTEM: '1', GIT_NO_REPLACE_OBJECTS: '1', GIT_TERMINAL_PROMPT: '0', ...variables }, stops.signal);
  /** Goes through these in their order, and stops at the first that fails. */
  async function each(all: readonly (() => Promise<Ended>)[]): Promise<'done' | NotLaid> {
    for (const one of all) { const ended = await one(); if (ended.code !== 0) return isOfRoom(ended.bad) ? 'no-room' : 'no-code'; }
    return 'done';
  }
  const linesOf = ({ out }: Ended) => out.split('\n').filter(Boolean);
  const wantsOf = ({ work, head, brought, branches }: Parameters<Copy['take']>[1]) => [...new Set([work, head, ...brought ? [brought] : [], ...branches.map(({ commit }) => commit)])];

  /** What the last lay has found in the folders that stay: what a build left there, and each thing directly in them as it lay there. */
  let stays: KeptFrom | null = null;
  let lain: Lying = new Map();
  async function laid(mine: string, { code, packages: sum, keep, tmp, prepares = false }: Parameters<Copy['lay']>[1], last: Last | null): Promise<'done' | NotLaid> {
    const [own, store, at] = [`${mine}/.git`, `${stores}/${code.store}`, ['-C', mine]];
    const outermost = sum === null ? '[]' : await textIn(`${packages}/${sum}/folders`);
    if (outermost === null) return 'no-code';
    const [fetched, form]: [readonly string[], keyof typeof SETTINGS] = [JSON.parse(outermost), formOf(code.work)];
    await plain(store, form);
    const keeps = keep.join('\n');
    const isTrusted = typeof last?.keep === 'string';
    const stay = isTrusted || prepares ? keep : [];
    // Before anything of this job lies there, or its own files would count as those of an earlier one.
    lain = await lyingIn(mine, stay);
    stays = leftBy(numbered(await textIn(`${mine}.job`)), lain, await madeIn(mine));
    // From here on until the end nobody trusts this copy.
    await remove(`${mine}.laid`);
    if (last?.keep !== keeps) await unprepares(mine);
    await remove(`${mine}.open`);

    // A job may have set something in its Git, and none of it holds for another one. Only the objects are worth keeping.
    await firmFolder(mine);
    await clear(own, (name) => name === 'objects');
    await clear(`${own}/objects`, (name) => name !== 'info');
    const begun = await each([() => git(['init', '-q', '--template=', `--object-format=${form}`, mine])]);
    if (begun !== 'done') return begun;
    // By these names the fetch sees what is there already. One that a job has thrown away is brought again.
    for (const [index, commit] of last?.has.entries() ?? []) await git([...at, 'update-ref', `refs/laid/had/${index}`, commit]);
    const came = await each([() => git([...at, 'fetch', '-q', '--no-tags', '--no-write-fetch-head', '--no-auto-gc', '--update-head-ok', store,
      `+${code.work}:refs/laid/work`, `+${code.head}:refs/laid/head`, ...code.branches.map(({ name, commit }) => `+${commit}:refs/heads/${name}`)]),
      // A job may have cut off its history or thrown objects away, and the fetch asks for nothing that lies behind a commit it finds.
      () => git([...at, 'rev-list', '--objects', '--quiet', 'refs/laid/work', 'refs/laid/head', '--branches'])]);
    if (came !== 'done') return came;
    await remove(`${own}/refs/laid/had`);

    // The files come from the store and not from the objects of the copy, which a job can write. The index beside the copy knows
    // which of them have not changed since the last time.
    const ours = { GIT_DIR: store, GIT_WORK_TREE: mine, GIT_INDEX_FILE: `${mine}.index` };
    await remove(`${mine}.index.lock`);
    const listed = await git([...at, 'ls-tree', '-r', '-d', '-z', code.work], ours);
    if (listed.code !== 0) return 'no-code';
    const folders = new Map(listed.out.split('\0').filter(Boolean).map((line) => [line.slice(line.indexOf('\t') + 1), line.startsWith('160000 ')]));
    /**
     * A job, or a version before this one, can have left a link in the place of a folder that stays or of packages, and a preparation or a job would
     * empty what it leads to. What the copy was prepared with is gone with it. A link of the commit is code.
     */
    const linksGo = async (names: readonly string[]): Promise<'done' | NotLaid> => {
      for (const name of names) {
        const parts = name.split('/').filter((part) => part !== '');
        for (let to = 1; to <= parts.length; to += 1) {
          const link = parts.slice(0, to).join('/');
          const found = await there(lstat(`${mine}/${link}`));
          if (found === null) break;
          if (!found.isSymbolicLink() || await staysIn(mine, `${mine}/${link}`)) continue;
          const has = await git([...at, 'ls-tree', '-z', code.work, '--', link], { ...ours, GIT_LITERAL_PATHSPECS: '1' });
          if (has.code !== 0) return 'no-code';
          if (!has.out.startsWith('120000 ')) { await remove(`${mine}.prepared`); await remove(`${mine}/${link}`); }
          break;
        }
      }
      return 'done';
    };
    if (await linksGo(keep) !== 'done') return 'no-code';
    /** What of the packages is laid in one piece. A folder in which the commit has files is none, however the archive names it. */
    const piecesOf = async (name: string): Promise<readonly string[]> => {
      if (!folders.has(name)) return [name];
      const at = `${packages}/${sum}/files/${name}`;
      return (await there(lstat(at)))?.isDirectory() ? (await Promise.all((await namesIn(at)).map((one) => piecesOf(`${name}/${one}`)))).flat() : [];
    };
    // An archive can name a folder after a file in it, and the folder is laid first.
    const pieces = (await Promise.all(fetched.map(piecesOf))).flat().toSorted();
    const lies = sum === null ? '' : `${sum} ${JSON.stringify(pieces)}`;
    const same = lies !== '' && last?.packages === lies;
    // Whatever stands there after the files of the commit have come is theirs.
    if (!same) for (const piece of pieces) if (!await leadsOut(mine, piece)) await removeLocked(`${mine}/${piece}`);
    const how = await each([
      () => git([...at, 'read-tree', '--reset', '-u', code.work], ours),
      () => git([...at, 'checkout-index', '-q', '-f', '-a', '-u'], ours),
      () => git([...at, 'clean', '-ffdxq', ...[...stay, ...same ? pieces : []].flatMap((name) => ['-e', `/${asName(name)}`])], ours),
    ]);
    if (how !== 'done') return how;
    // Git passes over a repository in a folder of the commit, and over all that lies where another repository belongs.
    for (const [name, isAnother] of folders) {
      if (isBelow(stay, name)) continue;
      if (isAnother) { await removeLocked(`${mine}/${name}`); await folder(`${mine}/${name}`); } else { await removeLocked(`${mine}/${name}/.git`); await openFolder(`${mine}/${name}`); }
    }
    // Only now it is seen which of them led to something that the last job had made.
    if (await linksGo([...keep, ...pieces]) !== 'done') return 'no-code';
    const stands = await each([() => git([...at, 'update-ref', '--no-deref', 'HEAD', code.head]), () => git([...at, 'read-tree', code.head])]);
    if (stands !== 'done') return stands;
    // It says "needs update" with an error when the job has changes that are in no commit, and those are meant.
    await git([...at, 'update-index', '-q', '--refresh']);

    for (const piece of pieces) {
      if (await leadsOut(mine, piece)) return 'no-code';
      if (!await there(lstat(`${mine}/${piece}`))) await copyAll(`${packages}/${sum}/files/${piece}`, `${mine}/${piece}`);
    }
    if (code.brought) {
      const brought = { GIT_DIR: store, GIT_WORK_TREE: tmp, GIT_INDEX_FILE: `${tmp}/.brought` };
      await folder(broughtTo(tmp), 0o700);
      const came = await each([() => git(['read-tree', code.brought as string], brought), () => git(['checkout-index', '-q', '-f', '-a', `--prefix=${broughtTo(tmp)}/`], brought)]);
      await remove(brought.GIT_INDEX_FILE);
      if (came !== 'done') return came;
    }
    await write(`${mine}.${prepares && !isTrusted ? 'open' : 'laid'}`, noteOf({ packages: lies, has: wantsOf({ ...code, brought: null }), keep: keeps }), 0o600);
    return 'done';
  }
  const unprepares = async (mine: string) => { for (const note of ['prepared', 'made']) await remove(`${mine}.${note}`); };
  /** Nothing of the folders that stay is left for the next lay, so the copy is prepared anew. */
  async function cleans(mine: string, keep: readonly FileName[]): Promise<void> {
    await unprepares(mine);
    if (await there(lstat(mine))) for (const name of keep) if (!await leadsOut(mine, name)) await removeLocked(`${mine}/${name}`);
  }
  /** An empty folder is nothing, and a file in the place of one is all that lies there. */
  async function lyingIn(mine: string, keep: readonly FileName[]): Promise<Lying> {
    /** Whoever replaces or changes it gives it another one. */
    const stateOf = async (path: string) => { const lies = await unlessShut(there(lstat(path, { bigint: true }))); return lies === null || lies === 'could not ask' ? lies : `${lies.ino} ${lies.ctimeNs}`; };
    const all = new Map<FileName, ReadonlyMap<string, string>>();
    for (const name of keep) {
      const folder = `${mine}/${name}`;
      const is = await unlessShut(there(lstat(folder)));
      if (is === null) continue;
      const paths = is !== 'could not ask' && is.isDirectory() ? (await opened(folder)).map((one) => `${name}/${one}`) : [name];
      const found = new Map<string, string>();
      for (const one of paths) { const state = await stateOf(`${mine}/${one}`); if (state !== null) found.set(one, state); }
      if (found.size) all.set(name, found);
    }
    return all;
  }
  const madeIn = async (mine: string): Promise<ReadonlySet<string>> => new Set((await textIn(`${mine}.made`))?.split('\0'));
  /** Takes away all that says what a copy is. */
  const forgets = async (mine: string) => { for (const note of ['laid', 'open', 'prepared', 'made', 'job', 'index', 'index.lock']) await remove(`${mine}.${note}`); };

  /** The files below a folder that `bring` means, with the name under which each goes out, and those that cannot. */
  async function meant(root: string, before: '' | typeof IN_TMPDIR, bring: readonly FileName[]): Promise<{ readonly found: readonly Found[]; readonly behind: readonly string[] }> {
    const [found, behind]: [Found[], string[]] = [[], []];
    async function looks(below: string): Promise<void> {
      const lies = await unlessShut(there(readdir(`${root}/${below}`, { withFileTypes: true })));
      // A name that is no text comes back as another one, under which nothing lies.
      if (lies === null || lies === 'could not ask') { if (below) behind.push(`${before}${below}`); return; }
      for (const one of lies) {
        const name = `${before}${below}${one.name}`;
        if (one.isDirectory()) { if (mayHold(bring, name)) await looks(`${below}${one.name}/`); continue; }
        if (!one.isFile() || !brings(bring, name)) continue;
        const path = `${root}/${below}${one.name}`;
        const lies = await unlessShut(there(lstat(path)));
        if (!isFileName(name) || lies === null || lies === 'could not ask' || lies.mode & LENDS_RIGHTS) behind.push(name);
        else found.push({ name, path, length: lies.size, runs: (lies.mode & 0o111) !== 0 });
      }
    }
    await looks('');
    return { found, behind };
  }

  /** A note in the folder of a run, nothing when there is none, and an empty text when nobody can read it: a job shares the account, and can have put anything in its place. */
  async function noteOn(run: Mark, name: 'tmp' | 'asks-docker'): Promise<string | null> {
    const said = await secretIn(inRun(atWork, run, name), NOTE_MOST);
    return said === 'absent' ? null : typeof said === 'string' ? '' : Buffer.from(said).toString();
  }
  /** The temporary folder of a run, and nothing when its note names none: whatever a damaged note says is deleted, and its containers go. */
  async function tmpOf(run: Mark): Promise<string> { const said = await noteOn(run, 'tmp') ?? ''; return TMP.test(said) ? said : ''; }
  /** Has the containers of a run ended, and says whether none can be left. */
  async function ended(run: Mark, tmp: string, ends: Ends): Promise<boolean> {
    const note = await noteOn(run, 'asks-docker');
    if (note === null) return true;
    const door = doorIn(note, clock.now(), (path) => [ofAll[1], ownOf(run)[1]].some((all) => path.startsWith(`${all}/`) && isMark(path.slice(all.length + 1))));
    const noted = door && tmp ? { ...door, tmp } : null;
    const copy = noted?.copy;
    // While this holds the copy no job begins on it. Where no copies lie, nobody has one. One that has it already knows better which of its containers wait there.
    const got = !copy || run === mine?.run ? null : await there(roomFor(lock(`${copy}.lock`)));
    const isTaken = got === 'held' || got === 'no-room';
    try {
      if (await ends({ run, noted, isTaken }) !== 'done' || isTaken) return false;
      await removeLocked(inRun(atWork, run, 'asks-docker'));
      return true;
    } finally { if (got !== null && typeof got === 'object') got.free(); }
  }
  /** Has Docker give back what a container has left in a folder, and says whether it did. It asks no more often than a tidying does. */
  function takingBack(says: Goes): (folder: string) => Promise<boolean> {
    let unheard = 0;
    return async (folder) => {
      if (unheard >= UNHEARD_MOST) return false;
      if (await says(folder, true, true) !== 'could not ask') return true;
      unheard += 1;
      return false;
    };
  }
  /** A container that ran as another user can have left files that this account cannot delete. All in the folder changes hands then, so it has to be a folder of this account, and no link. */
  async function tmpGoes(tmp: string, takesBack: ReturnType<typeof takingBack>): Promise<boolean> {
    if (await goes(removeLocked(tmp))) return true;
    const lies = await there(lstat(tmp));
    return lies !== null && lies.isDirectory() && lies.uid === process.getuid?.() && await takesBack(tmp) && goes(removeLocked(tmp));
  }
  /** Says whether nothing of it is left. What goes wrong at one part of it keeps no other part here. */
  async function forget(run: Mark, now: number, says: Goes, takesBack: ReturnType<typeof takingBack>, ends: Ends, keeps: Keeps): Promise<boolean | 'could not ask'> {
    const tmp = await tmpOf(run);
    let [isHeard, isGone] = [await ended(run, tmp, ends).catch(keeps), true];
    const drops = async (path: string) => { if (!await goes(removeLocked(path)).catch(keeps)) isGone = false; };
    if (tmp && !await tmpGoes(tmp, takesBack).catch(keeps)) isGone = false;
    const [store, own, packed] = ownOf(run);
    // Of a copy whose containers could not be asked for, only that is left.
    for (const name of new Set((await opened(own).catch(keeps) || []).map((one) => one.replace(/\.containers$/, '')))) if (isMark(name)) {
      const mine = `${own}/${name}`;
      isHeard = await (async () => {
        const mayHaveContainers = await there(lstat(`${mine}.containers`)) !== null;
        const how = await says(mine, mayHaveContainers);
        if (!await goes(removeLocked(mine))) { await says(mine, mayHaveContainers, true); await drops(mine); }
        return how !== 'could not ask';
      })().catch(keeps) && isHeard;
    }
    const lies = isHeard ? null : await there(lstat(inRun(atWork, run, 'git')));
    if (!isGone || (lies && now - lies.mtimeMs < WAITS_FOR_DOCKER)) {
      // Whoever clears next finds here for which copy Docker has still to be asked.
      for (const name of await opened(own).catch(keeps) || []) if (!name.endsWith('.containers')) await drops(`${own}/${name}`);
      for (const path of [store, packed, inRun(atWork, run, 'files')]) await drops(path);
      return isGone ? false : 'could not ask';
    }
    await drops(`${atWork}/${run}`);
    // No run has this name again, so nobody waits for its lock.
    if (isGone) await remove(`${atWork}/${run}.lock`);
    return isGone || 'could not ask';
  }
  /** Deletes runs of which nobody is left, so `many` at most, and says whether another one is at work, and whether something of one stays. */
  async function runsGo(now: number, many: number, says: Goes, shows: Shows, ends: Ends, keeps: Keeps): Promise<{ readonly alive: boolean; readonly left: boolean }> {
    let [alive, left, went] = [false, false, 0];
    const names = await namesIn(atWork);
    const takesBack = takingBack(says);
    async function runGoes(run: Mark): Promise<void> {
      const got = await roomFor(lock(`${atWork}/${run}.lock`));
      if (got === 'held' || got === 'no-room') { alive = true; return; }
      try {
        const isOver = await shows(run, await tmpOf(run)) === 'no';
        alive ||= !isOver;
        left ||= !isOver;
        if (!isOver || went >= many) return;
        const how = await forget(run, now, says, takesBack, ends, keeps);
        // One whose Docker does not answer has taken its time too.
        if (how !== 'could not ask') went += 1;
        left ||= how !== true;
      } finally { got.free(); }
    }
    for (const run of names.filter(isMark)) if (run !== mine?.run && await runGoes(run).catch(keeps) === false) [alive, left] = [true, true];
    // A worker that was killed between its lock and its folder has left the first alone.
    for (const name of names) if (name.endsWith('.lock') && !names.includes(name.slice(0, -'.lock'.length))) {
      const lies = await there(lstat(`${atWork}/${name}`));
      if (lies && now - lies.mtimeMs >= DAY) await goes(removeLocked(`${atWork}/${name}`)).catch(keeps);
    }
    return { alive, left };
  }
  const usedAt = async (path: string) => Number(await textIn(path) ?? NaN);
  const uses = (path: string) => write(path, String(clock.now()), 0o600);
  /** What the copies take. A note says it for the last use that it was measured after, so a job that begins meanwhile makes it old. */
  async function weigh(all: readonly { readonly name: string; readonly used: number }[], keeps: Keeps): Promise<readonly Weighed[]> {
    const weighed: Weighed[] = [];
    let measured = 0;
    for (const { name, used } of all.toSorted((one, other) => other.used - one.used)) {
      const mine = `${copies}/${name}`;
      const [, bytes, after] = /^(\d+) (\d+)$/.exec(await textIn(`${mine}.size`).catch(keeps) || '') ?? [];
      let takes = bytes === undefined ? null : Number(bytes);
      if ((takes === null || Number(after) !== used) && measured < MEASURED_MOST) {
        measured += 1;
        const now = await measure(mine).catch(keeps);
        if (now !== false) { takes = now; await roomFor(write(`${mine}.size`, `${now} ${used}`, 0o600)).catch(keeps); }
      }
      weighed.push({ name, used, bytes: takes });
    }
    return weighed;
  }
  /** Does this only while no other tidying does, on a disk that has room for the lock. */
  async function alone(does: () => Promise<void>): Promise<void> {
    const got = await roomFor(lock(`${copies}/.fit.lock`));
    if (got === 'held' || got === 'no-room') return;
    try { await does(); } finally { got.free(); }
  }

  return {
    async begin(run, alone = false) {
      const at = `${atWork}/${run}`;
      const made = await roomFor((async () => {
        await ground();
        // Whoever tidies sees a folder only when somebody holds it already.
        const held = await lock(`${at}.lock`);
        if (held === 'held') return 'taken' as const;
        if (await newFolder(at) === 'there') { held.free(); return 'taken' as const; }
        mine = { run, held };
        if (alone) { await folder(inRun(atWork, run, 'own'), 0o700); [stores, copies, packages] = ownOf(run); await ground(); }
        const tmp = await realpath(await ownFolder('/tmp/j-'));
        try {
          await writeFirm(inRun(atWork, run, 'tmp'), tmp, 0o600);
          await write(inRun(atWork, run, 'git'), '[uploadpack]\n\tallowAnySHA1InWant = true\n[gc]\n\tauto = 0\n[maintenance]\n\tauto = false\n[init]\n\tdefaultBranch = main\n[advice]\n\tdetachedHead = false\n', 0o600);
        } catch (error) { await remove(tmp); throw error; }
        return { tmp };
      })());
      if (made === 'taken') return made;
      if (made === 'no-room') await remove(at);
      settings = inRun(atWork, run, 'git');
      return made;
    },
    async has(store, most) {
      if (!await there(lstat(`${stores}/${store}`))) return [];
      const holds = await git(['-C', `${stores}/${store}`, 'for-each-ref', '--sort=-creatordate', `--count=${most}`, '--format=%(objectname)', 'refs/commits/']);
      if (holds.code === 0) return linesOf(holds).filter(isCommitNumber);
      damaged.add(store);
      return [];
    },
    async gather(run, bytes) {
      const file = inRun(atWork, run, 'came');
      await remove(file);
      const how = bytes.size ? await roomFor(gather(file, bytes.pieces())) : 'whole';
      if (how !== 'whole') await remove(file);
      return how;
    },
    async take(run, code) {
      const [at, file, fresh, form] = [`${stores}/${code.store}`, inRun(atWork, run, 'came'), inRun(atWork, run, 'store'), formOf(code.work)] as const;
      // Nothing in it could be named to the receiver, so what has come is the whole.
      if (damaged.delete(code.store)) await away(at);
      await ground();
      let begun: 'done' | NotLaid = 'done';
      const begins = async () => {
        begun = await each([() => git(['init', '-q', '--bare', '--template=', `--object-format=${form}`, fresh])]);
        if (begun !== 'done') return null;
        await plain(fresh, form);
        return fresh;
      };
      if (await roomFor((async () => { await wholeFolder(at, BARE, begins); if (begun === 'done') await plain(at, form); })()) === 'no-room') return 'no-room';
      if (begun !== 'done') return begun;
      const how = await each([
        ...await there(lstat(file)) ? [() => git(['-C', at, 'bundle', 'unbundle', file])] : [],
        () => git(['-C', at, 'rev-list', '--no-walk', '--quiet', ...wantsOf(code)]),
      ]);
      await remove(file);
      if (how !== 'done') return how;
      // Only so that the next fetch can leave them out. Without its name a commit is brought again, and that is all.
      for (const one of wantsOf(code)) await git(['-C', at, 'update-ref', `refs/commits/${one}`, one]);
      // Several workers can note it at once, so each writes it in the folder of its own run.
      const noted = inRun(atWork, run, 'used');
      return await roomFor((async () => { await uses(noted); await move(noted, `${at}.used`); })()) === 'no-room' ? 'no-room' : 'taken';
    },
    async hasPackages(sum) {
      if (!await there(lstat(`${packages}/${sum}`))) return false;
      await roomFor(there(uses(`${packages}/${sum}/used`)));
      // Another worker may have tidied them away meanwhile, and one that notes the same at this moment has only taken the note along.
      return await there(lstat(`${packages}/${sum}`)) !== null;
    },
    async takePackages(run, sum) {
      const [file, beside] = [inRun(atWork, run, 'came'), inRun(atWork, run, 'packages')];
      const came = await roomFor((async () => {
        await ground();
        await folder(`${beside}/files`, 0o700);
        try { await write(`${beside}/folders`, JSON.stringify(await unpack(file, `${beside}/files`)), 0o600); } catch (error) { if (isMissing(error) || ['CUT', 'Z_DATA_ERROR', 'Z_BUF_ERROR'].includes(codeOf(error))) return 'no-code' as const; throw error; }
        await uses(`${beside}/used`);
        // Another job may have brought the same meanwhile.
        if (!await there(lstat(`${packages}/${sum}`)) && !await goes(move(beside, `${packages}/${sum}`)) && !await there(lstat(`${packages}/${sum}`))) return 'no-code' as const;
        return 'taken' as const;
      })());
      for (const path of [file, beside]) await removeLocked(path);
      return came;
    },
    async picks(copy) {
      return roomFor((async () => {
        await ground();
        if (await takes(copy)) return copy;
        if (await free(copies) < SHORT_OF_ROOM) return 'none' as const;
        for (const one of besidesOf(copy)) if (one !== copy && await takes(one)) return one;
        return 'none' as const;
      })());
    },
    async lay(copy, what) {
      const mine = `${copies}/${copy}`;
      const lays = async (last: Last | null) => {
        if (stops.signal.aborted) return 'no-code';
        const how = await unlessShut(roomFor((async () => { await ground(); await uses(`${mine}.used`); if (what.clean) await cleans(mine, what.keep); return laid(mine, what, last); })()));
        return how === 'done' ? { folder: mine, ...stays && { kept: stays } } : how === 'could not ask' ? 'no-code' : how;
      };
      const isOver = () => how !== 'no-code' || stops.signal.aborted;
      const isMine = await roomFor((async () => { await ground(); return held.has(copy) || takes(copy); })());
      if (isMine !== true) return isMine || 'no-code';
      const [noted, open] = [await textIn(`${mine}.laid`), await textIn(`${mine}.open`)];
      const last = noted !== null ? lastOf(noted) : open !== null ? { ...lastOf(open), packages: '', keep: null } : null;
      let how = await lays(last);
      if (isOver()) return how;
      // A job may have closed folders to itself, or left a Git that is none. The folders that stay are kept.
      if (!await goes((async () => { await there(unlock(mine)); await removeLocked(`${mine}/.git`); await remove(`${mine}.index`); })())) return how;
      how = await lays(last && { ...last, packages: '' });
      if (isOver()) return how;
      // No copy can come from a store that lacks something. The next job is asked for all of it.
      const isSound = (await git(['-C', `${stores}/${what.code.store}`, 'rev-list', '--objects', '--quiet', ...wantsOf(what.code)])).code === 0;
      if (stops.signal.aborted) return how;
      if (!isSound) { await goes(away(`${stores}/${what.code.store}`)); return how; }
      if (!await goes((async () => { await forgets(mine); await removeLocked(mine); })())) return how;
      return lays(null);
    },
    // A name that changes needs no room on the disk, and nothing in between.
    async hands(copy, job = null) {
      const mine = `${copies}/${copy}`;
      had.add(copy);
      await there(move(`${mine}.laid`, `${mine}.open`));
      // Without room for it the next job says less, and that is all.
      if (job === null || await roomFor(write(`${mine}.job`, String(job), 0o600)) === 'no-room') await remove(`${mine}.job`);
    },
    async back(copy) { await there(move(`${copies}/${copy}.open`, `${copies}/${copy}.laid`)); },
    async mayHaveContainers(copy) { return await roomFor(write(`${copies}/${copy}.containers`, '', 0o600)) === 'no-room' ? 'no-room' : 'kept'; },
    async notesDoor(run, { copy, folder }) { return await roomFor(writeFirm(inRun(atWork, run, 'asks-docker'), doorNote({ began: clock.now(), copy: copy && `${copies}/${copy}`, folder: copy === null ? folder : null }), 0o600)) === 'no-room' ? 'no-room' : 'kept'; },
    where: (copy) => `${copies}/${copy}`,
    sums: (copy, names) => Promise.all(names.map((name) => sumOf(`${copies}/${copy}/${name}`))),
    noted: (copy) => textIn(`${copies}/${copy}.prepared`),
    async note(copy, text) {
      if (text === null) { await remove(`${copies}/${copy}.prepared`); return 'kept'; }
      return await roomFor(write(`${copies}/${copy}.prepared`, text, 0o600)) === 'no-room' ? 'no-room' : 'kept';
    },
    async made(copy, keep) {
      const mine = `${copies}/${copy}`;
      const [before, now] = [lain, await lyingIn(mine, keep)];
      const known = await madeIn(mine);
      const made = new Set([...now].flatMap(([name, all]) => [...all].filter(([one, state]) => known.has(one) || before.get(name)?.get(one) !== state).map(([one]) => one)));
      // Without room for it the next job says more than it has to, and that is all.
      if (await roomFor(write(`${mine}.made`, [...made].join('\0'), 0o600)) === 'no-room') await remove(`${mine}.made`);
      return leftBy(stays?.of ?? null, now, made);
    },
    async pack(run, { copy, tmp }, bring) {
      const all = [...copy === null ? [] : [await meant(`${copies}/${copy}`, '', bring)], await meant(tmp, IN_TMPDIR, bring)];
      const [found, behind] = [all.flatMap((one) => one.found), all.flatMap((one) => [...one.behind])];
      // Before a disk is filled with what may not go out.
      if (!mayGo(found.map(({ name, length, runs }) => ({ name, length, runs, bytes: bytesIn('', 0) })))) return 'too-large';
      return roomFor((async () => {
        await folder(inRun(atWork, run, 'files'), 0o700);
        const files: Files[] = [];
        for (const [index, { name, path, runs }] of found.entries()) {
          const packed = `${inRun(atWork, run, 'files')}/${index}`;
          const length = await unlessShut(there(pack(path, packed)));
          if (length === null || length === 'could not ask') { behind.push(name); await remove(packed); continue; }
          files.push({ name, length, runs, bytes: bytesIn(packed, (await lstat(packed)).size) });
        }
        return { files, behind };
      })());
    },
    stop() { stops.abort(); },
    async drop(run, says = async () => 'done', ends = async () => 'done') {
      const faults: unknown[] = [];
      const keeps = (error: unknown) => { faults.push(error); return false as const; };
      const over = async (copy: Mark) => { if (await textIn(`${copies}/${copy}.used`) !== null) await roomFor(uses(`${copies}/${copy}.used`)); };
      for (const copy of had) if (held.has(copy)) await over(copy).catch(keeps);
      had.clear();
      await forget(run, clock.now(), says, takingBack(says), ends, keeps);
      mine?.held.free();
      mine = undefined;
      for (const one of held.values()) one.free();
      held.clear();
      if (faults.length) throw faults[0];
    },
    async clear(now, says, shows, ends = async () => 'done') {
      try { return (await runsGo(now, Infinity, says, shows, ends, () => false)).left ? 'left' : 'cleared'; } catch { return 'could not ask'; }
    },
    async tidy(now, says, shows, ends = async () => 'done', ended = null) {
      [stores, copies, packages] = ofAll;
      await ground();
      // What goes wrong at one of them ends the tidying of no other, and is told after the last.
      const faults: unknown[] = [];
      const keeps = (error: unknown) => { faults.push(error); return false as const; };
      const { alive } = await runsGo(now, 1, says, shows, ends, keeps);
      const all = (await namesIn(copies)).flatMap((file) => file.endsWith('.used') ? [file.slice(0, -'.used'.length)] : []);
      // Where nobody can say how much is free, nothing counts as short.
      const said = await free(copies).catch(keeps);
      const room = said === false ? Infinity : said;
      const lies: { readonly name: string; readonly used: number }[] = [];
      for (const name of all) {
        const used = await usedAt(`${copies}/${name}.used`).catch(keeps);
        if (used !== false && Number.isFinite(used)) lies.push({ name, used });
      }
      const isExpired = (name: string, used: number) => now - used >= staysFor(name, all, room);
      let unheard = 0;
      const copyGoes = async (mine: string, may: (used: number) => boolean) => {
        const got = await roomFor(lock(`${mine}.lock`));
        if (got === 'held' || got === 'no-room') return false;
        try {
          // Another worker can have used it and let it go since the look, or taken it away.
          const used = await usedAt(`${mine}.used`);
          if (!Number.isFinite(used) || !may(used)) return false;
          const old = now - used;
          const mayHaveContainers = await textIn(`${mine}.containers`) !== null;
          if (mayHaveContainers && unheard >= UNHEARD_MOST) return false;
          if (await says(mine, mayHaveContainers) === 'could not ask') { unheard += 1; if (old < COPY_STAYS + WAITS_FOR_DOCKER) return false; }
          await forgets(mine);
          if (!await goes(aside(mine))) return false;
          await remove(`${mine}.containers`);
          await remove(`${mine}.used`);
          await remove(`${mine}.size`);
          return true;
        } finally { got.free(); }
      };
      const storeGoes = async (store: string) => {
        if (now - await usedAt(`${store}.used`) < STORES_STAY && (await namesIn(`${store}/objects/pack`)).length < 2 * PACKS_MOST) return false;
        if (!await goes(away(store))) return false;
        await remove(`${store}.used`);
        return true;
      };
      const packagesGo = async (path: string) => now - await usedAt(`${path}/used`) >= PACKAGES_STAY && goes(away(path));
      const stay: { readonly name: string; readonly used: number }[] = [];
      for (const one of lies.toSorted((one, other) => one.used - other.used)) {
        const went = isExpired(one.name, one.used) && await copyGoes(`${copies}/${one.name}`, (used) => isExpired(one.name, used)).catch(keeps);
        if (!went) stay.push(one);
      }
      const isGone = async (name: string) => await textIn(`${copies}/${name}.used`) === null;
      // Two at once would each take for what the other has taken already.
      await alone(async () => {
        const left: typeof stay = [];
        for (const one of stay) if (!await isGone(one.name).catch(keeps)) left.push(one);
        // One that has expired for somebody else meanwhile has made its room too.
        await fit(await weigh(left, keeps), ended, async ({ name, used }) => await copyGoes(`${copies}/${name}`, (now) => now === used).catch(keeps) || await isGone(name).catch(keeps));
      }).catch(keeps);
      // A version before this one takes a copy away and leaves its size.
      for (const file of await namesIn(copies)) if (file.endsWith('.size') && !all.includes(file.slice(0, -'.size'.length))) await remove(`${copies}/${file}`).catch(keeps);
      for (const place of [copies, stores, packages]) for (const name of await namesIn(place)) if (name.endsWith(GOES)) await goes(removeLocked(`${place}/${name}`)).catch(keeps);
      // Another job may stand between the bundle that it took and the copy that it lays.
      if (!alive) for (const file of await namesIn(stores)) if (file.endsWith('.used') && await storeGoes(`${stores}/${file.slice(0, -'.used'.length)}`).catch(keeps)) break;
      for (const sum of await namesIn(packages)) if (await packagesGo(`${packages}/${sum}`).catch(keeps)) break;
      if (faults.length) throw faults[0];
    },
  };
}
/** Hears what went wrong at one thing, so that the next one has its turn. */
type Keeps = (error: unknown) => false;
type Found = { readonly name: FileName; readonly path: string; readonly length: number; readonly runs: boolean };
/** Git reads a pattern there, and a name of `keep` is none. */
const asName = (name: string) => name.replaceAll(/[\\*?[\]!#]/g, '\\$&').replace(/\/+$/, '');
