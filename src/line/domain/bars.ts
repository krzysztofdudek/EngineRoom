// Why a computer does not take a job now.
import type { Name } from '../../shared/domain/texts.ts';
import { waitingIn } from './among.ts';
import { avoidOf } from './by-hand.ts';
import type { Computer } from './computer.ts';
import { QUEUE_KNOWS_WAYS, TYPED_KNOWS_WAYS } from '../../shared/domain/ways.ts';
import { BARS, type Alone, type Bar, type HeldTo, type Job, type Reason, type Run } from './job.ts';
import type { Line } from './line.ts';
import { isLanding } from './order.ts';
import { isForOthers, shutSince } from './places.ts';
import { cameAt, isInTime, isPromised, neverRented, sizeFor } from './rents.ts';
import { HOLDS_MINUTES } from './shortage.ts';
import { isForGood } from './soonest.ts';
import { of, on } from './tuning.ts';
import { asksOfRun, asksOn, programsOf } from './ways.ts';
import { besides, cardFor, ceilingOf, coresFor, countOf, COUNTS, countsFor, coresSpared, forBoth, freeOn, freeThroughout, freeWithin, heldOn, isAged, isEmpty, isInItsTime, isOwn, isQuietFor, isSilent, isSoonerOn, isTypedOn, limitOf, limitsOf, mayGoOnAlone, mayRunThere, noCoresOn, guessesFor, GUESS_MB, insideOf, memoryAwaited, memoryFor, memoryKept, memoryKnown, memoryLeft, memorySpared, minutesFor, once, remaining, runsThere, secondsKnown, slowed, spareOf, stillBeside, stillOn, strangersOn, strangersStillOn, strangerWantsQuietOn, usesOf, usualSeconds, wantsFor, wantsQuietOn, withoutPrograms, type Count, type Held, type View } from './view.ts';

export const isBusy = ({ why }: Reason) => (BARS.busy as readonly string[]).includes(why);
const bar = (computer: Computer, why: Bar): Reason => ({ on: computer.name, why });
const aloneOf = ({ number, asks: { project } }: Job, on: Name, since: number | null): Alone => ({ on, number, project, since });

/** So long the code of a job may be on its way before nobody steps back any more for a computer that waits for it. */
const CODE_MOST_MS = 600_000;
/** So long what a silent computer last said still counts for the others of its group. */
const LATELY_MS = 120_000;
const UPDATE_MS = 600_000;
/** A laptop can wake for a moment and sleep on, so it gets nothing new until it was heard for so long. That it sleeps again is known only a minute later. */
const BACK_MS = 120_000;
/** One look can miss a card, for a while after a wake too. Only a computer that has said for so long that it has none has none. */
const NO_CARD_MS = 180_000;
const isStuck = (view: View, job: Job) => !job.code_here && view.now.awake - job.code_since >= CODE_MOST_MS;
/** What a computer has done with a job that it did not bring to an end. Silence is not among it: a laptop that naps has done nothing to the job. */
const LOST = ['lost', 'no-code', 'no-room', 'no-memory', 'no-docker'];
const timesOn = (job: Job, name: Name, hows: readonly string[]) => job.before.filter((run) => run.on === name && run.end !== null && hows.includes(run.end.how) && !('behind' in run.end) && !('at_queue' in run.end)).length;
export const silentOn = (job: Job, name: Name) => timesOn(job, name, ['silent']);
/** A job that has waited for long takes what it can get. */
const wentSilent = (view: View, job: Job, name: Name) => silentOn(job, name) >= 2 && !isAged(view, job);
/** So long the worker of a job that is over may still have the copy, because it tidies up. */
const LETS_GO_MS = 10_000;
/** Whether the jobs run there that had the copy of its folder when there was no room for a second one. */
function isCopyInUse(view: View, job: Job, { name, there }: Computer): boolean {
  const last = job.before.findLast((run) => run.on === name);
  if (!last?.end || !('behind' in last.end)) return false;
  const { behind } = last.end;
  return view.now.awake - (last.ended ?? 0) < LETS_GO_MS || [...there, ...heldOn(view, name).map((one) => one.run)].some(({ run }) => behind.includes(run));
}
const [PAUSE_MS, PAUSE_MOST_MS] = [5_000, 300_000];
const atQueue = ({ end }: Run) => end && 'at_queue' in end ? end.at_queue : null;
/** Why a job rests whose code the queue itself could not give just now. Each pause is twice the last one, so it waits no longer than that has lasted already. */
export function restsFor({ now }: View, { before }: Job): 'queue-full' | 'code-on-its-way' | null {
  const last = before.at(-1);
  const why = last && atQueue(last);
  if (!why) return null;
  // Code that was gone comes whole the next time, so it rests only when that did not help.
  const times = before.length - 1 - before.findLastIndex((run) => !atQueue(run)) - (why === 'gone' ? 1 : 0);
  if (times < 1 || now.awake - (last.ended ?? 0) >= Math.min(PAUSE_MS * 2 ** (times - 1), PAUSE_MOST_MS)) return null;
  return why === 'full' ? 'queue-full' : 'code-on-its-way';
}
/** Whether whoever runs it there gets the code from the queue. Where it was typed only a share does, or a job whose picture is gone. */
const takesFromQueue = (job: Job, name: Name) => job.asks.typed_on !== name || job.share !== undefined || job.before.some((run) => run.on === name && atQueue(run));
/** It has all else that the job needs. */
export const isForCode = ({ why }: Pick<Reason, 'why'>) => why === 'code-on-its-way' || why === 'queue-full';
const endedOn = (job: Job, name: Name, how: 'not-prepared' | 'lacks') => job.before.find((run) => run.on === name && run.end?.how === how);

