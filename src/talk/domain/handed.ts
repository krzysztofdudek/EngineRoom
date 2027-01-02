// A job as the command hands it in, and as much of it as another computer may hear.
import { fault } from '../../shared/domain/fault.ts';
import { isMeant } from '../../shared/domain/named.ts';
import { each, isSign, KINDS, readOn, type On } from '../../shared/domain/ways.ts';
import { readKnownAs, readMeasured, readShares, readToRented, type Handed, type KnownAs, type Measured, type Program, type Shares, type System, type ToRented } from '../../line/offers.ts';
import {
  isAddress, isCommandWord, isCommitNumber, isFileName, isFolderName, isMark, isName, isSum, isVariable, isWholePath,
  type Address, type CommandWord, type CommitNumber, type FileName, type FolderName, type Mark, type Name, type Sum, type Variable, type WholePath,
} from '../../shared/domain/texts.ts';
import { amount, count, either, fieldsOf, listOf, oneOf, orNull, orUnsaid, record, text, withLater, yesOrNo, type Read } from './fields.ts';

/** `home`: this code never leaves the computer where the command was typed. */
export type MayGo = 'home' | { readonly computers: readonly Name[]; readonly rented: boolean };
export type Word = CommandWord | { readonly before?: CommandWord; readonly brought: FileName };
/** The part of a job of the passage that is the same on every computer. */
export type JobPart = {
  readonly prepare: { readonly text: CommandWord; readonly again_for: readonly FileName[] } | null; readonly keep: readonly FileName[];
  readonly command: readonly Word[]; readonly folder: FolderName | WholePath; readonly variables: readonly Variable[];
  readonly docker: boolean; readonly bring: readonly FileName[];
  /** Nothing of an earlier job may lie in its copy. An earlier version does not know it, and leaves it out. */
  readonly clean?: boolean;
};
export type MadeThere = Pick<JobPart, 'keep'> & { readonly prepare: NonNullable<JobPart['prepare']> };
/** How the job is done on one system, where its project names a way for each. */
export type Way = { readonly programs: readonly Program[]; readonly docker: boolean; readonly copy: Mark | null; readonly job: JobPart };
/** What `code` has found out, but for what only the command says. Whatever `code` gives out as `Found` fits in here. */
export type Found = {
  readonly project: Name; readonly repository: Address | null; readonly area: Name | null;
  /** Nothing when an earlier version typed it, which does not say so. */
  readonly in_repository: boolean | null;
  /** The other areas whose code the command takes along. */
  readonly also?: readonly Name[];
  /** Of a client's code nothing stays on another computer. */
  readonly of_client: boolean;
  readonly may_go: MayGo; readonly seen_outside: 'nothing' | 'counts' | 'all'; readonly runs: 'copy' | 'asked' | 'card';
  readonly system: System;
  /** Who names it: the settings of the project, or whoever typed the command. Not there when an earlier version typed it. */
  readonly system_by?: 'settings' | 'typed';
  readonly needs: { readonly programs: readonly Program[]; readonly arm: boolean; readonly memory: boolean; readonly docker: boolean };
  readonly limits: { readonly minutes: number | null; readonly quiet_minutes: number | null; readonly cores?: number };
  readonly kind: { readonly command: CommandWord | null; readonly name: Name | null };
  readonly remember: boolean; readonly gap: number | null; readonly rent: 'no' | 'default' | 'large';
  /** Not there when an earlier version typed it. */
  readonly to_rented?: ToRented;
  /** On a rented computer the packages are made by this, and those of the folder stay behind. */
  readonly made_there?: MadeThere;
  readonly same: Mark; readonly copy: Mark | null;
  /** How the command takes a share of its work. An earlier version does not say it. */
  readonly shares?: Pick<Shares, 'words' | 'most'>;
  /** With `on` this is only what was typed. */
  readonly job: JobPart;
  /** The ways on those systems that may run it. `foundOn` takes one. An earlier version passes over it, and its computers never get such a job. */
  readonly on?: On<Way>;
};
/** Which code it was, for the line that says so. */
export type Was = {
  readonly commit: CommitNumber | null; readonly branch: FolderName | null; readonly changed: number; readonly at: number; readonly tree: CommitNumber;
  readonly along: readonly { readonly name: FileName; readonly number: CommitNumber }[];
};
/** The picture by its numbers. Its code goes by itself, as `code-up`. */
export type Picture = Was & Code & {
  readonly mark: Mark; readonly packages: Sum | null;
  /** The one that counts. That of `Found` holds only for a job without a picture. */
  readonly may_go: MayGo; readonly exactly: Mark;
  /** Counts before that of `Found`, because it is known only of what lies in the picture. */
  readonly to_rented?: ToRented;
};

