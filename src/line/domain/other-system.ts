// A job that waits for a system while no computer with it is on, and the free computers of the other system. Nothing is decided by it.
import { closed, type Kept } from './bars.ts';
import type { Computer } from './computer.ts';
import { freeFor } from './give.ts';
import type { Job, OtherSystem } from './job.ts';
import { shutSince } from './places.ts';
import { isRentedName } from './rents.ts';
import { isForGood } from './soonest.ts';
import { isOwn, isSilent, isWaiting, limitOf, noCoresOn, type View } from './view.ts';

/** One that gives jobs neither cores nor a card only types or keeps the queue. One whose cores come back at an hour, or with its tools, is for jobs. */
function isForJobs({ settings }: View, one: Computer) {
  const tuned = noCoresOn(settings, one);
  return limitOf(settings, one) !== 0 || one.facts.gpu || (tuned ? tuned.until !== null : !one.facts.tools);
}
/** A rented one is there for one project and goes at an hour, so for any other job, or a longer one, it is as if it were not there. */
function mayTake(view: View, job: Job, one: Computer) {
  const bar = isRentedName(one.name) ? closed(view, job, one) : null;
  return bar === null || (bar.why !== 'out' && !isForGood(bar));
}
const isOn = (view: View, one: Computer) => !isSilent(view, one) && one.outs.length === 0 && shutSince(view.settings, one.name) === null;

/** Nothing when it would be no help: the other system has to be all that is in the way. */
export function otherSystemFor(view: View, job: Job, kept: readonly Kept[]): OtherSystem | null {
  const { line } = view;
  const { asks } = job;
  // The line of one computer knows nothing of the others.
  if (asks.system === 'any' || isOwn(job) || !isWaiting(job) || line.of !== null || line.listens !== null) return null;
  if (line.computers.some((one) => one.facts.system === asks.system && isForJobs(view, one) && isOn(view, one) && mayTake(view, job, one))) return null;
  // A share that was red runs again on its system alone, and nobody has typed that.
  if (job.share && line.jobs.some((one) => one.asks.mark === job.share?.of && one.asks.system === 'any')) return null;
  // What its way on the other system needs was not handed in, because the other one was typed.
  const { on, ...plain } = asks;
  const other: Job = on ? { ...job, also_needs: [], asks: { ...plain, system: 'any', needs: { ...asks.needs, programs: [], docker: false } } } : { ...job, asks: { ...asks, system: 'any' } };
  const free = freeFor({ view, kept }, other).flatMap(({ name }) => isRentedName(name) ? [] : [name]);
  return free.length > 0 ? { has: asks.system === 'linux' ? 'macos' : 'linux', free } : null;
}
