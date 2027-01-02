// The state of a line, what can happen to it, and what it tells. The same three hold for the queue of many computers, for a
// laptop alone, and for a computer whose queue is silent.
import type { CommandWord, Fresh, Mark, Name } from '../../shared/domain/texts.ts';
import type { Kind } from '../../shared/domain/ways.ts';
import type { Brake, Braking } from './brake.ts';
import type { Resorted } from './last-resort.ts';
import type { Lacking, Shortage } from './shortage.ts';
import type { Avoid, First, Mode, ModeOf, Pause, Said, Span } from './by-hand.ts';
import type { Computer, Facts, Out, There } from './computer.ts';
import type { NeverRented, Renting } from './rents.ts';
import type { ComesFirst, Fewer, Handed, Job, LastResort, NoResult, Note, OtherSystem, Reason, Refused, Result, Run, Smaller, Starts, System, Used } from './job.ts';

export type Moment = {
  /** The wall clock, which can jump. For people, for a day of memory, and for what a person says ends at a time. */
  readonly now: number;
  /** The time of the line. It never goes back, and stands still while its holder sleeps or is not there. */
  readonly awake: number;
  /** The names of new runs are made from it. Empty for whoever only looks, because then none begins. */
  readonly key: Fresh | '';
};

/** What the last runs of a command used, three of each. The same of an entry with a star in the settings, under its text: there ten of each count. */
export type Known = {
  readonly project: Name; readonly command: CommandWord;
  /** Whether it needs a processor of that kind. The same words then are another command. */
  readonly arm: boolean;
  /** Only of a job that has a way for each system: the one on which these runs were. An older version passes over it. */
  readonly system?: Kind;
  readonly at: number;
  readonly seconds: readonly number[]; readonly red_seconds: readonly number[];
  readonly cores: readonly number[];
  /** How many cores its last ten runs were given. A computer may hold a run to them, so one that uses them up may need more. */
  readonly given: readonly number[]; readonly memory_mb: readonly number[];
  /** How long its last five green runs took. An older version does not keep them. */
  readonly lasted?: readonly number[];
  /** Cores that its last ten runs used, those with fewer cores than they take left out. An older version does not keep them. */
  readonly uses?: readonly number[];
  /** What its last ten runs held on how many cores, those with fewer cores than they take too. One that was cut off is among them only when it held more than all others. An older version does not keep them. */
  readonly by_cores?: readonly { readonly cores: number; readonly memory_mb: number; readonly on: Name }[];
};

export type AtQueue = {
  readonly mark: Mark;
  /** Whether it has the job, or may have it since it fell silent. Else it has to be handed in there once more. */
  readonly kept: boolean;
  /** Where it has given the job a place. */
  readonly on: Name | null;
  /** Whether it knows of the run that this computer has begun by itself. Until then it is told of it again. */
  readonly agreed: boolean;
  /** All that it last said of the job. Nothing after a restart, until it answers. */
  readonly said: readonly Tell[];
};
/** What a run of another computer with the same processor holds of what they share. An earlier version says nothing of the card and of quiet. */
export type HeldBeside = { readonly run: Mark; readonly cores: number; readonly gpu: boolean | null; readonly alone: boolean | null };
export type RunBeside = HeldBeside & { readonly until: number };
/** What a computer of a queue knows of that queue. */
export type Queue = {
  /** It has not answered for half a minute, so this line decides for what was typed here. */
  readonly silent: boolean;
  /** What others of the group ran when it was last heard, until what moment of this line at the most. */
  readonly beside: readonly RunBeside[];
  /** What it wants from this computer: to start and to end runs, and to look for programs. */
  readonly orders: readonly Tell[];
  /** The jobs of this line for which it decides. */
  readonly jobs: readonly AtQueue[];
  /** Its `changes` and its `count`, as it last said them. It hears them again, because it can have lost them. */
  readonly changes: number | null; readonly highest: number;
};

/** A run that came to a result on this computer, for whoever has forgotten it. */
export type Had = { readonly mark: Mark; readonly run: Mark };