/** Compares versions number by number, `10.2` with `9.12`. */
export function isOlder(has: string, least: string) {
  const [mine, theirs] = [has, least].map((text) => (text.match(/\d+/g) ?? []).map(Number)) as [number[], number[]];
  for (const [at, wanted] of theirs.entries()) if ((mine[at] ?? 0) !== wanted) return (mine[at] ?? 0) < wanted;
  return false;
}
function lacking(job: Job, computer: Computer): Reason | null {
  const missed = endedOn(job, computer.name, 'lacks')?.end;
  if (missed?.how === 'lacks') return { on: computer.name, why: 'lacks', program: missed.program, least: null, has: null };
  for (const { name, least } of programsOf(job, computer.facts.system)) {
    const has = computer.facts.programs.find((one) => one.name === name);
    if (name === QUEUE_KNOWS_WAYS) return { on: computer.name, why: 'lacks', program: TYPED_KNOWS_WAYS, least: null, has: null };
    if (has && (has.version === null || (least !== null && isOlder(has.version, least)))) return { on: computer.name, why: 'lacks', program: name, least, has: has.version };
  }
  return null;
}

/** What stands in the way because the computer is rented. Nothing when it is not. */
function rentedBar(view: View, job: Job, computer: Computer): Reason | null {
  const { settings, now } = view;
  const its = settings.rents?.there.get(computer.name);
  if (!its) return null;
  const not = neverRented(view, job);
  if (not === 'too-large') return bar(computer, 'memory');
  if (settings.rents?.in_vain.get(job.asks.mark) === computer.name) return bar(computer, 'rented-in-vain');
  if (not || job.asks.project !== its.project || (its.size === 'default' && sizeFor(settings, job.asks) === 'large')) return bar(computer, 'may-not-go');
  // With fewer cores than it takes it may run so much longer.
  const minutes = Math.ceil(minutesFor(settings, job.asks, computer.name) * wantsFor(view, job.asks, computer) / coresFor(view, job, computer));
  return its.takes && isInTime(view, job, its.goes_at, minutes + its.prepares) ? null : { on: computer.name, why: 'out', since: now.now };
}

/** Whether the job may ever run there: the card of its area, or its project for a rented one. Of any other job that computer hears nothing. */
export function isMeantFor(view: View, job: Job, computer: Computer): boolean {
  const its = view.settings.rents?.there.get(computer.name);
  if (its) return job.asks.project === its.project && neverRented(view, job) === null;
  return isOwn(job) ? isTypedOn(job, computer) : mayRunThere(job.asks, computer);
}

/** The graphics card counts for itself where what is used decides: when only the tuning keeps the cores of a computer from jobs, its card still takes them. */
const takesCard = (view: View, { asks }: Job, { name, facts }: Computer) => asks.gpu && view.settings.rooms?.has(name) === true && facts.cores !== 0;
/** What stands in the way whatever else runs: the job and the computer do not go together, or it is not there. */
export const closed = (view: View, job: Job, computer: Computer): Reason | null => closedBy(view)(job, computer);
/** Each look at a line asks it several times of the same two. */
const closedBy = once((view, _: void) => forBoth((job: Job, computer: Computer) => bars(view, job, computer, false)));
/** `hasCores`: as if the computer gave cores to jobs. */
function bars(view: View, job: Job, computer: Computer, hasCores: boolean): Reason | null {
  const { facts, name } = computer;
  const asks = asksOn(job.asks, facts.system);
  const own = isOwn(job);
  const guest = !isTypedOn(job, computer);
  const its = on(view.settings, name);
  const isRented = view.settings.rents?.there.has(name) ?? false;
  if (asks.system !== 'any' && asks.system !== facts.system) return { on: name, why: 'system', has: facts.system };
  const rented = rentedBar(view, job, computer);
  if (rented && rented.why !== 'out') return rented;
  if (own ? guest : !isRented && !mayRunThere(asks, computer)) return bar(computer, 'may-not-go');
  if (!own) {
    // Without its tools it says no cores, and has them again once somebody has brought the tools.
    if (!hasCores && !takesCard(view, job, computer) && limitOf(view.settings, computer) === 0 && (facts.tools || of(view.settings, name).cores === 0)) {
      const tuned = noCoresOn(view.settings, computer);
      const said: Reason = { on: name, why: 'no-jobs', ...tuned && { tuned } };
      // Nobody waits for an hour that would not help.
      const behind = isForGood(said) ? null : bars(view, job, computer, true);
      return behind && isForGood(behind) ? behind : said;
    }
    if (guest && isForOthers(view.settings, name, asks)) return bar(computer, 'may-not-go');
    if (guest && (facts.of_others === 0 || of(view.settings, name).takes === 'own')) return bar(computer, 'takes-no-others');
  }
  if (asks.needs.arm && !facts.arm) return bar(computer, 'chip');
  if (asks.gpu && !facts.gpu) return bar(computer, computer.no_card_since !== null && view.now.awake - computer.no_card_since >= NO_CARD_MS ? 'gpu' : 'looks-for-card');
  // Only the last runs may bar a computer for good, or one large run would for a long time.
  const memory = memoryFor(view, asks, true, isRented ? runsThere(view, job, computer) : 'last') ?? 0;
  if (facts.memory_mb !== null && facts.memory_mb < memory && view.line.computers.some((one) => one.facts.memory_mb !== null && one.facts.memory_mb >= memory)) return bar(computer, 'memory');
  // An older computer of the same name has lost nothing here.
  const came = isRented ? cameAt(view.settings, name, view.now.now) : -Infinity;
  const counts = ({ end, given_at }: Run) => end?.how !== 'no-docker' || given_at >= came;
  if (timesOn(job.before.every(counts) ? job : { ...job, before: job.before.filter(counts) }, name, LOST) >= 2) return bar(computer, 'lost-twice');
  if (endedOn(job, name, 'not-prepared')) return bar(computer, 'not-prepared');
  // Asked before the programs, because the tools bring some of them.
  if (!facts.tools) return bar(computer, 'no-tools');
  const lacks = lacking(job, computer);
  if (lacks) return lacks;
  if (rented) return rented;
  if (view.line.pause) return { on: name, why: 'out', since: view.line.pause.since };
  const shut = shutSince(view.settings, name);
  if (shut !== null) return { on: name, why: 'out', since: shut };
  // Before whether it is there at all, because its coming back would not help this job.
  const avoid = avoidOf(view.line, asks, name);
  if (avoid) return { on: name, why: 'kept-off', project: avoid.project, until: avoid.until, because: avoid.because };
  const [out] = computer.outs;
  if (out) return { on: name, why: 'out', since: out.since };
  if (isSilent(view, computer)) return { on: name, why: 'silent', since: computer.heard_at };
  // Whoever types there since then is awake with it.
  if (computer.back !== null && (computer.heard ?? 0) - computer.back < BACK_MS && (guest || job.since < computer.back)) return bar(computer, 'just-back');
  if (!own && asks.needs.docker && !facts.docker) return bar(computer, 'docker');
  if (guest && !facts.understands) return bar(computer, 'old-version');
  const shared = lately(view, computer);
  // Nobody else can have it, so it is tried where it was typed.
  const free = Math.min(...shared.map(({ disk_free_mb }) => disk_free_mb ?? Infinity));
  if ((guest || !isStuck(view, job)) && free < its.fullDiskGb * 1024) return bar(computer, 'short-disk');
  if (guest && !isRented && free < its.guestDiskGb * 1024) return { on: name, why: 'only-own-jobs', free_mb: free };
  if (guest && shared.some(({ battery }) => battery)) return bar(computer, 'on-battery');
  if (guest && shared.some(({ hot }) => hot)) return bar(computer, 'hot');
  if (view.line.queue?.silent && facts.group && facts.group.alone !== name) return { on: name, why: 'group-waits', head: null };
  const alone = groupHead(view.line, computer);
  if (alone && alone !== computer && alone.outs.length === 0 && mayGoOnAlone(view, alone)) return { on: name, why: 'group-waits', head: alone.name };
  return null;
}
/** Nothing that ends or comes back would open it. */
export function isClosedForGood(view: View, job: Job, computer: Computer): boolean {
  const reason = closed(view, job, computer);
  return reason !== null && isForGood(reason);
}
/** What it and those with the same processor last said of themselves. They share the memory and the disk too, so one that fell silent a moment ago still counts. */
const lately = once((view, computer: Computer) => besides(view.line, computer).filter((one) => one === computer || (one.heard !== null && view.now.awake - one.heard < LATELY_MS)).map(({ facts }) => facts));
/** Whether it is there for the job, whatever it runs now. Whoever waits for another one, or steps back for it, asks this and nothing else. */
function isThere(view: View, job: Job, computer: Computer): boolean {
  if (isStuck(view, job) && !isTypedOn(job, computer)) return false;
  const reason = closed(view, job, computer);
  // During an update everybody is too old for a while.
  return reason === null || (reason.why === 'old-version' && computer.old_since !== null && view.now.awake - computer.old_since < UPDATE_MS);
}
/** The computer that a job waits for, because it ran the other half of its pair. */
function pairThere(view: View, job: Job): Name | null {
  const on = pairOf(view.line, job)?.run.on;
  return view.line.computers.some((one) => one.name === on && isThere(view, job, one)) ? on ?? null : null;
}
/**
 * Whether it will take the job as soon as it has room, so that another one may step back for it. It asks nobody else, or two that
 * step back for each other would both stand free.
 */
