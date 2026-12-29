import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { lstat, readdir, stat } from 'node:fs/promises';
import { firm, folder, gather, isNoRoom, move, remove, touch, write } from '../../../careful/files.ts';
import { behind, prints, start, type Ended } from '../../../careful/programs.ts';
import { fault } from '../../domain/fault.ts';
import { filesIn } from '../../domain/held.ts';
import { isCommitNumber, isMark, type Bytes, type CommitNumber, type Mark } from '../../domain/texts.ts';
import type { Clock } from '../../ports/clock.ts';
import type { Came, Looks, Store } from '../../ports/store.ts';

/** A large repository on a slow disk. */
const GIT_MOST = 30 * 60_000;
const MARK_LENGTH = 24;
const SET = ['core.hooksPath=/dev/null', 'core.fsmonitor=false', 'core.fsync=all', 'gc.auto=0', 'maintenance.auto=false'].flatMap((one) => ['-c', one]);
/** Nothing that a person has set for their own work counts here. */
const ALWAYS = { GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1', GIT_NO_REPLACE_OBJECTS: '1', GIT_TERMINAL_PROMPT: '0', GIT_NO_LAZY_FETCH: '1' };
/** What is on its way out. No mark has a dot. */
const GOES = '.goes';
/** A text that is longer counts as none. */
const TEXT_MOST = 1_000_000;
const NONE: Bytes = { size: 0, async *pieces() {} };

const isMissing = (error: unknown) => ['ENOENT', 'ENOTDIR'].includes((error as NodeJS.ErrnoException).code ?? '');
async function there<T>(ask: Promise<T>): Promise<T | null> {
  try { return await ask; } catch (error) { if (isMissing(error)) return null; throw error; }
}
async function roomFor<T>(work: Promise<T>): Promise<T | 'no room'> {
  try { return await work; } catch (error) { if (isNoRoom(error)) return 'no room'; throw error; }
}
const namesIn = async (path: string): Promise<readonly string[]> => await there(readdir(path)) ?? [];
const linesOf = ({ out }: Ended) => out.split('\n').filter(Boolean);
const commitsOf = ({ work, others, brought }: Came) => [...new Set([work, ...others, ...brought ? [brought] : []])];
/** Git often says only that it could not write, and leaves out why. */
const isFull = ({ bad }: Ended) => /No space left on device|Disk quota exceeded|File too large|(unable|failed) to write|couldn't write|could not write|write error/i.test(bad) && !/denied/i.test(bad);
const sumOf = (text: string): Mark => {
  const mark = createHash('sha256').update(text).digest('hex').slice(0, MARK_LENGTH);
  if (!isMark(mark)) throw fault('a sum holds a sign that no mark has');
  return mark;
};

/** Everything lies below `place`: `stores`, what comes for a job in `coming`, and bundles that are ready in `ready`. `no git`: there is none here, or it is too old. */
export async function storesIn(place: string, clock: Clock): Promise<Store | 'no git'> {
  const git = (args: readonly string[], variables: Readonly<Record<string, string>> = {}) => start('git', [...SET, ...args], GIT_MOST, { ...ALWAYS, ...variables });
  /** For what is much work the first time. It holds nobody up. */
  const gently = (args: readonly string[], variables: Readonly<Record<string, string>> = {}) => start(...behind('git', [...SET, ...args]), GIT_MOST, { ...ALWAYS, ...variables });
  const [, first = 0, second = 0] = /^git version (\d+)\.(\d+)/.exec((await git(['--version'])).out)?.map(Number) ?? [];
  // The first that numbers commits in both forms and says all that is asked of it here.
  if (first < 2 || (first === 2 && second < 34)) return 'no git';
  const at = (store: Mark) => `${place}/stores/${store}`;
  const coming = (job: Mark) => `${place}/coming/${job}`;
  const isThere = async (path: string) => await there(lstat(path)) !== null;
  const uses = (store: Mark) => touch(`${at(store)}/used`, clock.now());

  async function begin(store: Mark, form: string): Promise<Ended | 'there'> {
    if (await isThere(`${at(store)}/used`)) return 'there';
    await remove(at(store));
    await folder(`${place}/stores`, 0o700);
    const made = await git(['init', '-q', '--bare', '--template=', `--object-format=${form}`, at(store)]);
    // It is a store from here on, and what broke off before is made anew.
    if (made.code === 0) await write(`${at(store)}/used`, '', 0o600);
    return made;
  }
  /** Takes it from its place in one move, so that nobody ever finds half of it. */
  async function drop(store: Mark): Promise<void> {
    await remove(`${at(store)}${GOES}`);
    await there(move(at(store), `${at(store)}${GOES}`));
    await remove(`${at(store)}${GOES}`);
  }
  async function named(store: Mark, below: string): Promise<readonly CommitNumber[]> {
    const said = await git(['-C', at(store), 'for-each-ref', '--sort=-creatordate', '--format=%(objectname)', below]);
    return said.code === 0 ? linesOf(said).filter(isCommitNumber) : [];
  }
  /** What was looked at under which rules. The history and what was brought are looked at in two ways. */
  const partsOf = ({ work, others, brought }: Came, rules: string) => [
    { part: 'history' as const, commits: [...new Set([work, ...others])], clean: `refs/clean/${sumOf(rules)}/` },
    ...brought ? [{ part: 'brought' as const, commits: [brought], clean: `refs/clean/${sumOf(`brought ${rules}`)}/` }] : [],
  ];

  /** What comes lies in a folder of its own with the store behind it, until all of it is there and somebody has looked at it. */
  async function takes(store: Mark, job: Mark, code: Came, { rules, file, looks }: Looks): Promise<'taken' | 'refused' | 'lacks' | 'no room'> {
    const [bundle, objects, commits] = [`${coming(job)}/bundle`, `${coming(job)}/objects`, commitsOf(code)];
    const begun = await begin(store, code.work.length === 64 ? 'sha256' : 'sha1');
    if (begun !== 'there' && begun.code !== 0) return isFull(begun) ? 'no room' : 'lacks';
    await remove(objects);
    await folder(`${objects}/info`, 0o700);
    await write(`${objects}/info/alternates`, `${at(store)}/objects\n`, 0o600);
    const beside = { GIT_OBJECT_DIRECTORY: objects };
    const its = (args: readonly string[]) => git(['-C', at(store), ...args], beside);
    for (const args of [...await isThere(bundle) ? [['bundle', 'unbundle', bundle]] : [], ['rev-list', '--objects', '--quiet', ...commits, '--not', '--glob=refs/commits/*']]) {
      const how = await gently(['-C', at(store), ...args], beside);
      if (how.code !== 0) return isFull(how) ? 'no room' : 'lacks';
    }

    const path = `${code.work}:${file}`;
    const size = await its(['cat-file', '-s', path]);
    const text = size.code === 0 && Number(size.out) <= TEXT_MOST ? await its(['cat-file', 'blob', path]) : null;
    const parts = partsOf(code, rules);
    for (const { part, commits: mine, clean } of parts) {
      const seen = await named(store, clean);
      if (mine.every((one) => seen.includes(one))) continue;
      const [files, before] = await Promise.all([its(['ls-tree', '-r', '-l', '-z', ...mine.slice(0, 1)]), its(['rev-list', ...mine])]);
      if (files.code !== 0 || before.code !== 0) return 'lacks';
      const args = ['-C', at(store), 'fast-export', '--reference-excluded-parents', '--signed-tags=strip', '--reencode=no', ...mine, ...seen.map((one) => `^${one}`)];
      async function* printed(): AsyncGenerator<Uint8Array | 'could not ask'> {
        let how: number | null = null;
        for await (const one of prints(...behind('git', [...SET, ...args]), GIT_MOST, { ...ALWAYS, ...beside })) if ('code' in one) how = one.code; else yield one;
        if (how !== 0) yield 'could not ask';
      }
      if (!await looks(part, text?.code === 0 ? text.out : null, printed(), { files: filesIn(files.out), commits: linesOf(before) })) return 'refused';
    }

    const packs = await namesIn(`${objects}/pack`);
    await folder(`${at(store)}/objects/pack`);
    // Git takes a pack for whole as soon as its list is there.
    for (const one of packs.toSorted((a, b) => +a.endsWith('.idx') - +b.endsWith('.idx'))) await move(`${objects}/pack/${one}`, `${at(store)}/objects/pack/${one}`);
    await firm(`${at(store)}/objects/pack`);
    for (const [ref, one] of [...commits.map((one) => [`refs/commits/${one}`, one] as const), ...parts.flatMap(({ commits: mine, clean }) => mine.map((one) => [`${clean}${one}`, one] as const))]) {
      const how = await git(['-C', at(store), 'update-ref', ref, one]);
      if (how.code !== 0) return isFull(how) ? 'no room' : 'lacks';
    }
    await uses(store);
    return 'taken';
  }

  /** Bundles that are being made. Whoever asks for the same one waits for it. */
  const making = new Map<string, Promise<Bytes | 'nothing' | 'no room'>>();
  async function makes(store: Mark, name: string, commits: readonly CommitNumber[], has: readonly CommitNumber[]): Promise<Bytes | 'nothing' | 'no room'> {
    if (!await isThere(at(store))) return 'nothing';
    const file = `${place}/ready/${name}`;
    await uses(store);
    if (!await isThere(file)) {
      const known = has.length ? await git(['-C', at(store), 'rev-list', '--no-walk', '--ignore-missing', ...has]) : undefined;
      if (known && known.code !== 0) { await drop(store); return 'nothing'; }
      await folder(`${place}/ready`, 0o700);
      const made = await gently(['-C', at(store), 'bundle', 'create', '-q', `${file}.new`, ...commits.map((one) => `refs/commits/${one}`), ...known ? linesOf(known).map((one) => `^${one}`) : []]);
      if (/empty bundle/.test(made.bad)) return NONE;
      if (made.code !== 0) {
        await remove(`${file}.new`);
        if (isFull(made)) return 'no room';
        await drop(store);
        return 'nothing';
      }
      await move(`${file}.new`, file);
    }
    await touch(file, clock.now());
    return { size: (await stat(file)).size, async *pieces() { yield* createReadStream(file); } };
  }

  return {
    called: sumOf,
    has: async (store, most) => [...new Set(await named(store, 'refs/commits/'))].slice(0, most),
    async holds(store, code, rules) {
      for (const { commits, clean } of partsOf(code, rules)) { const seen = await named(store, clean); if (!commits.every((one) => seen.includes(one))) return false; }
      return true;
    },
    async gather(job, bytes) {
      await remove(coming(job));
      if (!bytes.size) return 'whole';
      const how = await roomFor((async () => { await folder(coming(job), 0o700); return gather(`${coming(job)}/bundle`, bytes.pieces()); })());
      if (how !== 'whole') await remove(coming(job));
      return how;
    },
    async take(store, job, code, look) {
      const how = await roomFor(takes(store, job, code, look));
      await remove(coming(job));
      if (how === 'lacks') await drop(store);
      return how;
    },
    async give(store, code, has) {
      const commits = commitsOf(code);
      const name = `${store}-${sumOf(JSON.stringify([commits, has.toSorted()]))}`;
      const mine = making.get(name) ?? roomFor(makes(store, name, commits, has)).finally(() => making.delete(name));
      making.set(name, mine);
      return mine;
    },
    async list() {
      const all = await Promise.all((await namesIn(`${place}/stores`)).filter(isMark).map(async (store) => {
        const used = await there(stat(`${at(store)}/used`));
        return { store, used: used?.mtimeMs ?? 0, parts: (await namesIn(`${at(store)}/objects/pack`)).filter((one) => one.endsWith('.pack')).length };
      }));
      return all;
    },
    async drop(store) {
      await drop(store);
      const isIts = (name: string) => name.startsWith(`${store}-`);
      // One that was begun before the store went lays its bundle there after that.
      await Promise.all([...making].map(([name, made]) => isIts(name) && made));
      for (const one of await namesIn(`${place}/ready`)) if (isIts(one)) await remove(`${place}/ready/${one}`);
    },
    async tidy(before) {
      for (const below of ['coming', 'ready']) for (const one of await namesIn(`${place}/${below}`)) {
        // The folder is as old as its beginning, and what still comes goes on for as long as it takes.
        const lies = await there(lstat(`${place}/${below}/${one}/bundle`)) ?? await there(lstat(`${place}/${below}/${one}`));
        if (lies && lies.mtimeMs < before && !making.has(one.replace(/\.new$/, ''))) await remove(`${place}/${below}/${one}`);
      }
      for (const one of await namesIn(`${place}/stores`)) if (one.endsWith(GOES)) await remove(`${place}/stores/${one}`);
    },
  };
}
