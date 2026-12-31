// What `lease status --json` prints. Another program reads it, so a field keeps its name and its meaning, and new ones only come.
import type { HeldTo, LastResort, NeverRented } from '../../line/offers.ts';
import { isInstant, type CommitNumber, type Instant, type Mark, type Name, type Sum } from '../../shared/domain/texts.ts';
import { fault } from '../../shared/domain/fault.ts';
import { ENDS_OF, type CardState, type ComputerState, type CouldNot, type Ends, type HeldBy, type JobState, type Limit, type NotRented, type Refusal, type What, type WhyNothingRented, type WhyNotMore, type WhyStopped, type WhyWaiting } from '../domain/codes.ts';
import type { Currency, Job, JobNumber, MoreMoney, System, WrongValue } from '../domain/stands.ts';
import type { SeenRuns, SeenStands } from '../domain/status.ts';

export const FORM = 1;

/** What a job that waits and one that runs have in common. `since` stands before them, and means another moment in each. */
type Common = {
  readonly typed_on: Name; readonly typed_at: Instant; readonly system: System; readonly landing: boolean; readonly stays: boolean;
  /** It needs the graphics card. Older queues do not say it. */
  readonly gpu?: boolean;
  readonly tree: CommitNumber | null; readonly command_sum: Sum | null;
};
export type RunForm = Common & {
  /** `null` when the reader may not see that computer. */
  readonly number: JobNumber; readonly on: Name | null; readonly project: Name | null; readonly title: Name | null; readonly since: Instant; readonly usual_seconds: number | null; readonly state: JobState;
  readonly cores: number; readonly given_at: Instant; readonly began_at: Instant | null;
  /** What its programs have in `LEASE_RUN`. Older queues do not say it. */
  readonly run?: Mark;
};
type WaitForm = Common & {
  readonly number: JobNumber; readonly project: Name | null; readonly title: Name | null; readonly since: Instant; readonly why: WhyWaiting | null; readonly on: Name | null;
  readonly ahead: number; readonly not_rented: NotRented | null; /** Why it goes to no rented computer when `not_rented` has no code for it. Older queues do not say it. */ readonly never_rented?: NeverRented; readonly starts_about: Instant | null;
  /** How many cores it needs and how many are free, where only they are missing, and what the tuning holds that computer to, only when it is that alone. `kept_mb`: so much memory is kept for the person's own work there, only when the job would have room without that. `alone`: the job that wants nothing beside it, where one runs or the computer is kept for it. `memory`: what a job for the graphics card needs, what is free, and what stays free beside it; `guess` when nobody has measured it. Older queues do not say it. */
  readonly reasons: readonly { readonly on: Name; readonly why: CouldNot; readonly program: Name | null; readonly needs_cores?: number | null; readonly free_cores?: number | null; readonly tuned?: HeldTo; readonly kept_mb?: number; readonly alone?: { readonly on: Name | null; readonly number: JobNumber | null; readonly project: Name | null; readonly since: Instant | null }; /** Since when the brake for memory holds all new jobs back there, and what is free. */ readonly brake?: { readonly since: Instant; readonly free_mb: number }; readonly memory?: { readonly needs_mb: number; readonly free_mb: number; readonly spare_mb: number; readonly guess: boolean } }[];
};
type GroupForm = {
  readonly name: Name | null; readonly cores: number; readonly given: number;
  readonly held: readonly {
    readonly by: HeldBy; readonly why: Name | null; readonly until: Instant | null;
    /** These of the group are out, without those that the reader may not see. `null` when one and the same pause holds all of it. Older queues do not say it. */
    readonly on?: readonly Name[] | null;
  }[] | null;
  readonly limits: readonly Limit[] | null;
  /** Cores of the whole processor, and those that jobs may have there when nothing else is in the way. Older queues do not say it. */
  readonly processors?: number; readonly ceiling?: number;
  /** Cores that everything on that processor uses, how many of them jobs use, and when that was measured. All three `null` when nobody can say it for the whole, or the reader may not see the computer that did. Older queues do not say it. */
  readonly used_cores?: number | null; readonly used_by_jobs?: number | null; readonly used_at?: Instant | null;
  /** Its disk is getting full, and until there is room it takes no job from others. Older queues do not say it. */
  readonly only_own_jobs?: boolean | null;
  /** Only while the brake would hold jobs back. `trial`: it holds none. `cores`: so many for all jobs, and `null` while no new one would start. Older queues do not say it. */
  readonly brake?: { readonly trial: boolean; readonly since: Instant; readonly load: number; readonly processors: number; readonly cores: number | null };
  /** The same of the brake for memory: only while it holds. `trial`: it only says so, and jobs still start. Older queues do not say it. */
  readonly memory_brake?: { readonly trial: boolean; readonly since: Instant; readonly free_mb: number };
  /** The last job that was ended there as a last resort, for a day. Older queues do not say it. */
  readonly last_resort?: { readonly at: Instant } & LastResort;
  readonly computers: readonly {
    readonly name: Name; readonly state: ComputerState; readonly since: Instant | null; readonly load_percent: number | null;
    readonly disk_free_mb: number | null; readonly memory_free_mb: number | null;
    /** Its graphics card, and `null` when it has none for jobs. Older queues do not say it. */
    readonly gpu?: CardState | null;
  }[];
  readonly runs: readonly RunForm[]; readonly hidden: { readonly jobs: number; readonly cores: number; readonly computers: number; /** So many of `jobs` are on a graphics card. Older queues do not say it. */ readonly gpu_jobs?: number };
};
type RentedForm = {
  readonly on: boolean; readonly works: number; readonly spent_today: number; readonly limit_day: number | null; readonly spent_month: number; readonly limit_month: number | null;
  readonly currency: Currency; readonly ends_at: Instant | null; readonly why_not_more: WhyNotMore | null; readonly runs: readonly RunForm[]; readonly hidden: { readonly jobs: number };
  /** How many at once are wanted, how many are there, and their hours in the month of the bill. Older queues do not say it. */
  readonly wanted?: number; readonly computers?: number; readonly hours_month?: number;
  /** Why no other one comes for a job that waits, for the sentence of `lease status` alone: `--json` leaves it out. Older queues do not say it. */
  readonly no_more?: NoMore;
};
/** The same fields as those of `lease rent`. */
export type NoMore = {
  readonly why_not: WhyNothingRented | null; readonly aside: number; readonly next_cost: number; readonly must_go: number | null; readonly goes_on_at: Instant | null;
  readonly stopped: WhyStopped | null; readonly stopped_at: Instant | null;
};
type UnusualForm = {
  readonly what: What; readonly computer: Name | null; readonly since: Instant; readonly ends: Ends; readonly who: null; readonly why: null;
};
export type Status = {
  readonly form: number; readonly at: Instant; readonly may_steer: boolean; readonly groups: readonly GroupForm[];
  readonly waiting: readonly WaitForm[]; readonly waiting_hidden: number; readonly rented: RentedForm | null; readonly unusual: readonly UnusualForm[];
  readonly wrong_tuning: readonly WrongValue[];
};

