// What becomes of a job, as the command hears it. The names and numbers of a sentence, and never the sentence.
import { isCommandWord, isMark, isName, isWholePath, type CommandWord, type Mark, type Name, type WholePath } from '../../shared/domain/texts.ts';
import { KINDS, type Kind } from '../../shared/domain/ways.ts';
import { BARS as OF_LINE, CEILING_BY, COMES_FIRST, NEVER_RENTED, readInVain, readLastResort, readRanShares, REFUSED as OF_CODE, RENTING, type Alone, type Bar, type Brakes, type Ceiling, type ComesFirst, type Fewer, type HeldTo, type InVain, type KeptOff, type Late, type NoCores, type NeverRented, type OnCard, type OtherSystem, type RanShares, type Refused, type Renting, type Resort, type Shares, type Smaller, type Starts, type System } from '../../line/offers.ts';
import { amount, count, either, fieldsOf, later, listOf, oneOf, orNull, orUnsaid, record, text, whole, withLater, yesOrNo, type Read, type With } from './fields.ts';
import { readOnly, readWas, type Was } from './handed.ts';
import { TROUBLES, type Trouble } from './key.ts';

/** Which job is meant: by its mark, or by the number that a person types, `412` or `Heron-1`. */
export type Which = { readonly mark: Mark } | { readonly number: Name };
/** What is kept for programs of the person that run on this computer. Only whoever asks here hears their names, and the words `with` which the setting knows them. */
export type KeptFor = { readonly program: Name; readonly with: readonly Name[]; readonly memory_mb: number };
/** What was typed in a folder, for whoever wants what was red in it once more. `only`: those of its shares that were red or did not run, and nothing for a job that ran as a whole. */
export type Repeats = { readonly words: readonly CommandWord[]; readonly folder: WholePath; readonly only: NonNullable<Shares['only']> | null; /** It was red on this system, and has a way for each. */ readonly system?: Kind };
/** How far somebody has read. `at` counts the bytes of this run. */
export type From = { readonly run: Mark; readonly at: number };

/** Where a job stands that was typed here, in the words of the status. */
export const OWN_STATES = ['waits', 'starts', 'runs'] as const;
/**
 * A job that was typed on this computer, for the person who sits at it. It never leaves it. It has neither a number nor a state before the
 * line has told of it, and its folder is needed then already.
 */
export type OwnJob = { readonly number: Name | null; readonly state: (typeof OWN_STATES)[number] | null; readonly whole: CommandWord | null; readonly folder: WholePath; readonly run: Mark | null; readonly session: Name | null; readonly title: Name | null };

