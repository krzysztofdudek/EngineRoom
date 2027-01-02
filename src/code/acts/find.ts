import { isFileName, isName, isWholePath, type FileName, type FolderName, type Mark, type Name, type WholePath } from '../../shared/domain/texts.ts';
import { namesShare } from '../../shared/domain/named.ts';
import { KNOWS_VOLUMES, withVolumes } from '../../shared/domain/volumes.ts';
import { each, KINDS, KNOWS_WAYS, only, QUEUE_KNOWS_WAYS, WAYS_ARE_GONE, type Kind, type On } from '../../shared/domain/ways.ts';
import { canBeBehind, settingsAddress } from '../domain/address.ts';
import { actsOutside, areTooLong, isForRest, isInContainer, LOCKS, namedBy, systemOf } from '../domain/command.ts';
import type { Asked, Found, KnownBy, MadeThere, Prepare, Program, Refused, Stays, System, ToRented, Way, Word } from '../domain/found.ts';
import { isIn } from '../domain/folders.ts';
import { folderOf, isOfMany, nameOf, relative } from '../domain/paths.ts';
import { secretInWords } from '../domain/secrets.ts';
import type { Named, NamedWay, Settings } from '../domain/settings.ts';
import { behind as withTyped } from '../domain/ways.ts';
import { together, unrented, whose, type Laid } from '../domain/whose.ts';
import { readCard } from '../forms/card.ts';
import { readProject } from '../forms/project.ts';
import type { Along, Where } from '../ports/folder.ts';
import { goesAlong, type At } from './along.ts';
import type { Around, Here } from './code.ts';

/** What a picture has to be taken of. */
export type Takes = {
  readonly from: Exclude<Where, { readonly kind: 'no-files' }>; readonly store: Mark; readonly ignored: readonly FileName[]; readonly along: readonly Along[];
  /** Folders that Git ignores and the command names like a plain word. They stay behind. */
  readonly left: readonly FileName[];
  /** The folders of packages that go as they are. */
  readonly packages: readonly FileName[];
  /** Links in these that stay behind. */
  readonly out: readonly FileName[];
  readonly cards: readonly Laid[] | 'could not ask'; readonly area: Name | null;
  readonly settings: Settings; readonly written: string | null;
};

/** What no job can do, and by what others may know of it all the same. */
export type NoJob = { readonly no_job: Refused; known(): Promise<KnownBy | null> };

const NO_SETTINGS: Settings = { not_secret: [], history: [], jobs: [] };
const SETTINGS_MOST = 1_000_000;
/** A folder in no repository goes as a whole, so it has to be the folder of one piece of work. */
const LOOSE = { files: 20_000, bytes: 300_000_000 };

