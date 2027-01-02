// What `lease status --json` prints. Another program reads it, so a field keeps its name and its meaning, and new ones only come.
import type { Kind } from '../../shared/domain/ways.ts';
import type { HeldTo, LastResort, Mode, NeverRented } from '../../line/offers.ts';
import { isInstant, isName, type CommitNumber, type Instant, type Mark, type Name, type Sum } from '../../shared/domain/texts.ts';
import { fault } from '../../shared/domain/fault.ts';
import { ENDS_OF, FAULT_DOES, type FaultDoes, type Can, type CardState, type ComputerState, type CouldNot, type Ends, type EndsBy, type StandsStill, type HeldBy, type MendedWhy, type Is, type JobState, type Limit, type ModeBy, type NotRented, type Refusal, type What, type WhyNothingRented, type WhyNotMore, type WhyStopped, type WhyWaiting } from '../domain/codes.ts';
import { isNumber, numberOf, type Currency, type Job, type JobNumber, type MoreMoney, type System, type WrongValue } from '../domain/stands.ts';
import type { SettingId } from '../domain/settings.ts';
import type { OtherIsFree } from '../domain/standing.ts';
import type { SeenAvoid, SeenRuns, SeenShares, SeenStands, SeenWord } from '../domain/status.ts';

export const FORM = 1;