/** A moment that lies on the clock of no computer can only come from a defect. */
export function instant(at: number): Instant {
  const text = `${new Date(at).toISOString().slice(0, 19)}Z`;
  if (!isInstant(text)) throw fault('a moment outside of every year');
  return text;
}
export const orNull = (at: number | null): Instant | null => at === null ? null : instant(at);

const common = ({ typedOn, typedAt, system, gpu, landing, stays, tree, commandSum }: Job): Common => ({ typed_on: typedOn, typed_at: instant(typedAt), system, gpu, landing, stays, tree, command_sum: commandSum });
export const runs = (all: readonly SeenRuns[]): readonly RunForm[] => all.map((one) => ({
  number: one.number, on: one.on, project: one.project, title: one.title, since: instant(one.beganAt ?? one.givenAt), usual_seconds: one.usualSeconds, state: one.state,
  cores: one.cores, given_at: instant(one.givenAt), began_at: orNull(one.beganAt), run: one.run, ...common(one),
}));

export const noMore = ({ whyNot, aside, nextCost, mustGo, goesOnAt, stopped, stoppedAt }: MoreMoney): NoMore =>
  ({ why_not: whyNot, aside, next_cost: nextCost, must_go: mustGo, goes_on_at: orNull(goesOnAt), stopped, stopped_at: orNull(stoppedAt) });

