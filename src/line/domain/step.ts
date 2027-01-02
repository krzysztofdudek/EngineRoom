import type { Mark, Name } from '../../shared/domain/texts.ts';
import { heldIn, openIn, waitingIn, type Held } from './among.ts';
import { closed, groupHead, isClosedForGood, lacksRoom, reasonsOf } from './bars.ts';
import { braked } from './brake.ts';
import { resortedBetween } from './last-resort.ts';
import { shadowed } from './shadow.ts';
import { shortened } from './shortage.ts';
import { avoidOf, AVOID_MOST_MS, endOf, FIRST_MS, givesCores, goesOn, hasSaidEnd, MODE_MS, pausedAgain, processorOf, projectOf, saidBetween, stillSaid, whoseIs } from './by-hand.ts';
import type { Avoid } from './by-hand.ts';
import type { Computer, Ended, Facts, Out, There, Use } from './computer.ts';
import { heldNow } from './held.ts';
import { falls, isLed, isUnheard, measured, told } from './follow.ts';
import { give, whyOf, withJob, type Given } from './give.ts';
import type { Because, Handed, Job, Measured, NoResult, Over, Reason, Result, Run, Waited } from './job.ts';
import { cameOver, ended, failed, handedIn, has, isResult, jobOf, noted, parted, putBack, gathered, inVain, refused, stayed, unsplit, whoHas } from './life.ts';
import type { Happened, Line, Meanwhile, Moment, NoLeave, Refusal, Step, Tell, Whom } from './line.ts';
import { placed, placedFacts } from './places.ts';
import { mayBeRented, noneRented } from './rents.ts';
import { sharesOf } from './shares.ts';
import { isForGood } from './soonest.ts';
import { sayings } from './tell.ts';
import { on, type Settings } from './tuning.ts';
import { besideNow, besides, freeOn, hasShown, isOwn, isSilent, isWeighed, isWaiting, mayRunOn, measuredFrom, minutesOf, settingsFor, strangersOn, viewOf, weighed, type View } from './view.ts';
import { kindOf } from './ways.ts';

const LISTENS_MS = 60_000;
/** A computer that speaks so long after it got a run, and has not kept it, never will. */
const TAKES_MS = 60_000;
const PROGRAM_MS = 3 * 3_600_000;
/** So long after its end the beginning of a pause can still be on its way. */
const ON_ITS_WAY_MS = 600_000;
/** So long at most nobody hears of a missing program, until the other computers have looked for it. */
const LOOKS_MS = 10_000;
const [DAY, KNOWN_MS, UNHEARD_MS] = [86_400_000, 14 * 86_400_000, 90 * 86_400_000];
/** So many moves without its name in the list of its computer, and nobody waits for a job. The first one can have crossed it on the way. */
const MISSED = 2;
/** The so-manieth job, also of a line that puts the name of its computer before that. */
const countOf = (number: Name) => Number(number.slice(number.lastIndexOf('-') + 1));

/** A line that nobody has held yet. `of` stands before its numbers: that of a computer whose queue is silent. `null`: plain numbers. */
export const newLine = (of: Name | null, queue: Line['queue'] = null): Line =>
  ({ holder: 0, of, count: 0, counted: 0, changes: 0, knew: 0, had: [], awake: 0, listens: null, computers: [], expects: [], jobs: [], known: [], brakes: [], shortages: [], queue, pause: null, modes: [], pauses: [], first: null, avoids: [] });

type Moved = Line | Refusal;
const withComputer = (line: Line, computer: Computer): Line => ({ ...line, computers: line.computers.map((one) => one.name === computer.name ? computer : one) });
const findRun = (line: Line, computer: Name, run: Mark): Held | undefined => {
  const there = heldIn(line.jobs).get(computer)?.find((one) => one.run.run === run);
  if (there) return there;
  for (const job of line.jobs) for (const one of job.run ? [job.run, ...job.before] : job.before) if (one.run === run && one.on === computer) return { job, run: one };
  return undefined;
};
const withRun = (line: Line, { job, run }: { readonly job: Job; readonly run: Run }, change: Partial<Run>): Line => withJob(line, job.run?.run === run.run
  ? { ...job, run: { ...run, ...change } }
  : { ...job, before: job.before.map((one) => one === run ? { ...run, ...change } : one) });

/**
 * What begins in the person's folder may never begin again, so its own computer remembers it too, and tells the queue of it when that
 * has forgotten.
 */
function ownFolder(line: Line, computer: Name, name: Mark, hasBegun: boolean, now: Moment): Line {
  const order = line.queue?.orders.find((one) => one.tell === 'start' && one.run === name);
  const job = order?.tell === 'start' ? jobOf(line, order.mark) : undefined;
  if (order?.tell !== 'start' || !job || !isOwn(job) || job.over || line.of !== computer) return line;
  // The queue gives a new one only when the one before is over.
  return withJob(line, { ...job, number: order.number, before: job.run ? [...job.before, { ...job.run, end: { how: 'lost' }, ended: now.awake, ended_at: now.now, gone: true }] : job.before, run: {
    run: name, on: computer, cores: order.cores, wants: order.cores, told: order.told, given_at: order.given_at, given: now.awake, begun_at: hasBegun ? now.now : null, begun: hasBegun ? now.awake : null,
    ended_at: null, ended: null, heard: true, asked: now.awake, fills: false, ends: null, end: null, used: null, gone: false,
  } });
}
/** A run that was given up because nobody heard of it counts again when its computer tells of it, unless another one has its place. */
export const countsAgain = (job: Job, { gone, end, ends }: Run): boolean =>
  !job.over && !job.run && !job.with && !ends && (end?.how === 'not-taken' || (end?.how === 'silent' && !gone));
/** Its computer has it, or has begun it. */
function isThere(line: Line, computer: Name, name: Mark, hasBegun: boolean, now: Moment): Line {
  const found = findRun(line, computer, name);
  if (!found) return ownFolder(line, computer, name, hasBegun, now);
  const { job, run } = found;
  if (run.gone && run.end?.how !== 'not-taken') return line;
  const begins = hasBegun && run.begun === null ? { begun: now.awake, begun_at: now.now } : {};
  if (job.run?.run === name) return run.heard && !('begun' in begins) ? line : withRun(line, found, { ...begins, heard: true });
  if (!countsAgain(job, run)) return line;
  return withJob(line, { ...job, before: job.before.filter((one) => one !== run), run: { ...run, ...begins, heard: true, end: null, ended: null, ended_at: null, gone: false } });
}
function isGone(line: Line, computer: Name, name: Mark, now: Moment): Line {
  const found = findRun(line, computer, name);
  if (!found || found.run.gone) return line;
  const next = withRun(line, found, { gone: true });
  const job = jobOf(next, found.job.asks.mark);
  return job?.run?.run === name && !job.run.end ? putBack(next, job, { how: job.run.heard ? 'lost' : 'not-taken' }, now) : next;
}