/** What a job that waits and one that runs have in common. `since` stands before them, and means another moment in each. */
type Common = {
  readonly typed_on: Name; readonly typed_at: Instant; readonly system: System; readonly landing: boolean; readonly stays: boolean;
  /** It needs the graphics card. Older queues do not say it. */
  readonly gpu?: boolean;
  readonly tree: CommitNumber | null; readonly command_sum: Sum | null;
};
/** A job in shares is one job. `of` is into how many it was cut, `done` how many are over, `red` how many of these were red, `did_not_run` how many ended without a result, and `running` where each one is that runs. Older queues do not cut a job. */
type SharesForm = {
  readonly of: number; readonly done: number; readonly red: number; readonly did_not_run: number; readonly waits: number;
  readonly running: readonly { readonly share: number; /** `null` when the reader may not see that computer. */ readonly on: Name | null; readonly on_system?: Kind; readonly cores: number; readonly since: Instant; readonly run: Mark }[];
};
export type RunForm = Common & {
  /** Then `on`, `run` and `given_at` are of the first share that runs, and `cores` are those of all that run. Only for a job in shares. */
  readonly shares?: SharesForm;
  /** `null` when the reader may not see that computer. */
  readonly number: JobNumber; readonly on: Name | null; readonly project: Name | null; readonly title: Name | null; readonly since: Instant; readonly usual_seconds: number | null; readonly state: JobState;
  readonly cores: number; readonly given_at: Instant; readonly began_at: Instant | null;
  /** The system of `on`, by which the job is done in its own way. Only for a job that has a way for each system, and not when `on` is `null`. */
  readonly on_system?: Kind;
  /** What its programs have in `LEASE_RUN`. Older queues do not say it. */
  readonly run?: Mark;
  /** How long this run will probably take on the cores that it got, and whether they are fewer than it usually takes. Older queues do not say it. */
  readonly expected_seconds?: number | null; readonly fewer_cores?: boolean;
};
type WaitForm = Common & {
  /** Engine Room has a fault in itself that this job meets, so it gets no place. Then `why` is `null` and `reasons` are empty. */
  readonly set_aside?: true;
  /** None of its shares runs, and some wait. Only for a job in shares. */
  readonly shares?: SharesForm;
  readonly number: JobNumber; readonly project: Name | null; readonly title: Name | null; readonly since: Instant; readonly why: WhyWaiting | null; readonly on: Name | null;
  readonly ahead: number; readonly not_rented: NotRented | null; /** Why it goes to no rented computer when `not_rented` has no code for it. Older queues do not say it. */ readonly never_rented?: NeverRented; readonly starts_about: Instant | null;
  /** How many cores it needs and how many are free, where only they are missing, and what the tuning holds that computer to, only when it is that alone. `kept_mb`: so much memory is kept for the person's own work there, only when the job would have room without that. `alone`: the job that wants nothing beside it, where one runs or the computer is kept for it. `memory`: what a job for the graphics card needs, what is free, and what stays free beside it; `guess` when nobody has measured it. Older queues do not say it. */
  readonly reasons: readonly { readonly on: Name; readonly why: CouldNot; readonly program: Name | null; readonly needs_cores?: number | null; readonly free_cores?: number | null; readonly tuned?: HeldTo; /** With `no-jobs`, when the tuning itself ends that, and with `kept-off`, when the word ends. */ readonly until?: Instant | null; /** With `kept-off`, the reason that was said. */ readonly because?: Name; readonly kept_mb?: number; readonly alone?: { readonly on: Name | null; readonly number: JobNumber | null; readonly project: Name | null; readonly since: Instant | null }; /** With `busy-beside`, when T3 answers late there: until then at the latest nothing new begins. */ readonly late?: { readonly until: Instant }; /** Since when the brake for memory holds all new jobs back there, and what is free. */ readonly brake?: { readonly since: Instant; readonly free_mb: number }; readonly memory?: { readonly needs_mb: number; readonly free_mb: number; readonly spare_mb: number; readonly guess: boolean } }[];
};
type GroupForm = {
  readonly name: Name | null; readonly cores: number; readonly given: number;
  readonly held: readonly {
    readonly by: HeldBy; readonly why: Name | null; readonly until: Instant | null;
    /** These of the group are out, without those that the reader may not see. `null` when one and the same pause holds all of it. Older queues do not say it. */
    readonly on?: readonly Name[] | null;
  }[] | null;
  readonly limits: readonly Limit[] | null;
  /** What holds for that processor. `seen`: nobody has said a word, so it has no end. `cores`: how many jobs may have there in each mode when nothing else is in the way. Older queues do not say it. */
  readonly mode?: { readonly is: Mode; readonly by: ModeBy; readonly since: Instant | null; readonly until: Instant | null; readonly cores: Readonly<Record<Mode, number | null>> } | null;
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
    /** Only while the tuning gives jobs no cores there. `until`: when it says so itself, and `null` when it has no end. Older queues do not say it. */
    readonly no_cores?: { readonly until: Instant | null };
  }[];
  readonly runs: readonly RunForm[]; readonly hidden: { readonly jobs: number; readonly cores: number; readonly computers: number; /** So many of `jobs` are on a graphics card. Older queues do not say it. */ readonly gpu_jobs?: number };
};
type RentedForm = {
  readonly on: boolean; readonly works: number; readonly spent_today: number; readonly limit_day: number | null; readonly spent_month: number; readonly limit_month: number | null;
  readonly currency: Currency; readonly ends_at: Instant | null; readonly why_not_more: WhyNotMore | null; readonly runs: readonly RunForm[]; readonly hidden: { readonly jobs: number };
  /** How many at once are wanted, how many are there, and their hours in the month of the bill. Older queues do not say it. */
  readonly wanted?: number; readonly computers?: number; readonly hours_month?: number;
  /** What those that are there cost in an hour, and who switched renting on or off last. `null`: an older queue has not kept it. Older queues do not say either. */
  /** From when on the money of the month counts anew. `null`: the renting service has not named the end of its month. Older queues do not say it. */
  readonly renews_at?: Instant | null;
  /** What somebody could set otherwise so that another one comes, the nearest first, as `lease set` takes it. Older queues do not say it. */
  readonly mends?: readonly { readonly id: SettingId; readonly why: MendedWhy; readonly at_least: number | null }[];
  readonly price_hour?: number; readonly switched?: { readonly on: boolean; readonly by: HeldBy; readonly since: Instant } | null;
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
  /** The rest came later. Older queues say none of it. What stands still, by project and reason, the largest first. `standing_hidden` is the same as `waiting_hidden`. */
  readonly standing?: readonly StandingForm[]; readonly standing_hidden?: number;
  /** Jobs that wait for a system of which no computer is on, while computers `on` of the other system are free and would take them. Only when there are such jobs. Older queues do not say it. */
  readonly other_system?: readonly OtherSystemForm[];
  readonly state?: StateForm;
  /** Jobs that were typed since midnight by the clock of the queue, and how many there usually are by this hour. */
  readonly today?: { readonly since: Instant; readonly jobs: number; readonly by_project: readonly { readonly project: Name; readonly jobs: number }[]; readonly hidden: number; readonly usual_by_now: number | null };
  /** Only for whoever may pause. */
  readonly pause?: PauseForm;
  /** The project whose jobs go before those of all others, and `null` while none does. Its name is `null` for whoever may not see it. */
  readonly first?: WordForm | null;
  /** The projects that keep off a computer until an hour, and how many more there are of which the reader may not see the project or the computer. */
  readonly avoids?: readonly AvoidForm[]; readonly avoids_hidden?: number;
  /** Faults of Engine Room itself. Only for whoever may pause, and only while there are any. */
  readonly faults?: readonly FaultForm[];
  /** For everybody, and only while it is so: since when no job gets a place, or something is missing in this list, because of a fault of Engine Room itself. Older queues do not say it. */
  readonly in_itself?: { readonly nothing_begins: Instant | null; readonly list_incomplete: Instant | null };
};
/** `at`: the place in the program. `job`: `null` when no job is the cause. */
export type FaultForm = { readonly at: Name | null; readonly job: JobNumber | null; readonly since: Instant; readonly does: FaultDoes };
/** What a person has said about a project. `typed_on`: where, and `null` when the reader may not see that computer. */
type WordForm = Word & { readonly project: Name | null };
type Word = { readonly by: HeldBy; readonly typed_on: Name | null; readonly since: Instant; readonly until: Instant };
type AvoidForm = Word & { readonly project: Name; readonly on: Name; readonly why: Name };
type StandingForm = { readonly project: Name | null; readonly count: number; readonly why: StandsStill | null; readonly since: Instant; readonly ends_by: EndsBy | null; readonly on: Name | null; readonly needs_cores: number | null; readonly free_cores: number | null; readonly ceiling: number | null };
type OtherSystemForm = OtherIsFree & { readonly since: Instant };
type StateForm = { readonly is: Is; readonly why: StandsStill | What | null; readonly since: Instant | null; readonly likely_done_at: Instant | null; readonly ends_by: EndsBy | null; readonly waiting_since: Instant | null; /** All work is paused until then. Whoever may not pause reads it here alone. */ readonly paused?: { readonly until: Instant | null } };
type Reaches = { readonly reaches: { readonly computers: number; readonly hidden: number } };
type PauseForm = ({ readonly on: false } | { readonly on: true; readonly by: HeldBy; readonly since: Instant; readonly until: Instant | null; readonly running: number }) & Reaches;

