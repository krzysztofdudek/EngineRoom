// Gives places to those that wait, and says of the others what they wait for.
import type { Mark, Name } from '../../shared/domain/texts.ts';
import { busy, closed, holdsUp, isBusy, keeps, leavesIt, openWithin, pairOf, reasonsOf, silentOn, runsOn, startsWithin, turnOf, waitsForGuess, without, type Kept } from './bars.ts';
import type { Computer } from './computer.ts';
import type { Job, Note, Reason, Run, Waited } from './job.ts';
import type { Line } from './line.ts';
import { inOrder, isLanding } from './order.ts';
import { mayBeRented } from './rents.ts';
import { coresFor, freeOn, isAged, isInItsTime, isTypedOn, isWaiting, memoryFor, memoryLeft, toldFor, viewOf, wantsFor, type View } from './view.ts';

/** So long a job waits for its code to get to a better computer than the one where it was typed. */
const CODE_MS = 30_000;

export const withJob = (line: Line, job: Job): Line => ({ ...line, jobs: line.jobs.map((one) => one.asks.mark === job.asks.mark ? job : one) });

/** What runs in the person's folder keeps its run while its computer is silent, and nobody knows for how long. It is waited for until its time is over. */
const isWaitedFor = (view: View, job: Job, run: Run) => view.line.computers.every((one) => one.name !== run.on || isInItsTime(view, one, { job, run }));
/** The checks that finished work waits for go one after the other in each project, but the parts of one check go together. */
const afterLanding = (view: View, job: Job) => isLanding(view.line, job) && view.line.jobs.some((one) =>
  one !== job && one.over === null && one.run !== null && isWaitedFor(view, one, one.run) && one.asks.project === job.asks.project && isLanding(view.line, one) && (job.asks.tree === null || one.asks.tree !== job.asks.tree));

const isRentedIn = ({ settings }: View) => ({ name }: Computer) => settings.rents?.there.has(name) ?? false;
function pick(view: View, job: Job, free: readonly Computer[]): Computer | 'wait' | undefined {
  // The sooner a rented one is empty, the less it costs.
  const isRented = isRentedIn(view);
  // Only a guess lets it start where that much is not free. Then one where it is comes first.
  const isTight = (one: Computer) => (memoryLeft(view, one) ?? Infinity) < (memoryFor(view.line, job.asks) ?? 0);
  const [best] = [...free].sort((a, b) =>
    turnOf(view, job, a) - turnOf(view, job, b) || Number(isRented(a)) - Number(isRented(b)) || Number(isTight(a)) - Number(isTight(b)) || silentOn(job, a.name) - silentOn(job, b.name) || Number(isTypedOn(job, a)) - Number(isTypedOn(job, b)) || freeOn(view, b) - freeOn(view, a) || (a.name < b.name ? -1 : 1));
  if (!best || job.code_here || !isTypedOn(job, best) || view.now.awake - job.code_since >= CODE_MS) return best;
  return view.line.computers.some((one) => !one.facts.last && !closed(view, job, one) && busy(view, job, one)?.why === 'code-on-its-way') ? 'wait' : best;
}

function placed(view: View, job: Job, computer: Computer, run: Mark, fills: boolean): Line {
  const { now, line } = view;
  const cores = coresFor(view, job, computer);
  const its: Run = {
    run, on: computer.name, cores, wants: wantsFor(view, job.asks, computer), told: toldFor(view, job.asks, computer, cores), given_at: now.now, given: now.awake,
    begun_at: null, begun: null, ended_at: null, ended: null, heard: false, asked: now.awake, fills, ends: null, end: null, used: null, gone: false,
  };
  const pair = pairOf(line, job);
  const alone: readonly Note[] = pair && pair.run.on !== computer.name ? [{ note: 'without-its-pair', number: pair.job.number, on: pair.run.on }] : [];
  return withJob(line, { ...job, run: its, notes: [...job.notes, ...alone] });
}