export type Line = {
  /** Goes up with each program that holds this line. */
  readonly holder: number;
  /** Whose line it is. `null` for the queue of several computers. */
  readonly of: Name | null;
  /** The highest number that it has given or heard of. */
  readonly count: number;
  /** What it was when this holder began. */
  readonly counted: number;
  /** Goes up with each move that changes a job, and is kept with it. Whoever has heard a higher one knows a state that is lost. */
  readonly changes: number;
  /** What `changes` was when this holder began. */
  readonly knew: number;
  /** Runs that ended before this holder began and that it does not know, for jobs that wait or are handed in again. */
  readonly had: readonly (Had & { readonly on: Name; readonly at: number })[];
  readonly awake: number;
  /** Since when it listens to what ran without it, and gives out nothing. `null` once it has heard enough. */
  readonly listens: number | null;
  readonly computers: readonly Computer[];
  /** Computers that may ask here and have not said a word yet. */
  readonly expects: readonly Name[];
  /** All that are not over, and those that ended within a day. */
  readonly jobs: readonly Job[];
  readonly known: readonly Known[];
  /** Groups that the brake would hold, or may soon. Nothing after a restart: their computers say their load again. */
  readonly brakes: readonly Brake[];
  /** Groups whose free memory is known, for the brake for memory. Nothing after a restart either. */
  readonly shortages: readonly Shortage[];
  /** The last minute of the wall clock of which it was noted what is free. */
  readonly noted_minute?: number;
  /** When the waiting jobs were last looked at by the rule that does not decide yet, in the time of the line. */
  readonly shadow_looked?: number;
  readonly queue: Queue | null;
  /** What a person says by hand for a while. A computer in a queue knows of none, because the queue decides. */
  readonly pause: Pause | null; readonly modes: readonly ModeOf[]; readonly pauses: readonly Span[]; readonly first: First | null; readonly avoids: readonly Avoid[];
  /** What this line has of jobs that were left out of it (`without`). It is never kept. */
  readonly left_out?: LeftOut;
};
/** `marks`: those jobs, with their shares. */
export type LeftOut = { readonly marks: ReadonlySet<Mark>; readonly runs: readonly Run[] };

/** A run that the line of a computer began while its queue was silent. */
export type Meanwhile = { readonly number: Name; readonly asks: Handed; readonly run: Run };

/** The name of a computer, or that of a group for all of it, also when a computer in it has the same. `itself`: where nobody was named. */
export type Whom = Name | { readonly itself: Name };

/**
 * What can happen. Each may come twice, and the second time changes nothing. Whatever is told of a run is told by the computer on
 * which it is, and of a run that does not count any more it changes nothing either.
 */