/** What was typed beside the command and says nothing about its code. */
export type Typed = {
  readonly resource: 'cpu' | 'gpu'; readonly title: Name | null; readonly what: Name | null;
  readonly landing: boolean; readonly short: boolean; readonly alone: boolean; readonly again: boolean; readonly now: boolean; readonly pair: Name | null;
  /** For the folder of the person: the command has found that this cannot be a job. */
  readonly no_job: boolean;
  /** The same for all that one agent types, or nothing when the command cannot tell. */
  readonly agent: Mark | null;
};
/** From the command to its receiver. The folder and the text of the command go no further. */
export type HandIn = {
  /** Made by the command and never changed. The same one twice is the same job. */
  readonly mark: Mark;
  readonly typed: Typed & {
    readonly folder: WholePath;
    /** All of it in one text, for the person at this computer, or nothing when it looks as if it held a password. */
    readonly whole: CommandWord | null;
    /** The id of the agent's session that typed it. It stays on this computer. */
    readonly session: Name | null;
    /** All that was typed behind `lease`, so that it can be typed again. Not there when it looks as if it held a password, or when an older command typed it. */
    readonly words?: readonly CommandWord[];
    /** Only these shares of so many, which were red in an earlier job. */
    readonly only?: NonNullable<Shares['only']>;
  };
  readonly found: Found;
  /** Nothing for a job in the folder of the person. */
  readonly picture: Picture | null;
  /** For `--here`, when nothing else keeps the same command at home. An older command does not say it, and then nobody elsewhere hears a name. */
  readonly known_as?: KnownAs;
};

/** The numbers of the code, as the passage has them. */
export type Code = {
  readonly store: Mark; readonly work: CommitNumber; readonly head: CommitNumber; readonly brought: CommitNumber | null;
  readonly branches: readonly { readonly name: FolderName; readonly commit: CommitNumber }[];
};
/** What the computer that runs it has to know beside its `start`. Its folder is one below the copy. */
export type Work = { readonly job: JobPart; readonly copy: Mark | null; readonly packages: Sum | null; readonly code: Code; /** Of a client's code nothing stays there. */ readonly leaves_nothing: boolean; readonly made_there?: MadeThere; /** Only between a receiver and the queue, which gives out one of them: `workOn`. */ readonly on?: On<Pick<Way, 'copy' | 'job'>> };
/** The same for a rented computer. Packages out of a folder never go there, because nobody can say whose they are. */
export const workThere = ({ made_there, packages, job, ...work }: Work): Work | null => packages === null ? { ...work, job, packages } : made_there ? { ...work, packages: null, job: { ...job, ...made_there } } : null;
/**
 * From a receiver to the queue. `folder` of `asks` is always `null`. `work` is `null` for a job that runs only where it was typed.
 * Of one that stays at home `asks` has nothing but numbers, and `known_as` when only `--here` keeps it there. `in_repository` is the one of
 * `Found`, and says nothing of what the command took along.
 */
export type HandUp = { readonly asks: Handed; readonly work: Work | null; readonly in_repository: boolean | null };

