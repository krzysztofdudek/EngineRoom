// When a job is likely to begin. It is said only where measured runs decide it, and nothing else.
import { closed, isBehindLanding, without } from './bars.ts';
import type { Job, Reason, Run, Starts } from './job.ts';
import { rankOf } from './soonest.ts';
import { besides, freeOn, isWaiting, slowed, stillBeside, stillOn, strangersStillOn, type Held, type View } from './view.ts';

/** So many runs of a command have to be measured, and the longest took at most so many times as long as the shortest. */
const [RUNS, APART] = [5, 2];
/** When a run is likely to be over, in the time of the line. Nothing when that cannot be foreseen, or when it should be over already. */
function endOf({ line, now }: View, { job: { asks }, run }: Held): number | null {
  const lasted = line.known.find((one) => one.project === asks.project && one.command === asks.command && one.arm === asks.needs.arm)?.lasted ?? [];
  const [least = 0, , middle = 0, , most = 0] = [...lasted].sort((a, b) => a - b);
  if (run.begun === null || run.end || lasted.length < RUNS || most > APART * least) return null;
  const at = run.begun + middle * slowed(run) * 1000;
  return at > now.awake ? at : null;
}

/**
 * `before`: those that stand before it. Nothing for a landing that has another one of its project before it, and nothing unless each computer that is only busy lacks cores alone, no other job stands before this one there, and the end of every run
 * on those processors can be foreseen.
 */
export function startsAbout(view: View, job: Job, reasons: readonly Reason[], before: readonly Job[]): Starts | null {
  if (view.line.listens !== null || job.with !== null || job.asks.alone || stillBeside(view).length > 0 || isBehindLanding(view, job, before)) return null;
  const busy = reasons.filter((one) => rankOf(one) <= 2);
  let first: Starts | null = null;
  for (const reason of busy) {
    const computer = view.line.computers.find(({ name }) => name === reason.on);
    if (reason.why !== 'cores' || reason.tuned || !computer || before.some((one) => isWaiting(one) && !closed(view, one, computer))) return null;
    const all = besides(view.line, computer);
    if (all.some((one) => strangersStillOn(view, one).length > 0)) return null;
    const ends: { readonly at: number; readonly number: Job['number']; readonly run: Run }[] = [];
    for (const one of all) for (const held of stillOn(view, one)) {
      const at = endOf(view, held);
      if (at === null) return null;
      ends.push({ at, number: held.job.number, run: held.run });
    }
    const [after, over]: [Job['number'][], Set<Run>] = [[], new Set()];
    for (const { at, number, run } of ends.sort((a, b) => a.at - b.at)) {
      after.push(number);
      over.add(run);
      const then = without(view, over);
      if (freeOn(then, then.line.computers.find(({ name }) => name === reason.on) ?? computer) < reason.needs) continue;
      const starts = view.now.now + at - view.now.awake;
      if (!first || starts < first.at) first = { at: starts, after };
      break;
    }
  }
  return first;
}