/** A Mac under load is short of memory for some seconds every minute, and has it again at once. Only a longer shortage asks for quiet after it. */
const SHORT_MS = 60_000;
/** A system inside a computer works when it uses so many cores. One that only stands there uses less. */
const WORKS_CORES = 0.5;
/** The next average, when a time has passed for which this was measured. */
function averaged(old: number | null, measured: number | null, passed_ms: number, minutes: number) {
  if (measured === null || old === null || minutes === 0) return measured;
  return old + (measured - old) * (1 - Math.exp(-passed_ms / (minutes * 60_000)));
}
/** The last words of a computer that say how much work beside the jobs there is at most. */
const LATELY_MS = 120_000;
/** What a run used in the last minute is reckoned from its words of so long. They come every ten seconds or so, and the one before that minute belongs to it. */
const MINUTE_MS = 75_000;
function minuteAt(old: Computer | undefined, facts: Facts, there: readonly There[], now: Moment): NonNullable<Computer['minute']> {
  const [before, passed] = [old?.heard == null ? undefined : old.minute, now.awake - (old?.heard ?? now.awake)];
  const average = (of: 'outside' | 'inside' | 'used') => facts[`${of}_cores`] === null && of === 'outside' ? before?.outside ?? null : averaged(before?.[of] ?? null, facts[`${of}_cores`], passed, 1);
  return {
    outside: average('outside'), inside: average('inside'), used: average('used'),
    runs: there.map(({ run, begun, core_seconds, blind }) => {
      const had = before?.runs.find((one) => one.run === run);
      if (!begun || core_seconds === null || blind) return { run, cores: null, last: had?.last ?? null, words: [] };
      const words = [...(had?.words ?? []).filter(({ at }) => now.awake - at <= MINUTE_MS), { at: now.awake, core_seconds }];
      const [first] = words;
      const cores = first && first.at < now.awake ? Math.min(facts.processors, Math.max(0, core_seconds - first.core_seconds) * 1000 / (now.awake - first.at)) : null;
      return { run, words, cores, last: cores ?? had?.last ?? null };
    }),
  };
}
/** A job that has just begun in a machine is seen from around it some seconds before the machine tells of it. So the last word of each other one in the group is judged once more by what this one says now. */
const settled = (line: Line, by: Computer, view: View): Line => ({ ...line, computers: line.computers.map((one) => {
  const last = one.lately.at(-1);
  return one === by || !last || one.facts.group?.name !== by.facts.group?.name ? one : { ...one, lately: one.lately.with(-1, { ...last, cores: Math.min(last.cores, besideNow(view, one)) }) };
}) });
function said(line: Line, { computer: name, facts: said_of_itself, there, open, highest, knows, changes, had }: Extract<Happened, { what: 'said' }>, now: Moment, settings: Settings): Line {
  const facts = placedFacts(name, said_of_itself, line.computers, settings);
  const old = line.computers.find((one) => one.name === name);
  // As the line saw it when it last moved. While nobody moved it, nobody was missed.
  const wasAway = line.of === null && old !== undefined && isSilent(viewOf(line, { ...now, awake: line.awake }, settings), old);
  // In a group what one says is taken off what another one says, so all of them have the average of the one that it names as `alone`.
  const outsideMinutes = minutesOf(settings, { name, facts });
  const average = (before: number | null | undefined, measured: number | null) => averaged(before ?? null, measured, now.awake - (old?.heard ?? now.awake), outsideMinutes);
  const use = (of: 'outside' | 'inside' | 'used'): Use => ({ cores: average(old?.[of].cores, facts[`${of}_cores`]), memory_mb: average(old?.[of].memory_mb, facts[`${of}_memory_mb`]) });
  // From nothing on: what a run needs to begin is a peak too.
  const onCard = ({ run, core_seconds }: There) => {
    const [cores, passed] = [old?.on_card.find((one) => one.run === run)?.cores, now.awake - (old?.heard ?? now.awake)];
    // To a new holder that peak is long over, and what the run has used since it began is the best that anybody knows.
    const lasted = cores === undefined && old?.heard === null ? now.now - (findRun(line, name, run)?.run.begun_at ?? now.now) : 0;
    if (lasted > 0 && core_seconds !== null) return { run, cores: Math.min(facts.processors, core_seconds * 1000 / lasted) };
    if (cores === undefined || core_seconds === null || passed <= 0) return { run, cores: cores ?? 0 };
    const more = core_seconds - (old?.there.find((one) => one.run === run)?.core_seconds ?? 0);
    return { run, cores: Math.min(facts.processors, average(cores, Math.max(0, more) * 1000 / passed) ?? 0) };
  };
  const short_from = !facts.memory_short ? null : wasAway ? now.awake : old?.short_from ?? now.awake;
  const wasShort = facts.memory_spent || (short_from !== null && now.awake - short_from >= SHORT_MS);
  const isSteady = old != null && old.heard !== null && now.awake - old.heard <= on(settings, name).silentSeconds * 1000;
  const view = viewOf(line, now, settings);
  const told = line.computers.filter((one) => one.name !== name && facts.group !== null && one.facts.group?.name === facts.group.name && !isSilent(view, one)).reduce((sum, one) => sum + (one.facts.used_cores ?? 0), 0);
  const works = facts.inside_cores === null || facts.inside_cores - told >= WORKS_CORES;
  const heard: Computer = {
    name, facts, heard: now.awake, heard_at: now.now, back: wasAway ? now.awake : old?.back ?? null, steady_since: isSteady ? old.steady_since : now.awake, inside_worked: works ? now.awake : old?.inside_worked ?? null, there, knows, outs: old?.outs ?? [], ended: old?.ended ?? [],
    free_before: isSteady ? old.facts.memory_free_mb : null, there_before: old?.there ?? [], outside: use('outside'), inside: use('inside'), used: use('used'), lately: (old?.lately ?? []).filter(({ at }) => now.awake - at < LATELY_MS), on_card: there.filter(({ gpu }) => gpu).map(onCard), minute: minuteAt(old, facts, there, now),
    t3_late: (facts.t3 ?? []).flatMap(({ on, late }) => late ? [{ on, since: (wasAway ? undefined : old?.t3_late?.find((one) => one.on === on)?.since) ?? now.awake }] : []),
    owes: had === null && (old === undefined || old.heard === null ? (changes ?? 0) > line.knew : old.owes),
    short_from, short_since: wasShort ? now.awake : old?.short_since ?? null, no_card_since: facts.gpu || facts.gpu_unsure ? null : wasAway ? now.awake : old?.no_card_since ?? now.awake, old_since: facts.understands ? null : old?.old_since ?? now.awake,
  };
  const computer = { ...heard, lately: [...heard.lately, { at: now.awake, cores: besideNow(view, heard) }] };
  let next: Line = { ...line, count: Math.max(line.count, highest), had: had ? [...line.had.filter(({ on }) => on !== name), ...had.map((one) => ({ ...one, on: name, at: now.now }))] : line.had, expects: line.expects.filter((one) => one !== name), computers: old ? withComputer(line, computer).computers : [...line.computers, computer] };
  if (facts.group) next = settled(next, computer, viewOf(next, now, settings));
  for (const { run, begun } of there) next = isThere(next, name, run, begun, now);
  // Its first word to a new holder is newer than all that lay on the disk, so what it does not name there is over or never came.
  const isFirst = old !== undefined && old.heard === null;
  // One that ended before an older copy of the state was put back is asked for once more, and its computer answers with the end.
  const mayAsk = (job: Job, run: Run) => run === job.run && run.heard && !run.end && !run.ends && !job.over && !isOwn(job);
  const names = new Set<Mark>(there.map(({ run }) => run));
  for (const job of new Set(heldIn(line.jobs).get(name)?.map((one) => one.job))) for (const run of job.run ? [job.run, ...job.before] : job.before) if (run.on === name && !run.gone && !names.has(run.run) && (run.heard || run !== job.run || run.end !== null || isFirst))
    next = isFirst && mayAsk(job, run) ? withRun(next, { job: jobOf(next, job.asks.mark) ?? job, run }, { heard: false, asked: now.awake }) : isGone(next, name, run.run, now);
  if (!open) return next;
  const still = new Set(open);
  // A job can be here before a list that was made without it. Such a list has not heard its number, or it is the first one and the job came to this holder.
  const isOlderThan = ({ number }: Job) => Number(number) > (changes === null ? Infinity : highest) || (isFirst && countOf(number) > line.counted);
  for (const { asks: { typed_on, mark }, missed: before, share } of line.jobs) {
    if (typed_on !== name || share || before === (still.has(mark) ? 0 : MISSED)) continue;
    const job = jobOf(next, mark);
    if (!job || (!still.has(mark) && isOlderThan(job))) continue;
    const missed = still.has(mark) ? 0 : isFirst ? MISSED : job.missed + 1;
    next = withJob(next, { ...job, missed });
    if (missed === MISSED && !job.over) next = ended(next, { ...job, missed }, { how: 'withdrawn' }, now);
  }
  return next;
}