function wouldTake(view: View, job: Job, computer: Computer): boolean {
  if (of(view.settings, computer.name).takes === 'bound' && !job.asks.landing) return false;
  const pair = pairThere(view, job);
  return (pair === null || pair === computer.name) && isThere(view, job, computer);
}
/**
 * No job starts without the memory that it needs, or everything on the computer would get slow. Where the system says that memory is
 * short, none starts beside another one. A computer that is always a little short still runs them one after the other.
 * What nobody has measured of its own words is a guess, and it falls only when runs end: so it holds a job back beside others alone, and not for long,
 * and none that starts now or not at all. `sure`: no guess counts. A job for the graphics card waits for a guess too, whatever it was typed with.
 */
function lacksMemory(view: View, job: Job, computer: Computer, sure = false): Reason | null {
  return leastOf(countsFor(view, job, computer).map((count) => lacksBy(view, job, computer, sure, count)));
}
type Lacks = Extract<Reason, { why: 'short-memory' }>;
/** By one count that lacks nothing it may begin. Else whoever asks hears the one that lacks least. */
function leastOf(all: readonly (Lacks | null)[]): Reason | null {
  const missing = ({ needs_mb, free_mb, card }: Lacks) => (needs_mb ?? 0) + (card?.spare_mb ?? 0) - (free_mb ?? 0);
  return all.reduce((least, one) => least && one && missing(one) < missing(least) ? one : one && least);
}
function lacksBy(view: View, job: Job, computer: Computer, sure: boolean, count: Count): Lacks | null {
  const kept = memoryKept(view, computer);
  const isEmptyThere = isEmpty(view, computer);
  const isSure = sure || job.asks.now || isEmptyThere || isAged(view, job);
  const asks = asksOn(job.asks, computer.facts.system);
  const [awaited, card] = [memoryAwaited(view, job, computer, isSure, count), cardFor(view, asks, computer, count)];
  // Beside a program of the person that leaves nothing there is no room for a job of which nobody knows the memory either.
  const needs = awaited || (kept > 0 ? 1 : 0);
  const isShort = lately(view, computer).some(({ memory_short, memory_spent }) => memory_spent || (memory_short && !isEmptyThere));
  if (needs === 0 && !isShort) return null;
  const left = memoryLeft(view, computer, count);
  const isEnough = needs === 0 || left === null || left >= needs;
  if (isEnough && !isShort) return null;
  const isForPerson = !isEnough && kept > 0 && (memoryLeft(...withoutPrograms(view, computer), count) ?? Infinity) >= needs;
  return { on: computer.name, why: 'short-memory', free_mb: left === null ? null : Math.max(0, Math.round(left + (count === 'now' ? card?.spare_mb ?? 0 : 0))), needs_mb: isEnough ? null : card ? card.takes_mb : memoryKnown(view, asks, isSure) === null ? null : awaited, kept_mb: isForPerson ? Math.round(kept) : null, ...!isEnough && cardThere(view, job, computer, card) };
}
/** That it can never begin there is said only when that is true by each count. */
function cardThere(view: View, { asks }: Job, computer: Computer, card: ReturnType<typeof cardFor>) {
  const { memory_mb } = computer.facts;
  if (!card || card.takes_mb === 0) return {};
  const isTooMuch = memory_mb !== null && COUNTS.every((count) => {
    const its = cardFor(view, asks, computer, count);
    return !!its && its.takes_mb + Math.min(its.spare_mb, spareOf(memory_mb)) > memory_mb;
  });
  return { card: { spare_mb: card.spare_mb, has_mb: isTooMuch ? memory_mb : null, guess: card.guess } };
}
/** Whether there is too little beside what runs that have just begun may still take. That is over in a minute or two, or in five for one on the graphics card, so nothing else may follow from it. */
function lacksBesideGuesses(view: View, job: Job, computer: Computer): Reason | null {
  const guesses = guessesFor(view, job, computer);
  if (guesses.size === 0) return null;
  return leastOf(countsFor(view, job, computer).map((count): Lacks | null => {
    const [known, card] = [memoryFor(view, asksOn(job.asks, computer.facts.system), isAged(view, job), runsThere(view, job, computer, count)), cardFor(view, job.asks, computer, count)];
    const needs = card || known !== null ? memoryAwaited(view, job, computer, isAged(view, job), count) : GUESS_MB;
    const left = memoryLeft(view, computer, count, false, guesses);
    if (needs === 0 || left === null || left >= needs) return null;
    return { on: computer.name, why: 'short-memory', free_mb: Math.max(0, Math.round(left + (count === 'now' ? card?.spare_mb ?? 0 : 0))), needs_mb: card?.takes_mb || known, kept_mb: null, ...cardThere(view, job, computer, card) };
  }));
}
/**
 * While the brake for memory holds, no job starts on the group, whoever typed it and whatever it needs. An exception would fill
 * the memory again that is about to come free, and the brake lets go by itself after `HOLDS_MINUTES`, so nobody waits for ever.
 */