/** A job that holds cores. One that the reader may not see has neither number nor project. */
export type Holds = { readonly number: Name | null; readonly project: Name | null; readonly cores: number; readonly runs_seconds: number; readonly usual_seconds: number | null };
/** Why one computer does not take the job now. `on` is `null` for a laptop alone, which has no name, and `other` is every code that this version does not know. */
export type Reason = { readonly on: Name | null } & (
  /** `free` cores are left for this job, and it `needs` so many to start. `tuned`: without so many jobs or cores at the most, which the tuning says, it would have room there. */
  | { readonly why: 'cores'; readonly free: number; readonly needs: number; readonly holds: readonly Holds[]; readonly tuned: HeldTo | null; /** So many cores are free all the same, and only a ceiling keeps jobs from them. */ readonly ceiling?: Ceiling }
  /** The same, because everything outside of the jobs uses so many `of` all that are there, and `spare` more stay free for it. */
  | { readonly why: 'busy-beside'; readonly free: number; readonly needs: number; readonly uses: number; readonly of: number; readonly spare: number; /** T3 answers late there, so nothing new begins. */ readonly late?: Late }
  /** What is free for this job, and what the last runs of its command held, when that is more. `null`: nobody has said it, or measured it. `kept_mb`: so much is kept for the person's own work there, and without that the job would have room. `card`: only for a job on the graphics card. */
  | { readonly why: 'short-memory'; readonly free_mb: number | null; readonly needs_mb: number | null; readonly kept_mb: number | null; readonly card?: OnCard; /** The brake for memory holds all new jobs back there. */ readonly brake?: Brakes }
  /** `head`: the silent one of its group, for which the others wait. `null`: the queue itself is silent, or nobody has said it. */
  | { readonly why: 'group-waits'; readonly head: Name | null }
  /** Its disk is getting full, and with so little free it takes no job from others. */
  | { readonly why: 'only-own-jobs'; readonly free_mb: number }
  | { readonly why: 'system'; readonly has: 'linux' | 'macos' }
  | { readonly why: 'out' | 'silent'; readonly since: number | null }
  /** A person keeps its project off that computer until then. */
  | KeptOff
  | { readonly why: 'lacks'; readonly program: Name; readonly least: Name | null; readonly has: Name | null }
  /** The computer that ran what this job is to be compared with. */
  | { readonly why: 'with-its-pair'; readonly pair: Name }
  /** `alone`: the job that wants nothing beside it, while it runs or the computer is kept for it. `null`: this job wants quiet itself, or an older queue has not said which one does. */
  | { readonly why: 'needs-quiet' | 'kept-for-another'; readonly alone: Alone | null; /** The job that comes first there. */ readonly by?: Name }
  /** `by`: the job that has it. */
  | { readonly why: 'gpu-busy'; readonly by?: Name }
  /** `tuned`: only the tuning of the queue takes its cores away, until then or until somebody changes it. */
  | { readonly why: 'no-jobs'; readonly tuned?: NoCores }
  | { readonly why: Bar | 'other' }
);
const WITH_MORE: readonly string[] = ['system', 'lacks', 'kept-off', 'out', 'silent', 'cores', 'busy-beside', 'gpu-busy', 'short-memory', 'only-own-jobs', 'group-waits', 'with-its-pair', 'needs-quiet', 'kept-for-another', 'no-jobs'];
const BARS = [...OF_LINE.never, ...OF_LINE.away, ...OF_LINE.busy].filter((code): code is Bar => !WITH_MORE.includes(code));

export type Paused = { readonly since: number; readonly until: number | null };
export type State =
  /** `after` is the job before it, and `lone` a computer with a line of its own. `renting`: what stands between it and a rented computer, or nothing when it goes to none. `never_rented`: why it goes to none, while computers are rented; an older queue does not say so. `stays`: why the queue gives its code to no other computer; an older queue does not say so. */
  | {
    readonly what: 'waits'; readonly number: Name; readonly place: number; readonly after: Name | null; readonly lone: boolean;
    readonly system: System; readonly usual_seconds: number | null; readonly minutes: number | null; readonly reasons: readonly Reason[]; readonly renting: Renting | null; readonly never_rented: NeverRented | null; readonly stays: Refused | null;
    /** Only when the queue can foresee it. */
    readonly starts?: Starts;
    /** What has to be over first, whatever the computers say. */
    readonly comes_first?: ComesFirst;
    /** None with its system is on, and these of the other one would take it. `settings`: the project whose settings name the system. `null`: it was typed. */
    readonly other_system?: OtherSystem & { readonly settings: Name | null };
    /** There are more computers than `reasons` speaks of, so nothing can be said of all. */
    readonly left_out?: true;
    /** It was typed to run with nothing beside it. */
    readonly alone?: true;
    /** A person has paused all work. */
    readonly paused?: Paused;
    /** Engine Room has a fault in itself that this job meets, so it gets no place. */
    readonly aside?: true;
  }
  | { readonly what: 'given'; readonly number: Name; readonly on: Name | null }
  /** `again`: it had begun before. `own`: in the folder of the person. `fewer`: it has fewer cores than usual. `smaller`: it was to have a large rented computer, and has a usual one. */
  | { readonly what: 'begun'; readonly number: Name; readonly on: Name | null; /** Its way for this system runs. */ readonly system?: Kind; readonly run: Mark; readonly again: boolean; readonly folder: 'copy' | 'own'; readonly code: Was | null; readonly fewer: Fewer | null; readonly smaller: Smaller | null; /** It is cut into so many shares, and the first of them has begun on `on`. */ readonly shares?: number }
  /** The run ended without a result, and the job is back in its place. */
  | { readonly what: 'back'; readonly number: Name; readonly on: Name | null } & Back
  /** Another job had the same command on the same code. `shares`: it is under way, and both get its result. */
  | {
    readonly what: 'same'; readonly number: Name; readonly how: 'from-memory' | 'was-red' | 'shares';
    readonly of: Name; readonly title: Name | null; readonly on: Name | null; /** Its way for this system ran there. */ readonly system?: Kind; readonly at: number | null; readonly exit: number | null;
  }
  /** The same command on older code, `of`, still runs. */
  | { readonly what: 'older-runs'; readonly number: Name; readonly of: Name }
  /** It goes to another computer than `of`, the job that it is to be compared with, which ran on `was_on`. */
  | { readonly what: 'without-its-pair'; readonly number: Name; readonly of: Name; readonly on: Name | null; readonly was_on: Name | null }
  /**
   * The queue does not answer, or answers again. `here`: the job goes into the line of this computer. `cannot-here`: it can only run
   * elsewhere, on `system`. `group`: `runs_on` runs the jobs of this processor meanwhile. The job keeps its place in all three.
   * `trouble`: what a person has to mend before the queue answers, when that is known.
   */
  | { readonly what: 'queue'; readonly number: Name | null; readonly answers: boolean; readonly why: 'here' | 'cannot-here' | 'group' | null; readonly system: System | null; readonly runs_on: Name | null; readonly trouble: Trouble | null }
  /** It runs on another computer, and for a while nothing could come from there, because the queue does not answer. Then it can again. */
  | { readonly what: 'output'; readonly number: Name; readonly comes: boolean };