export function statusForm({ at, maySteer, groups, waits, waitsHidden, rented, unusual, wrongTuning }: SeenStands): Status {
  return {
    form: FORM, at: instant(at), may_steer: maySteer,
    groups: groups.map((one) => ({
      name: one.name, cores: one.cores, given: one.given, held: one.held && one.held.map(({ by, why, until, on }) => ({ by, why, until: orNull(until), on })), limits: one.limits, only_own_jobs: one.onlyOwnJobs,
      processors: one.whole.processors, used_cores: one.whole.used && one.whole.used.cores, used_by_jobs: one.whole.used && one.whole.used.jobs, ceiling: one.whole.ceiling, used_at: one.whole.used && instant(one.whole.used.at),
      ...one.brake && { brake: { trial: true, since: instant(one.brake.since), load: one.brake.load, processors: one.brake.processors, cores: one.brake.cores } },
      ...one.memoryBrake && { memory_brake: { trial: !one.memoryBrake.acts, since: instant(one.memoryBrake.since), free_mb: one.memoryBrake.freeMb } },
      ...one.lastResort && { last_resort: { at: instant(one.lastResort.at), memory_free_mb: one.lastResort.memory_free_mb, disk_free_mb: one.lastResort.disk_free_mb, held_mb: one.lastResort.held_mb } },
      computers: one.computers.map(({ name, state, since, loadPercent, diskFreeMb, memoryFreeMb, gpu }) => ({ name, state, since: orNull(since), load_percent: loadPercent, disk_free_mb: diskFreeMb, memory_free_mb: memoryFreeMb, gpu })),
      runs: runs(one.runs), hidden: { jobs: one.hidden.jobs, cores: one.hidden.cores, computers: one.hidden.computers, gpu_jobs: one.hidden.gpuJobs },
    })),
    waiting: waits.map((one) => ({
      number: one.number, project: one.project, title: one.title, since: instant(one.typedAt), why: one.why, on: one.on, ahead: one.ahead, not_rented: one.notRented, ...one.neverRented && { never_rented: one.neverRented }, starts_about: orNull(one.startsAbout),
      reasons: one.reasons.map(({ on, why, program, cores, tuned, keptMb, alone, memory, brake }) => ({ on, why, program, needs_cores: cores && cores.needs, free_cores: cores && cores.free, ...tuned && { tuned: { jobs: tuned.jobs, cores: tuned.cores } }, ...keptMb !== null && { kept_mb: keptMb }, ...alone && { alone: { on: alone.on, number: alone.number, project: alone.project, since: orNull(alone.since) } }, ...brake && { brake: { since: instant(brake.since), free_mb: brake.freeMb } }, ...memory && { memory: { needs_mb: memory.needsMb, free_mb: memory.freeMb, spare_mb: memory.spareMb, guess: memory.guess } } })),
      ...common(one),
    })),
    waiting_hidden: waitsHidden,
    rented: rented && {
      on: rented.on, works: rented.works, spent_today: rented.spentToday, limit_day: rented.limitDay, spent_month: rented.spentMonth, limit_month: rented.limitMonth, currency: rented.currency,
      ends_at: orNull(rented.endsAt), why_not_more: rented.whyNotMore, runs: runs(rented.runs), hidden: { jobs: rented.hidden },
      wanted: rented.more.wanted, computers: rented.more.there.length, hours_month: rented.more.hoursMonth,
      ...rented.on && rented.more.isAwaited && rented.more.whyNot && { no_more: noMore(rented.more) },
    },
    unusual: unusual.map(({ what, computer, since }) => ({ what, computer, since: instant(since), ends: ENDS_OF[what], who: null, why: null })),
    wrong_tuning: wrongTuning.map(({ path, why, holds }) => ({ path, why, holds })),
  };
}

/** What a program hears in place of the state when nothing was done. */
export const refusalForm = (refused: Refusal): { readonly form: number; readonly refused: Refusal } => ({ form: FORM, refused });