/** A moment that lies on the clock of no computer can only come from a defect. */
export function instant(at: number): Instant {
  const text = `${new Date(at).toISOString().slice(0, 19)}Z`;
  if (!isInstant(text)) throw fault('a moment outside of every year');
  return text;
}
export const orNull = (at: number | null): Instant | null => at === null ? null : instant(at);

const common = ({ typedOn, typedAt, system, gpu, landing, stays, tree, commandSum }: Job): Common => ({ typed_on: typedOn, typed_at: instant(typedAt), system, gpu, landing, stays, tree, command_sum: commandSum });
const inShares = (shares: SeenShares | undefined): { readonly shares?: SharesForm } => shares ? { shares: { of: shares.of, done: shares.done, red: shares.red, did_not_run: shares.notRun, waits: shares.waits, running: shares.running.map(({ share, on, onSystem, cores, givenAt, beganAt, run }) => ({ share, on, ...onSystem && { on_system: onSystem }, cores, since: instant(beganAt ?? givenAt), run })) } } : {};
export const runs = (all: readonly SeenRuns[]): readonly RunForm[] => all.map((one) => ({
  number: one.number, on: one.on, project: one.project, title: one.title, since: instant(one.beganAt ?? one.givenAt), usual_seconds: one.usualSeconds, state: one.state,
  cores: one.cores, given_at: instant(one.givenAt), began_at: orNull(one.beganAt), run: one.run, ...one.onSystem && { on_system: one.onSystem }, expected_seconds: one.expectedSeconds, fewer_cores: one.fewerCores, ...common(one), ...inShares(one.shares),
}));