export type Back =
  | { readonly why: 'silent' | 'not-taken' | 'ended-outside' | 'copy-in-use' | 'no-docker' | 'other' }
  /** It needs more than so many GB. */
  | { readonly why: 'no-memory'; readonly gb: number | null }
  | { readonly why: 'not-prepared'; readonly exit: number }
  /** `there_is`: a computer that has the program. */
  | { readonly why: 'lacks'; readonly program: Name; readonly least: Name | null; readonly has: Name | null; readonly there_is: Name | null };

/** Where a piece of output comes from, as in the passage. */
export type Source = 'out' | 'err' | 'prepare' | 'programs' | 'files';
/** `at` counts all bytes that this run printed before this piece, whatever their `from`. */
export type Piece = { readonly run: Mark; readonly from: Source; readonly at: number };

export const HOW = ['ran', 'too-long', 'hung', 'did-not-run', 'withdrawn', 'replaced', 'not-now', 'full-disk', 'full-queue'] as const;
export type How = (typeof HOW)[number];
/** Why files stayed behind, or how many there are. */
export type Files = Came | { readonly left: 'too-large' | 'no-room' };
/** `behind`: those of some shares stayed there, and why. */
type Came = { readonly count: number; readonly behind?: 'too-large' | 'no-room' };
/** How a job ended. With `full-disk` it was the disk of `on`, or of this computer when that is nothing, and `last_resort` says that its memory was short too. `why` belongs to `did-not-run`. With `let-go` the queue does not let this computer in any more, so nobody here can say whether it ran, and `other` is every code that this version does not know. What nobody knows is `null`. */
export type Over = {
  readonly what: 'over'; readonly number: Name; readonly how: How; readonly on: Name | null; readonly exit: number | null;
  /** It did not run where it was typed. */
  readonly elsewhere: boolean;
  readonly minutes: number | null; readonly quiet_minutes: number | null;
  /** The job that took its place, and the one whose result this is. */
  readonly by: Name | null; readonly result_of: Name | null;
  /** `folder` is where they lie on this computer. */
  readonly files: (Came & { readonly folder: WholePath }) | { readonly left: 'too-large' | 'no-room' } | null;
  readonly why: 'nowhere' | 'lost-twice' | 'not-believed' | 'not-prepared' | 'own-folder' | 'stays-home' | 'looks-like-password' | 'let-go' | 'other' | null;
  /** Why the queue gave the code to nobody else, when `why` says that it did not. */
  readonly stays: Refused | null;
  /** Why no computer could run it, or why none took a job that does not wait, when that is the memory for the graphics card or the brake for memory. */
  readonly reasons: readonly Reason[];
  /** The command itself was not found where it ran, and this is its program. */
  readonly missing: Name | null;
  /** It wanted quiet, and jobs of another area ran beside it on the same processor. */
  readonly had_company: boolean | null;
  /** For so long somebody had the system of `on` hold it still, as that one counted it. */
  readonly still_seconds: number | null;
  /** What did not come here whole, though the result counts. With `output` nobody knows how much is missing, nor of the files. */
  readonly lacks: 'output' | 'files' | null;
  /** Nothing was noted on that computer while the run was there. An older queue does not say it. */
  readonly in_order?: boolean;
  /** The system of `on`, for a job that has a way for each. */
  readonly system?: Kind;
  /** With `lost-twice`: what waited in the person's folder for the place of the job was gone when that came, or was there and did not answer. An older receiver does not say it. */
  readonly no_worker?: 'gone' | 'silent';
  /** Beside `nowhere`: its runs all ended at once, and for this reason. */
  readonly in_vain?: InVain;
  /** It ran in so many shares, and those that were red or did not run. `exit` and `on` are of the first red one. */
  readonly shares?: InShares;
} & Resort;
/** `n`: into how many the work was cut. `ks`: those that ran, which are all unless it repeats the red ones of another job. */
export type InShares = RanShares;