/** What a job may tell the queue that stays on this computer, which is so and has these runs. While the queue answers, its line does not know that. */
export function measuredAtHome(line: Line, asks: Handed, facts: Facts, there: readonly There[], now: Moment, settings: Settings): Measured | null {
  const view = viewOf(said(line, { what: 'said', computer: asks.typed_on, facts, there, open: null, highest: 0, knows: [], changes: null, had: null }, now, settings), now, settings);
  const computer = view.line.computers.find(({ name }) => name === asks.typed_on);
  return computer ? measuredFrom(view, asks, computer) : null;
}

/** What the computer of a command has begun while this line was silent counts, and any other run of the job does not. */
function meanwhile(line: Line, computer: Name, { number, asks, run }: Meanwhile, now: Moment): Line {
  const old = jobOf(line, asks.mark);
  // One that is over here is told of once more, so that its computer sees that it was heard.
  if (asks.typed_on === computer && old?.over && old.missed > 0) return withJob(line, { ...old, missed: 0 });
  if (asks.typed_on !== computer || old?.over || (old && old.run?.run === run.run)) return line;
  // Its computer tells of a run until it hears of another one. How this one ended has counted already, unless a result comes only now.
  if (!isResult(run.end) && old?.before.some((one) => one.run === run.run && one.heard && one.gone && one.end !== null && one.end.how !== 'silent' && one.end.how !== 'not-taken')) return line;
  const base = old ? line : { ...line, jobs: [...line.jobs, { ...jobOf(handedIn(line, { ...asks, again: true, same: null, no_job: true }, false, now), asks.mark) as Job, number, asks }] };
  const job = jobOf(base, asks.mark);
  if (!job) return base;
  const other: readonly Run[] = job.run ? [{ ...job.run, ends: 'not-counting' }] : [];
  // Its computer has run the whole by itself, so no share of it counts.
  if (job.split) return meanwhile(unsplit(base, job, now), computer, { number, asks, run }, now);
  // Its times are those of another line. One that is over may have ended days ago, and lasted no longer for that.
  const until = Math.min(run.ended_at ?? now.now, now.now);
  const age = (at: number | null) => at === null ? null : Math.max(0, now.awake - Math.max(0, until - at));
  const its: Run = { ...run, on: computer, heard: true, asked: now.awake, end: null, ended: null, ended_at: null, given: age(run.given_at) ?? now.awake, begun: age(run.begun_at) };
  const taken: Job = { ...job, with: null, before: [...job.before.filter((one) => one.run !== run.run), ...other], run: its };
  const next = withJob(base, taken);
  const { end } = run;
  if (end === null || end.how === 'silent' || end.how === 'not-taken') return next;
  const heard = cameOver(next, taken, end as Result | NoResult, run.used, now);
  const done = jobOf(heard, asks.mark);
  // It leaves the line a day after it was heard, and by then its output has long gone.
  return done?.run?.end ? withJob(heard, { ...done, run: { ...done.run, ended_at: until }, let_go: now.now - until >= DAY }) : heard;
}

/**
 * The jobs that keep a computer in the queue: those typed there that are not over, and those that it runs. Whoever asks at the queue asks of
 * a silent one, and what that has not cleared away never will be. Of a run that was withdrawn before it heard of it there is nothing.
 */
export const jobsWith = ({ jobs }: Line, name: Name, asked: 'there' | 'at-queue'): readonly Job[] => jobs.filter(({ asks, over, run, before, share }) => (asks.typed_on === name && !over && !share)
  || (asked === 'there' ? [...run ? [run] : [], ...before].some((one) => one.on === name && !one.gone && (one.heard || !over)) : !over && run?.on === name && !run.end));

export function mayNotLeave(line: Line, name: Name, asked: 'there' | 'at-queue', now: Moment, settings: Settings): NoLeave | null {
  const its = asked === 'at-queue' && line.computers.find((one) => one.name === name);
  if (its && its.heard === null && line.listens !== null) return 'not-heard-yet';
  if (its && !isSilent(viewOf(line, now, settings), its)) return 'still-there';
  return jobsWith(line, name, asked).length ? 'has-jobs' : null;
}

