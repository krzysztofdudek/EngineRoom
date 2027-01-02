// Gives places to those that wait, and says of the others what they wait for.
import type { Mark, Name } from '../../shared/domain/texts.ts';
import { waitingIn } from './among.ts';
import { afterLanding, BEYOND_SECONDS, busy, closed, holdsUp, isBusy, isForCode, keeps, leavesIt, openWithin, pairOf, reasonsOf, silentOn, runsOn, startsWithin, turnOf, waitsForGuess, without, type Kept } from './bars.ts';
import type { Computer } from './computer.ts';
import type { Job, Measured, Note, Reason, Run, Waited } from './job.ts';
import { jobOf } from './life.ts';
import type { Line } from './line.ts';
import { inOrder, isLanding } from './order.ts';
import { mayBeRented } from './rents.ts';
import { commandOf, cut, hadTurn, heirs, howMany, isBesideOthers, shareOf, workOf, type Places, type Work } from './shares.ts';
import { on } from './tuning.ts';
import { asksOfRun } from './ways.ts';
import { coresFor, freeOn, isAged, isSoonerOn, isTypedOn, measuredFor, memoryAwaited, memoryKnown, memoryLeft, remaining, stillOn, toldFor, viewOf, wantsFor, type View } from './view.ts';

const once = <T>(count: () => T) => { let its: { readonly is: T } | null = null; return () => (its ??= { is: count() }).is; };
/** So long a job waits for its code to get to a better computer than the one where it was typed. */
const CODE_MS = 30_000;

export const withJob = (line: Line, job: Job): Line => ({ ...line, jobs: line.jobs.map((one) => one.asks.mark === job.asks.mark ? job : one) });

const isRentedIn = ({ settings }: View) => ({ name }: Computer) => settings.rents?.there.has(name) ?? false;
function pick(view: View, job: Job, free: readonly Computer[]): Computer | 'wait' | undefined {
  // The sooner a rented one is empty, the less it costs.
  const isRented = isRentedIn(view);
  // Only a guess lets it start where that much is not free. Then one where it is comes first.
  const isTight = (one: Computer) => (memoryLeft(view, one) ?? Infinity) < memoryAwaited(view, job, one, false);
  const [best] = [...free].sort((a, b) =>
    turnOf(view, job, a) - turnOf(view, job, b) || Number(isRented(a)) - Number(isRented(b)) || Number(isTight(a)) - Number(isTight(b)) || silentOn(job, a.name) - silentOn(job, b.name) || Number(isTypedOn(job, a)) - Number(isTypedOn(job, b)) || freeOn(view, b) - freeOn(view, a) || (a.name < b.name ? -1 : 1));
  if (!best || job.code_here || !isTypedOn(job, best) || view.now.awake - job.code_since >= CODE_MS) return best;
  // A share takes its code from the queue, also on the computer where the job was typed.
  if (mayShare(job)) return 'wait';
  return view.line.computers.some((one) => !one.facts.last && !closed(view, job, one) && [busy(view, job, one)].some((reason) => reason && isForCode(reason))) ? 'wait' : best;
}