/** Why nothing came of a question. `other` is every code that this version does not know. */
export const REFUSED = [
  /** The two speak numbers of the form that are too far apart. The job goes on. */
  'too-far-apart',
  'unknown-job', 'unknown-computer', 'unknown-group', 'may-not-steer', 'connection-ended',
  /** The program that asks for a pause has ended it already. */
  'is-back',
  /** Only a silent computer is let go of at the queue, and never the one that keeps it. */
  'still-there', 'keeps-queue',
  /** The queue has just begun, and does not know yet whether that computer is silent. */
  'not-heard-yet',
  /** The job has ended, or has begun, so this cannot be done any more. */
  'too-late',
  /** Nobody has said that jobs may have more than one core there, so there is nothing to raise. */
  'gives-no-cores',
  /** Every computer that could run the jobs of a project would then be kept from them. */
  'no-other-computer',
  /** Whoever asks says another name than the one whose key it has. */
  'other-name',
  /** So many jobs of this computer wait already that the queue takes no more. */
  'too-many',
  /** It could not be kept, so it was not heard. */
  'not-kept', 'no-room',
  /** Code came of a job whose code never leaves its computer. */
  'stays-home',
  /** It asked for the folder of the person, and neither repeats what went red as a job in the last day nor is something that cannot be one. */
  'not-for-here',
  /** Nothing can be rented before somebody gives the key of the renting service, or another one, and before somebody has set a limit. */
  'needs-key', 'no-limit',
  /** An order about renting that stands in `computers.json` too. */
  'computers-not-there', 'computers-unread', 'computers-not-written',
  /** Nobody knows whether a rented computer is left, because what was kept of them cannot be read, or whether something was done, because renting had a fault. */
  'rent-unknown', 'rent-fault',
  /** What was red in a job cannot be repeated: it is not over, nothing of it was red, it has no result, or its words looked like a password and were not kept. */
  'not-over', 'nothing-red', 'no-result', 'words-not-kept',
  /** This piece does not follow what is there, or no such code or file was brought. */
  'not-there',
  'other',
] as const;
/** Something that a person has to mend first. `…-state` is the file in which this computer keeps its line, and `no-services` the part of the system that starts programs for this account. */
const CANNOT_BEGIN = ['wrong-file', 'other-form', 'unread-file', 'wrong-value', 'not-private', 'no-such-field', 'newer-state', 'unread-state', 'no-services'] as const;
/** The receiver takes no job. `field` is the one of `computer.json` that is wrong. */
export type CannotBegin = { readonly refused: 'cannot-begin'; readonly why: (typeof CANNOT_BEGIN)[number]; readonly field: Name | null };
/** So many jobs of a computer that should leave the queue wait or run. */
export type HasJobs = { readonly refused: 'has-jobs'; readonly jobs: number };
/** That computer is out only because all of its group is, and that ends only for all of them. */
export type OfGroup = { readonly refused: 'of-group'; readonly group: Name | null };
export type Refusal = { readonly refused: (typeof REFUSED)[number] } | CannotBegin | HasJobs | OfGroup | ({ readonly refused: 'output-gone'; readonly at: number } & Pick<Over, 'number' | 'how' | 'exit' | 'on'>);

const name = text(isName), mark = text(isMark);
export const readWhich: Read<Which> = either(record<{ readonly mark: Mark }>({ mark }), record<{ readonly number: Name }>({ number: name }));
export const readFrom = record<From>({ run: mark, at: count });