export const readOnly: Read<NonNullable<Shares['only']>> = withLater<Omit<NonNullable<Shares['only']>, 'on'>, Required<Pick<NonNullable<Shares['only']>, 'on'>>>(record<Omit<NonNullable<Shares['only']>, 'on'>>({ n: count, ks: listOf(count) }), { on: readOn(listOf(count)) });
const name = text(isName), mark = text(isMark), commit = text(isCommitNumber), file = text(isFileName), folder = text(isFolderName), word = text(isCommandWord);
const minutes = orNull(amount);
const readLimits: Read<Handed['limits']> = withLater<Omit<Handed['limits'], 'cores'>, { readonly cores: number }>(record({ minutes, quiet_minutes: minutes }), { cores: count });
const mayGo = either(oneOf('home'), record<Exclude<MayGo, 'home'>>({ computers: listOf(name), rented: yesOrNo }));
const system = oneOf('any', 'linux', 'macos'), resource = oneOf('cpu', 'gpu'), runs = oneOf('copy', 'asked', 'card');

/** Whoever does not say whose the code is may have a client's. */
const ofClient: Read<boolean> = (some) => some === undefined ? true : yesOrNo(some);

const readWord: Read<Word> = (some) => {
  const plain = word(some);
  if (plain !== undefined) return plain;
  const said = fieldsOf(some);
  const brought = file(said?.brought);
  if (brought === undefined) return undefined;
  if (said?.before === undefined) return { brought };
  const before = word(said.before);
  return before === undefined ? undefined : { before, brought };
};
const readPrepare = record<NonNullable<JobPart['prepare']>>({ text: word, again_for: listOf(file) });
const MADE_THERE = { made_there: record<MadeThere>({ prepare: readPrepare, keep: listOf(file) }) } as const;
/** A job on a copy has a folder below it, and one in the folder of the person a whole path. The path stays here. */
const jobIn = (where: Read<FolderName | WholePath>): Read<JobPart> => withLater<Omit<JobPart, 'clean'>, { readonly clean: boolean }>(record({
  prepare: orNull(readPrepare), keep: listOf(file),
  command: (some) => { const words = listOf(readWord)(some); return words?.length ? words : undefined; },
  folder: where, variables: listOf(text(isVariable)), docker: yesOrNo, bring: listOf(file),
}), { clean: yesOrNo });
const readPrograms = listOf(record<Program>({ name, least: orNull(name) }));
/** Only the folder of a job tells where it works, and it is the same for all ways. */
const waysOf = (where: Read<FolderName | WholePath>): Read<On<Way>> => readOn(record<Way>({ programs: readPrograms, docker: yesOrNo, copy: orNull(mark), job: jobIn(where) }));

type NeedsOn = Required<Pick<Handed, 'on'>>;
const FOUND = {
  project: name, repository: orNull(text(isAddress)), in_repository: orUnsaid(yesOrNo), area: orNull(name), of_client: ofClient, may_go: mayGo, seen_outside: oneOf('nothing', 'counts', 'all'), runs, system,
  needs: record<Found['needs']>({ programs: readPrograms, arm: yesOrNo, memory: yesOrNo, docker: yesOrNo }),
  limits: readLimits, kind: record<Found['kind']>({ command: orNull(word), name: orNull(name) }),
  remember: yesOrNo, gap: orNull(count), rent: oneOf('no', 'default', 'large'), same: mark, copy: orNull(mark),
} as const;
type Rentable = Required<Pick<Handed, 'to_rented'>>;
const RENTABLE = { to_rented: readToRented } as const;
const NEEDS_ON = { on: readOn(withLater<Pick<Way, 'programs' | 'docker'>, Rentable>(record({ programs: readPrograms, docker: yesOrNo }), RENTABLE)) } as const;
type Also = Required<Pick<Handed, 'also'>>;
type InShares = Required<Pick<Handed, 'shares'>>;
const ALSO = { also: listOf(name) } as const;
const WAS = { commit: orNull(commit), branch: orNull(folder), changed: count, at: amount, tree: commit, along: listOf(record<Was['along'][number]>({ name: file, number: commit })) } as const;
export const readWas = record<Was>(WAS);
const CODE = { store: mark, work: commit, head: commit, brought: orNull(commit), branches: listOf(record<Code['branches'][number]>({ name: folder, commit })) } as const;
export const readPicture: Read<Picture> = withLater<Omit<Picture, 'to_rented'>, Rentable>(record({
  ...WAS, ...CODE, mark, packages: orNull(text(isSum)), may_go: mayGo, exactly: mark,
}), RENTABLE);
const TYPED = { resource, title: orNull(name), what: orNull(name), landing: yesOrNo, short: yesOrNo, alone: yesOrNo, again: yesOrNo, now: yesOrNo, pair: orNull(name), no_job: yesOrNo, agent: orNull(mark) } as const;
export const readWork: Read<Work> = withLater<Omit<Work, 'made_there' | 'on'>, Required<Pick<Work, 'made_there' | 'on'>>>(record({ job: jobIn(folder), copy: orNull(mark), packages: orNull(text(isSum)), code: record<Code>(CODE), leaves_nothing: ofClient }), { ...MADE_THERE, on: readOn(record<Pick<Way, 'copy' | 'job'>>({ copy: orNull(mark), job: jobIn(folder) })) });

