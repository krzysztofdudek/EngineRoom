import type { Copy, Ends, Goes, Shows } from '../../../src/run/ports/copy.ts';
import { besidesOf } from '../../../src/run/domain/prepared.ts';
import { fit, MEASURED_MOST, SHORT_OF_ROOM, staysFor } from '../../../src/run/domain/tidied.ts';
import { brings } from '../../../src/passage/offers.ts';
import { isFileName, type Bytes, type FileName, type Mark, type Sum } from '../../../src/shared/domain/texts.ts';
import { emptyCopy, frees, isIn, type Bundle, type Commit, type Folder, type Lying, type LyingCopy, type Packages, type Shelf } from '../../things/shelf.ts';

const DAY = 24 * 3_600_000;
const HOME = '/srv/jobs';

type Come = { readonly bundle: Bundle } | Packages | 'spoiled';
export type Account = {
  readonly shelf: Shelf;
  /** What holds a copy for this worker, and lets it go when it ends. */
  readonly program: object;
  now(): number;
  /** Whether this write finds room. */
  room(): boolean;
  /** So many bytes are free on the disk. */
  free?(): number;
  /** What a bundle or an archive holds, or that it broke off. */
  opens(bytes: Bytes): Promise<Come | 'gone'>;
  /** One of the steps of a lay, and between two of them a worker can be ended. */
  step(what: 'forgets' | 'clears' | 'packages' | 'notes'): Promise<void>;
};

/** The folder of packages that a file of them lies in. There can be several in one archive. */
const placeOf = (name: string) => /^(?:.*?\/)??node_modules(?=\/)/.exec(name)?.[0] ?? name;
/** Where a file of the packages lies beside a commit: a folder in which the commit has files belongs to the commit. */
function placeIn({ files }: Commit, { names = [] }: Packages, name: string): string {
  const parts = name.split('/');
  const isOfCommit = (folder: string) => [...files.keys()].some((one) => one.startsWith(`${folder}/`));
  let place = names.find((one) => isIn([one], name)) ?? placeOf(name);
  while (place !== name && isOfCommit(place)) place = parts.slice(0, place.split('/').length + 1).join('/');
  return place;
}