/** A code that nobody here knows is `other`. A known one with a wrong field is wrong. */
const known = <T>(field: 'why' | 'refused', codes: Readonly<Record<string, Read<T>>>, other: Read<T>): Read<T> => (some) => {
  const code = fieldsOf(some)?.[field];
  if (typeof code !== 'string') return undefined;
  return Object.hasOwn(codes, code) ? codes[code]?.(some) : other({ ...fieldsOf(some), [field]: 'other' });
};
const same = <T>(codes: readonly string[], read: Read<T>): Readonly<Record<string, Read<T>>> => Object.fromEntries(codes.map((code) => [code, read]));

const on = orNull(name);
export const readRepeats: Read<Repeats> = withLater<Omit<Repeats, 'system'>, Required<Pick<Repeats, 'system'>>>(record<Omit<Repeats, 'system'>>({ words: listOf(text(isCommandWord)), folder: text(isWholePath), only: orNull(readOnly) }), { system: oneOf(...KINDS) });
export const readOwn = listOf(record<OwnJob>({ number: orNull(name), state: orNull(oneOf(...OWN_STATES)), whole: orNull(text(isCommandWord)), folder: text(isWholePath), run: orUnsaid(text(isMark)), session: orUnsaid(name), title: orUnsaid(name) }));
export const readKeptFor: Read<readonly KeptFor[]> = later(listOf(record<KeptFor>({ program: name, with: later(listOf(name), []), memory_mb: amount })), []);
const holds = listOf(record<Holds>({ number: orNull(name), project: orNull(name), cores: amount, runs_seconds: amount, usual_seconds: orNull(amount) }));
const tuned = later(orNull(record<HeldTo>({ jobs: orNull(count), cores: orNull(count) })), null);
export const readRenting: Read<Renting | null> = later(orNull(oneOf(...RENTING)), null);
export const readNever: Read<NeverRented | null> = later(orNull(oneOf(...NEVER_RENTED)), null);
export const readTrouble = oneOf(...TROUBLES);
const since = record<With<Reason, 'why', 'out'>>({ on, why: oneOf('out', 'silent'), since: orNull(amount) });
const bar = record<With<Reason, 'why', 'other'>>({ on, why: oneOf(...BARS, 'other') });
export const readReason: Read<Reason> = known<Reason>('why', {
  cores: withLater(record<Omit<With<Reason, 'why', 'cores'>, 'ceiling'>>({ on, why: oneOf('cores'), free: amount, needs: amount, holds, tuned }), { ceiling: record<Ceiling>({ idle: amount, most: amount, used: amount, by: oneOf(...CEILING_BY) }) }),
  'busy-beside': withLater(record<Omit<With<Reason, 'why', 'busy-beside'>, 'late'>>({ on, why: oneOf('busy-beside'), free: amount, needs: amount, uses: amount, of: amount, spare: amount }), { late: record<Late>({ on, until: amount }) }),
  'short-memory': withLater(record<Omit<With<Reason, 'why', 'short-memory'>, 'card' | 'brake'>>({ on, why: oneOf('short-memory'), free_mb: orNull(amount), needs_mb: orNull(amount), kept_mb: later(orNull(amount), null) }), { card: record<OnCard>({ spare_mb: amount, has_mb: orNull(amount), guess: yesOrNo }), brake: record<Brakes>({ since: amount, minutes: amount }) }),
  'only-own-jobs': record<With<Reason, 'why', 'only-own-jobs'>>({ on, why: oneOf('only-own-jobs'), free_mb: amount }),
  'group-waits': record<With<Reason, 'why', 'group-waits'>>({ on, why: oneOf('group-waits'), head: orUnsaid(name) }),
  'with-its-pair': record<With<Reason, 'why', 'with-its-pair'>>({ on, why: oneOf('with-its-pair'), pair: name }),
  ...same(['needs-quiet', 'kept-for-another'], withLater(record<Omit<With<Reason, 'why', 'needs-quiet'>, 'by'>>({ on, why: oneOf('needs-quiet', 'kept-for-another'), alone: later(orNull(record<Alone>({ on, number: orNull(name), project: orNull(name), since: orNull(amount) })), null) }), { by: name })),
  'gpu-busy': withLater(record<Omit<With<Reason, 'why', 'gpu-busy'>, 'by'>>({ on, why: oneOf('gpu-busy') }), { by: name }),
  'no-jobs': withLater(record<{ readonly on: Name | null; readonly why: 'no-jobs' }>({ on, why: oneOf('no-jobs') }), { tuned: record<NoCores>({ until: orNull(whole) }) }),
  system: record<With<Reason, 'why', 'system'>>({ on, why: oneOf('system'), has: oneOf('linux', 'macos') }),
  ...same(['out', 'silent'], since),
  'kept-off': record<With<Reason, 'why', 'kept-off'>>({ on, why: oneOf('kept-off'), project: name, until: amount, because: name }),
  lacks: record<With<Reason, 'why', 'lacks'>>({ on, why: oneOf('lacks'), program: name, least: orNull(name), has: orNull(name) }),
  ...same(BARS, bar),
}, bar);