/** Names that nobody here can read, or of a job that stays for another reason, are left out: then it has none. */
const knownAsIn = (some: unknown, runs: Found['runs']): KnownAs | undefined => runs === 'asked' ? readKnownAs(fieldsOf(some)?.known_as) : undefined;
/** Only a job on a copy has a picture, and only its folder lies below one. */
export const readHandIn: Read<HandIn> = (some) => {
  const job = record<Omit<HandIn, 'known_as'>>({
    mark, typed: withLater<Omit<HandIn['typed'], 'words' | 'only'>, Required<Pick<HandIn['typed'], 'words' | 'only'>>>(record({ ...TYPED, folder: text(isWholePath), whole: orNull(text(isCommandWord)), session: orUnsaid(name) }), { words: listOf(word), only: readOnly }),
    found: withLater<Omit<Found, 'to_rented' | 'made_there' | 'also' | 'shares' | 'system_by' | 'on'>, Rentable & Also & Required<Pick<Found, 'made_there' | 'shares' | 'system_by' | 'on'>>>(record({ ...FOUND, job: jobIn(either(folder, text(isWholePath))) }), { ...RENTABLE, ...ALSO, ...MADE_THERE, system_by: oneOf('settings', 'typed'), shares: record<Pick<Shares, 'words' | 'most'>>({ words: word, most: count }), on: waysOf(either(folder, text(isWholePath))) }), picture: orNull(readPicture),
  })(some);
  if (!job) return undefined;
  const onCopy = job.found.runs === 'copy';
  if (job.found.on && KINDS.some((kind) => { const its = job.found.on?.[kind]; return its && its.job.folder !== job.found.job.folder; })) return undefined;
  const known_as = knownAsIn(some, job.found.runs);
  return onCopy === (job.picture !== null) && onCopy === !job.found.job.folder.startsWith('/') ? { ...job, ...known_as && { known_as } } : undefined;
};

/** What keeps it from rented computers, and where it may go at all. */
export const saysOfRented = ({ found, picture }: Pick<HandIn, 'found' | 'picture'>): Pick<Found, 'to_rented' | 'may_go'> => { const to_rented = picture?.to_rented ?? found.to_rented; return { may_go: (picture ?? found).may_go, ...to_rented && { to_rented } }; };
/** What the computer where it was typed knows better than the queue. */
export const knownHere = (job: Pick<HandIn, 'found' | 'picture'>): ReturnType<typeof saysOfRented> & Pick<Found, 'project' | 'system_by'> => { const { project, system_by } = job.found; return { ...saysOfRented(job), project, ...system_by && { system_by } }; };
/** Whether anything of a job may be known elsewhere. The picture decides when there is one, because a password is found only in it. */
export const staysHome = ({ found, picture }: Pick<HandIn, 'found' | 'picture'>): boolean => found.may_go === 'home' || picture?.may_go === 'home';