function isBraked(view: View, { name, facts }: Computer): Reason | null {
  const group = facts.group?.name ?? name;
  const its = view.line.shortages.find((one) => one.group === group);
  return its?.held ? { on: name, why: 'short-memory', free_mb: its.free_mb, needs_mb: null, kept_mb: null, brake: { since: its.held.since, minutes: HOLDS_MINUTES } } : null;
}
/** So long a T3 that answers late holds new jobs back at the most. */
const T3_MS = 30 * 60_000;
/**
 * While T3 answers late on a processor nothing new begins there, whatever it needs: somebody waits for it, and more work makes it slower. It ends
 * by itself, and a job that has waited for twice as long as others passes it over.
 */
function isT3Late(view: View, job: Job, computer: Computer): Reason | null {
  if (!view.settings.rooms?.has(computer.name) || isAged(view, job, 2)) return null;
  const { now: { now, awake } } = view;
  const all = besides(view.line, computer);
  const late = all.filter((one) => !isSilent(view, one)).flatMap((one) => (one.t3_late ?? []).map(({ on: where, since }) => ({ on: where === null ? one.name : all.find(({ name }) => name === where)?.name ?? null, left: since + T3_MS - awake }))).filter(({ left }) => left > 0);
  const last = late.reduce<(typeof late)[number] | undefined>((so, one) => so && so.left >= one.left ? so : one, undefined);
  return last ? { on: computer.name, why: 'busy-beside', free: 0, needs: coresFor(view, job, computer), ...usesOf(view, computer), late: { on: last.on, until: now + last.left } } : null;
}
/** Whether nothing but such a guess keeps it from starting there. It is asked last, so then nothing else stands in the way. */
export const waitsForGuess = (view: View, job: Job, computer: Computer, kept: readonly Kept[] = NOBODY): boolean =>
  waitsForMemory(view, job, computer, kept) === 'guess';
/** The same for a guess and for the brake. Both are over soon, so nobody rents a computer for that. */
export const waitsShortly = (view: View, job: Job, computer: Computer, kept: readonly Kept[] = NOBODY): boolean => waitsForMemory(view, job, computer, kept) !== null;
function waitsForMemory(view: View, job: Job, computer: Computer, kept: readonly Kept[]): 'guess' | 'brake' | null {
  const reason = closed(view, job, computer) === null ? busy(view, job, computer, kept) : null;
  if (reason?.why !== 'short-memory' || lacksMemory(view, job, computer) !== null) return null;
  return reason.brake === undefined ? 'guess' : 'brake';
}
/** Since a run ended there the computer has not said what is free now. */
const isStale = ({ line }: View, computer: Computer) => {
  const names = besides(line, computer).map(({ name }) => name);
  return line.jobs.some(({ run, before }) => [...run ? [run] : [], ...before].some(({ on, ended }) => names.includes(on) && ended !== null && ended > (computer.heard ?? 0)));
};
/** Whether other jobs hold what it lacks, or held it at its last word. What anything else holds may not come free all day. */
const jobsHoldMemory = (view: View, job: Job, computer: Computer) => isStale(view, computer) || !isEmpty(view, computer) && COUNTS.some((count) => (memoryLeft(view, computer, count, true) ?? Infinity) >= memoryAwaited(view, job, computer, true, count));
/** Whoever has a lower turn gets the job first. No two step back for each other. */
export const turnOf = (view: View, job: Job, { name, facts }: Computer) => (wentSilent(view, job, name) ? 2 : 0) + (facts.last ? 1 : 0);
/** Another one is there for it, so this one steps back. One that is busy, or lacks the memory for now, is there too, however long that lasts. */
const othersTake = (view: View, job: Job, computer: Computer, isFirst: (one: Computer) => boolean) => view.line.computers.some((one) =>
  one !== computer && isFirst(one) && wouldTake(view, job, one));