export const noMore = ({ whyNot, aside, nextCost, mustGo, goesOnAt, stopped, stoppedAt }: MoreMoney): NoMore =>
  ({ why_not: whyNot, aside, next_cost: nextCost, must_go: mustGo, goes_on_at: orNull(goesOnAt), stopped, stopped_at: orNull(stoppedAt) });

const word = ({ typedOn, since, until }: SeenWord): Word => ({ by: 'person', typed_on: typedOn, since: instant(since), until: instant(until) });
const avoid = (one: SeenAvoid): AvoidForm => ({ project: one.project, ...word(one), on: one.on, why: one.because });
export function statusForm({ at, maySteer, groups, waits, waitsHidden, rented, unusual, wrongTuning, otherSystems, standing, state, today, pause, first, avoids, avoidsHidden, faults, inItself }: SeenStands): Status {
  return {
    form: FORM, at: instant(at), may_steer: maySteer,
    groups: groups.map((one) => ({
      name: one.name, cores: one.cores, given: one.given, held: one.held && one.held.map(({ by, why, until, on }) => ({ by, why, until: orNull(until), on })), limits: one.limits, mode: one.mode && { is: one.mode.is, by: one.mode.said ? 'person' : 'seen', since: one.mode.said && instant(one.mode.said.since), until: one.mode.said && instant(one.mode.said.until), cores: one.mode.cores }, only_own_jobs: one.onlyOwnJobs,
      processors: one.whole.processors, used_cores: one.whole.used && one.whole.used.cores, used_by_jobs: one.whole.used && one.whole.used.jobs, ceiling: one.whole.ceiling, used_at: one.whole.used && instant(one.whole.used.at),
      ...one.brake && { brake: { trial: true, since: instant(one.brake.since), load: one.brake.load, processors: one.brake.processors, cores: one.brake.cores } },
      ...one.memoryBrake && { memory_brake: { trial: !one.memoryBrake.acts, since: instant(one.memoryBrake.since), free_mb: one.memoryBrake.freeMb } },
      ...one.lastResort && { last_resort: { at: instant(one.lastResort.at), memory_free_mb: one.lastResort.memory_free_mb, disk_free_mb: one.lastResort.disk_free_mb, held_mb: one.lastResort.held_mb } },
      computers: one.computers.map(({ name, state, since, loadPercent, diskFreeMb, memoryFreeMb, gpu, noCores }) => ({ name, state, since: orNull(since), load_percent: loadPercent, disk_free_mb: diskFreeMb, memory_free_mb: memoryFreeMb, gpu, ...noCores && { no_cores: { until: orNull(noCores.until) } } })),
      runs: runs(one.runs), hidden: { jobs: one.hidden.jobs, cores: one.hidden.cores, computers: one.hidden.computers, gpu_jobs: one.hidden.gpuJobs },
    })),
    waiting: waits.map((one) => ({
      ...one.aside && { set_aside: true },
      number: one.number, project: one.project, title: one.title, since: instant(one.typedAt), why: one.why, on: one.on, ahead: one.ahead, not_rented: one.notRented, ...one.neverRented && { never_rented: one.neverRented }, starts_about: orNull(one.startsAbout),
      reasons: one.reasons.map(({ on, why, program, cores, tuned, keptMb, alone, memory, brake, until, because, t3Late }) => ({ on, why, program, needs_cores: cores && cores.needs, free_cores: cores && cores.free, ...tuned && { tuned: { jobs: tuned.jobs, cores: tuned.cores } }, ...until !== undefined && { until: orNull(until) }, ...because !== undefined && { because }, ...t3Late && { late: { until: instant(t3Late.until) } }, ...keptMb !== null && { kept_mb: keptMb }, ...alone && { alone: { on: alone.on, number: alone.number, project: alone.project, since: orNull(alone.since) } }, ...brake && { brake: { since: instant(brake.since), free_mb: brake.freeMb } }, ...memory && { memory: { needs_mb: memory.needsMb, free_mb: memory.freeMb, spare_mb: memory.spareMb, guess: memory.guess } } })),
      ...common(one), ...inShares(one.shares),
    })),
    waiting_hidden: waitsHidden,
    rented: rented && {
      on: rented.on, works: rented.works, spent_today: rented.spentToday, limit_day: rented.limitDay, spent_month: rented.spentMonth, limit_month: rented.limitMonth, currency: rented.currency,
      ends_at: orNull(rented.endsAt), why_not_more: rented.whyNotMore, runs: runs(rented.runs), hidden: { jobs: rented.hidden },
      wanted: rented.more.wanted, computers: rented.more.there.length, hours_month: rented.more.hoursMonth,
      renews_at: rented.more.isBilled ? instant(rented.more.monthEnds) : null,
      mends: (rented.more.mends ?? []).map(({ id, why, atLeast }) => ({ id, why, at_least: atLeast })),
      price_hour: rented.priceHour, switched: rented.switched && { ...rented.switched, since: instant(rented.switched.since) },
      ...rented.on && rented.more.isAwaited && rented.more.whyNot && { no_more: noMore(rented.more) },
    },
    unusual: unusual.map(({ what, computer, since }) => ({ what, computer, since: instant(since), ends: ENDS_OF[what], who: null, why: null })),
    wrong_tuning: wrongTuning.map(({ path, why, holds, set, line, meant, shuts }) => ({ path, why, holds, ...set !== undefined && { set }, ...line !== undefined && { line }, ...meant && { meant }, ...shuts && { shuts } })),
    standing: standing.map((one) => ({ project: one.project, count: one.count, why: one.why, since: instant(one.since), ends_by: one.endsBy, on: one.on, needs_cores: one.needs, free_cores: one.free, ceiling: one.most })), standing_hidden: waitsHidden,
    ...otherSystems.length && { other_system: otherSystems.map((one) => ({ ...one, since: instant(one.since) })) },
    state: { is: state.is, why: state.why, since: orNull(state.since), likely_done_at: orNull(state.likelyDoneAt), ends_by: state.endsBy, waiting_since: orNull(state.waitingSince), ...state.paused && { paused: { until: orNull(state.paused.until) } } },
    today: { since: instant(today.since), jobs: today.jobs, by_project: today.byProject, hidden: today.hidden, usual_by_now: today.usualByNow },
    ...pause && { pause: { ...pause.now ? { on: true, by: 'person', since: instant(pause.now.since), until: orNull(pause.now.until), running: pause.running } : { on: false }, reaches: pause.reaches } },
    first: first && { project: first.project, ...word(first) }, avoids: avoids.map(avoid), avoids_hidden: avoidsHidden,
    ...faults.length && { faults: faults.map(({ at: where, number, since, does }) => ({ at: where, job: number && numberOf(number), since: instant(since), does })) },
    ...inItself && { in_itself: { nothing_begins: orNull(inItself.nothingBegins), list_incomplete: orNull(inItself.listIncomplete) } },
  };
}

/** What a program hears in place of the state when nothing was done. */
export const refusalForm = (refused: Refusal): { readonly form: number; readonly refused: Refusal; readonly can?: Can } => ({ form: FORM, refused, ...refused === 'no-other-computer' && { can: 'anyway' } });

/** The faults in a form that somebody has sent. An older one has none, and one that this version cannot read is passed over. */
export function faultsIn(form: unknown): readonly FaultForm[] {
  const all = typeof form === 'object' && form !== null && 'faults' in form ? form.faults : null;
  return !Array.isArray(all) ? [] : all.flatMap((one: Partial<Record<keyof FaultForm, unknown>> | null): readonly FaultForm[] => {
    const { at = null, job = null, since, does } = one ?? {};
    const its = FAULT_DOES.find((code) => code === does);
    return its && (at === null || (typeof at === 'string' && isName(at))) && (job === null || isNumber(job)) && typeof since === 'string' && isInstant(since) ? [{ at, job, since, does: its }] : [];
  });
}