export type Happened =
  /** A holder begins. It comes once, before all others. `expects`: the computers that may ask here. */
  | { readonly what: 'begins'; readonly expects: readonly Name[] }
  /** Only time has passed. Whoever holds a line says so every five seconds. */
  | { readonly what: 'time' }
  /** `code_here`: its code lies where this line is kept. Otherwise `code-here` comes when it does, and until then only `typed_on` can run it. */
  | { readonly what: 'handed-in'; readonly asks: Handed; readonly code_here: boolean }
  | { readonly what: 'code-here'; readonly mark: Mark }
  /** From now on only the computer where it was typed can run it. A job that has a run, or shares one, goes on. */
  | { readonly what: 'code-refused'; readonly mark: Mark; readonly because: Refused }
  /** The output of this run is not kept any more. */
  | { readonly what: 'let-go'; readonly run: Mark }
  | {
      /** A computer says how it is and which runs are there, all of them. A run that it had kept and that is not there any more is gone. */
      readonly what: 'said'; readonly computer: Name; readonly facts: Facts; readonly there: readonly There[];
      /** The jobs typed there that have no result yet. One that is missing has its end, and nobody waits for it. `null`: it does not say. */
      readonly open: readonly Mark[] | null;
      /** The highest number of a job that it has seen, and the runs of others of its group that it knows of. */
      readonly highest: number; readonly knows: readonly Mark[];
      /** The highest `changes` that it has heard of this line. `null`: none, or it does not say. */
      readonly changes: number | null;
      /** The runs that had a result there within a day, all of them. `null`: nobody has asked for them. */
      readonly had: readonly Had[] | null;
    }
  /** The computer has kept the run, so it will be there until it says that it is not. */
  | { readonly what: 'heard'; readonly computer: Name; readonly run: Mark }
  | { readonly what: 'begun'; readonly computer: Name; readonly run: Mark }
  /** It has a result, or will never have one. Its programs can still be there. */
  | { readonly what: 'over'; readonly computer: Name; readonly run: Mark; readonly end: Result | NoResult; readonly used: Used | null }
  /** The system shows nothing of it, so its place is free. Without `over` before it the run is lost. */
  | { readonly what: 'gone'; readonly computer: Name; readonly run: Mark }
  /** The output of the share `k` stands with that of the others, so whoever follows the whole has it. */
  | { readonly what: 'gathered'; readonly mark: Mark; readonly k: number }
  /** `by`: the computer that asks, when it may decide only about itself. */
  | { readonly what: 'cancel'; readonly mark: Mark; readonly by: Name | null }
  | { readonly what: 'first'; readonly mark: Mark; readonly by: Name | null }
  | { readonly what: 'out'; readonly of: Whom; readonly out: Omit<Out, 'since' | 'of_group' | 'by'>; readonly by: Name | null }
  /** `as`: the program that ends what it has begun. A person ends all. */
  | { readonly what: 'in'; readonly of: Whom; readonly as: Name | null; readonly by: Name | null }
  /** No new job begins anywhere until `until`, or until a person says that work goes on. */
  | { readonly what: 'pause'; readonly until: number | null; readonly because: Name | null; readonly by: Name | null }
  | { readonly what: 'go-on'; readonly by: Name | null }
  /** For all that share the processor of the one that is named. `is`: `null` ends what was said. */
  | { readonly what: 'mode'; readonly of: Name; readonly is: Mode | null; readonly until: number | null; readonly by: Name | null }
  /**
   * The jobs of this project go before those of all others, or do so no more when it `ends`. `by`: as above. `typed_on`: where it was typed.
   * `lies_here`: that computer has the code of the project.
   */
  | { readonly what: 'project-first'; readonly project: Name; readonly until: number | null; readonly ends: boolean; readonly by: Name | null; readonly typed_on: Name; readonly lies_here: boolean }
  /** No job of the project begins on the computer `of`, or on any of the group of that name, until then. `anyway`: also when no other computer could run its jobs. The rest: as above. */
  | { readonly what: 'avoid'; readonly of: Name; readonly project: Name; readonly until: number; readonly because: Name; readonly anyway: boolean; readonly by: Name | null; readonly typed_on: Name; readonly lies_here: boolean }
  | { readonly what: 'avoid-ends'; readonly of: Name; readonly project: Name; readonly by: Name | null; readonly lies_here: boolean }
  /**
   * A computer has left the queue for good. `asked`: by a person there, and only with no job left; or by one at the queue, and only when it
   * is silent too. `null`: it is gone already.
   */
  | { readonly what: 'leaves'; readonly computer: Name; readonly asked: 'there' | 'at-queue' | null }
  /** What the line of a computer has begun while this one was silent. It counts. */
  | { readonly what: 'meanwhile'; readonly computer: Name; readonly jobs: readonly Meanwhile[] }
  /** Only in the line of a computer that is in a queue. */
  /** A run of a job that stays at home had its result. The queue knows no name of it, so only this line can learn from it. `held_mb`: what was seen of it when nobody knows what it `used`. */
  | { readonly what: 'measured'; readonly mark: Mark; readonly run: Mark; readonly exit: number; readonly held_mb?: number | null; readonly cores: number; readonly told: number; readonly seconds: number; readonly used: Used | null; /** It was ended as a last resort. */ readonly last_resort?: LastResort }
  /** The queue has not answered for half a minute awake. Until the next `told` this line decides for what was typed here. */
  | { readonly what: 'silent' }
  /** The whole answer of the queue: `standing`, `besideOf`, `changes` and `count` as they were there. An earlier version does not say the last two. */
  | { readonly what: 'told'; readonly changes: number | null; readonly highest: number | null; readonly tells: readonly Tell[]; readonly beside: readonly (HeldBeside & { readonly seconds: number })[] };

/** Why nothing changed. */
export type Refusal = 'unknown-job' | 'has-ended' | 'does-not-wait' | 'may-not-steer' | 'unknown-computer' | NoLeave | 'of-group' | 'gives-no-cores' | 'no-other-computer';
/** Why a computer stays in the queue. `not-heard-yet`: the queue listens still, and nobody knows whether that one is silent. */
export type NoLeave = 'has-jobs' | 'still-there' | 'not-heard-yet';

