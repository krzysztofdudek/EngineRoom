// A job as the line knows it: what it was handed in with, where it stands, and each try of it.
import type { CommandWord, CommitNumber, Mark, Name, WholePath } from '../../shared/domain/texts.ts';

import type { Kind, On } from '../../shared/domain/ways.ts';

export type System = 'any' | 'linux' | 'macos';
/** `no`: its project says that the command cannot work there. `unknown`: nobody can tell what its project says. */
export type ToRented = 'no' | 'unknown' | 'packages' | 'client-file' | 'not-compared' | 'default' | 'large';
export type Program = { readonly name: Name; readonly least: Name | null };

/**
 * What a command is, as plain fields, most of them with the names that `code` gives them. The computer where it was typed makes it
 * once and never changes it. What may not be known elsewhere is `null` there: `withoutNames` makes that form.
 */
export type Handed = {
  /** Made where the command was typed. It never changes, and for each mark one run counts. */
  readonly mark: Mark;
  readonly typed_on: Name;
  readonly typed_at: number;
  /** `lease gpu` in place of `lease cpu`. */
  readonly gpu: boolean;
  readonly project: Name | null;
  /** The command as it was typed, for people, and to know its last runs by. */
  readonly command: CommandWord | null;
  /** The entry with a star in the settings of the project that named it. It is as private as the words. `null` also from an older version. */
  readonly entry: CommandWord | null;
  /** `--as` and `--what`. */
  readonly title: Name | null; readonly what: Name | null;
  readonly folder: WholePath | null; readonly tree: CommitNumber | null;
  readonly area: Name | null;
  /** The other areas whose code its command takes along. Not there when there are none, and in an older version. */
  readonly also?: readonly Name[];
  /** Its card says that the code is a client's, so nothing of the job stays where it need not. */
  readonly client: boolean;
  /**
   * Whoever decides whether code leaves has decided it: that of the picture, when there is one. The names are those of the card, so
   * one that does not name the computer where it was typed keeps it from that one too.
   */
  readonly may_go: 'home' | { readonly computers: readonly Name[]; readonly rented: boolean };
  readonly seen_outside: 'nothing' | 'counts' | 'all';
  /** Anything but `copy` runs in the person's folder, so only where it was typed, and never a second time once it has begun. */
  readonly runs: 'copy' | 'asked' | 'card';
  /** For `asked`: the command has found that this cannot be a job, or a line of its own has sent it there. */
  readonly no_job: boolean;
  /** The same for all that one agent types. `null` where nobody can tell. */
  readonly agent: Mark | null;
  readonly system: System;
  readonly needs: { readonly programs: readonly Program[]; readonly arm: boolean; readonly memory: boolean; readonly docker: boolean };
  /** Where its project names a way for each system: what it needs on those that may run it, in place of the programs and the Docker in `needs`. `asksOn` takes one. */
  readonly on?: On<WayNeeds>;
  /** The system whose way this is. Only what `asksOn` has made has it, and that is never sent or kept. */
  readonly way?: Kind;
  /** Nothing where the tuning decides. `cores`: those that its project asks for. An older version does not say them. */
  readonly limits: { readonly minutes: number | null; readonly quiet_minutes: number | null; readonly cores?: number };
  /** What an older version goes by. `rentOf` says what holds. */
  readonly rent: 'no' | 'default' | 'large';
  /** What the project says of rented computers. An older version does not say it, and then only what `rent` names goes there. */
  readonly to_rented?: ToRented;
  /** The exit code that counts as "found something" and not as red. */
  readonly gap: number | null;
  /** The same command from the same folder, whatever its code is. */
  readonly same: Mark | null;
  /** The same command on exactly the same code. Nothing when its result is not to be given again. */
  readonly exactly: Mark | null;
  /** `short`: it takes less than a minute, and is ended when it does not. */
  readonly landing: boolean; readonly short: boolean; readonly alone: boolean; readonly pair: Name | null;
  readonly again: boolean; readonly now: boolean;
  /** What its last runs used, from the computer where they are known. For a job without names, which the queue cannot know again. */
  readonly measured: Measured | null;
  /** How the command takes a share of its work. Only the queue hears it, and an older one passes over it and runs the whole. */
  readonly shares?: Shares;
  /** Of a job that stays only because of `--here`. The line decides nothing by it, so all else of such a job is as nameless as of any other that stays. */
  readonly known_as?: KnownAs;
};
/** `to_rented`, only on Linux: what holds of rented computers in place of the one of the job. That one says no, so that an older queue, which gives the job to nobody, rents none for it. */
export type WayNeeds = { readonly programs: readonly Program[]; readonly docker: boolean; readonly to_rented?: ToRented };
/** `words` go behind the command, with `{k}` and `{n}` in them. `only`: these shares of so many, and no others. `on`: those of them that run again on that system, because they were red there. */
export type Shares = { readonly words: CommandWord; readonly most: number; readonly only?: { readonly n: number; readonly ks: readonly number[]; readonly on?: On<readonly number[]> } };
/**
 * What the status and the record say of a job that stays at home and need not be hidden: what the same command says without `--here`, or
 * only whose work it is, when no job could do it. An older version cannot read the second one, and then the job has no name there.
 */