/** A computer speaks for the projects whose code lies on it: it says so itself, or a job of them was typed there. */
const mayOrder = ({ jobs }: Line, { by, project, lies_here }: { readonly by: Name | null; readonly project: Name; readonly lies_here: boolean }) =>
  by === null || lies_here || jobs.some(({ asks }) => asks.typed_on === by && projectOf(asks) === project);
const maySteer = (by: Name | null, of: Name) => by === null || by === of;
/** Whom an order means. The one that its group names as `alone` stands for all of them that say the same. */
export function meant({ computers }: Line, of: Whom): readonly Computer[] {
  if (typeof of === 'string') return computers.filter((one) => one.name === of || one.facts.group?.name === of);
  const alone = computers.filter(({ name }) => name === of.itself);
  const group = alone[0]?.facts.group;
  return group && group.alone === of.itself ? computers.filter(({ facts }) => facts.group?.name === group.name && facts.group.alone === of.itself) : alone;
}
/** A computer of that name is meant alone, and else all of the group. */
export const namedBy = (line: Line, of: Name): readonly Computer[] => { const all = meant(line, of), its = all.filter(({ name }) => name === of); return its.length ? its : all; };
/**
 * Whether one of its jobs, of those that wait and those of the last day, would then have no computer left that is there and can run it.
 * Of a project without any nobody knows what its jobs need, so it is asked only whether a computer is left at all.
 */
function leavesNone(line: Line, project: Name, now: Moment, settings: Settings): boolean {
  const view = viewOf({ ...line, pause: null }, now, settings);
  const jobs = line.jobs.filter((job) => projectOf(job.asks) === project && !isOwn(job));
  const isOff = (job: Job, { name }: Computer) => avoidOf(line, job.asks, name) !== undefined;
  const isGone = ({ why }: Reason) => why === 'out' || why === 'silent';
  const before = viewOf({ ...line, pause: null, avoids: [] }, now, settings);
  /** One that is not there now comes back, and would then be kept off. As another one it is no help. */
  const could = (job: Job, one: Computer) => { const reason = closed(before, job, one); return !reason || !(isForGood(reason) || (isGone(reason) && !isOff(job, one))); };
  if (jobs.length === 0) return line.computers.every((one) => line.avoids.some((its) => its.project === project && its.of === one.name) || one.outs.length > 0 || isSilent(view, one) || one.facts.cores === 0);
  return jobs.some((job) => line.computers.some((one) => isOff(job, one) && could(job, one)) && !line.computers.some((one) => !isOff(job, one) && could(job, one)) && !mayBeRented(view, job));
}
/** The places of its jobs there that have not begun. Each is told to go, and a word that it begins after all counts no more. One in the folder of the person could go nowhere else. */
const withoutPlaces = (line: Line, project: Name): Line => line.listens !== null ? line : line.jobs.reduce((next, job) =>
  isUnderWay(job) && !isOwn(job) && !job.over && job.run && job.run.begun === null && !job.run.ends && projectOf(job.asks) === project && avoidOf(line, job.asks, job.run.on)
    ? withJob(next, { ...job, run: null, before: [...job.before, { ...job.run, ends: 'not-counting' }] }) : next, line);
export const isForGroup = ({ facts: { group } }: Computer, of: Whom) => group !== null && (typeof of === 'string' ? group.name === of : group.alone === of.itself);
/** Whether such an order has begun a pause that still holds. */
export const holdsFor = (line: Line, of: Whom, as: Name | null) => meant(line, of).some((one) => one.outs.some((out) => out.as === as && out.of_group === isForGroup(one, of)));
/** Each computer says itself who else may take it out, so nobody becomes the head of others by saying so. */
const mayTakeOut = (by: Name | null, { name, facts: { group } }: Computer, of: Whom) => by === null || group?.alone === by || (name === by && group?.name !== of);
/** When a pause ends. That of a program ends by itself. */
export const endOfOut = ({ as, until }: Pick<Out, 'as' | 'until'>, now: number) => as === null ? until : Math.min(until ?? Infinity, now + PROGRAM_MS);
function outOrIn(line: Line, of: Whom, by: Name | null, change: (one: Computer) => Partial<Computer>): Moved {
  const those = meant(line, of);
  if (those.length === 0) return 'unknown-computer';
  if (!those.every((one) => mayTakeOut(by, one, of))) return 'may-not-steer';
  return { ...line, computers: line.computers.map((one) => those.includes(one) ? { ...one, ...change(one) } : one) };
}