const mayShare = ({ asks: { shares, may_go, runs, alone, pair, gpu }, refused, before, share }: Job) => !!shares && !share && runs === 'copy' && may_go !== 'home' && refused === null && !alone && !gpu && pair === null && !before.some(({ begun }) => begun !== null);
/** What a share is reckoned with until shares of that number have run: what the last runs took, and its part of the time. It waits for no more cores than the whole would on the first computer. */
function guessOf(view: View, job: Job, n: number, work: Work | null, first: Computer): Measured {
  const asks = asksOfRun(view.line, job.asks, { on: first.name });
  const { shares: _, ...whole } = asks;
  const like = { ...whole, command: commandOf(asks, work?.like ?? 1) };
  const known = [like, whole].find((one) => measuredFor(view, one, first.name) !== null);
  return { cores: known ? wantsFor(view, known, first) : null, memory_mb: memoryKnown(view, like) ?? memoryKnown(view, whole), seconds: work && work.seconds / n + work.each, guess: true, ...work && { reckoned: true } };
}
/** Into how many shares it is cut, now that a place for it is free. `null`: it runs as a whole. */
function numberFor(view: View, job: Job, first: Computer, kept: readonly Kept[]): number | null {
  const { shares } = job.asks;
  if (!shares || !mayShare(job) || !job.code_here) return null;
  if (shares.only) return shares.only.n;
  const work = workOf(view.line, asksOfRun(view.line, job.asks, { on: first.name }));
  const most = shares.most;
  const isOpen = (one: Computer) => !closed(view, job, one);
  const { line: over } = without(view, runsOn(view, view.line.computers));
  const emptied = viewOf({ ...over, jobs: over.jobs.filter(({ run }) => run === null) }, view.now, view.settings);
  /** How many shares get a place on each computer, one after the other. */
  const fill = (from: View, kept: readonly Kept[], n: number): ReadonlyMap<Name, number> => {
    const guess = guessOf(view, job, n, work, first);
    let then = from;
    const given = new Map<Name, number>();
    for (let k = 1; k <= most; k += 1) {
      const one = shareOf(job, k, n, `${k}` as Mark, guess);
      const best = pick(then, one, then.line.computers.filter((its) => isOpen(its) && !busy(then, one, its, kept)));
      if (!best || best === 'wait') break;
      const line = { ...then.line, jobs: [...then.line.jobs, one] };
      then = viewOf(placed(then.of(line), one, best, `${k}` as Mark, false), view.now, view.settings);
      given.set(best.name, (given.get(best.name) ?? 0) + 1);
    }
    return given;
  };
  const placesFor = (n: number): Places => {
    const guess = guessOf(view, job, n, work, first);
    const sum = (given: ReadonlyMap<Name, number>) => [...given.values()].reduce((so, one) => so + one, 0);
    const free = fill(view, kept, n);
    const later = view.line.computers.filter(isOpen).flatMap((one) => {
      const needs = coresFor(view, shareOf(job, 1, n, '1' as Mark, guess), one);
      const ends = stillOn(view, one).flatMap((held) => { const seconds = remaining(view, held); return seconds === null || held.run.end ? [] : [{ seconds, cores: held.run.cores }]; }).sort((a, b) => a.seconds - b.seconds);
      let cores = 0;
      return ends.flatMap((its) => { cores += its.cores; const more = Math.floor(cores / needs); cores -= more * needs; return Array.from({ length: more }, () => its.seconds); })
        .slice(0, Math.max(0, on(view.settings, one.name).copies - (free.get(one.name) ?? 0)));
    });
    return { free: sum(free), later, empty: sum(fill(emptied, [], n)) };
  };
  // Only short shares may take more places of a computer than the limit for one project, so there are two counts.
  const [long, short] = [once(() => placesFor(1)), once(() => placesFor(most))];
  const n = howMany(work, most, (seconds) => seconds > BEYOND_SECONDS ? long() : short());
  // The job may have a place that none of its shares gets, and cut up it would wait there.
  return n > 1 && fill(view, kept, n).size > 0 ? n : null;
}

function placed(view: View, job: Job, computer: Computer, run: Mark, fills: boolean): Line {
  const { now, line } = view;
  const cores = coresFor(view, job, computer);
  const its: Run = {
    run, on: computer.name, cores, wants: wantsFor(view, job.asks, computer), told: toldFor(view, job.asks, computer, cores), given_at: now.now, given: now.awake,
    begun_at: null, begun: null, ended_at: null, ended: null, heard: false, asked: now.awake, fills, ends: null, end: null, used: null, gone: false,
    ...cores < wantsFor(view, job.asks, computer) && isSoonerOn(view, job, computer) && { sooner: true },
  };
  const pair = pairOf(line, job);
  const alone: readonly Note[] = pair && pair.run.on !== computer.name ? [{ note: 'without-its-pair', number: pair.job.number, on: pair.run.on }] : [];
  return hadTurn(withJob(line, { ...job, run: its, notes: [...job.notes, ...alone] }), job, now);
}

/** A measurement needs a whole computer, so until it has waited for long it takes one that nobody else wants. */
const isPatient = (view: View, job: Job) => job.asks.alone && !isAged(view, job) && !isLanding(view, job);
const isWanted = (view: View, computer: Computer, kept: readonly Kept[]) => waitingIn(view.line.jobs).some((one) => !one.asks.alone && !closed(view, one, computer) && !leavesIt(view, one, computer, kept));
/** Where a job would begin now, by the rules by which `give` gives places. */
export const freeFor = ({ view, kept }: Given, job: Job): readonly Computer[] => afterLanding(view, job) ? []
  : view.line.computers.filter((one) => !closed(view, job, one) && !(isPatient(view, job) && isWanted(view, one, kept)) && !busy(view, job, one, kept));