export async function find(around: Around, path: WholePath, words: readonly string[], asked: Asked): Promise<{ readonly found: Found; readonly takes: Takes | null } | Refused | NoJob> {
  const { folder, here } = around;
  if (!words.length) return { refused: 'no-command' };
  if (areTooLong(words)) return { refused: 'long-words' };
  const from = await folder.where(path);
  if (from === 'could not ask') return { refused: 'could-not-ask', what: 'git' };
  if (from === 'not there') return { refused: 'not-there', path };
  if (from.kind === 'no-files') return { refused: 'no-files' };
  const repository = from.kind === 'repository' ? from : null;

  const cards = await cardsOf(around);
  const theirs = whose({ top: from.top, repository }, cards, here.name);
  const named_by = settingsAddress(repository?.remotes ?? []);
  const got = await settingsOf(around, from, named_by.address);
  if ('refused' in got) return got;
  const { settings, by, written } = got;
  const projects = by === null && repository && named_by.behind_folder && named_by.address === null ? await around.cards.projects() : [];
  const settings_at = named_by.address ?? (projects === 'could not ask' || (repository && canBeBehind(repository.remotes, repository.main, projects)) ? null : undefined);

  const inside = repository?.inside ?? '' as FolderName;
  const [typedAt, area] = [isWholePath(`${from.top}/${inside}`.replace(/\/$/, '')) ? `${from.top}/${inside}`.replace(/\/$/, '') as WholePath : from.top, theirs.area];
  // The settings name a command as it is typed in the root.
  const named = inside === '' ? namedBy(settings.jobs, words.map((word) => word.startsWith(`${from.top}/`) ? relative(from.top, word) : word)) : undefined;
  // An entry for all the rest names no command, so it does not say of one that it cannot work there.
  const says: ToRented = settings_at === null ? 'unknown' : named?.rent === 'large' || (named?.rent === 'no' && !isForRest(named)) ? named.rent : 'default';
  const rent = named?.rent ?? 'no';
  const runs = theirs.asYou ? 'card' : asked.here ? 'asked' : 'copy';
  const system = systemOf(asked.system, named?.system, here.several && runs === 'copy');
  if (system === 'no-system') return { refused: system };
  if (system === 'another-system') return { refused: system, needs: named?.system as System, asked: asked.system as System };

  const ways = named?.on ?? null;
  // What was typed is not what runs then, so it has nothing of its own that a computer could need.
  const volumes = ways ? [] : named?.volumes ?? [];
  const variables = ways ? [WAYS_ARE_GONE] : withVolumes(named?.variables ?? [], volumes);
  const what = {
    project: projectOf(theirs.repository, repository?.main ?? from.top), repository: theirs.repository, in_repository: repository !== null, area: area?.name ?? null, ...together([area]), system, system_by: named && named.system !== 'any' ? 'settings' : 'typed',
    needs: { ...ways ? { programs: [{ name: QUEUE_KNOWS_WAYS, least: null }], docker: false } : neededBy(named ?? { programs: [], volumes }), arm: needs('arm'), memory: needs('memory') },
    limits: { minutes: asked.minutes ?? named?.minutes ?? null, quiet_minutes: named?.quiet_minutes ?? null, ...named?.cores && { cores: named.cores } },
    kind: { command: named?.command ?? null, name: named?.name ?? null }, settings: by, ...named_by.behind_folder && settings_at !== undefined && { settings_at },
    remember: named?.remember ?? false, gap: named?.gap ?? null, rent, to_rented: says, ...runs === 'copy' && named?.shares && !namesShare(named.shares.words, words) && { shares: named.shares }, same: folder.sum(JSON.stringify([from.top, inside, words])),
  } as const;
  function needs(one: 'arm' | 'memory') { return Boolean(asked.needs?.includes(one) || named?.needs.includes(one)); }

  if (runs !== 'copy') {
    const command = words.filter((word) => !word.includes('\0')) as unknown as Found['job']['command'];
    if (ways && named) {
      const on = waysFor(ways, system === 'any' ? here.system : system, named, command, typedAt, () => null);
      return 'refused' in on ? on : { found: { ...what, runs, may_go: 'home', stays: theirs.stays, copy: null, job: { ...NOTHING_OWN, command, folder: typedAt }, on: each(on, (way) => ({ ...way, job: { ...way.job, prepare: null, keep: [], bring: [] } })) }, takes: null };
    }
    const job = { prepare: null, keep: [], command, folder: typedAt, variables, docker: what.needs.docker, bring: [] };
    return { found: { ...what, runs, may_go: 'home', stays: theirs.stays, copy: null, job }, takes: null };
  }

  const text = words.join(' ');
  const outside = named && !isForRest(named) ? null : actsOutside(text);
  if (outside !== null) return { refused: 'acts-outside', words: (isName(outside) ? outside : 'push') as Name };
  if (isInContainer(words)) return { refused: 'command-in-a-container' };
  if (!repository && (isOfMany(from.top, here) || await folder.light(from.top, LOOSE) !== 'light')) return { refused: 'not-one-job', path: from.top };

  const prepared = await preparedBy(around, from, named, settings, system);
  if ('refused' in prepared) return prepared;
  const to_rented: ToRented = says !== 'no' && says !== 'unknown' && prepared.packages.length && !prepared.made_there && theirs.may_go !== 'home' && theirs.may_go.rented ? 'packages' : says;
  const at = { top: from.top, folder: typedAt, isRepository: repository !== null };
  const own = await ownWords(around, ways, system === 'any' && theirs.may_go === 'home' ? here.system : system, at, cards, { ...theirs, area });
  if ('refused' in own) return own;
  const may = [words, ...KINDS.flatMap((kind) => { const way = own[kind]?.command; return way && named ? [withTyped(way, words, named.command)] : []; })].some(secretInWords) && theirs.may_go !== 'home' ? { may_go: 'home', stays: { why: 'command-looks-like-password' } } as const : to_rented === 'default' || to_rented === 'large' ? theirs : unrented(theirs, here.name);
  const went = await goesAlong(around, words, at, cards, { ...may, area });
  if ('refused' in went) return went;
  if ('outside' in went) return { no_job: went.outside, known: async () => area && await went.isOurs(what.project, [from.top, ...repository ? [repository.main] : []]) ? { project: what.project, area: area.name, seen_outside: what.seen_outside } : null };
  // What the job keeps on one of its systems is made there, and has no place in the picture that both get.
  const keep = ways ? KINDS.flatMap((kind) => ways[kind].keep) : prepared.keep;
  const ignored = repository ? await ignoredOf(around, repository, went.ignored, keep) : [];
  if ('refused' in ignored) return ignored;
  const plain = went.plain.filter(({ name }) => isBrought(name, keep));
  const behind = repository && plain.length ? await folder.ignored(repository, plain.map(({ name }) => name)) : [];
  if (behind === 'could not ask') return { refused: 'could-not-ask', what: 'git' };
  const refused = nowhere(here, { project: what.project, system, stays: went.stays });
  if (refused) return refused;

  const also = [...new Set(went.areas.flatMap((one) => one && one.name !== area?.name ? [one.name] : []))];
  // The sum of all this is the name of a green result, so the order of the fields is never changed.
  const job = { prepare: ways ? null : prepared.prepare, keep: ways ? [] : prepared.keep, command: went.words, folder: inside, variables, docker: what.needs.docker, bring: ways ? [] : named?.bring ?? [] };
  const copyOf = (...of: readonly unknown[]) => folder.sum(JSON.stringify([from.top, named?.command ?? null, ...of]));
  const on = ways && named && waysFor({ ...ways, ...own }, system !== 'any' ? system : went.may_go === 'home' ? here.system : null, named, went.words, inside, copyOf);
  if (on && 'refused' in on) return on;
  if (on && KINDS.some((kind) => on[kind] && isInContainer(on[kind].job.command.map(asText)))) return { refused: 'command-in-a-container' };
  return {
    found: { ...what, to_rented, ...prepared.made_there && { made_there: prepared.made_there }, ...together([area, ...went.areas]), ...also.length && { also }, runs, may_go: went.may_go, stays: went.stays, copy: on ? null : copyOf(prepared.prepare, prepared.keep), job, ...on && { on } },
    takes: { from, store: folder.sum(theirs.repository ?? repository?.main ?? from.top), ignored, left: [...new Set(plain.filter(({ name }) => behind.includes(name)).map(({ typed }) => typed))], along: went.along, packages: prepared.packages, out: prepared.out ?? [], cards, area: area?.name ?? null, settings, written },
  };
}