const wordOf = (one: Word) => typeof one === 'string' ? one : `${one.before ?? ''}${one.brought}`;
/**
 * The entry that named a job, when it has a star. It says no more than the words of the command do: a file that was taken along has
 * another name in those, and an entry with the old one is left out.
 */
function entryOf({ kind: { command }, job }: Found): CommandWord | null {
  const its = command?.trim() ?? '';
  return its === '*' || (its.endsWith(' *') && isMeant(its, job.command.map(wordOf))) ? command : null;
}
const wordsOf = ({ job }: Found): CommandWord | null => word(job.command.map(wordOf).join(' ')) ?? null;
/** What others may know of a command that somebody typed with `--here`. `as_job` is the same one without it, looked at to the end: when that one stays, so do the names. */
export function knownAs(as_job: Pick<HandIn, 'found' | 'picture'>, { title, what }: Pick<Typed, 'title' | 'what'>): KnownAs | null {
  const { found } = as_job, { project, area, seen_outside, on } = found;
  const programs = on ? [...new Set(KINDS.flatMap((kind) => on[kind]?.programs.map(({ name: its }) => its) ?? []))].filter((its) => !isSign(its)) : found.needs.programs.map(({ name: its }) => its);
  return staysHome(as_job) || !as_job.picture || area === null ? null : { project, area, command: wordsOf(found), title, what, seen_outside, programs };
}
/** A job as the line of this computer takes it. */
export function asksOf(job: HandIn, typed_on: Name, typed_at: number, measured: Measured | null): Handed {
  const { mark: its, typed: { resource: on, whole: _, session: __, words: ___, only, ...typed }, found, picture, known_as } = job;
  const { project, area, also, of_client, seen_outside, needs, limits, rent, gap, same, remember } = found;
  const { to_rented } = saysOfRented(job);
  return {
    mark: its, typed_on, typed_at, gpu: on === 'gpu', project, command: wordsOf(found), entry: entryOf(found), ...typed, tree: picture?.tree ?? null, area, ...also && { also }, client: of_client, may_go: staysHome(job) ? 'home' : (picture ?? found).may_go, seen_outside,
    runs: found.runs, system: found.system, needs, ...found.on && { on: each(found.on, ({ programs, docker }, kind) => ({ programs, docker, ...kind === 'linux' && to_rented && { to_rented } })) }, limits, ...found.on?.linux && to_rented ? { rent: 'no', to_rented: 'no' } : { rent, ...to_rented && { to_rented } }, gap,
    // What only some of its shares say is no result of the command, and takes the place of none.
    same: only ? null : same, exactly: remember && picture && !only ? picture.exactly : null, measured, ...known_as && found.runs === 'asked' && { known_as },
  };
}

/** Of a job that stays at home these are all the fields there are, and beside them stands at most what it is known as. */
const NUMBERS = {
  mark, typed_on: name, typed_at: amount, gpu: yesOrNo, runs, system,
  needs: record<Omit<Handed['needs'], 'programs'>>({ arm: yesOrNo, memory: yesOrNo, docker: yesOrNo }), limits: readLimits,
  landing: yesOrNo, short: yesOrNo, alone: yesOrNo, again: yesOrNo, now: yesOrNo, no_job: yesOrNo,
  measured: orNull(readMeasured),
} as const;
const NAMES = {
  project: orNull(name), command: orNull(word), entry: orUnsaid(word), title: orNull(name), what: orNull(name), tree: orNull(commit), area: orNull(name), client: ofClient, may_go: awayOnly(mayGo),
  seen_outside: oneOf('nothing', 'counts', 'all'), needs: FOUND.needs, rent: FOUND.rent, gap: FOUND.gap, same: orNull(mark), exactly: orNull(mark), pair: orNull(name), agent: orNull(mark),
} as const;
const UNNAMED = { project: null, command: null, entry: null, title: null, what: null, folder: null, tree: null, area: null, client: false, may_go: 'home', seen_outside: 'nothing', rent: 'no', gap: null, same: null, exactly: null, pair: null, agent: null } as const;
function awayOnly(read: Read<MayGo>): Read<Exclude<MayGo, 'home'>> { return (some) => { const may = read(some); return may === 'home' ? undefined : may; }; }