const isAhead = (view: View, job: Job, computer: Computer) => (one: Computer) => turnOf(view, job, one) < turnOf(view, job, computer);
/** The same line when everything there is over that ends by itself. Those of its group share the disk, the battery and the heat, but a pause is its own. */
const onceItPasses = once((view, computer: Computer): View => {
  const group = besides(view.line, computer);
  const computers = view.line.computers.map((one) => !group.includes(one) ? one : {
    ...one, facts: { ...one.facts, disk_free_mb: null, battery: false, hot: false }, ...one === computer && { back: null, outs: one.outs.filter(({ until }) => until === null) },
  });
  return view.with({ line: { ...view.line, computers } });
});
/**
 * Whether the computer that is last leaves a job from elsewhere to one that takes none just now, for a reason that passes by itself. That
 * one never waits for the last one in the same way, and a rented one goes away before its disk gets empty. Nor does it while one that is
 * not last has room now: that one takes the job or steps back for the last one, and both would stand free.
 */
export function leavesIt(view: View, job: Job, computer: Computer, kept: readonly Kept[] = NOBODY): boolean {
  if (!computer.facts.last || isTypedOn(job, computer) || othersTake(view, job, computer, isAhead(view, job, computer))) return false;
  if (view.line.computers.some((one) => !one.facts.last && !closed(view, job, one) && !lacksRoom(view, job, one, kept))) return false;
  return view.line.computers.some((one) => {
    if (one.facts.last || view.settings.rents?.there.has(one.name) || !isAhead(view, job, computer)(one)) return false;
    const later = onceItPasses(view, one);
    return later.line.computers.some((its) => its.name === one.name && wouldTake(later, job, its));
  });
}
/** The one of its group that goes on by itself while the queue is silent. */
export const groupHead = (line: Line, computer: Computer) => line.computers.find(({ name }) => name === computer.facts.group?.alone);

/** Of the reasons that something else is over soon, those for which it is worth to keep a computer. */
const KEEPS = ['cores', 'needs-quiet', 'one-at-a-time'];
export function keeps(view: View, job: Job, computer: Computer, reason: Reason | null): boolean {
  // No computer is kept for a guess.
  if (reason?.why === 'short-memory' && !lacksMemory(view, job, computer, true)) return false;
  // An empty one is judged as it is now, so nothing that only seems to pass keeps it empty.
  if (job.asks.alone) return reason !== null && !isEmpty(view, computer) && (KEEPS.includes(reason.why) || reason.why === 'busy-beside' || reason.why === 'short-memory') && onceEmpty(view, job, computer) === null;
  if (reason?.why === 'short-memory') return jobsHoldMemory(view, job, computer);
  if (reason === null || !(KEEPS.includes(reason.why) || (reason.why === 'busy-beside' && isAged(view, job)))) return false;
  // One that has waited for long begins beside anything else than jobs as soon as these are over, but only when that leaves it enough cores.
  return !isAged(view, job) || onceEmpty(view, job, computer)?.why !== 'busy-beside';
}
/** The same line with the average of the memory that others than jobs hold, where it is known, in place of the last look at what is free. */
const evened = (view: View): View => view.with({ line: { ...view.line, computers: view.line.computers.map((one) => one.outside.memory_mb === null ? one : { ...one, facts: { ...one.facts, memory_free_mb: null } }) } });
/** The same line when every run on that processor is over. */
const emptied = once((view, computer: Computer): View => without(evened(view), runsOn(view, besides(view.line, computer))));
/** What would still keep a job waiting there then. */
function onceEmpty(view: View, job: Job, computer: Computer): Reason | null {
  const then = emptied(view, computer);
  return busy(then, job, then.line.computers.find(({ name }) => name === computer.name) ?? computer);
}
/** `within`: seconds until so much is over there that nothing which jobs hold keeps it waiting. */
export type Kept = { readonly job: Job; readonly computer: Computer; readonly within: number };
const NOBODY: readonly Kept[] = [];
export const runsOn = (view: View, all: readonly Computer[]): ReadonlySet<Run> => new Set(all.flatMap(({ name }) => heldOn(view, name).map(({ run }) => run)));
/** The same line without these runs. What they hold of the memory is free again. */
export function without(view: View, runs: ReadonlySet<Run>): View {
  const names = new Set([...runs].map(({ run }) => run));
  const computers = view.line.computers.map((one) => {
    const freed = insideOf(view.line, one).flatMap(({ there }) => there).reduce((sum, { run, memory_mb }) => sum + (names.has(run) ? memory_mb ?? 0 : 0), 0);
    return { ...one, ...one.free_before != null && { free_before: one.free_before + freed }, there: one.there.filter(({ run }) => !names.has(run)), facts: { ...one.facts, memory_free_mb: one.facts.memory_free_mb === null ? null : one.facts.memory_free_mb + freed } };
  });
  return view.with({ line: { ...view.line, computers }, held: new Map([...view.held].map(([name, all]) => [name, all.filter(({ run }) => !runs.has(run))])) });
}
/**
 * When a job for which this computer is kept can start there, in seconds: runs end one after the other, until nothing that they hold
 * keeps it waiting. One that should be over long ago can end at any moment, but it lets nobody in again when it only fills itself.
 */
export function startsWithin(view: View, job: Job, computer: Computer, late = ({ run }: Held) => run.fills ? 0 : view.settings.fillSeconds): number {
  const ends = besides(view.line, computer).flatMap((one) => stillOn(view, one))
    .map((one) => ({ run: one.run, seconds: remaining(view, one) ?? late(one) })).sort((a, b) => a.seconds - b.seconds);
  const over = new Set<Run>();
  const from = job.asks.alone ? evened(view) : view;
  for (const { run, seconds } of ends) {
    over.add(run);
    const then = without(from, over);
    const there = then.line.computers.find(({ name }) => name === computer.name) ?? computer;
    const reason = busy(then, job, there);
    if (job.asks.alone ? reason === null : !keeps(then, job, there, reason)) return seconds;
  }
  // Something else holds it too, and nobody knows for how long.
  return Math.min(ends.at(-1)?.seconds ?? 0, view.settings.fillSeconds);
}
/**
 * How long others may go on beside what keeps a job waiting that wants quiet, in seconds. A run that is late counts for as long again as
 * it is late, and one of which nobody knows how long it takes for as long as it runs already, but neither for longer than its limit
 * leaves it or than `agedMinutes`. One that was let in and is late counts no more, or late ones would let each other in for ever.
 */