const NOTHING_OWN = { prepare: null, keep: [], variables: [WAYS_ARE_GONE], docker: false, bring: [] } as const;
/** Docker is no program that a computer looks for by its name. */
const neededBy = ({ programs, volumes }: Pick<Named, 'programs' | 'volumes'>): { readonly programs: readonly Program[]; readonly docker: boolean } => ({
  programs: [...programs.filter(({ name }) => name !== 'docker'), ...volumes.length ? [{ name: KNOWS_VOLUMES, least: null }] : []], docker: programs.some(({ name }) => name === 'docker'),
});
/** The ways of an entry for these words, on the one system that may run them or on both. */
function waysFor(ways: Readonly<Record<Kind, NamedWay>>, kind: Kind | null, { command: entry }: Named, typed: readonly Word[], folder: Found['job']['folder'], copyOf: (...of: readonly unknown[]) => Mark | null): On<Way> | Refused {
  const all = kind === null ? ways : only(ways, kind);
  const on = each(all, (way, its): Way => {
    const { programs, docker } = neededBy(way);
    const command = way.command ? withTyped(way.command, typed, entry) : typed;
    return {
      programs: [{ name: KNOWS_WAYS, least: null }, ...programs], docker, copy: copyOf(its, way.command, way.prepare, way.keep),
      job: { prepare: way.prepare, keep: way.keep, command, folder, variables: withVolumes(way.variables, way.volumes), docker, bring: way.bring },
    };
  });
  return KINDS.some((its) => on[its] && areTooLong(on[its].job.command.map(asText))) ? { refused: 'long-words' } : on;
}
const asText = (word: Word) => typeof word === 'string' ? word : word.brought;
/** The ways that may run, with the words of their commands as a job has them. What such a word names is judged as in a typed command, but nothing goes along for it. */
async function ownWords(around: Around, ways: Readonly<Record<Kind, NamedWay>> | null, system: System, at: At, cards: Parameters<typeof goesAlong>[3], may: Parameters<typeof goesAlong>[4]): Promise<{ readonly [kind in Kind]?: NamedWay } | Refused> {
  const all: { [kind in Kind]?: NamedWay } = {};
  for (const kind of KINDS) {
    const way = ways?.[kind];
    if (!way?.command || (system !== 'any' && system !== kind)) continue;
    const went = await goesAlong(around, way.command.words, at, cards, may);
    if ('refused' in went) return went;
    if ('outside' in went) return went.outside;
    const [out] = went.along;
    if (out) return { refused: 'way-takes-nothing', path: out.path };
    all[kind] = { ...way, command: { words: went.words.filter((word) => typeof word === 'string') } };
  }
  return all;
}

