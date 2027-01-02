// What has to be known of a line before anybody can be told of it. Whoever may not see something is only taken care of in sees.ts.
import type { Kind } from '../../shared/domain/ways.ts';
import { isName, type CommitNumber, type Mark, type Name, type Sum } from '../../shared/domain/texts.ts';
import type { Ceiling, HeldTo, LastResort, Late, Mode, Met, NeverRented, NoCores, OtherSystem, Pause, Span, Whole, Wrong } from '../../line/offers.ts';
import type { Lately, Typed } from './today.ts';
import type { CardState, ComputerState, CouldNot, HeldBy, JobState, Limit, MoneyOf, NotRented, What, WhyNothingRented, WhyNotMore, WhyStopped, WhyWaiting, MendedWhy } from './codes.ts';
import type { SettingId } from './settings.ts';

export const SYSTEMS = ['any', 'linux', 'macos'] as const;
export type System = typeof SYSTEMS[number];
export type Currency = 'USD';
/** What the card of an area lets others see of its jobs. */
export const OUTSIDE = ['nothing', 'counts', 'all'] as const;
export type SeenOutside = typeof OUTSIDE[number];
/** Whose something is. Nothing for work that never leaves its computer: the queue does not know its name. */
export type Whose = { readonly area: Name | null; readonly outside: SeenOutside };

/** A project that keeps off a computer. */
export type Avoids = OfProject & { readonly on: Name; readonly because: Name };
/** A word that somebody has said about a project, for as long as it holds. `typedOn`: the computer where it was typed. */
export type OfProject = Whose & { readonly project: Name; readonly since: number; readonly until: number; readonly typedOn: Name };
/** `on`: these of the group are out, each by a pause of its own or by what is left of one. `null`: one and the same pause holds all of it. */
export type Held = { readonly by: HeldBy; readonly why: Name | null; readonly until: number | null; readonly on: readonly Name[] | null };
export type Computer = {
  readonly name: Name; /** Those whose cards name it. */ readonly areas: readonly Name[]; readonly state: ComputerState; readonly since: number | null;
  readonly loadPercent: number | null; readonly diskFreeMb: number | null; readonly memoryFreeMb: number | null;
  /** Its graphics card, on which jobs run beside those on its cores. `null`: it has none for them. */
  readonly gpu: CardState | null;
  /** Only the tuning keeps its cores from jobs. */
  readonly noCores: NoCores | null;
};
/** What the brake would do there now. `of`: the computer whose numbers these are, for whoever may see it. `cores`: so many for all jobs, and `null` while no new one would start. */
export type Braked = { readonly of: Name; readonly since: number; readonly load: number; readonly processors: number; readonly cores: number | null };
/** The brake for memory holds there: no new job starts. */
export type MemoryBraked = { readonly of: Name; readonly since: number; readonly freeMb: number; /** `false` only from a queue before 0.12.0, where it could be on trial. */ readonly acts: boolean };
/** A job was ended there as a last resort within a day. The last one. `of`: the computer whose numbers these are. */
export type ResortedTo = { readonly of: Name; readonly at: number } & LastResort;
/** One computer, or several that share a processor. `whole`: all of that processor, and `used` of it is for whoever may see the computer that measured it. */
export type Group = { readonly name: Name; readonly cores: number; readonly held: readonly Held[]; readonly limits: readonly Limit[]; readonly onlyOwnJobs: boolean; readonly brake: Braked | null; readonly memoryBrake: MemoryBraked | null; readonly lastResort: ResortedTo | null; readonly whole: Whole; /** `said`: a word of a person, which has an end. `cores`: how many jobs may have there in each mode. Nothing when no computer there is known. */ readonly mode: { readonly is: Mode; readonly said: { readonly since: number; readonly until: number } | null; readonly cores: Readonly<Record<Mode, number>> } | null; readonly computers: readonly Computer[] };