export type KnownAs = NamedAs | KnownBy;
export type KnownBy = Pick<NamedAs, 'project' | 'area' | 'seen_outside'>;
export type NamedAs = Pick<Handed, 'command' | 'title' | 'what' | 'seen_outside'> & { readonly project: Name; readonly area: Name; readonly programs: readonly Name[] };
/** Whole cores that its last runs used, the most memory they held, and the longest they took. `guess`: these were runs of other words under its entry. `reckoned`: but how long it takes was reckoned from runs of the same work in another number of shares. */
export type Measured = { readonly cores: number | null; readonly memory_mb: number | null; readonly seconds: number | null; readonly guess?: true; readonly reckoned?: true };

/** What the system says a run has used until now. */
export type Used = {
  readonly core_seconds: number; readonly memory_mb: number;
  /** For so long somebody had the system hold it still. `null`: its system does not count that, or an older version has not said it. */
  readonly still_seconds: number | null;
};
/**
 * A run came to an end and has a result. `exit` is what a shell would say. `full-disk` and `full-queue`: it was ended because the
 * disk of its computer, or of the one that keeps the queue, was too full for its output. Elsewhere it would fill the next one.
 */
export const RESULTS = ['ran', 'too-long', 'hung', 'full-disk', 'full-queue'] as const;
/** The exit of a run that the system has ended from outside, mostly for lack of memory. */
export const KILLED = 137;
export type Result = { readonly how: (typeof RESULTS)[number]; readonly exit: number } & Resort;
/** What was free on the computer of a run when it was ended as a last resort, and what it held. In megabytes. */
export type LastResort = { readonly memory_free_mb: number; readonly disk_free_mb: number; readonly held_mb: number };
/** Beside `full-disk`: that computer had hardly any memory left either, and the run held the most of it. An older version passes over it and still reads that the run was ended. */
export type Resort = { readonly last_resort?: LastResort };
/** A run ended without a result, and why. */
export type NoResult =
  | { readonly how: 'withdrawn' }
  /** The system shows nothing of it any more. */
  | { readonly how: 'lost' }
  | { readonly how: 'not-prepared'; readonly exit: number }
  | { readonly how: 'no-code' | 'no-docker' | 'no-room' | 'no-memory' }
  /** The queue itself could not give the code: its disk was full, or the code did not lie there. An older version reads that the code did not come. */
  | { readonly how: 'no-code'; readonly at_queue: 'full' | 'gone' }
  /** There was no room for a second copy of its folder there, and these runs had the first one. An older version reads that the disk was full. */
  | { readonly how: 'no-room'; readonly behind: readonly Mark[] }
  /** Its worker broke the rules of the passage. */
  | { readonly how: 'not-believed' }
  /** It came to an end, but only because a program is not there. */
  | { readonly how: 'lacks'; readonly program: Name; readonly exit: number };
export type RunEnd = Result | NoResult;