/** Work that has to stay runs here, whatever the cards name, unless this computer cannot run it. */
export function nowhere(here: Here, { project, system, stays }: { readonly project: Name; readonly system: System; readonly stays: Stays | null }): Refused | undefined {
  if (!stays) return undefined;
  const say = (why: 'runs-none' | 'another-system'): Refused => ({ refused: 'runs-nowhere', project, stays, here: why });
  if (!here.gives_cores) return say('runs-none');
  return system === 'any' || system === here.system ? undefined : say('another-system');
}

const projectOf = (address: string | null, main: WholePath): Name => {
  const said = address === null ? nameOf(main) : address.slice(address.indexOf('/') + 1);
  return (isName(said) ? said : 'folder') as Name;
};

export async function cardsOf({ cards, here }: Pick<Around, 'cards'> & { readonly here: Pick<Here, 'home'> }): Promise<readonly Laid[] | 'could not ask'> {
  const all = await cards.cards();
  return typeof all === 'string' ? all : all.map(({ file, text }) => {
    const called = nameOf(file).replace(/\.json$/, '');
    return { file, card: text === null ? { name: isName(called) ? called : null, broken: { why: 'not-json', field: null } } : readCard(text, called, here.home) };
  });
}

/** The file in the repository counts, committed or not. The one outside is for a repository that may not get one. */
async function settingsOf({ folder, cards }: Around, from: Where & { readonly top: WholePath }, address: Found['repository']): Promise<{ readonly settings: Settings; readonly by: Found['settings']; readonly written: string | null } | Refused> {
  const none = { settings: NO_SETTINGS, by: null, written: null } as const;
  if (from.kind !== 'repository') return none;
  const file = `${from.top}/lease.json` as WholePath;
  const mine = await folder.text(file, SETTINGS_MOST);
  if (mine === 'could not ask' || mine === 'too large') return { refused: 'cannot-read', path: file };
  const theirs = mine === 'not there' && address !== null ? await cards.settings(address) : 'not there';
  if (theirs === 'could not ask') return { refused: 'could-not-ask', what: 'disk' };
  if (mine === 'not there' && theirs === 'not there') return none;
  const [read, text] = typeof mine !== 'string' ? [file, mine.text] : typeof theirs !== 'string' ? [theirs.file, theirs.text] : [file, null];
  if (text === null) return { refused: 'cannot-read', path: read };
  const got = readProject(text);
  return 'wrong' in got ? { refused: 'settings-wrong', file: read, wrong: got.wrong } : { settings: got.settings, by: read === file ? 'repository' : 'computer', written: read === file ? text : null };
}

