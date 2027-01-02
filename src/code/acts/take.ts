import { isMark, type CommitNumber, type FileName, type Mark, type Sum, type WholePath } from '../../shared/domain/texts.ts';
import { fault } from '../../shared/domain/fault.ts';
import { KINDS } from '../../shared/domain/ways.ts';
import type { Found, Note, Picture, Refused, Stays, Step } from '../domain/found.ts';
import { isCopy, LICENCE_MOST, metIn, sharedWith } from '../domain/strangers.ts';
import { unrented } from '../domain/whose.ts';
import { isFileName } from '../../shared/domain/texts.ts';
import type { Part, Repository, Taken } from '../ports/folder.ts';
import type { Around } from './code.ts';
import { nowhere, type Takes } from './find.ts';
import { clientsHere, keptHere, wordsFor } from './kept.ts';
import { inTurn, lookInTurn } from './look.ts';

/** Whoever changes what `secrets.ts` or `strangers.ts` looks for makes this one higher, and everything is looked through again. */
export const RULES = 4;
/** So many files are named to the person. */
const NAMED = 3;
const MARK_LENGTH = 24;
const SETTINGS_MOST = 1_000_000;

export function newMark({ chance }: Around): Mark {
  const mark = chance.key().slice(0, MARK_LENGTH);
  if (!isMark(mark)) throw fault('a random key holds a sign that no mark has');
  return mark;
}

/** `waits` is called when it waits for another project that is looked through or packed on this computer, and `at` with each thing that begins. */
type Tells = { waits(): void; at(step: Step): void };
export async function take(around: Around, found: Found, what: Takes, tells: Tells): Promise<Picture | Refused> {
  const { folder, clock, here } = around;
  const mark = newMark(around);
  const { from, store, ignored, along, settings } = what;
  const at = clock.now();
  tells.at('copies');
  const taken = await folder.take({ mark, store, from, ignored, along, history: settings.history, at, first: async (turn) => (await inTurn({ folder: { turn }, clock }, tells.waits, () => tells.at('copies'))).turn });
  if (taken === 'no-room') return { refused: taken };
  if (taken === 'could not ask') return { refused: 'could-not-ask', what: 'git' };
  if ('not' in taken) return taken.not === 'cannot-read' ? { refused: taken.not, path: taken.path } : { refused: taken.not, names: taken.names };
  // The job was read out of this file, and the picture holds it as it is now.
  if (what.written !== null) {
    const now = await folder.text(`${from.top}/lease.json` as WholePath, SETTINGS_MOST);
    if (typeof now === 'string' || now.text !== what.written) { await folder.drop(store, mark); return { refused: 'still-changes', names: ['lease.json'].filter(isFileName) }; }
  }

  let stays = found.stays ?? await isOfOthers(around, mark, what, taken.commit, tells) ?? await looksLikeSecret(around, store, mark, settings.not_secret, tells);
  const met = !stays && found.may_go !== 'home' && found.may_go.rented ? taken.packages !== null ? { what: 'packages', folder: taken.packages } as const : await ofClients(around, mark, what, taken.commit, tells) : null;
  const less = met ? unrented({ may_go: found.may_go, stays }, here.name) : { may_go: found.may_go, stays };
  stays = less.stays;
  let packages: Sum | null = null;
  if (what.packages.length && from.kind === 'repository') {
    const got = await packed(around, store, from, what.packages, stays, at, tells);
    if ('refused' in got) { await folder.drop(store, mark); return got; }
    ({ packages, stays } = got);
  }
  const refused = nowhere(here, { project: found.project, system: found.system, stays });
  if (refused) { await folder.drop(store, mark); return refused; }
  const { work, head, brought, branches, tree, commit, branch, changed, numbers } = taken;
  // What the job has as packages, or makes anew, is missing nowhere.
  const has = [...what.packages, ...[found.job, ...found.on ? KINDS.flatMap((kind) => found.on?.[kind]?.job ?? []) : []].flatMap(({ prepare, keep }) => prepare ? keep : [])];
  const out = [...new Set([...taken.notes.flatMap((one) => one.what === 'link-out' ? one.names : []), ...what.out])].filter((name) => !has.some((one) => name === one || (!what.out.includes(name) && name.startsWith(`${one}/`))));
  const notes: readonly Note[] = [...taken.notes.filter((one) => one.what !== 'link-out'), ...out.length ? [{ what: 'link-out', names: out } as const] : []];
  return {
    mark, store, work, head, brought, branches, tree, packages, commit, branch, changed, at, along: numbers,
    may_go: stays ? 'home' : less.may_go, stays, ...met && { to_rented: met.what }, exactly: exactly(around, found, taken, packages), notes: [...notes, ...met ? [met] : [], ...what.left.length ? [{ what: 'ignored-folder', names: what.left } as const] : []],
  };
}