export function copyOf({ shelf, program, now, room, opens, step, free = () => Infinity }: Account): Copy {
  let stopped = false;
  const takes = (copy: Mark) => { const one = shelf.held.get(copy); if (!one) shelf.held.set(copy, { by: program, free: Promise.withResolvers() }); return !one || one.by === program; };
  let come: Come | null = null;
  const had = new Set<Mark>();
  /** What lay directly in the folders that stay when this worker laid the copy, and the job that had it before. */
  let [lain, of]: [ReadonlyMap<string, readonly Lying[]>, number | null] = [new Map(), null];
  /** By its path, each thing directly in this folder with the files of it. */
  const lyingIn = ({ files }: LyingCopy, folder: string) => Map.groupBy([...files].filter(([file]) => isIn([folder], file)), ([file]) => file === folder ? folder : `${folder}/${file.slice(folder.length + 1).split('/')[0]}`);
  const leftBy = (copy: LyingCopy, keep: readonly FileName[]) => {
    const folders = keep.filter((name) => [...lyingIn(copy, name).keys()].some((one) => !copy.made?.has(one)));
    return folders.length ? { of, folders } : null;
  };
  const allIn = (copy: LyingCopy, keep: readonly FileName[]) => new Map(keep.flatMap((name) => [...lyingIn(copy, name)].map(([one, files]) => [one, files.map(([, file]) => file)] as const)));
  const lies = (copy: Mark): LyingCopy => {
    const one = place.copies.get(copy) ?? emptyCopy(now());
    place.copies.set(copy, one);
    return one;
  };
  /** Where this worker finds its stores, copies and packages. */
  let [place, own]: [Pick<Shelf, 'stores' | 'copies' | 'packages'>, string] = [shelf, HOME];
  const folderOf = (copy: Mark) => `${own}/copies/${copy}`;
  /** Docker is asked for each copy of its own, and when it does not answer the names of these stay for a week. */
  async function forget(run: Mark, at: number, goes: Goes, ends: Ends): Promise<boolean> {
    const one = shelf.runs.get(run);
    if (!one) return true;
    let isHeard = true;
    if (one.door) {
      const { copy, at: lies, folder, began } = one.door;
      const by = copy === null ? undefined : shelf.held.get(copy)?.by;
      const isTaken = by !== undefined && by !== program;
      isHeard = await ends({ run, noted: { copy: lies, folder, tmp: one.tmp, began }, isTaken }) === 'done' && !isTaken;
      if (isHeard) delete one.door;
    }
    shelf.tmps.delete(one.tmp);
    for (const [copy, { containers, files, used }] of one.own?.copies ?? []) {
      const folder = `${HOME}/runs/${run}/own/copies/${copy}`;
      if (await goes(folder, containers) === 'could not ask' && at - used < 7 * DAY) isHeard = false;
      if ([...files.values()].some(({ kind }) => kind === 'of a container')) await goes(folder, containers, true);
      files.clear();
    }
    if (isHeard) shelf.runs.delete(run);
    else { one.own?.stores.clear(); one.own?.packages.clear(); }
    return isHeard;
  }
  /** Those with somebody at work, and those of which nobody is left. */
  async function runs(shows: Shows): Promise<readonly [readonly Mark[], readonly Mark[]]> {
    const [alive, dead]: [Mark[], Mark[]] = [[], []];
    for (const [run, { by, tmp }] of shelf.runs) if (by !== program) (by === null && await shows(run, tmp) === 'no' ? dead : alive).push(run);
    return [alive, dead];
  }
  return {
    async begin(run, alone = false) {
      if (shelf.runs.has(run)) return 'taken';
      if (!room()) return 'no-room';
      const tmp = `/tmp/j-${run}`;
      const mine = { stores: new Map(), copies: new Map(), packages: new Map() };
      shelf.runs.set(run, { tmp, by: program, ...alone && { own: mine } });
      if (alone) [place, own] = [mine, `${HOME}/runs/${run}/own`];
      shelf.tmps.set(tmp, new Map());
      return { tmp };
    },
    async has(store, most) { const one = place.stores.get(store); return !one || one.damaged ? [] : [...one.commits.keys()].reverse().slice(0, most); },
    async gather(_run, bytes) {
      come = null;
      if (!bytes.size) return 'whole';
      const how = await opens(bytes);
      if (how === 'gone') return how;
      if (!room()) return 'no-room';
      come = how;
      return 'whole';
    },
    async take(_run, { store, work, head, brought, branches }) {
      const there = place.stores.get(store);
      const mine = there && !there.damaged ? there.commits : new Map();
      const wants = [work, head, ...brought ? [brought] : [], ...branches.map(({ commit }) => commit)];
      if (come) {
        if (come === 'spoiled' || !('bundle' in come)) return 'no-code';
        const { bundle } = come;
        come = null;
        for (const { needs } of bundle.values()) if (needs.some((one) => !mine.has(one) && !bundle.has(one))) return 'no-code';
        for (const [number, commit] of bundle) mine.set(number, commit);
        place.stores.set(store, { commits: mine, used: now(), damaged: false });
      }
      return wants.every((one) => mine.has(one)) ? 'taken' : 'no-code';
    },
    hasPackages: async (sum) => { const one = place.packages.get(sum); if (one) one.used = now(); return one !== undefined; },
    async takePackages(_run, sum: Sum) {
      const files = come;
      come = null;
      if (files === null || files === 'spoiled' || !('files' in files)) return 'no-code';
      place.packages.set(sum, { ...files, used: now() });
      return 'taken';
    },
    async picks(copy) { return (free() < SHORT_OF_ROOM ? [copy] : besidesOf(copy)).find(takes) ?? 'none'; },
    async lay(copy, { code, packages, keep, tmp, prepares = false, clean = false }) {
      if (stopped || !takes(copy)) return 'no-code';
      if (!shelf.locks.has(copy)) { if (!room()) { frees(shelf, program, copy); return 'no-room'; } shelf.locks.add(copy); }
      const store = place.stores.get(code.store);
      const [work, brought] = [store?.commits.get(code.work), code.brought && store?.commits.get(code.brought)];
      const fetched = packages && place.packages.get(packages);
      // Nothing can be laid from a store that lacks something, and the next job brings all of it.
      if (!store || store.damaged) { place.stores.delete(code.store); return 'no-code'; }
      if (!work || (code.brought && !brought) || (packages && !fetched)) return 'no-code';
      const one = lies(copy);
      one.used = now();
      if (clean) { one.note = null; delete one.made; for (const name of [...one.files.keys()]) if (isIn(keep, name)) one.files.delete(name); }
      // Of a copy that a command did not give back nothing counts but what lies in its store.
      const last = one.laid;
      [one.laid, one.open] = [null, null];
      if (last?.keep.join() !== keep.join()) { one.note = null; delete one.made; }
      await step('forgets');
      one.git.clear();
      one.closed = false;
      const placed = new Map([...fetched ? fetched.files.keys() : []].map((name) => [name, placeIn(work, fetched as Packages, name)]));
      const places = [...new Set(placed.values())];
      const same = packages !== null && last?.packages === packages && last.places === places.join('\n');
      const stands = same ? places.filter((place) => [...one.files.keys()].some((name) => isIn([place], name))) : [];
      const isTrusted = last !== null;
      const stay = isTrusted || prepares ? keep : [];
      of = one.by ?? null;
      lain = allIn(one, stay);
      const kept = leftBy(one, stay);
      const stays = (name: string) => isIn(stands, name) || (isIn(stay, name) && !isIn(places, name));
      // Nobody but another container can delete what a container has left.
      if ([...one.files].some(([name, { kind }]) => kind === 'of a container' && !stays(name) && !work.files.has(name))) return 'no-code';
      if (!room()) return 'no-room';
      one.files = new Map([...[...one.files].filter(([name]) => stays(name)), ...work.files]);
      one.head = code.head;
      one.branches = new Map(code.branches.map(({ name, commit }) => [name, commit]));
      await step('clears');
      if (fetched) for (const [name, file] of fetched.files) if (!stands.includes(placed.get(name) as string) && !work.files.has(name)) { one.files.set(name, file); await step('packages'); }
      if (stopped) return 'no-code';
      const there = shelf.tmps.get(tmp) as Folder;
      if (brought) for (const [name, file] of brought.files) there.set(`brought/${name}`, file);
      await step('notes');
      one[prepares && !isTrusted ? 'open' : 'laid'] = { packages, places: places.join('\n'), keep };
      return { folder: folderOf(copy), ...kept && { kept } };
    },
    async hands(copy, job = null) { had.add(copy); const one = place.copies.get(copy); if (one) one.by = job; if (one?.laid) [one.laid, one.open] = [null, one.laid]; },
    async back(copy) { const one = place.copies.get(copy); if (one?.open) [one.laid, one.open] = [one.open, null]; },
    async mayHaveContainers(copy) { if (!room()) return 'no-room'; lies(copy).containers = true; return 'kept'; },
    async notesDoor(run, { copy, folder }) { const one = shelf.runs.get(run); if (!one || !room()) return 'no-room'; one.door = { began: now(), copy, at: copy && folderOf(copy), folder }; return 'kept'; },
    where: folderOf,
    sums: async (copy, names) => names.map((name) => { const file = place.copies.get(copy)?.files.get(name); return file ? `sum of ${file.text}` : null; }),
    noted: async (copy) => place.copies.get(copy)?.note ?? null,
    async note(copy, text) { if (text !== null && !room()) return 'no-room'; lies(copy).note = text; return 'kept'; },
    async made(copy, keep) {
      const one = lies(copy);
      const now = allIn(one, keep);
      one.made = new Set([...now].filter(([name, files]) => one.made?.has(name) || files.some((file) => !lain.get(name)?.includes(file))).map(([name]) => name));
      return leftBy(one, keep);
    },
    async pack(_run, { copy, tmp }, bring) {
      const all: (readonly [string, Lying])[] = [...copy === null ? [] : lies(copy).files, ...[...shelf.tmps.get(tmp) as Folder].map(([name, file]) => [`$TMPDIR/${name}`, file] as const)];
      const meant = all.filter(([name, { kind }]) => kind !== 'link' && brings(bring, name));
      const goes = meant.filter((one): one is [FileName, Lying] => one[1].kind !== 'shut' && isFileName(one[0]));
      if (goes.length && !room()) return 'no-room';
      return { files: goes.map(([name, { length, runs, packed }]) => ({ name, length, runs, bytes: packed() })), behind: meant.filter((one) => !(goes as typeof meant).includes(one)).map(([name]) => name) };
    },
    stop() { stopped = true; },
    async drop(run, goes = async () => 'done', ends = async () => 'done') {
      for (const copy of had) { const one = place.copies.get(copy); if (one && shelf.held.get(copy)?.by === program) one.used = now(); }
      had.clear();
      await forget(run, now(), goes, ends);
      frees(shelf, program);
    },
    async clear(at, goes, shows, ends = async () => 'done') {
      const [alive, dead] = await runs(shows);
      let left = alive.some((run) => shelf.runs.get(run)?.by === null);
      for (const run of dead) left = !await forget(run, at, goes, ends) || left;
      return left ? 'left' : 'cleared';
    },
    async tidy(at, goes, shows, ends = async () => 'done', ended = null) {
      [place, own] = [shelf, HOME];
      const [alive, [over]] = await runs(shows);
      if (over) await forget(over, at, goes, ends);
      const faults: unknown[] = [];
      let unheard = 0;
      const names = [...shelf.copies.keys()];
      let room = Infinity;
      try { room = free(); } catch (error) { faults.push(error); /* it is told after the last */ }
      const isExpired = (copy: Mark, used: number) => at - used >= staysFor(copy, names, room);
      /** Whether it went. `may` judges its last use once more, because another worker can have used it since the look. */
      async function copyGoes(copy: Mark, may: (used: number) => boolean): Promise<boolean> {
        if (shelf.held.has(copy) || !takes(copy)) return false;
        const one = shelf.copies.get(copy);
        const went = one !== undefined && may(one.used) && (!one.containers || unheard < 2) && await goes(folderOf(copy), one.containers).then((how) => { if (how !== 'could not ask') return true; unheard += 1; return at - one.used >= 8 * DAY; }, (error: unknown) => { faults.push(error); /* it is told after the last */ return false; });
        if (went) shelf.copies.delete(copy);
        frees(shelf, program, copy);
        return went;
      }
      for (const [copy, { used }] of [...shelf.copies].toSorted(([, one], [, other]) => one.used - other.used)) if (isExpired(copy, used)) await copyGoes(copy, (now) => isExpired(copy, now));
      if (!shelf.fits) {
        shelf.fits = true;
        try {
          let measured = 0;
          const weighed = [...shelf.copies].toSorted(([, one], [, other]) => other.used - one.used).map(([name, one]) => {
            if (one.size?.after !== one.used && measured < MEASURED_MOST) {
              measured += 1;
              one.size = { bytes: one.weight ?? [...one.files.values()].reduce((sum, { length }) => sum + length, 0), after: one.used };
            }
            return { name, used: one.used, bytes: one.size?.bytes ?? null };
          });
          await fit(weighed, ended, async ({ name, used }) => await copyGoes(name as Mark, (now) => now === used) || !shelf.copies.has(name as Mark));
        } finally { shelf.fits = false; }
      }
      const store = [...shelf.stores].find(([, { used }]) => at - used >= 7 * DAY);
      if (store && !alive.length) shelf.stores.delete(store[0]);
      const archive = [...shelf.packages].find(([, { used }]) => at - used >= 7 * DAY);
      if (archive) shelf.packages.delete(archive[0]);
      if (faults.length) throw faults[0];
    },
  };
}