/** By its own settings, else as another command of the project for the same system is. Without any the packages of the folder go along, or are made new by the lock file when they were built for one system. */
type Prepared = { readonly prepare: Prepare | null; readonly keep: readonly FileName[]; readonly packages: readonly FileName[]; /** Links in these that stay behind. */ readonly out?: readonly FileName[]; readonly made_there?: MadeThere };
async function preparedBy({ folder }: Around, from: Where & { readonly top: WholePath }, named: Named | undefined, { jobs }: Settings, system: System): Promise<Prepared | Refused> {
  if (named) return { prepare: named.prepare, keep: named.keep, packages: [] };
  const like = jobs.map((one) => ({ system: one.system, ...one.on && system !== 'any' ? one.on[system] : one })).filter(({ prepare }) => prepare).toSorted((a, b) => Number(b.system === system) - Number(a.system === system))[0];
  if (like) return { prepare: like.prepare, keep: like.keep, packages: [] };
  if (from.kind !== 'repository') return { prepare: null, keep: [], packages: [] };
  const there = await folder.packages(from);
  if (there === 'could not ask') return { refused: 'could-not-ask', what: 'disk' };
  const locked = async (at: string) => {
    for (const { file, text, keep } of LOCKS) {
      const lies = await folder.lies(`${at}/${file}` as WholePath);
      if (typeof lies !== 'string' && lies.kind === 'file') return { prepare: { text, again_for: [file] } as unknown as Prepare, keep: [keep as FileName] };
    }
    return null;
  };
  const made = await locked(from.top);
  if (!there.folders.length || !there.moves) return made ? { ...made, packages: [] } : { prepare: null, keep: [], packages: there.folders, out: there.out };
  // The lock file in the root makes no packages of a folder that has one of its own.
  const own = await Promise.all(there.folders.filter((one) => one.includes('/')).map((one) => locked(`${from.top}/${folderOf(one)}`)));
  return { prepare: null, keep: [], packages: there.folders, ...made?.keep.includes('node_modules' as FileName) && own.every((one) => one === null) && { made_there: made } };
}

/** The folders of packages are made on the other computer, and what is kept lies there already. */
const isBrought = (name: FileName, keep: readonly FileName[]) => !name.split('/').some((one) => one === 'node_modules' || one === '.git') && !keep.some((one) => name === one || name.startsWith(`${one}/`));
const IGNORED = { files: 2_000, bytes: 20_000_000 };
/** What the command names although Git ignores it. */
async function ignoredOf({ folder }: Around, from: Extract<Where, { readonly kind: 'repository' }>, names: readonly FileName[], keep: readonly FileName[]): Promise<readonly FileName[] | Refused> {
  const asked = names.filter((name) => isBrought(name, keep));
  const ignored = asked.length ? await folder.ignored(from, asked) : [];
  if (ignored === 'could not ask') return { refused: 'could-not-ask', what: 'git' };
  for (const name of ignored) {
    const path = `${from.top}/${name}` as WholePath;
    const lies = await folder.lies(path);
    if (typeof lies === 'string') return { refused: 'cannot-read', path };
    if (!isIn(lies.path, from.top)) return { refused: 'nobody-gets-it', path: lies.path };
    if (lies.kind === 'folder' ? await folder.light(path, IGNORED) !== 'light' : lies.bytes > IGNORED.bytes) return { refused: 'large-file', path };
  }
  return ignored.filter(isFileName);
}