type Of<W extends State['what']> = With<State, 'what', W>;
const back = { what: oneOf('back'), number: name, on } as const;
const plainBack = record<With<Of<'back'>, 'why', 'other'>>({ ...back, why: oneOf('silent', 'not-taken', 'ended-outside', 'copy-in-use', 'no-docker', 'other') });
const readBack = known<Of<'back'>>('why', {
  ...same(['silent', 'not-taken', 'ended-outside', 'copy-in-use', 'no-docker'], plainBack),
  'no-memory': record<With<Of<'back'>, 'why', 'no-memory'>>({ ...back, why: oneOf('no-memory'), gb: orNull(amount) }),
  'not-prepared': record<With<Of<'back'>, 'why', 'not-prepared'>>({ ...back, why: oneOf('not-prepared'), exit: count }),
  lacks: record<With<Of<'back'>, 'why', 'lacks'>>({ ...back, why: oneOf('lacks'), program: name, least: orNull(name), has: orNull(name), there_is: orNull(name) }),
}, plainBack);
/** For what is only said when it is so. */
export const readYes: Read<true> = (some) => some === true || undefined;
export const readFewer: Read<Fewer | null> = orNull(withLater<Omit<Fewer, 'sooner'>, { readonly sooner: true }>(record<Omit<Fewer, 'sooner'>>({ cores: amount, usual_cores: amount, minutes: amount, usual_minutes: amount }), { sooner: readYes }));
export const readPaused = record<Paused>({ since: amount, until: orNull(amount) });
export const readFirst = record<ComesFirst>({ what: oneOf(...COMES_FIRST), number: orNull(name) });
const OTHER = { has: oneOf('linux', 'macos'), free: listOf(name) } as const;
export const readOther = record<OtherSystem>(OTHER);
export const readStarts = record<Starts>({ at: amount, after: listOf(on) });
/** It came later than the rest. */
export const readSmaller: Read<Smaller | null> = orUnsaid(record<Smaller>({ cores: amount, memory_mb: amount }));
export const readState: Read<State> = either(
  withLater(record<Omit<Of<'waits'>, 'starts' | 'alone' | 'paused' | 'comes_first' | 'left_out' | 'other_system' | 'aside'>>({
    what: oneOf('waits'), number: name, place: count, after: orNull(name), lone: yesOrNo, system: oneOf('any', 'linux', 'macos'),
    usual_seconds: orNull(amount), minutes: orNull(amount), reasons: listOf(readReason), renting: readRenting, never_rented: readNever, stays: later(orNull(oneOf(...OF_CODE)), null),
  }), { starts: readStarts, alone: readYes, comes_first: readFirst, left_out: readYes, paused: readPaused, other_system: record<NonNullable<Of<'waits'>['other_system']>>({ ...OTHER, settings: orNull(name) }), aside: readYes }),
  record<Of<'given'>>({ what: oneOf('given'), number: name, on }),
  withLater(record<Omit<Of<'begun'>, 'shares' | 'system'>>({ what: oneOf('begun'), number: name, on, run: mark, again: yesOrNo, folder: oneOf('copy', 'own'), code: orNull(readWas), fewer: readFewer, smaller: readSmaller }), { shares: count, system: oneOf(...KINDS) }),
  readBack,
  withLater(record<Omit<Of<'same'>, 'system'>>({
    what: oneOf('same'), number: name, how: oneOf('from-memory', 'was-red', 'shares'), of: name, title: orNull(name), on, at: orNull(amount), exit: orNull(whole),
  }), { system: oneOf(...KINDS) }),
  record<Of<'older-runs'>>({ what: oneOf('older-runs'), number: name, of: name }),
  record<Of<'without-its-pair'>>({ what: oneOf('without-its-pair'), number: name, of: name, on, was_on: on }),
  record<Of<'queue'>>({
    what: oneOf('queue'), number: orNull(name), answers: yesOrNo, why: orNull(oneOf('here', 'cannot-here', 'group')), system: orNull(oneOf('any', 'linux', 'macos')), runs_on: orNull(name),
    trouble: orNull(readTrouble),
  }),
  record<Of<'output'>>({ what: oneOf('output'), number: name, comes: yesOrNo }),
);