/** What was said, and nothing of what follows from it. */
export function moved(line: Line, happened: Happened, now: Moment, settings: Settings): Moved {
  switch (happened.what) {
    case 'begins': return {
      ...line, holder: line.holder + 1, counted: line.count, knew: line.changes, listens: now.awake, queue: line.queue && { ...line.queue, silent: false, orders: [] }, computers: line.computers.map((one) => ({ ...one, heard: null })),
      expects: happened.expects.filter((name) => !line.computers.some((one) => one.name === name)),
    };
    case 'time': return line;
    case 'handed-in': return handedIn(line, happened.asks, happened.code_here, now);
    case 'code-here': {
      const job = jobOf(line, happened.mark);
      if (!job) return 'unknown-job';
      return job.code_here ? line : sharesOf(line, job).reduce((next, one) => one.code_here ? next : withJob(next, { ...one, code_here: true }), withJob(line, { ...job, code_here: true }));
    }
    case 'code-refused': { const job = jobOf(line, happened.mark); return !job ? 'unknown-job' : job.over ? line : [job, ...sharesOf(line, job)].reduce((next, one) => refused(next, one, happened.because), line); }
    case 'let-go': { const job = line.jobs.find(({ over }) => over !== null && 'run' in over && over.of === null && over.run === happened.run); return !job || job.let_go ? line : withJob(line, { ...job, let_go: true }); }
    case 'said': return said(line, happened, now, settings);
    case 'heard': return isThere(line, happened.computer, happened.run, false, now);
    case 'begun': return isThere(line, happened.computer, happened.run, true, now);
    case 'over': {
      const next = isThere(line, happened.computer, happened.run, false, now);
      const found = findRun(next, happened.computer, happened.run);
      const from = line.computers.find(({ name }) => name === happened.computer);
      const isLate = from !== undefined && (from.heard === null || isSilent(viewOf(line, now, settings), from));
      if (!found) return next;
      if (found.job.run === found.run) return cameOver(next, found.job, happened.end, happened.used, now, isLate);
      // Another run has its place. That this one went down with its computer is known only now, and counts there.
      const wentDown = found.run.end?.how === 'silent' && happened.end.how === 'lost';
      return wentDown || !found.run.used ? withRun(next, found, { used: found.run.used ?? happened.used, ...wentDown && { end: { how: 'lost' } } }) : next;
    }
    case 'gone': {
      const next = isGone(line, happened.computer, happened.run, now);
      const computer = next.computers.find(({ name }) => name === happened.computer);
      return computer?.there.some(({ run }) => run === happened.run) ? withComputer(next, { ...computer, there: computer.there.filter(({ run }) => run !== happened.run) }) : next;
    }
    case 'gathered': {
      const job = jobOf(line, happened.mark);
      return !job?.split || job.over || job.split.got.includes(happened.k) ? line : withJob(line, { ...job, split: { ...job.split, got: [...job.split.got, happened.k] } });
    }
    case 'cancel': case 'first': {
      const job = jobOf(line, happened.mark);
      if (!job) return 'unknown-job';
      if (!maySteer(happened.by, job.asks.typed_on)) return 'may-not-steer';
      if (job.over) return 'has-ended';
      if (happened.what === 'cancel') return ended(line, job, { how: 'withdrawn' }, now);
      const waiting = job.split ? sharesOf(line, job).filter(isWaiting) : job.run ? [] : [job];
      return waiting.length ? waiting.reduce((next, one) => withJob(next, { ...one, first: now.awake }), line) : 'does-not-wait';
    }
    case 'out': {
      const { of, out: { as, because } } = happened;
      const until = endOfOut(happened.out, now.now);
      const isIts = (one: Computer, end: Ended) => end.as === as && (end.of_group ?? false) === isForGroup(one, of);
      const isBack = meant(line, of).some((one) => one.ended.some((end) => isIts(one, end) && now.now < end.at + ON_ITS_WAY_MS));
      return outOrIn(line, of, happened.by, (one) => isBack ? { ended: one.ended.filter((end) => !isIts(one, end)) }
        : { outs: [...one.outs.filter((out) => out.as !== as || out.of_group === !isForGroup(one, of)), { since: now.now, as, because, until, of_group: isForGroup(one, of), by: typeof of === 'string' ? happened.by : of.itself }] });
    }
    case 'in': {
      const { of, as } = happened;
      const ends = (one: Computer, out: Out) => (as === null || out.as === as) && (!out.of_group || one.facts.group === null || isForGroup(one, of));
      const hasEnded = meant(line, of).some((one) => one.outs.some((out) => ends(one, out)));
      // Whoever orders it for another one would hear that it is done, and that one would stay out.
      if (!hasEnded && typeof of === 'string' && happened.by !== of && meant(line, of).some((one) => !isForGroup(one, of) && one.outs.some((out) => out.of_group && (as === null || out.as === as)))) return 'of-group';
      return outOrIn(line, of, happened.by, (one) => as === null || hasEnded ? { outs: one.outs.filter((out) => !ends(one, out)) }
        : { ended: [...one.ended.filter((end) => now.now < end.at + ON_ITS_WAY_MS && (end.as !== as || end.of_group === !isForGroup(one, of))), { as, at: now.now, of_group: isForGroup(one, of) }] });
    }
    // Whoever pauses once more says another end of the same pause.
    case 'pause': return happened.by !== null ? 'may-not-steer' : pausedAgain(line, happened, now.now);
    case 'go-on': return happened.by !== null ? 'may-not-steer' : goesOn(line, now.now);
    case 'mode': {
      const named = meant(line, happened.of);
      const [first] = named;
      if (!first) return 'unknown-computer';
      const of = processorOf(first);
      const all = line.computers.filter((one) => processorOf(one) === of);
      if (!all.every((one) => mayTakeOut(happened.by, one, of))) return 'may-not-steer';
      const others = only(line.modes, (one) => one.of !== of);
      const its = line.modes.find((one) => one.of === of);
      if (happened.is === null) return { ...line, modes: others };
      const seen = settingsFor(line, now, settings);
      if (happened.is === 'full' && !all.some((one) => givesCores(seen, one))) return 'gives-no-cores';
      if (happened.until === null && its?.is === happened.is && now.now < its.until && hasSaidEnd(MODE_MS, its)) return line;
      return { ...line, modes: [...others, { of, is: happened.is, since: now.now, until: endOf(MODE_MS, happened.until, now.now) }] };
    }
    case 'project-first': {
      const { project, until, typed_on } = happened;
      if (!mayOrder(line, happened)) return 'may-not-steer';
      const its = line.first?.project === project && now.now < line.first.until ? line.first : null;
      if (happened.ends) return its ? { ...line, first: null } : line;
      if (until === null && its && hasSaidEnd(FIRST_MS, its)) return line;
      const whose = whoseIs(line.jobs, project) ?? { area: its?.area ?? null, seen_outside: its?.seen_outside ?? 'nothing' };
      return { ...line, first: { project, since: now.now, until: endOf(FIRST_MS, until, now.now), typed_on, ...whose } };
    }
    case 'avoid': case 'avoid-ends': {
      const { of, project } = happened;
      const those = namedBy(line, of);
      if (those.length === 0) return 'unknown-computer';
      if (!mayOrder(line, happened)) return 'may-not-steer';
      const isIts = (one: Avoid) => one.project === project && those.some(({ name }) => name === one.of);
      const others = only(line.avoids, (one) => !isIts(one));
      if (happened.what === 'avoid-ends') return others === line.avoids ? line : { ...line, avoids: others };
      const { because, typed_on, anyway } = happened;
      const until = Math.min(happened.until, now.now + AVOID_MOST_MS);
      const whose = whoseIs(line.jobs, project) ?? { area: null, seen_outside: 'nothing' as const };
      const next = { ...line, avoids: [...others, ...those.map(({ name }) => ({ of: name, project, since: line.avoids.find((one) => isIts(one) && one.of === name)?.since ?? now.now, until, because, typed_on, ...whose }))] };
      return !anyway && leavesNone(next, project, now, settings) ? 'no-other-computer' : withoutPlaces(next, project);
    }
    case 'leaves': {
      const { computer: name, asked } = happened;
      const stays = asked && mayNotLeave(line, name, asked, now, settings);
      if (stays) return stays;
      // Nobody waits there any more for what is over.
      let next: Line = { ...line, jobs: line.jobs.map((job) => job.asks.typed_on === name && job.over && job.missed < MISSED ? { ...job, missed: MISSED } : job) };
      for (const job of line.jobs) for (const run of job.run ? [job.run, ...job.before] : job.before) if (run.on === happened.computer) next = isGone(next, happened.computer, run.run, now);
      // Nobody else of its group could end what it began for all of them.
      const outs = (one: Computer) => only(one.outs, (out) => !out.of_group || out.by !== name);
      return { ...next, avoids: only(next.avoids, ({ of }) => of !== name), modes: only(next.modes, ({ of }) => of !== name || line.computers.some((one) => one.name !== name && processorOf(one) === of)), computers: next.computers.flatMap((one) => one.name === name ? [] : [{ ...one, outs: outs(one) }]), expects: next.expects.filter((name) => name !== happened.computer) };
    }
    case 'meanwhile': return happened.jobs.reduce((next, one) => meanwhile(next, happened.computer, one, now), line);
    case 'measured': return measured(line, happened, now);
    case 'silent': return falls(line);
    case 'told': return told(line, happened, now);
  }
}

