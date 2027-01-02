// When a job is likely to begin. It is said only where measured runs decide it, and nothing else.
import { closed, isBehindLanding, without } from './bars.ts';
import type { Computer } from './computer.ts';
import type { Job, Reason, Run, Starts } from './job.ts';
import { inOrder } from './order.ts';
import { rankOf } from './soonest.ts';
import { asksOfRun } from './ways.ts';
import { besides, freeOn, once, slowed, stillBeside, stillOn, strangersStillOn, type Held, type View } from './view.ts';

/** So many runs of a command have to be measured, and the longest took at most so many times as long as the shortest. */
const [RUNS, APART] = [5, 2];
/** When a run is likely to be over, in the time of the line. Nothing when that cannot be foreseen, or when it should be over already. */
function endOf({ line, now }: View, { job, run }: Held): number | null {
  const asks = asksOfRun(line, job.asks, run);
  const lasted = line.known.find((one) => one.project === asks.project && one.command === asks.command && one.arm === asks.needs.arm && one.system === asks.way)?.lasted ?? [];
  const [least = 0, , middle = 0, , most = 0] = [...lasted].sort((a, b) => a - b);
  if (run.begun === null || run.end || lasted.length < RUNS || most > APART * least) return null;
  const at = run.begun + middle * slowed(run) * 1000;
  return at > now.awake ? at : null;
}

/** What comes free there, run after run, with those that are over by then. Nothing when the end of one cannot be foreseen. */
const freesOn = once((view, computer: Computer): readonly { readonly at: number; readonly after: Starts['after']; readonly free: number }[] | null => {
  const all = besides(view.line, computer);
  if (all.some((one) => strangersStillOn(view, one).length > 0)) return null;
  const ends: { readonly at: number; readonly number: Job['number']; readonly run: Run }[] = [];
  for (const one of all) for (const held of stillOn(view, one)) {
    const at = endOf(view, held);
    if (at === null) return null;
    ends.push({ at, number: held.job.number, run: held.run });
  }
  const over = new Set<Run>();
  return ends.sort((a, b) => a.at - b.at).map(({ at, run }, place) => {
    const then = without(view, over.add(run));
    return { at, after: ends.slice(0, place + 1).map(({ number }) => number), free: freeOn(then, then.line.computers.find(({ name }) => name === computer.name) ?? computer) };
  });
});
/** The first in the line that this computer is open for. */
const firstFor = once((view, computer: Computer) => ({ job: inOrder(view).find((one) => !closed(view, one, computer)) }));

/**
 * `before`: those that stand before it. Nothing for a landing that has another one of its project before it, and nothing unless each computer that is only busy lacks cores alone, no other job stands before this one there, and the end of every run
 * on those processors can be foreseen.
 */
export function startsAbout(view: View, job: Job, reasons: readonly Reason[], before: readonly Job[]): Starts | null {
  if (view.line.listens !== null || job.with !== null || job.asks.alone || stillBeside(view).length > 0 || isBehindLanding(view, job, before)) return null;
  let first: Starts | null = null;
  for (const reason of reasons) {
    if (rankOf(reason) > 2) continue;
    const computer = view.line.computers.find(({ name }) => name === reason.on);
    if (reason.why !== 'cores' || reason.tuned || !computer) return null;
    const next = firstFor(view, computer).job;
    if (next && before.includes(next)) return null;
    const frees = freesOn(view, computer);
    if (!frees) return null;
    const soon = frees.find(({ free }) => free >= reason.needs);
    if (!soon) continue;
    const starts = view.now.now + soon.at - view.now.awake;
    if (!first || starts < first.at) first = { at: starts, after: soon.after };
  }
  return first;
}