/** What a job is called. A number in the queue, and `Heron-1` when the line of a computer has begun it while the queue was silent. */
export type JobNumber = number | Name;
export const numberOf = (called: Name): JobNumber => /^[1-9]\d{0,14}$/.test(called) ? +called : called;
export const isNumber = (some: unknown): some is JobNumber => typeof some === 'number' ? Number.isSafeInteger(some) && some > 0 : typeof some === 'string' && isName(some);
export const inOrder = (a: JobNumber, b: JobNumber): number => typeof a === 'number' && typeof b === 'number' ? a - b : String(a) < String(b) ? -1 : 1;

/** What a job is, as far as a program that shows or measures the queue may know it. Never a command, a folder or an output. */
export type Job = Whose & {
  readonly number: JobNumber; readonly typedOn: Name; readonly project: Name | null; readonly title: Name | null;
  readonly system: System; /** It needs the graphics card. */ readonly gpu: boolean; readonly landing: boolean; readonly stays: boolean;
  /** Git's number for the code, and a sum of the command: two jobs that ran the same thing can be found. */
  readonly tree: CommitNumber | null; readonly commandSum: Sum | null;
  readonly typedAt: number;
};
/** A job in shares is one job. Where each share is that runs now, and how many of them are over, were red, did not run, or still wait. */
export type InShares = { readonly of: number; readonly done: number; readonly red: number; readonly notRun: number; readonly waits: number; readonly running: readonly OneShare[] };
export type OneShare = { readonly share: number; readonly run: Mark; readonly on: Name; /** That of `on`. Only for a job with a way for each system. */ readonly onSystem?: Kind; readonly cores: number; readonly givenAt: number; readonly beganAt: number | null };
/** With `shares`: `on`, `run` and `givenAt` are those of the first that runs, `beganAt` is when the first of all began, and `cores` are those of all. */
export type Runs = Job & { readonly shares?: InShares; /** What the programs of the job have in `LEASE_RUN`. */ readonly run: Mark; readonly on: Name; /** That of `on`. Only for a job with a way for each system. */ readonly onSystem?: Kind; readonly cores: number; readonly givenAt: number; readonly beganAt: number | null; readonly usualSeconds: number | null; /** It has fewer cores than it usually takes, and `expectedSeconds` reckons with that. */ readonly fewerCores: boolean; readonly expectedSeconds: number | null; readonly state: JobState };
/** Why one computer does not take a job now. `program` is the one that it lacks, `cores` how many it needs and how many are free, and `tuned` what the tuning holds that computer to, when only that is in the way. `keptMb`: so much memory is kept for the person's own work there, when only that is. `memory`: what a job for the graphics card has to find, in place of a bare lack. */
export type NotThere = { readonly on: Name; readonly why: CouldNot; readonly program: Name | null; readonly cores: { readonly needs: number; readonly free: number } | null; readonly tuned: HeldTo | null; /** When the tuning itself ends that, or the word of a person. */ readonly until?: number | null; /** Why that person has said it. */ readonly because?: Name; /** T3 answers late there, so nothing new begins until then at the latest. */ readonly t3Late?: Late; /** Cores are free there that jobs may not have. */ readonly ceiling?: Pick<Ceiling, 'idle' | 'most'>; readonly keptMb: number | null; readonly alone: Alone | null; readonly memory?: CardMemory; /** What is free there and since when the brake for memory holds all new jobs back. */ readonly brake?: { readonly since: number; readonly freeMb: number } };
export type CardMemory = { readonly needsMb: number; readonly freeMb: number; /** So much stays free beside it. */ readonly spareMb: number; /** Nobody has measured what it needs. */ readonly guess: boolean };
/** The job that wants nothing beside it. Whoever may not see it reads neither number nor project. `since`: when it began. `null`: the computer is only kept for it. */
export type Alone = Whose & { /** Where it runs, or what is kept for it. `null`: the reader may not see that computer. */ readonly on: Name | null; readonly typedOn: Name | null; readonly number: JobNumber | null; readonly project: Name | null; readonly since: number | null };
export type Waits = Job & { /** None of them runs now, and some wait. */ readonly shares?: InShares; /** The line cannot reckon with it, so it gets no place. */ readonly aside?: true; readonly reasons: readonly NotThere[];  readonly why: WhyWaiting | null; readonly on: Name | null; readonly ahead: number; readonly notRented: NotRented | null; /** What has no code in `notRented`. */ readonly neverRented: NeverRented | null; readonly startsAbout: number | null; /** None with its system is on, and these of the other one would take it now. */ readonly otherSystem?: OtherSystem; /** Since when it waits, on the clock on the wall: when it was typed, or when its last run ended. */ readonly sinceAt: number; readonly usualSeconds: number | null; /** A computer could be rented for it. */ readonly mayBeRented: boolean; /** None of the own computers that are on could ever take it, those included that a reader may not see. */ readonly onlyRented: boolean };