/** The same list when nothing falls out, so that whoever compares two moments sees at once that they are equal. */
const only = <One>(all: readonly One[], stays: (one: One) => boolean) => all.every(stays) ? all : all.filter(stays);
const isUnderWay = ({ run }: Job) => run !== null && run.end === null;
/** Why nobody waits for a run any more, `waits` when its computer says nothing and it is waited for all the same. */
export function lostOn(view: View, run: Run, isOwnFolder: boolean): 'silent' | 'not-taken' | 'waits' | null {
  const { line: { computers, listens } } = view;
  const computer = computers.find(({ name }) => name === run.on);
  if (!computer) return listens === null ? 'silent' : 'waits';
  if (isSilent(view, computer)) return !isOwnFolder || run.ends ? 'silent' : 'waits';
  return !run.heard && listens === null && (computer.heard ?? 0) - run.asked > TAKES_MS ? 'not-taken' : null;
}
const NOBODY: ReadonlySet<Mark> = new Set();
/** What time alone changes, before anything is given. `known`: jobs of this line that are left out of it. */
export function passed(line: Line, filled: Name | null, now: Moment, settings: Settings, known: ReadonlySet<Mark> = NOBODY): Line {
  // What its shares have printed is read for as long as their job is there.
  const stays = (job: Job) => job.over === null || (!isLed(line) && isUnderWay(job) && !job.run?.gone) || now.now - (job.over_at ?? 0) < DAY || (now.now - (job.over_at ?? 0) < UNHEARD_MS && isUnheard(line, job));
  let next: Line = {
    ...stillSaid(line, now.now), awake: now.awake,
    computers: line.computers.map((one) => one.outs.some(({ until }) => until !== null && now.now >= until) ? { ...one, outs: one.outs.filter(({ until }) => until === null || now.now < until) } : one),
    jobs: only(line.jobs, (job) => stays(job.share ? jobOf(line, job.share.of) ?? job : job)),
    had: only(line.had, ({ at }) => now.now - at < DAY),
    known: only(line.known, ({ at }) => now.now - at < KNOWN_MS),
  };
  // What a job has brought itself is forgotten after the same time. It may be the very reason why it waits.
  for (const job of waitingIn(next.jobs)) if (job.asks.measured && now.awake - job.since >= KNOWN_MS) next = withJob(next, { ...job, asks: { ...job.asks, measured: null } });
  // Whoever typed a job that runs there and is not known here hands it in again. Until then nobody ends its run.
  const isKnown = ({ mark }: There) => known.has(mark) || jobOf(next, mark) !== undefined;
  if (next.listens !== null && ((next.expects.length === 0 && next.computers.every(({ heard, there, owes }) => heard !== null && !owes && there.every(isKnown))) || now.awake - next.listens >= LISTENS_MS))
    // Nothing was told while it listened, so all are asked from now on.
    next = { ...next, listens: null, jobs: next.jobs.map((job) => job.run && !job.run.heard ? { ...job, run: { ...job.run, asked: now.awake } } : job) };
  // The queue knows how all computers are, and this line does not. It judges no run while the queue answers.
  if (isLed(next)) return next;
  let view = viewOf(next, now, settings);
  view = view.of(foundAgain(view));
  view = view.of(withoutAbsent(view));
  next = gathered(view.line, now);
  for (const { asks: { mark } } of next.jobs.filter(isUnderWay)) {
    const job = jobOf(next, mark);
    if (!job?.run || job.run.end) continue;
    const lost = lostOn(view, job.run, isOwn(job));
    if (lost) next = lost === 'waits' ? next : putBack(next, job, { how: lost }, now);
    else { const computer = next.computers.find(({ name }) => name === job.run?.on); if (computer) next = weigh(next, job, computer, now, settings); }
  }
  return next.listens !== null ? next : line.listens !== null ? fitted(next, null, now, settings) : filled !== null ? fitted(next, filled, now, settings) : next;
}
/**
 * Takes back places that nobody has taken yet, where a computer has begun so much by itself meanwhile that they do not fit any more.
 * Only when that is told, and only on that computer (`null`: on all, when a new holder has heard them): any other one may be about to
 * begin what it got.
 */