/** An order is done. `whom`: all for which it holds, when they are several. One that whoever asks may not see has no name. `instead`: the project whose place another one has taken. */
export type Done = 'done' | { readonly whom: readonly (Name | null)[]; readonly instead?: Name | null };
/** `later`: it holds on this computer, and its queue hears it as soon as it answers. */
export type DoneHere = Done | 'later' | { readonly whom: readonly (Name | null)[]; readonly later: true; readonly instead?: Name | null };
export const readWhom: Read<readonly (Name | null)[] | null> = orUnsaid(listOf(orNull(name)));
export const isDone = (came: object | string): came is DoneHere => typeof came === 'string' ? came === 'done' || came === 'later' : 'whom' in came;
export const readSource = oneOf('out', 'err', 'prepare', 'programs', 'files');
export const readPiece = record<Piece>({ run: mark, from: readSource, at: count });

const BEHIND = { behind: oneOf('too-large', 'no-room') } as const;
const left = record<{ readonly left: 'too-large' | 'no-room' }>({ left: oneOf('too-large', 'no-room') });
export const readFiles: Read<Files> = either(withLater(record<{ readonly count: number }>({ count }), BEHIND), left);
const WHY = ['nowhere', 'lost-twice', 'not-believed', 'not-prepared', 'own-folder', 'stays-home', 'looks-like-password', 'let-go'] as const;
/** `null` is said, and what this version does not know is `other`. */
const why: Read<Over['why']> = (some) => some === null ? null : typeof some === 'string' ? WHY.find((one) => one === some) ?? 'other' : undefined;
export const readOver: Read<Over> = withLater(record<Omit<Over, 'last_resort' | 'in_order' | 'no_worker' | 'shares' | 'in_vain' | 'system'>>({
  what: oneOf('over'), number: name, how: oneOf(...HOW), on, exit: orNull(whole), elsewhere: yesOrNo, minutes: orNull(amount), quiet_minutes: orNull(amount),
  by: orNull(name), result_of: orNull(name), files: orNull(either(withLater(record<{ readonly count: number; readonly folder: WholePath }>({ count, folder: text(isWholePath) }), BEHIND), left)), why,
  stays: later(orNull(oneOf(...OF_CODE)), null), reasons: listOf(readReason), missing: orNull(name), had_company: orUnsaid(yesOrNo), still_seconds: orUnsaid(amount), lacks: orUnsaid(oneOf('output', 'files')),
}), { last_resort: readLastResort, in_order: yesOrNo, no_worker: oneOf('gone', 'silent'), shares: readRanShares, in_vain: readInVain, system: oneOf(...KINDS) });

const plainly = record<{ readonly refused: (typeof REFUSED)[number] }>({ refused: oneOf(...REFUSED) });
export const readRefusal: Read<Refusal> = known<Refusal>('refused', {
  ...same(REFUSED, plainly),
  'cannot-begin': record<CannotBegin>({ refused: oneOf('cannot-begin'), why: oneOf(...CANNOT_BEGIN), field: orNull(name) }),
  'has-jobs': record<HasJobs>({ refused: oneOf('has-jobs'), jobs: count }),
  'of-group': record<OfGroup>({ refused: oneOf('of-group'), group: orNull(name) }),
  'output-gone': record<With<Refusal, 'refused', 'output-gone'>>({ refused: oneOf('output-gone'), at: amount, number: name, how: oneOf(...HOW), exit: orNull(whole), on }),
}, plainly);