/** One try of a job. */
export type Run = {
  readonly run: Mark; readonly on: Name;
  /** Cores that the line sets aside for it, and how many processes it is told to start. 0 of these: a state was lost, and the run was found again. */
  readonly cores: number; readonly told: number;
  /** Those that it takes. It got fewer when something else than jobs left no room for them. */
  readonly wants: number;
  /** Moments of the wall clock, for people and for the record. */
  readonly given_at: number; readonly begun_at: number | null; readonly ended_at: number | null;
  /** In the time of the line, which passes only while its holder is awake. */
  readonly given: number; readonly begun: number | null; readonly ended: number | null;
  /** Its computer has kept it. Before that nobody has begun anything, or a new holder has asked for it once more. */
  readonly heard: boolean;
  /** Since when its computer is asked to take it, in the time of the line. */
  readonly asked: number;
  /** It runs only as long as a wider job could not start yet. */
  readonly fills: boolean;
  /** It got fewer cores than it takes because it is over sooner so. */
  readonly sooner?: true;
  /** It was told to end, and why. */
  readonly ends: 'withdrawn' | 'not-counting' | null;
  /** How it ended. `silent` and `not-taken` are what the line says itself: its computer was not heard, or never took it. */
  readonly end: RunEnd | { readonly how: 'silent' | 'not-taken' } | null;
  readonly used: Used | null;
  /** The system shows nothing of it, so it holds no place. */
  readonly gone: boolean;
};

/**
 * Whoever keeps the code has looked at it and gives it to nobody: a card there keeps it; a card there keeps a repository that does not
 * lie there, so nothing is there to compare with; it holds files of no repository and nobody there can tell whose they are; a file in it
 * looks like a password. `stays-home`: nobody has said which.
 */
export const REFUSED = ['stays-home', 'card-keeps-it', 'nothing-to-compare', 'card-unread', 'nobody-can-judge', 'looks-like-password'] as const;
export type Refused = (typeof REFUSED)[number];
/** Why a job ended without a result. */
export type Because = 'nobody-can' | 'lost-twice' | 'not-prepared' | 'in-own-folder' | 'not-believed' | 'stays-home' | 'looks-like-password';
export type Over =
  /**
   * `of` is the job whose run it was, when it took the result of another one, and `from_memory` says that the run had ended before.
   * `missing`: a program that the command did not find, and that no computer has.
   */
  | (Result & { readonly on: Name; readonly run: Mark; readonly of: Name | null; readonly from_memory: boolean; readonly missing: Name | null; /** It wanted quiet, and jobs ran beside it on its processor that owe it none. `null`: it did not ask, or an older version has not said it. */ readonly had_company: boolean | null ; /** Nothing was noted on that computer while the run was there: no lack of memory, no silence, no restart. An older version has not said it. */ readonly in_order?: boolean; /** It ran in `n` shares, those of `ks`, and these of them were red. An older version has not said it. */ readonly shares?: RanShares; /** The system whose way it ran, for a job that has one for each. Of shares `on` says it. */ readonly system?: Kind } & Pick<Used, 'still_seconds'>)
  /** `not-for-here`: it asked for the person's folder, and neither repeats what went red as a job nor is something that cannot be one. */
  | { readonly how: 'withdrawn' | 'not-for-here' }
  /** `reasons`: the computers that lack only the memory which a job for the graphics card has to find. */
  | { readonly how: 'not-now'; readonly reasons?: readonly Reason[] }
  /** `by` is the number of the job that took its place. */
  | { readonly how: 'replaced'; readonly by: Name }
  /** `stays`: why its code goes nowhere. It says more than `because`, which an older version reads. `null`: nobody refused the code, or an older version has not said why. */
  | { readonly how: 'did-not-run'; readonly because: Because; readonly reasons: readonly Reason[]; readonly stays: Refused | null; /** It was started so many times, and each time it got no further for this reason. An older version reads that it was lost. */ readonly in_vain?: InVain; /** A share of it did not run, and none was red. */ readonly shares?: RanShares; /** Under this run the output and the files of its green shares stand together. */ readonly gathered?: Mark };

/** `not_run`: those of `ks` that ended without a result. A job with one of them is never green. */
export type RanShares = { readonly n: number; readonly ks: readonly number[]; readonly red: readonly number[]; readonly not_run: readonly number[]; /** Which of them ran on each system, for a job that has a way for each. */ readonly on?: On<readonly number[]> };
/** The last runs of a job all ended at once, for this reason. */
export type InVain = { readonly how: 'no-code' | 'no-room'; readonly times: number };