export function openWithin(view: View, job: Job, computer: Computer): number {
  const { settings, now } = view;
  return startsWithin(view, job, computer, ({ job: { asks }, run }) => {
    const usual = usualSeconds(view, asksOfRun(view.line, asks, run));
    const runs = (now.awake - (run.begun ?? run.given)) / 1000;
    const left = Math.min(limitsOf(settings, asks, run).minutes * 60 - runs, settings.agedMinutes * 60);
    if (run.fills) return usual === null ? Math.max(0, left) : 0;
    return Math.max(settings.fillSeconds, Math.min(left, runs - (usual ?? 0) * slowed(run)));
  });
}
/** What runs in the person's folder keeps its run while its computer is silent, and nobody knows for how long. It is waited for until its time is over. */
const isWaitedFor = (view: View, job: Job, run: Run) => view.line.computers.every((one) => one.name !== run.on || isInItsTime(view, one, { job, run }));
/** The checks that finished work waits for go one after the other in each project, but the parts of one check go together. */
const isLandingToo = (view: View, { asks, share }: Job, one: Job) => one.asks.mark !== asks.mark && one.over === null && one.asks.project === asks.project && isLanding(view, one) && !(share && (one.share?.of === share.of || one.asks.mark === share.of)) && (asks.tree === null || one.asks.tree !== asks.tree);
/** The landing of its project that runs, and has to be over before this one begins. */
export const landingBefore = (view: View, job: Job): Job | undefined => !isLanding(view, job) ? undefined
  : view.line.jobs.find((one) => one.run !== null && isWaitedFor(view, one, one.run) && isLandingToo(view, job, one));
export const afterLanding = (view: View, job: Job) => landingBefore(view, job) !== undefined;
/** Whether a landing of its project has to come first, running or not. Then nobody knows when this one begins. */
export const isBehindLanding = (view: View, job: Job, before: readonly Job[]) => isLanding(view, job) && (afterLanding(view, job) || before.some((one) => isLandingToo(view, job, one)));
/** Which limit of the computer is reached for a job, beside its cores. `beside`: a job that would run there too. */
function fullFor(view: View, job: Job, computer: Computer, ...beside: readonly Job[]): 'enough-of-others' | 'enough-copies' | null {
  const { asks: { project } } = job;
  const all = [...heldOn(view, computer.name).map((one) => one.job), ...beside];
  if (!isTypedOn(job, computer) && computer.facts.of_others !== null && all.filter((one) => !isTypedOn(one, computer)).length >= computer.facts.of_others) return 'enough-of-others';
  return !isOwn(job) && project !== null && all.filter((one) => !isOwn(one) && one.asks.project === project).length >= on(view.settings, computer.name).copies ? 'enough-copies' : null;
}
/** Beyond the limit for one project only a job begins that is over within so many seconds. Longer ones would keep another project waiting that comes later. */
export const BEYOND_SECONDS = 600;
/** So much room a copy takes with its packages, and so long it may still grow after its run has begun. */
const [COPY_MB, GROWS_MS] = [5 * 1024, 300_000];
/** Whether a job would hold cores for longer than another project should wait for them, or takes them in a pause of other work. */
function holdsCores(view: View, job: Job, computer: Computer): boolean {
  const seconds = secondsKnown(view, asksOn(job.asks, computer.facts.system), true);
  const needs = coresFor(view, job, computer);
  return seconds === null || seconds * wantsFor(view, job.asks, computer) / needs > BEYOND_SECONDS || (needs <= freeOn(view, computer) && needs > freeThroughout(view, computer));
}
/**
 * Whether the limit for one project holds there now: for a job that holds cores which others could want, while the disk has too little room
 * for more copies, or while somebody else waits who could begin there once runs are over. One whose own project has as many jobs there
 * does not count, or both would keep the rest empty for each other. A job for the graphics card holds no cores.
 */
function holdsCopies(view: View, job: Job, computer: Computer): boolean {
  const { line, now, settings } = view;
  if (!job.asks.gpu && holdsCores(view, job, computer)) return true;
  const growing = besides(line, computer).reduce((sum, one) => sum + strangersOn(view, one).length
    + heldOn(view, one.name).filter((held) => !isOwn(held.job) && (held.run.begun === null || now.awake - held.run.begun < GROWS_MS)).length, 1);
  if (lately(view, computer).some(({ disk_free_mb }) => disk_free_mb !== null && disk_free_mb - growing * COPY_MB < on(settings, computer.name).guestDiskGb * 1024)) return true;
  return waitingIn(line.jobs).some((one) => {
    if (one.asks.alone || one.asks.project === job.asks.project || afterLanding(view, one) || !wouldTake(view, one, computer) || fullFor(view, one, computer) === 'enough-copies') return false;
    const reason = onceEmpty(view, one, computer);
    return !reason || isForCode(reason);
  });
}
/** Whether a job there would take the last place that a limit leaves for the one that waits. */
const takesLast = (view: View, job: Job, there: Name, { job: first, computer }: Kept) =>
  there === computer.name && fullFor(view, first, computer) === null && fullFor(view, first, computer, job) !== null;
/**
 * Whether a shorter job may use cores that an older one waits for: only when it is over before enough of them come free. One that wants
 * quiet waits for all of them, so there one of which nobody knows how long it takes may go in too when its limit is over by then.
 */
function mayFill(view: View, job: Job, on: Computer, kept: Kept) {
  const { computer, within, job: { asks: { alone } } } = kept;
  const usual = usualSeconds(view, asksOn(job.asks, on.facts.system)) ?? (alone ? minutesFor(view.settings, job.asks, on.name) * 60 : Infinity);
  // With fewer cores than it takes it runs longer. Reckoned without that, each one would put off the end and let the next one in.
  const seconds = usual * Math.max(1, wantsFor(view, job.asks, on) / coresFor(view, job, on));
  return !takesLast(view, job, on.name, kept) && seconds <= within
    && ((alone && within > view.settings.fillSeconds) || besides(view.line, computer).some((one) => stillOn(view, one).some(({ run }) => !run.fills)));
}
/**
 * Whether a job on another computer of the group takes only what the kept one cannot use anyway: the cores and the memory are not those
 * for which it waits, and it could begin beside this job.
 */