export type Given = { readonly view: View; readonly kept: readonly Kept[] };
/** Gives every place that is free now. A job that waits too long, and a landing, keep a computer until they fit. One that wants quiet keeps it only from what would not be over by then. */
export function give(from: View, cuts = 0): Given {
  let view = from;
  let kept: readonly Kept[] = [];
  const { queue } = view.line;
  if (view.line.listens !== null || (queue && !queue.silent)) return { view, kept };
  let [count, next]: [number, View | null] = [0, null];
  // What the queue has given to another computer goes on there.
  const order = inOrder(view).filter(({ asks }) => !queue?.jobs.some(({ mark, on }) => mark === asks.mark && on !== null));
  const serve = (job: Job, takes: (computer: Computer) => boolean, isHeir = false) => {
    if (afterLanding(view, job)) return;
    const open = view.line.computers.filter((one) => !closed(view, job, one) && takes(one));
    const free = open.filter((one) => !busy(view, job, one, kept));
    const best = pick(view, job, free);
    if (best === 'wait') return;
    const isRented = isRentedIn(view);
    // A guess is over in a minute or two, so it sends no job to a rented one that would start at home without it.
    if (best && isRented(best)) {
      const without = pick(view, job, [...free, ...open.filter((one) => !isRented(one) && waitsForGuess(view, job, one, kept))]);
      if (without && without !== 'wait' && !isRented(without)) return;
    }
    const n = best ? numberFor(view, job, best, kept) : null;
    if (best && n !== null) {
      next = view.of(cut(view.line, job, n, best.name, guessOf(view, job, n, workOf(view.line, asksOfRun(view.line, job.asks, { on: best.name })), best), `${view.now.key.slice(0, 19)}${cuts.toString(36)}`, view.now));
      return;
    }
    if (best) {
      const fills = holdsUp(view, job, best, kept);
      view = viewOf(placed(view, job, best, `${view.now.key.slice(0, 20)}${cuts ? `c${cuts.toString(36)}` : view.now.key.slice(20, 22)}${(count += 1).toString(36)}` as Mark, fills), view.now, view.settings);
    } else if ((isHeir || isAged(view, job) || isLanding(view, job)) && !isBesideOthers(view.line, job) && !kept.some(({ job: { share } }) => share && share.of === job.share?.of)) {
      // The one where it can start first, or a new one would be kept each time that another has more cores free.
      // It waits for what runs there, so that is over when it begins.
      const isKept = (one: Computer) => kept.some(({ computer }) => computer.name === one.name) || holdsUp(without(view, runsOn(view, [one])), job, one, kept);
      const [soon] = open.filter((one) => !isKept(one) && keeps(view, job, one, busy(view, job, one, kept))).map((computer) => ({ job, computer, within: startsWithin(view, job, computer) }))
        .sort((a, b) => a.within - b.within || freeOn(view, b.computer) - freeOn(view, a.computer));
      if (soon) kept = [...kept, job.asks.alone ? { ...soon, within: openWithin(view, job, soon.computer) } : soon];
    }
  };
  for (const { of, on } of heirs(view.line)) {
    const there = view.line.computers.find(({ name }) => name === on);
    const job = there && order.find((one) => one.share?.of === of && !closed(view, one, there));
    if (job) serve(job, ({ name }) => name === on, true);
  }
  for (const job of order) if (!isPatient(from, job) && jobOf(view.line, job.asks.mark)?.run === null) {
    serve(job, () => true);
    // Its shares stand in the line now, and each has the place there that its project has left to it.
    if (next) return give(next, cuts + 1);
  }
  for (const job of order) if (isPatient(from, job)) serve(job, (computer) => !isWanted(view, computer, kept));
  return { view, kept };
}

const STEPS_BACK: readonly Reason['why'][] = ['others-can', 'went-silent', 'only-landings', 'with-its-pair'];
export type Because = { readonly why: Waited['why']; readonly on: Name | null; /** Those of the computers, unless it waits for none of them. */ readonly reasons: readonly Reason[] };
/** Why it waits, as one code, and the computer that it is about. */
export function whyOf(given: Given, job: Job): Because {
  const { view, kept } = given;
  if (view.line.listens !== null) return { why: 'listens', on: null, reasons: [] };
  if (job.with !== null || afterLanding(view, job)) return { why: 'after-other-work', on: null, reasons: [] };
  const reasons = reasonsOf(view, job, kept);
  return { ...oneCode(given, job, reasons), reasons };
}
function oneCode({ view, kept }: Given, job: Job, reasons: readonly Reason[]): Omit<Because, 'reasons'> {
  const soon = reasons.filter(isBusy);
  // One that only leaves the job to others is not what it waits for.
  const isLeft = soon.every(({ on, why }) => why === 'others-can' && view.line.computers.some((one) => one.name === on && leavesIt(view, job, one, kept)));
  if (reasons.length === view.line.computers.length + view.line.expects.length && isLeft) return { why: soon.length === 0 && !view.line.pause && mayBeRented(view, job) ? 'no-free-cores' : 'nobody-can', on: null };
  // Those that step back for one without memory wait for it too.
  const short = soon.filter(({ why }) => why === 'short-memory');
  if (short.length > 0 && soon.every(({ why }) => why === 'short-memory' || STEPS_BACK.includes(why))) return { why: 'no-free-memory', on: short.length === 1 ? short[0]?.on ?? null : null };
  if (soon.some(isForCode) || soon.length === 0) return { why: job.asks.alone ? 'needs-quiet' : 'code-on-its-way', on: null };
  if (job.asks.alone) return { why: 'needs-quiet', on: null };
  if (soon.every(({ why }) => why === 'kept-for-another')) return { why: 'after-other-work', on: null };
  const [only] = soon;
  if (soon.length === 1 && only && view.line.computers.length > 1) return { why: 'one-computer-only', on: only.on };
  return { why: job.asks.system === 'macos' ? 'no-free-mac' : 'no-free-cores', on: null };
}