export type Money = {
  /** The areas whose card lets work go to a rented computer. Nobody else hears of the money. */
  readonly areas: readonly Name[];
  readonly on: boolean; readonly works: number; readonly spentToday: number; readonly limitDay: number | null; readonly spentMonth: number; readonly limitMonth: number | null;
  readonly currency: Currency; readonly endsAt: number | null; readonly whyNotMore: WhyNotMore | null;
  /** What all that are there cost in an hour, and who switched renting on or off last. */
  readonly priceHour: number; readonly switched: { readonly on: boolean; readonly by: HeldBy; readonly since: number } | null;
  /** For whoever asks for renting alone. */
  readonly more: MoreMoney;
};
export type MoreMoney = {
  /** The hour that a person has named, and what is set aside for what is there. */
  readonly until: number | null; readonly aside: number;
  /** When the month ends, and whether the service has said so. */
  readonly monthEnds: number; readonly isBilled: boolean;
  /** When the money of the day or of the month is spent, if the last hour goes on like that. */
  readonly moneyEnds: number | null; readonly moneyOf: MoneyOf | null;
  /** What keeps the next computer away, what it may cost, and how many have to go before it comes. */
  readonly whyNot: WhyNothingRented | null; readonly nextCost: number; readonly mustGo: number | null; readonly goesOnAt: number | null;
  readonly stopped: WhyStopped | null; readonly stoppedAt: number | null;
  /** A job waits for which one could be rented. */
  readonly isAwaited: boolean;
  readonly there: readonly Name[];
  /** What a person could set otherwise so that another one comes, the nearest first. */
  readonly mends?: readonly Mended[];
  readonly wanted: number; readonly hoursMonth: number; readonly each: readonly RentedComputer[];
};
/** `atLeast`: the lowest value that does, and `null` for a switch. */
export type Mended = { readonly id: SettingId; readonly why: MendedWhy; readonly atLeast: number | null };
/** `leaves`: it takes nothing new. */
export type Standing = { readonly name: Name; readonly state: 'comes' | 'runs' | 'free'; readonly leaves: boolean };
export type RentedComputer = Standing & { readonly empty?: Empty };
/** It stays empty because `empty_minutes` in `computers.json` says `minutes`. 0: it never goes for that. `money_ends`: the money is used up then. */
export type Empty = { readonly project: Name; readonly since: number; readonly until: number | null; readonly minutes: number; readonly money_ends: boolean };
export type WrongValue = Wrong;
export type Unusual = { readonly what: What; readonly computer: Name | null; readonly since: number };
export type Stands = {
  readonly at: number; readonly groups: readonly Group[]; readonly runs: readonly Runs[]; readonly waits: readonly Waits[];
  /** Nothing when there is no renting. Its runs stand among the others, on computers of no group. */
  readonly rented: Money | null;
  readonly unusual: readonly Unusual[];
  /** A person has paused all work. */
  readonly pause: Pause | null;
  /** Those that are over. */
  readonly pauses: readonly Span[];
  /** Its jobs go before those of all other projects. */
  readonly first: OfProject | null;
  /** No job of these begins on the computer `on`. */
  readonly avoids: readonly Avoids[];
  /** All that were typed within a day and more, and what the record says of the days before. Nothing when nobody has asked it. */
  readonly typed: readonly Typed[]; readonly lately: Lately | null;
  /** Values of the tuning that are none, with what holds in their place. */
  readonly wrongTuning: readonly WrongValue[];
  /** Faults of this program itself that the line has met. */
  readonly faults: readonly Met[];
};