export function isSpared(view: View, job: Job, on: Computer, { job: first, computer: { name } }: Kept): boolean {
  const memory = memoryAwaited(view, job, on, isAged(view, job));
  const [computer] = view.line.computers.filter((one) => one.name === name);
  if (!computer || on.name === name || coresFor(view, job, on) > coresSpared(view, first.asks, computer) || (memory > 0 && memory > memorySpared(view, first, computer))) return false;
  const later = without(view, runsOn(view, besides(view.line, computer)));
  const its = { run: job.asks.mark, mark: job.asks.mark, begun: true, cores: coresFor(view, job, on), alone: job.asks.alone, gpu: job.asks.gpu, most_seconds: 0, core_seconds: null, memory_mb: null };
  const then = later.with({ line: { ...later.line, computers: later.line.computers.map((one) => one.name === on.name ? { ...one, there: [...one.there, its] } : one) } });
  const reason = busy(then, first, then.line.computers.find((one) => one.name === name) ?? computer);
  return reason === null || isForCode(reason);
}
/** Whether it would hold up a place that is kept in its group. `but`: those of which it is known that it does not. */
export const holdsUp = (...its: Parameters<typeof heldUpBy>) => heldUpBy(...its).length > 0;
const heldUpBy = (view: View, job: Job, computer: Computer, kept: readonly Kept[], but: (one: Kept) => boolean = () => false) =>
  kept.filter((one) => one.job !== job && besides(view.line, computer).includes(one.computer) && !but(one) && !isSpared(view, job, computer, one));

/** What nobody has heard of it yet. */
function unheard(job: Job, computer: Computer): Reason | null {
  const { facts } = computer;
  if (computer.heard === null) return bar(computer, 'not-heard-yet');
  if (programsOf(job, facts.system).some((one) => !facts.programs.some(({ name: known }) => known === one.name))) return bar(computer, 'looks-for-program');
  return null;
}
/** Why it leaves the job to another one, whatever room it has itself. */
function stepsBack(view: View, job: Job, computer: Computer, kept: readonly Kept[]): Reason | null {
  const { asks } = job;
  const { facts, name } = computer;
  const { takes } = of(view.settings, name);
  const pair = pairThere(view, job);
  if (pair !== null && pair !== name) return { on: name, why: 'with-its-pair', pair };
  const isBehind = turnOf(view, job, computer) > 0 && othersTake(view, job, computer, isAhead(view, job, computer));
  if (isBehind && wentSilent(view, job, name)) return bar(computer, 'went-silent');
  if (isBehind || (facts.last && isPromised(view, job))) return bar(computer, 'others-can');
  if (leavesIt(view, job, computer, kept)) return bar(computer, 'others-can');
  if (takes === 'bound' && !asks.landing && othersTake(view, job, computer, (one) => !one.facts.last)) return bar(computer, 'only-landings');
  return null;
}
/** What stands in the way until something else is over. */
export const busy = (view: View, job: Job, computer: Computer, kept: readonly Kept[] = NOBODY): Reason | null =>
  leavesOrLacks(view, kept)(job, computer) ?? waitsForMore(view, job, computer, kept);
/** Asked when places are given, and again when it is said what each job waits for. */
const leavesOrLacks = once((view, kept: readonly Kept[]) => forBoth((job: Job, computer: Computer): Reason | null =>
  unheard(job, computer) ?? stepsBack(view, job, computer, kept) ?? lacksRoom(view, job, computer, kept)));
/** On fewer cores than it takes a job begins only where it is over first. */
const waitsForMore = (view: View, job: Job, computer: Computer, kept: readonly Kept[]): Reason | null =>
  isAged(view, job) || !isSoonerOn(view, job, computer) || !isSoonerElsewhere(view, job, computer, kept) ? null
    : cores(view, computer, wantsFor(view, job.asks, computer), freeOn(view, computer), null);