type AgainstRented = Extract<Note, { readonly what: 'client-file' | 'not-compared' | 'packages' }>;
/**
 * What keeps the picture from rented computers beside the cards: something in it, or in the history that goes along, that a client has here too.
 * Whatever does not go there is not asked.
 */
async function ofClients({ folder, here }: Around, mark: Mark, { store, along, cards }: Takes, commit: CommitNumber | null, tells: Tells): Promise<AgainstRented | null> {
  tells.at('compares');
  if (cards === 'could not ask') return { what: 'not-compared', why: 'cannot-read', path: null };
  const parts = ['work', ...along.length ? ['brought'] as const : []] as const;
  const all = new Map<Part, Awaited<ReturnType<typeof folder.ever>>>();
  const written = (number: string) => folder.written(store, number, LICENCE_MOST);
  for await (const their of clientsHere(folder, cards, here.home)) {
    if ('why' in their) return { what: 'not-compared', ...their };
    if (!their.numbers.files.size && !their.numbers.commits.size) continue;
    for (const part of parts) {
      const got = all.get(part) ?? await folder.ever(store, mark, part);
      all.set(part, got);
      const ever = got === 'could not ask' || !commit || part !== 'work' ? got : { ...got, commits: [...got.commits, commit] };
      const met = ever === 'could not ask' ? ever : await metIn(their.numbers, ever, { but: (names) => folder.ever(store, mark, part, names), written });
      if (met === 'could not ask') return { what: 'not-compared', why: 'cannot-read', path: null };
      if (met === 'counts otherwise') return { what: 'not-compared', why: 'counts-otherwise', path: their.path };
      // What was taken along lies below the number of its place there.
      if (met !== 'nothing') return { what: 'client-file', name: part === 'brought' && met.name !== null ? met.name.replace(/^\d+\//, '') : met.name };
    }
  }
  return null;
}

/** The packages of the folder, for a job without settings. What stays goes to no other computer, so nobody has to look through it. */
async function packed(around: Around, store: Mark, from: Repository, folders: readonly FileName[], stays: Stays | null, at: number, tells: Tells): Promise<{ readonly packages: Sum; readonly stays: Stays | null } | Refused> {
  const { folder, cards } = around;
  tells.at('packs');
  const said = stays ? [] : await cards.values();
  if (said === 'could not ask') return packed(around, store, from, folders, { why: 'could-not-look' }, at, tells);
  const values = said;
  const rules = folder.sum(JSON.stringify([RULES, values]));
  const known = () => folder.known(store, from, folders, rules, at);
  async function anew() {
    const { turn, waited } = await inTurn(around, tells.waits, () => tells.at('packs'));
    // Whoever had the turn before may have packed the same.
    try { return (waited ? await known() : null) ?? await folder.pack(store, from, folders, rules, values, at); } finally { turn.free(); }
  }
  const got = await known() ?? await anew();
  if (got === 'still changes') return { refused: 'still-changes', names: folders };
  if (got === 'no-room') return { refused: got };
  if (got === 'could not ask') return { refused: 'could-not-ask', what: 'disk' };
  if ('found' in got) return packed(around, store, from, folders, { why: 'looks-like-password', file: isFileName(got.found) ? got.found : null, kind: 'value-of-this-computer' }, at, tells);
  return { packages: got.sum, stays };
}

/** The numbers of the files, and never those of the commits that hold them: they change with the moment. */
const exactly = ({ folder }: Around, { repository, project, system, job, on }: Found, { tree, numbers, branches }: Taken, packages: Sum | null): Mark =>
  folder.sum(JSON.stringify([repository ?? project, tree, numbers.map(({ name, number }): readonly [string, CommitNumber] => [name, number]), branches, system, job, packages, ...on ? [on] : []]));

/** Looks through all that would leave, the history too. Whatever could not be looked through stays. */
async function looksLikeSecret(around: Around, store: Mark, mark: Mark, not_secret: Takes['settings']['not_secret'], tells: Tells): Promise<Stays | null> {
  const { folder, cards } = around;
  tells.at('looks');
  const values = await cards.values();
  if (values === 'could not ask') return { why: 'could-not-look' };
  const rules = folder.sum(JSON.stringify([RULES, not_secret, values]));
  const leaving = () => folder.leaving(store, mark, rules);
  const seen = await lookInTurn(around, leaving(), { secrets: { values, not_secret } }, { again: leaving, waits: tells.waits, begins: () => tells.at('looks'), passed: (through) => folder.passed(store, rules, through) });
  if (seen?.what === 'looks-like-password') return { why: 'looks-like-password', file: isFileName(seen.lies) ? seen.lies : null, kind: seen.kind };
  if (seen) return { why: 'could-not-look' };
  await folder.clean(store, mark, rules);
  return null;
}

/**
 * Looks for what a card keeps, by its files and its commits, and in what lies in no repository also for the words of other areas. A name proves nothing,
 * so where a kept repository does not lie here to be compared with, only work out of a repository goes. `commit` is the last one of the
 * person, which is not in the picture of a clone with a part of the history.
 */
async function isOfOthers(around: Around, mark: Mark, { from, store, along, cards, area }: Takes, commit: CommitNumber | null, tells: Tells): Promise<Stays | null> {
  const { folder, here } = around;
  if (cards === 'could not ask') return { why: 'could-not-look' };
  tells.at('compares');
  const [first] = along;
  const isLoose = from.kind === 'folder';
  const stays = (part: Part, lies: string): Stays => {
    const { path } = (part === 'brought' ? along[Number(lies.split('/', 1)[0])] ?? first : undefined) ?? {};
    return path !== undefined ? { why: 'taken-along-stays', path } : { why: 'stays', ...isFileName(lies) && { file: lies } };
  };
  const kept = await keptHere(folder, cards, here.home);
  if (kept === 'could not ask') return { why: 'could-not-look' };
  const loose = [...isLoose ? ['work'] as const : [], ...first ? ['brought'] as const : []];
  const words = wordsFor(cards, area);
  const [outside] = loose;
  if (outside && !words) return stays(outside, '');
  if (outside && !kept.isWhole) return { why: 'not-compared', repositories: kept.missing, path: outside === 'brought' ? first?.path ?? null : null };
  for (const part of kept.numbers.files.size || kept.numbers.commits.size ? ['work', ...first ? ['brought'] as const : []] as const : []) {
    const held = await folder.held(store, mark, part);
    const shared = held === 'could not ask' ? null : sharedWith(kept.numbers, commit && part === 'work' ? { ...held, commits: [...held.commits, commit] } : held);
    if (!shared) return { why: 'could-not-look' };
    const [one] = shared.files;
    // Of what lies in no repository nobody has said whose it is, so one file is enough.
    if (part === 'brought' || isLoose) { if (one !== undefined || shared.hasCommit) return stays(part, one ?? ''); continue; }
    if (isCopy(shared)) return shared.hasCommit && !isCopy({ ...shared, hasCommit: false }) ? { why: 'history-of-kept' } : { why: 'files-of-kept', shared: shared.files.length, of: shared.of, files: shared.files.filter(isFileName).slice(0, NAMED) };
  }
  if (!words?.all.length) return null;
  const rules = folder.sum(JSON.stringify([RULES, words]));
  for (const part of loose) {
    const seen = await lookInTurn(around, folder.leaving(store, mark, rules, part), { words }, { waits: tells.waits, begins: () => tells.at('looks') });
    if (seen) return seen.what === 'of-others' ? stays(part, seen.lies) : { why: 'could-not-look' };
  }
  if (isLoose) await folder.clean(store, mark, rules);
  return null;
}