/** What a job waited for, from a moment on. */
export type Waited = { readonly why: Why; readonly on: Name | null; readonly since: number };
/** The codes of the design, part 15, and those that it has no word for: the queue has just begun and listens, or the code is on its way. */
export type Why = 'no-free-cores' | 'no-free-mac' | 'no-free-memory' | 'one-computer-only' | 'after-other-work' | 'needs-quiet' | 'starts-now' | 'nobody-can' | 'listens' | 'code-on-its-way';

/** Work outside of the jobs left a run `cores` in place of its usual ones, so it may take so many minutes in place of the usual ones. */
export type Fewer = { readonly cores: number; readonly usual_cores: number; readonly minutes: number; readonly usual_minutes: number; /** It is over first that way. Without it other work has the rest, or the job has waited for long. */ readonly sooner?: true };
/** What the usual rented computer has on which a job runs that was to have a large one. */
export type Smaller = { readonly cores: number; readonly memory_mb: number };

/** What a person is told once, in its order. */
export type Note =
  /** The run ended without a result and the job is back in its place. `there_is`: a computer that has the program it lacked and may take the job. */
  | { readonly note: 'back'; readonly on: Name; readonly run: Mark; readonly end: NonNullable<Run['end']>; readonly there_is: Name | null }
  /** The same command on the same code ended red before. */
  | { readonly note: 'red-before'; readonly number: Name; readonly title: Name | null; readonly on: Name; readonly exit: number; readonly at: number }
  /** The same command on the same code is under way, and both get its result. */
  | { readonly note: 'joins'; readonly number: Name; readonly title: Name | null; readonly typed_on: Name; readonly runs: boolean }
  /** The same command on older code still runs. */
  | { readonly note: 'older-runs'; readonly number: Name }
  /** It runs on another computer than the job that it is to be compared with. */
  | { readonly note: 'without-its-pair'; readonly number: Name; readonly on: Name };

/** `since` on the clock on the wall. `at`: the place in the program where the fault was. `tried`: the version and the computers with which it was tried last. `again`: when it is tried once more in any case, in the time of the line. */
export type Aside = { readonly since: number; readonly at: Name | null; readonly tried: readonly Name[]; readonly again: number };
/** `run` is the name under which the output of all shares stands together, and `got` are those whose output is there, in its order. `on`: where the first one began. */
export type Split = { readonly n: number; readonly ks: readonly number[]; readonly run: Mark; readonly on: Name; readonly at: number; readonly got: readonly number[] };
export type Share = { readonly of: Mark; readonly k: number; readonly n: number };
export type Job = {
  /** `412`, or `Heron-1` in the line of a computer whose queue is silent. */
  readonly number: Name;
  readonly asks: Handed;
  /** Since when it waits, in the time of the line. A job that takes the place of an older one waits since that one did. */
  readonly since: number;
  /** Its code lies where the line is kept, so another computer can have it. */
  readonly code_here: boolean;
  /** Since when the line waits for that. */
  readonly code_since: number;
  /** Nobody else may have its code, so only the computer where it was typed can run it. `asks.may_go` says so too, for an older version. */
  readonly refused: Refused | null;
  /** The line cannot reckon with it, so it goes without it. An older version passes over it. */
  readonly aside?: Aside;
  /** How often it was set aside with the same version and the same computers. The more often, the longer until the next try. */
  readonly asides?: number;
  /** When another part of the same work has last begun or ended. Its next turn counts from then, and its own waiting still from `since`. */
  readonly turn?: number;
  /** When somebody put it in front. */
  readonly first: number | null;
  /** The job whose run this one waits for. */
  readonly with: Mark | null;
  /** The run that counts, from its place until nothing of it is left. */
  readonly run: Run | null;
  /** Runs that ended before it. */
  readonly before: readonly Run[];
  /** How many times in a row its computer has not named it among those without a result. After two nobody waits for it. */
  readonly missed: number;
  /** Programs that a run found missing, beside those that the settings name. `system`: only the way of that system needs it. */
  readonly also_needs: readonly (Program & { readonly system?: Kind })[];
  readonly waited: readonly Waited[];
  /** What held it, one row for each change. Nothing when an older version wrote it down. */
  readonly held?: readonly HeldBy[];
  /** What the rule by use would have done with it, while the limits of the settings decide. */
  readonly by_use?: ByUse;
  /** It was cut into shares, which stand in the line for it. An older version passes over it and runs the whole. */
  readonly split?: Split;
  /** It is one of the shares of another job. */
  readonly share?: Share;
  readonly notes: readonly Note[];
  readonly over: Over | null;
  readonly over_at: number | null;
  /** Nobody has the output of its run any more, so its result is given to no other job. */
  readonly let_go: boolean;
};