/** Whether another computer has more of its cores now, or is known to have them so soon that the job ends there before it would here. */
function isSoonerElsewhere(view: View, job: Job, computer: Computer, kept: readonly Kept[]): boolean {
  const usualOn = ({ facts }: Computer) => usualSeconds(view, asksOn(job.asks, facts.system));
  const usual = usualOn(computer);
  const slower = (one: Computer, given: number) => wantsFor(view, job.asks, one) / given;
  const here = slower(computer, coresFor(view, job, computer));
  return view.line.computers.some((one) => {
    if (one === computer || closed(view, job, one)) return false;
    const reason = leavesOrLacks(view, kept)(job, one);
    if (reason === null) return slower(one, coresFor(view, job, one)) < here;
    if (reason.why !== 'cores' || usual === null) return false;
    const within = freeWithin(view, one, reason.needs);
    return within !== null && within + (usualOn(one) ?? usual) * slower(one, reason.needs) < usual * here;
  });
}
/** What stands in the way without what it leaves to others: whether the job fits there. */
export function lacksRoom(view: View, job: Job, computer: Computer, kept: readonly Kept[] = NOBODY): Reason | null {
  const { asks } = job;
  const { facts, name } = computer;
  const guest = !isTypedOn(job, computer);
  const { jobs } = of(view.settings, name);
  const held = heldOn(view, name);
  const count = held.length + strangersOn(view, computer).length;
  const group = besides(view.line, computer);
  const isAlone = isEmpty(view, computer);
  const [quiet] = group.flatMap((one) => stillOn(view, one).filter(({ job: { asks: other } }) => other.alone && wantsQuietOn(view.line, other, one.name, computer)));
  const isQuiet = quiet !== undefined || stillBeside(view).some(({ alone }) => alone) || group.some((one) => strangerWantsQuietOn(one, computer) && strangersStillOn(view, one).some(({ alone }) => alone));
  const onCard = asks.gpu ? group.flatMap((one) => stillOn(view, one)).find((other) => other.job.asks.gpu)?.job : undefined;
  const hasCard = () => onCard !== undefined || stillBeside(view).some(({ gpu }) => gpu) || group.some((one) => strangersStillOn(view, one).some(({ gpu }) => gpu));
  const unknown = unheard(job, computer);
  if (unknown) return unknown;
  if (isQuiet || (asks.alone && !isQuietFor(view, asks, computer))) return { on: name, why: 'needs-quiet', alone: quiet ? aloneOf(quiet.job, quiet.run.on, quiet.run.begun_at ?? quiet.run.given_at) : null };
  // As they share a processor they share its card.
  if (asks.gpu && hasCard()) return { on: name, why: 'gpu-busy', ...onCard && { by: onCard.number } };
  const short = lacksMemory(view, job, computer);
  // While the brake holds it says so, because then nothing starts there, however little it needs.
  if (short) return short.why === 'short-memory' && short.card ? short : isBraked(view, computer) ?? short;
  if (count > 0 && !limitOf(view.settings, computer) && !takesCard(view, job, computer)) return bar(computer, 'one-at-a-time');
  const full = fullFor(view, job, computer);
  if (full && (full !== 'enough-copies' || holdsCopies(view, job, computer))) return bar(computer, full);
  if (isCopyInUse(view, job, computer)) return bar(computer, 'copy-in-use');
  const needs = coresFor(view, job, computer);
  // So many jobs at once are all, whatever is free beside them.
  const free = freeOn(view, computer);
  const isByUse = view.settings.rooms?.has(name) === true;
  if (jobs !== undefined && !isByUse && count >= jobs) {
    const most = needs <= free ? null : heldToCores(view, computer, needs);
    return cores(view, computer, needs, 0, needs <= free || most !== null ? { jobs, cores: most } : null);
  }
  // After twice the long wait it starts there alone, or beside something that always runs it never would.
  if (needs > free && !(isAlone && isAged(view, job, 2))) {
    if (needs <= freeOn(view, computer, true) || (isAlone && limitOf(view.settings, computer) === null)) return { on: name, why: 'busy-beside', free, needs, ...usesOf(view, computer) };
    if (limitOf(view.settings, computer)) {
      const most = heldToCores(view, computer, needs);
      return cores(view, computer, needs, free, most === null ? null : { jobs: null, cores: most });
    }
  }
  const up = asks.gpu && (isByUse || facts.cores !== null) ? [] : heldUpBy(view, job, computer, kept, (one) => mayFill(view, job, computer, one));
  const first = up.find((one) => one.job.asks.alone);
  if (up.length > 0) return { on: name, why: 'kept-for-another', alone: first ? aloneOf(first.job, first.computer.name, null) : null, ...up[0] && { by: (first ?? up[0]).job.number } };
  // Last, so that nothing else stands in the way of a job that only waits for one of these three.
  if (!job.code_here && guest) return bar(computer, 'code-on-its-way');
  const rests = restsFor(view, job);
  if (rests && takesFromQueue(job, name)) return bar(computer, rests);
  return isBraked(view, computer) ?? isT3Late(view, job, computer) ?? lacksBesideGuesses(view, job, computer);
}
/** The computer of the last run that was measured under the same name. */
export const pairOf = (line: Line, job: Job): Held | undefined => job.asks.pair === null ? undefined : line.jobs
  .filter((one) => one.asks.mark !== job.asks.mark && one.asks.pair === job.asks.pair && one.asks.project === job.asks.project)
  .flatMap((one): readonly Held[] => (one.run ? [one.run] : one.before.slice(-1)).map((run) => ({ job: one, run }))).sort((a, b) => b.run.given - a.run.given)[0];

/** The cores that the tuning leaves to a computer, when so many as this job needs would be free there without it. */
function heldToCores(view: View, computer: Computer, needs: number): number | null {
  const { cores: most, ...rest } = of(view.settings, computer.name);
  if (view.settings.raised?.has(computer.name) || view.settings.rooms?.has(computer.name)) return null;
  if (most === undefined || computer.facts.cores === null || most >= computer.facts.cores) return null;
  const untuned = view.with({ settings: { ...view.settings, computers: new Map([...view.settings.computers, [computer.name, rest]]) } });
  return needs <= freeOn(untuned, computer) ? most : null;
}
const holdsOn = once((view, computer: Computer) => besides(view.line, computer).flatMap((one) => stillOn(view, one).map(({ job, run }) => ({
  number: job.number, project: job.asks.project, cores: Math.round(countOf(view, one, { job, run }) * 10) / 10, usual_seconds: usualSeconds(view, asksOn(job.asks, one.facts.system)),
  runs_seconds: Math.round((view.now.awake - (run.begun ?? run.given)) / 1000),
}))));
const cores = (view: View, computer: Computer, needs: number, free: number, tuned: HeldTo | null): Reason => ({ on: computer.name, why: 'cores', free, needs, tuned, holds: holdsOn(view, computer) });

/** A job that wants quiet waits for more than the end of the jobs there when anything else holds the memory or the cores that it needs. */
function lasting(view: View, job: Job, computer: Computer, reason: Reason | null): Reason | null {
  if (reason?.why !== 'needs-quiet' || !job.asks.alone || reason.alone) return reason;
  const then = onceEmpty(view, job, computer);
  return then?.why === 'short-memory' || then?.why === 'busy-beside' ? then : reason;
}
/** Whether the cores are there all the same, and only a ceiling keeps jobs from them. */
function capped(view: View, computer: Computer, reason: Reason | null): Reason | null {
  if (reason?.why !== 'cores') return reason;
  const ceiling = ceilingOf(view, computer);
  return ceiling && ceiling.idle >= reason.needs && ceiling.most - ceiling.used < reason.needs ? { ...reason, ceiling } : reason;
}
/** For each computer why it does not take the job now. Those that may ask here and never did are silent. */
export const reasonsOf = (view: View, job: Job, kept: readonly Kept[] = NOBODY): readonly Reason[] => [
  ...view.line.computers.flatMap((computer) => closed(view, job, computer) ?? capped(view, computer, lasting(view, job, computer, busy(view, job, computer, kept))) ?? []),
  ...view.line.expects.map((name): Reason => ({ on: name, why: 'silent', since: null })),
];