export type Given = { readonly view: View; readonly kept: readonly Kept[] };
/** Gives every place that is free now. A job that waits too long, and a landing, keep a computer until they fit. One that wants quiet keeps it only from what would not be over by then. */
export function give(from: View): Given {
  let view = from;
  const kept: Kept[] = [];
  const { queue } = view.line;
  if (view.line.listens !== null || (queue && !queue.silent)) return { view, kept };
  let count = 0;
  // What the queue has given to another computer goes on there.
  const order = inOrder(view).filter(({ asks }) => !queue?.jobs.some(({ mark, on }) => mark === asks.mark && on !== null));
  const isPatient = (job: Job) => job.asks.alone && !isAged(from, job) && !isLanding(from.line, job);
  const serve = (job: Job, takes: (computer: Computer) => boolean) => {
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
    if (best) {
      const fills = holdsUp(view, job, best, kept);
      view = viewOf(placed(view, job, best, `${view.now.key.slice(0, 22)}${(count += 1).toString(36)}` as Mark, fills), view.now, view.settings);
    } else if (isAged(view, job) || isLanding(view.line, job)) {
      // The one where it can start first, or a new one would be kept each time that another has more cores free.
      // It waits for what runs there, so that is over when it begins.
      const isKept = (one: Computer) => kept.some(({ computer }) => computer.name === one.name) || holdsUp(without(view, runsOn(view, [one])), job, one, kept);
      const [soon] = open.filter((one) => !isKept(one) && keeps(view, job, one, busy(view, job, one, kept))).map((computer) => ({ job, computer, within: startsWithin(view, job, computer) }))
        .sort((a, b) => a.within - b.within || freeOn(view, b.computer) - freeOn(view, a.computer));
      if (soon) kept.push(job.asks.alone ? { ...soon, within: openWithin(view, job, soon.computer) } : soon);
    }
  };
  for (const job of order) if (!isPatient(job)) serve(job, () => true);
  // A measurement needs a whole computer, so it takes one that nobody else wants.
  for (const job of order) if (isPatient(job)) serve(job, (computer) => !view.line.jobs.some((one) => isWaiting(one) && !one.asks.alone && !closed(view, one, computer) && !leavesIt(view, one, computer, kept)));
  return { view, kept };
}

const STEPS_BACK: readonly Reason['why'][] = ['others-can', 'went-silent', 'only-landings', 'with-its-pair'];
/** Why it waits, as one code, and the computer that it is about. */
export function whyOf({ view, kept }: Given, job: Job): { readonly why: Waited['why']; readonly on: Name | null } {
  if (view.line.listens !== null) return { why: 'listens', on: null };
  if (job.with !== null || afterLanding(view, job)) return { why: 'after-other-work', on: null };
  const reasons = reasonsOf(view, job, kept);
  const soon = reasons.filter(isBusy);
  // One that only leaves the job to others is not what it waits for.
  const isLeft = soon.every(({ on, why }) => why === 'others-can' && view.line.computers.some((one) => one.name === on && leavesIt(view, job, one, kept)));
  if (reasons.length === view.line.computers.length + view.line.expects.length && isLeft) return { why: soon.length === 0 && mayBeRented(view, job) ? 'no-free-cores' : 'nobody-can', on: null };
  // Those that step back for one without memory wait for it too.
  const short = soon.filter(({ why }) => why === 'short-memory');
  if (short.length > 0 && soon.every(({ why }) => why === 'short-memory' || STEPS_BACK.includes(why))) return { why: 'no-free-memory', on: short.length === 1 ? short[0]?.on ?? null : null };
  if (soon.some(({ why }) => why === 'code-on-its-way') || soon.length === 0) return { why: job.asks.alone ? 'needs-quiet' : 'code-on-its-way', on: null };
  if (job.asks.alone) return { why: 'needs-quiet', on: null };
  if (soon.every(({ why }) => why === 'kept-for-another')) return { why: 'after-other-work', on: null };
  const [only] = soon;
  if (soon.length === 1 && only && view.line.computers.length > 1) return { why: 'one-computer-only', on: only.on };
  return { why: job.asks.system === 'macos' ? 'no-free-mac' : 'no-free-cores', on: null };
}