/** The tuning gives a computer so many jobs at once, or so many cores for all of them, and without that this job would have room there. */
export type HeldTo = { readonly jobs: number | null; readonly cores: number | null };
/** Who has set how many cores jobs may have: the tuning, what the computer says of itself, or its group. */
export const CEILING_BY = ['tuning', 'computer', 'group'] as const;
export type CeilingBy = (typeof CEILING_BY)[number];
/** `most` cores are for jobs there, `used` of them are taken, and `idle` more cores of the processor nobody has. */
export type Ceiling = { readonly idle: number; readonly most: number; readonly used: number; readonly by: CeilingBy };
/**
 * What held a job for a time: the reason of the computer that would have taken it first, with its numbers when that began. `from` is in the
 * time of the line, and `from_at` on the clock on the wall. `null`: nobody knows it, or no computer is meant. `rented-only`: none of those that
 * the job may go to can ever run it, so it waits for a rented one. `joined`: so many rows were made into this one.
 */
export type HeldBy = {
  readonly why: Reason['why'] | Why | 'rented-only'; readonly on: Name | null; readonly from: number; readonly from_at: number;
  readonly free_cores: number | null; readonly needs_cores: number | null; readonly ceiling: number | null; readonly ceiling_by: CeilingBy | null;
  readonly free_memory_mb: number | null; readonly needs_memory_mb: number | null; readonly joined?: number;
};
/** When a job would have begun by what is really used, on which computer and with how many cores. All `null`: not yet when it did begin. `from` and `from_at` as in `HeldBy`. */
export type ByUse = { readonly from: number | null; readonly from_at: number | null; readonly on: Name | null; readonly cores: number | null };
/** What is before a job, whatever the computers say: the run of a `landing` of its project, the run of the `same` command whose result it gets, or the silent `queue`, which has given it to a computer. A job that the reader may not see is `null`. */
export const COMES_FIRST = ['landing', 'same', 'queue'] as const;
export type ComesFirst = { readonly what: (typeof COMES_FIRST)[number]; readonly number: Name | null };
/** No computer with the system that a job needs is on, and these of the other system are, and would take it now but for that. */
export type OtherSystem = { readonly has: 'linux' | 'macos'; readonly free: readonly Name[] };
/** When a job is likely to begin, on the clock on the wall, and the jobs whose end that needs. One that the reader may not see is `null`. */
export type Starts = { readonly at: number; readonly after: readonly (Name | null)[] };
/** What a job for the graphics card has to find beside what it needs: `spare_mb` stay free. `has_mb`: all that the computer has, only when so much can never be free there. `guess`: nobody has measured what it needs. */
export type OnCard = { readonly spare_mb: number; readonly has_mb: number | null; readonly guess: boolean };
/** The brake for memory holds all new jobs back there since then, on the wall clock, and for so many minutes at most. */
export type Brakes = { readonly since: number; readonly minutes: number };
/** T3 answers late on that processor, so nothing new begins there until this moment of the wall clock at the latest. `on`: the computer of that T3. `null`: it is none of the queue, or one that the reader may not see. */
export type Late = { readonly on: Name | null; readonly until: number };
export type NoCores = { readonly until: number | null };
/** Why one computer does not take a job now. */
export type Reason = { readonly on: Name } & (
  /** `free` cores are left for this job, and it `needs` so many to start. `tuned`: what keeps it out is no lack of cores, but the tuning. */
  | { readonly why: 'cores'; readonly free: number; readonly needs: number; readonly holds: readonly Holds[]; readonly tuned: HeldTo | null; /** So many cores are free all the same, and only a ceiling keeps jobs from them. */ readonly ceiling?: Ceiling }
  /** The same, because everything outside of the jobs uses so many `of` all that are there, and `spare` more stay free for it. Nobody says what it is. */
  | { readonly why: 'busy-beside'; readonly free: number; readonly needs: number; readonly uses: number; readonly of: number; readonly spare: number; readonly late?: Late }
  /** What is free for this job, and what the last runs of its command held, when that is more. `null`: nobody has said it, or measured it. `kept_mb`: so much is kept for the person's own work there, and without that the job would have room. */
  | { readonly why: 'short-memory'; readonly free_mb: number | null; readonly needs_mb: number | null; readonly kept_mb: number | null; readonly card?: OnCard; /** `free_mb` is then what that computer said last. */ readonly brake?: Brakes }
  /** `head`: the silent one of its group, for which the others wait. `null`: the queue itself is silent, or nobody has said it. */
  | { readonly why: 'group-waits'; readonly head: Name | null }
  /** Its disk is getting full, and with so little free it takes no job from others. */
  | { readonly why: 'only-own-jobs'; readonly free_mb: number }
  /** The computer that ran what it is to be compared with. */
  | { readonly why: 'with-its-pair'; readonly pair: Name }
  /** `alone`: the job that wants nothing beside it, while it runs or the computer is kept for it. `null`: this job wants quiet itself, or nobody has said which one does. */
  | { readonly why: 'needs-quiet' | 'kept-for-another'; readonly alone: Alone | null; /** The job that comes first there. */ readonly by?: Name }
  /** `by`: the job that has it. */
  | { readonly why: 'gpu-busy'; readonly by?: Name }
  | { readonly why: 'system'; readonly has: 'linux' | 'macos' }
  | { readonly why: 'out' | 'silent'; readonly since: number | null }
  /** A person keeps its project off that computer until then. */
  | KeptOff
  | { readonly why: 'lacks'; readonly program: Name; readonly least: Name | null; readonly has: Name | null }
  /** `tuned`: only the tuning takes its cores away, until then or until somebody changes it. */
  | { readonly why: 'no-jobs'; readonly tuned?: NoCores }
  | { readonly why: Bar }
);
/** `never` cannot change for this job, `away` changes when somebody or something else does, `busy` by itself. */
export const BARS = {
  never: ['system', 'lacks', 'chip', 'memory', 'gpu', 'may-not-go', 'no-jobs', 'lost-twice', 'not-prepared', 'takes-no-others', 'rented-in-vain', 'over-the-limit'],
  away: ['out', 'silent', 'just-back', 'no-tools', 'docker', 'old-version', 'on-battery', 'hot', 'short-disk', 'only-own-jobs', 'group-waits', 'kept-off'],
  busy: ['cores', 'one-at-a-time', 'gpu-busy', 'short-memory', 'enough-of-others', 'enough-copies', 'copy-in-use', 'only-landings', 'others-can', 'went-silent', 'needs-quiet', 'kept-for-another', 'busy-beside', 'looks-for-program', 'looks-for-card', 'code-on-its-way', 'queue-full', 'with-its-pair', 'not-heard-yet'],
} as const;
export type Bar = Exclude<(typeof BARS)[keyof typeof BARS][number], 'system' | 'lacks' | 'kept-off' | 'out' | 'silent' | 'cores' | 'busy-beside' | 'gpu-busy' | 'short-memory' | 'only-own-jobs' | 'group-waits' | 'with-its-pair' | 'needs-quiet' | 'kept-for-another' | 'no-jobs'>;
export type KeptOff = { readonly why: 'kept-off'; readonly project: Name; readonly until: number; readonly because: Name };
/** `on`: where it runs, or what is kept for it: this computer, or another one with the same processor. What the reader may not see is `null`. `since`: when it began there, on the clock on the wall. `null`: it waits. */
export type Alone = { readonly on: Name | null; readonly number: Name | null; readonly project: Name | null; readonly since: number | null };
/** A job that holds cores there. What the reader may not see is `null`. */
export type Holds = { readonly number: Name | null; readonly project: Name | null; readonly cores: number; readonly runs_seconds: number; readonly usual_seconds: number | null };