function fitted(line: Line, on: Name | null, now: Moment, settings: Settings): Line {
  let next = line;
  // One that has begun holds what it needs, or is over.
  for (const { asks: { mark } } of line.jobs.filter((job) => isUnderWay(job) && !job.run?.heard && job.run?.begun === null).reverse()) {
    const job = jobOf(next, mark);
    const computer = job?.run && !job.run.heard && !job.run.end && next.computers.find(({ name }) => name === job.run?.on);
    if (!job || !computer || (on !== null && computer.name !== on)) continue;
    // As if it had no place yet: what stands in its way then has come since.
    const why = lacksRoom(viewOf(withJob(next, { ...job, run: null }), now, settings), { ...job, run: null }, computer)?.why;
    if (why === 'cores' || why === 'one-at-a-time' || why === 'needs-quiet' || why === 'gpu-busy' || why === 'short-memory') next = putBack(next, job, { how: 'not-taken' }, now);
  }
  return next;
}
/** Whoever waits for the run of a job whose code lies only on a silent computer, and has the code itself, goes on in its place. The others wait with the first of them. */
function withoutAbsent(view: View): Line {
  const { line } = view;
  let next = line;
  for (const job of waitingIn(line.jobs)) {
    if (job.code_here || !line.computers.some((one) => one.name === job.asks.typed_on && isSilent(view, one))) continue;
    const those = line.jobs.filter((one) => one.over === null && one.with === job.asks.mark);
    const first = those.find((one) => one.code_here);
    if (first) for (const one of those) next = withJob(next, { ...one, with: one === first ? null : first.asks.mark });
  }
  return next;
}
/** Nobody here knows what it was told or when it began, so nobody learns from it. */
const found = (run: Mark, on: Name, cores: number, begun: boolean, heard: boolean, now: Moment): Run => ({
  run, on, cores, wants: cores, told: 0, given_at: now.now, given: now.awake, begun_at: begun ? now.now : null, begun: begun ? now.awake : null,
  ended_at: null, ended: null, heard, asked: now.awake, fills: false, ends: null, end: null, used: null, gone: false,
});
const isFree = (job: Job | undefined): job is Job => job !== undefined && !job.over && !job.run && !job.with;
/** A run that nobody here knows, of a job that waits without one: the state was lost, or it is an older copy. The run counts. */
function foundAgain(view: View): Line {
  const { line, now } = view;
  let next = line;
  for (const computer of line.computers) for (const { run, mark, begun, cores } of strangersOn(view, computer)) {
    const job = jobOf(next, mark);
    if (isFree(job)) next = withJob(next, { ...job, run: found(run, computer.name, cores, begun, true, now) });
  }
  // One that is over is asked for by its name, and its computer answers with the end. It is named once, or one that nobody has any more would come back for ever.
  for (const one of line.had) {
    const job = jobOf(next, one.mark);
    if (isFree(job)) next = { ...withJob(next, { ...job, before: job.before.filter(({ run }) => run !== one.run), run: found(one.run, one.on, 0, true, false, now) }), had: next.had.filter((other) => other !== one) };
  }
  return next;
}
/** After a minute it shows what an unknown command needs. It gets no more than what is free beside it. */
function weigh(line: Line, job: Job, computer: Computer, now: Moment, settings: Settings): Line {
  const { run } = job;
  const its = computer.there.find((one: There) => one.run === run?.run);
  // An old number over a longer time would say less than the run uses.
  const used = its?.blind && settings.rooms?.has(computer.name) ? null : its?.core_seconds;
  if (!run || run.begun === null || run.cores < run.wants || computer.heard === null || used == null || computer.facts.cores === null) return line;
  const view = viewOf(line, now, settings);
  if (!hasShown(run, computer) || !isWeighed(view, job.asks, computer.name)) return line;
  const cores = Math.min(weighed(used / ((computer.heard - run.begun) / 1000)), run.cores + freeOn(view, computer));
  return cores === run.cores ? line : withJob(line, { ...job, run: { ...run, cores, wants: cores } });
}

/** What the reasons of all computers together mean for a job that none of them will ever take. */
function forGood(job: Job, reasons: readonly Reason[]): Because {
  const whys = reasons.map(({ why }) => why);
  return whys.includes('lost-twice') ? 'lost-twice' : whys.includes('not-prepared') || job.before.filter(({ end }) => end?.how === 'not-prepared').length >= 2 ? 'not-prepared' : 'nobody-can';
}
function lostFor(line: Line, job: Job, because: Because, reasons: readonly Reason[], now: Moment): Line {
  const in_vain = because === 'lost-twice' ? inVain(job) : null;
  return ended(line, job, { how: 'did-not-run', because, reasons, stays: null, ...in_vain && { in_vain } }, now);
}
/** Ends those that no computer will ever take, and those that do not wait. */
function sorted(view: View): Line {
  const { line, now } = view;
  // A job that nobody can run here keeps its place in the queue, also while that is silent.
  if (line.queue !== null) return line;
  const isHeard = line.listens === null && line.expects.length === 0;
  let next = line;
  for (const job of waitingIn(line.jobs)) {
    // What the others may say changes nothing for a job that only its own computer can run.
    if (!isHeard && job.refused === null) continue;
    const those = job.refused === null ? line.computers : line.computers.filter(({ name }) => name === job.asks.typed_on);
    const isClosed = those.length > 0 ? those.every((one) => isClosedForGood(view, job, one)) : job.refused !== null && !mayRunOn(job.asks, job.asks.typed_on);
    if (job.before.filter(({ end }) => end?.how === 'not-prepared').length >= 2) next = failed(next, job, 'not-prepared', reasonsOf(view, job), now);
    else if (isClosed && !looksOn(view, job) && (job.refused !== null || !mayBeRented(view, job))) {
      const reasons = reasonsOf(view, job);
      const lacked = [...job.before].reverse().flatMap(({ end, on, run, used }) => end?.how === 'lacks' ? [{ on, run, exit: end.exit, program: end.program, still_seconds: used?.still_seconds ?? null }] : [])[0];
      // Nobody who may take the job has the program, so what the command said without it is its result.
      next = lacked && !reasons.some(({ why }) => why === 'lost-twice') ? ended(next, job, {
        how: 'ran', exit: lacked.exit, on: lacked.on, run: lacked.run, of: null, from_memory: false, missing: line.computers.some((one) => has(one, lacked.program)) ? null : lacked.program,
        had_company: null, still_seconds: lacked.still_seconds,
      }, now)
        : job.refused !== null && forGood(job, reasons) === 'nobody-can' ? stayed(next, job, job.refused, reasons.filter(({ on }) => on === job.asks.typed_on), now)
          : lostFor(next, job, forGood(job, reasons), [...reasons, ...noneRented(view, job)], now);
    }
  }
  return next;
}
/** The last run of a job, when it lacked a program and a computer that is there can still say whether it has it. */
function looksOn(view: View, { asks, before }: Job): boolean {
  const last = before.at(-1);
  if (last?.end?.how !== 'lacks' || view.now.awake - (last.ended ?? 0) >= LOOKS_MS) return false;
  const { program } = last.end;
  const kind = asks.on && kindOf(view.line, last.on);
  return view.line.computers.some((one) => one.name !== last.on && (!kind || one.facts.system === kind) && !isSilent(view, one) && !one.facts.programs.some(({ name }) => name === program));
}
/** Says of a job that waits again why it does, once it is known who has the program that was missing. One that is over by then has said it with its end. */
function lackingSaid(view: View): Line {
  const { line } = view;
  if (isLed(line)) return line;
  let next = line;
  for (const job of waitingIn(line.jobs)) {
    const last = job.before.at(-1);
    if (!last || last.end?.how !== 'lacks' || job.notes.some((one) => one.note === 'back' && one.run === last.run)) continue;
    const there_is = whoHas(line, job, last.end.program, last.on);
    if (there_is !== null || !looksOn(view, job)) next = withJob(next, noted(job, { note: 'back', on: last.on, run: last.run, end: last.end, there_is }));
  }
  return next;
}
/** The end of a job that does not wait. Memory for the graphics card is the one reason that comes with it, because whoever typed it can change that. */
function notNow({ view, kept }: Given, job: Job): Over {
  const reasons = reasonsOf(view, job, kept).filter((one) => one.why === 'short-memory' && (one.card || one.brake));
  return { how: 'not-now', ...reasons.length > 0 && { reasons } };
}
function waited(given: Given, now: Moment): Line {
  const { line } = given.view;
  if (isLed(line)) return line;
  const changes = new Map<Job, Job>();
  for (const job of openIn(line.jobs)) {
    if (job.run || job.split) continue;
    const because = whyOf(given, job);
    const { why, on } = because;
    const last = job.waited.at(-1);
    const held = heldNow(given, job, because, now);
    if (last?.why !== why || last.on !== on) changes.set(job, { ...job, held, waited: [...job.waited, { why, on, since: now.awake } satisfies Waited] });
    else if (held !== job.held) changes.set(job, { ...job, held });
  }
  return changes.size === 0 ? line : { ...line, jobs: line.jobs.map((job) => changes.get(job) ?? job) };
}