type Alone = Omit<Handed, keyof typeof UNNAMED | 'to_rented' | 'also' | 'known_as' | 'needs' | 'shares' | 'on' | 'way'> & { readonly needs: Omit<Handed['needs'], 'programs'> };
const readAlone = record<Alone>(NUMBERS);
const readNamed = withLater<Omit<Handed, 'folder' | 'to_rented' | 'also' | 'known_as' | 'shares' | 'on' | 'way'>, Rentable & Also & InShares & NeedsOn>(record({ ...NUMBERS, ...NAMES }), { ...RENTABLE, ...ALSO, shares: readShares, ...NEEDS_ON });

/** As it goes over the wire: a job that stays at home is one that has no names. What it is known as stands beside it, where an older queue passes over it. */
export type OnWire = { readonly home: Alone; readonly known_as?: KnownAs } | { readonly asks: Omit<Handed, 'folder'>; readonly work: Work | null; readonly in_repository: boolean | null };
export function writeHandUp({ asks, work, in_repository }: HandUp): OnWire {
  const home = asks.may_go === 'home' ? readAlone(asks) : undefined;
  if (home) { const known_as = knownAsIn(asks, asks.runs); return { home, ...known_as && { known_as } }; }
  const away = asks.may_go === 'home' ? undefined : readNamed(asks), its = work && readWork(work);
  if (!away || its === undefined) throw fault('a job was handed on that is none');
  return { asks: away, work: its, in_repository };
}
export const readHandUp: Read<HandUp> = (some) => {
  const said = fieldsOf(some);
  if (said?.home !== undefined) {
    const home = readAlone(said.home);
    const known_as = home && knownAsIn(said, home.runs);
    return home && { asks: { ...home, ...UNNAMED, needs: { ...home.needs, programs: [] }, ...known_as && { known_as } }, work: null, in_repository: null };
  }
  const asks = readNamed(said?.asks), work = orNull(readWork)(said?.work), in_repository = orUnsaid(yesOrNo)(said?.in_repository);
  return asks && work !== undefined && in_repository !== undefined && (asks.runs === 'copy') === (work !== null) ? { asks: { ...asks, folder: null }, work, in_repository } : undefined;
};

/** What the queue may know of a job: never its folder, and of one that stays at home only numbers and what it is known as. */
export const askedOfQueue = (asks: Handed): Handed => asks.may_go === 'home' ? unnamed(asks) : { ...asks, folder: null };
function unnamed({ to_rented: _, also: __, shares: ___, on: ____, ...asks }: Handed): Handed { return { ...asks, ...UNNAMED, needs: { ...asks.needs, programs: [] } }; }
/** What the queue hears of a job that was handed in here. */
export function forQueue(job: HandIn, asks: Handed): HandUp {
  const { found, picture } = job;
  if (staysHome(job) || !picture) return { asks: askedOfQueue(asks), work: null, in_repository: null };
  const { store, work, head, brought, branches, packages } = picture;
  const { shares } = found, { only } = job.typed;
  const inShares = shares && { shares: { ...shares, ...only && { only } } };
  return { asks: { ...askedOfQueue(asks), ...inShares }, work: { job: found.job, copy: found.copy, packages, code: { store, work, head, brought, branches }, leaves_nothing: found.of_client, ...found.made_there && { made_there: found.made_there }, ...found.on && { on: each(found.on, ({ copy, job: its }) => ({ copy, job: its })) } }, in_repository: found.in_repository };
}