/** `to` is the computer that should hear it. */
export type Tell =
  /** Whether it has these programs, and in which version, belongs into its facts. */
  | { readonly tell: 'look-for'; readonly to: Name; readonly programs: readonly Name[] }
  /** The state of the queue is older than what this computer has heard. It should say which runs had a result there. */
  | { readonly tell: 'what-ended'; readonly to: Name }
  /** The queue does not have this job. Only in the line of a computer that is in a queue. */
  | { readonly tell: 'hand-in'; readonly to: Name; readonly mark: Mark }
  /** The code of a job is still missing where the line is kept. */
  | { readonly tell: 'code'; readonly to: Name; readonly mark: Mark }
  /** `cores` are set aside for it, `told` is how many processes it is told to start. */
  | { readonly tell: 'start'; readonly to: Name; readonly mark: Mark; readonly run: Mark; readonly number: Name; readonly cores: number; readonly told: number; readonly alone: boolean; readonly gpu: boolean; readonly minutes: number; readonly quiet_minutes: number; readonly given_at: number; /** `lastMemoryGb` and `lastDiskGb` of the tuning. An older version does not say them. */ readonly last_memory_gb?: number; readonly last_disk_gb?: number }
  /** `not-counting`: another run of the job counts, or nobody knows this one. */
  | { readonly tell: 'end'; readonly to: Name; readonly run: Mark; readonly why: 'withdrawn' | 'not-counting' }
  | {
      readonly tell: 'waits'; readonly to: Name; readonly mark: Mark; readonly number: Name;
      /** 1 is next. `after` is the job before it, and `lone` says that this computer has a line of its own. */
      readonly place: number; readonly after: Name | null; readonly lone: boolean;
      readonly system: System; readonly usual_seconds: number | null; readonly minutes: number;
      readonly why: Job['waited'][number]['why']; readonly reasons: readonly Reason[];
      /** It waits for the run of this job, and gets its result. */
      readonly with: Name | null;
      /** Of a job that can go to a rented computer: what it waits for there. */
      readonly renting: Renting | null;
      /** Why it goes to none, while computers are rented. */
      readonly never_rented: NeverRented | null;
      /** Why the queue gives its code to no other computer, when it does not. */
      readonly stays: Refused | null;
      /** Only when that can be foreseen. */
      readonly starts?: Starts;
      /** What has to be over first, whatever the computers say. */
      readonly comes_first?: ComesFirst;
      /** Only the queue says it, and decides nothing by it. */
      readonly other_system?: OtherSystem;
      /** There are more computers than `reasons` speaks of: the reader may not see them, or the queue is silent. */
      readonly left_out?: true;
      /** It was typed to run with nothing beside it. */
      readonly alone?: true;
      /** A person has paused all work. */
      readonly paused?: Omit<Pause, 'because'>;
      /** The line cannot reckon with it, or with the job whose run it waits for. Then all else of it says nothing. */
      readonly aside?: true;
    }
  | { readonly tell: 'given'; readonly to: Name; readonly mark: Mark; readonly number: Name; readonly on: Name; readonly run: Mark; readonly shares?: number }
  /** `again`: a run of it had begun before. */
  | { readonly tell: 'begun'; readonly to: Name; readonly mark: Mark; readonly number: Name; readonly on: Name; /** Of a job that has a way for each system: the one of `on`. */ readonly system?: Kind; readonly run: Mark; readonly again: boolean; readonly own_folder: boolean; /** `null`: it has its usual cores. */ readonly fewer: Fewer | null; readonly smaller: Smaller | null; /** It runs in so many shares, and `on` is where the first one began. */ readonly shares?: number }
  | { readonly tell: 'note'; readonly to: Name; readonly mark: Mark; readonly number: Name; readonly nth: number; readonly note: Note }
  | { readonly tell: 'over'; readonly to: Name; readonly mark: Mark; readonly number: Name; readonly over: NonNullable<Job['over']>; readonly minutes: number; readonly quiet_minutes: number }
  /** For the keeper of the record, once for each job, with all of it: when it was typed, got its places, began and ended, what it waited for, and what it used. */
  | { readonly tell: 'ended'; readonly to: null; readonly job: Job; /** Those into which it was cut. */ readonly shares?: readonly Job[] }
  /** For the keeper of the record too, once for each time that the brake would hold or let go. */
  | { readonly tell: 'brake'; readonly to: null; readonly change: Braking }
  /** The same of the brake for memory, and once for each hour the least that was free. */
  | { readonly tell: 'memory'; readonly to: null; readonly change: Lacking }
  /** A job was ended as a last resort. For the keeper of the record too, once for each. */
  | { readonly tell: 'last-resort'; readonly to: null; readonly change: Resorted }
  /** What a person has said by hand, or what has ended of it. For the keeper of the record too, once for each. */
  | { readonly tell: 'said'; readonly to: null; readonly change: Said };

/** Where the line met a fault of this program, and what it did then. `number`: the job that was the cause. */
export type Fault = { readonly at: Name | null; readonly number: Name | null; readonly does: 'set-aside' | 'nothing-begins' | 'not-shown' | 'passed-over' };

export type Step = { readonly state: Line; readonly tells: readonly Tell[]; readonly refused: Refusal | null };