/**
 * The heart. It takes a line and what has just happened, and gives back the new line and what is to be told. It reaches nothing.
 * Whoever holds the line keeps `state` first and says the tells after that.
 */
export function step(state: Line, happened: Happened, now: Moment, settings: Settings): Step {
  const next = moved(placed(state, settings), happened, now, settings);
  return typeof next === 'string' ? { state, tells: [], refused: next } : follows(state, next, happened, now, settings);
}
/** All that follows from what was said: who ends, who gets a place, what the others wait for, and what is told. */
export function follows(state: Line, next: Line, happened: Happened, now: Moment, settings: Settings, known: ReadonlySet<Mark> = NOBODY): Step {
  const isNew = happened.what === 'meanwhile' && happened.jobs.some(({ run }) => !findRun(state, happened.computer, run.run) && findRun(next, happened.computer, run.run));
  // Before any place is given, so that it can keep one back once it acts.
  let view = viewOf(passed(next, isNew ? happened.computer : null, now, settings, known), now, settings);
  const { line: slowed, changes } = braked(view);
  view = view.of(slowed);
  const { line: judged, changes: lacking } = shortened(view);
  view = view.of(judged);
  view = view.of(sorted(view));
  const before = view.of(lackingSaid(view));
  const given = give(before);
  let line = openIn(given.view.line.jobs).reduce((so, { asks, run }) => run?.on === asks.typed_on ? parted(so, asks.mark, run.on) : so, given.view.line);
  const typed = happened.what === 'handed-in' ? happened.asks.mark : happened.what === 'code-refused' ? happened.mark : null;
  if (typed !== null && !isLed(line)) {
    const job = jobOf(line, typed);
    if (job?.asks.now && !job.over && !job.run && whyOf(given, job).why !== 'code-on-its-way' && !job.split) line = ended(line, job, notNow(given, job), now);
  }
  const all = shadowed(before.line, waited({ ...given, view: given.view.of(line) }, now), now, settings);
  const done = all.jobs === state.jobs ? all : { ...all, changes: all.changes + 1 };
  return { state: done, tells: [...news(state, done, given), ...changes.map((change) => ({ tell: 'brake', to: null, change } as const)), ...lacking.map((change) => ({ tell: 'memory', to: null, change } as const)), ...(isLed(done) ? [] : resortedBetween(state, done, now)).map((change) => ({ tell: 'last-resort', to: null, change } as const)), ...saidBetween(state, done, now.now).map((change) => ({ tell: 'said', to: null, change } as const))], refused: null };
}
export const isDone = ({ over, run }: Job) => over !== null && (run === null || run.gone || run.end !== null);
/** What holds now and did not hold before. */
export function news(before: Line, after: Line, given: Given): readonly Tell[] {
  const [old, view] = [given.view.of(before), given.view.of(after)];
  const tells: Tell[] = [];
  // What stands of a job follows from the job itself and from what the queue or a person said, so the others say nothing new.
  const onlyIn = (its: readonly Job[], theirs: readonly Job[]) => { return its === theirs ? [] : its.filter((job, at) => theirs[at] !== job && !theirs.includes(job)); };
  /** What is told of a share is told of its job. */
  const withWhole = (its: readonly Job[], all: Line) => [...new Set(its.map((job) => job.share ? jobOf(all, job.share.of) ?? job : job))];
  const others = onlyIn(after.jobs, before.jobs);
  const [first, then] = before.queue === after.queue && before.avoids === after.avoids && before.pause === after.pause ? [withWhole(onlyIn(before.jobs, after.jobs), before), withWhole(others, after)] : [before.jobs, after.jobs];
  // A computer hears what the queue orders before it has said anything to its own line.
  const isCalm = then.length === 0 && before.jobs === after.jobs && before.queue === after.queue && before.listens === after.listens;
  const had = new Set(before.computers);
  /** With the one that its group names as `alone`, because that one may say another group or none. */
  const around = (line: Line, name: Name): readonly Computer[] => {
    const its = line.computers.find((one) => one.name === name);
    const head = its && groupHead(line, its);
    return its ? [...besides(line, its), ...head ? [head] : []] : [];
  };
  /** Nothing is said but of its group, its runs and its jobs, and of these nothing is new. */
  const hearsNothing = (name: Name) => {
    const [was, is] = [around(before, name), around(after, name)];
    return was.length === is.length && is.every((one) => had.has(one));
  };
  for (const name of new Set([...after.computers.map((one) => one.name), ...after.of === null ? [] : [after.of], ...then.map(({ asks }) => asks.typed_on)])) {
    if (isCalm && hearsNothing(name)) continue;
    const says = sayings(view, name, () => given.kept, then);
    if (says.length === 0) continue;
    const said = new Set(sayings(old, name, () => [], first).map(({ key }) => key));
    for (const { key, tell } of says) if (!said.has(key)) tells.push(tell());
  }
  for (const job of others) if (isDone(job) && !job.share) { const was = jobOf(before, job.asks.mark); if (!was || !isDone(was)) tells.push({ tell: 'ended', to: null, job, ...job.split && { shares: sharesOf(after, job) } }); }
  return tells;
}

/**
 * All that a computer has to know now, whether it was told before or not: its runs to start and to end, and where each job stands
 * that was typed there. `looks`: for the status. After a restart or a lost answer nobody has to remember what was said.
 */
export const standing = (state: Line, computer: Name, now: Moment, settings: Settings, looks = false): readonly Tell[] => {
  const view = viewOf(state, now, settings);
  // Only what is kept counts, so a place that would be given just now is not told.
  return sayings(view, computer, () => give(view).kept, view.line.jobs, looks).map(({ tell }) => tell());
};
