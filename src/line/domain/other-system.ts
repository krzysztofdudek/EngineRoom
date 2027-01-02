// A job that waits for a system while no computer with it is on, and the free computers of the other system. Nothing is decided by it.
import type { Kept } from './bars.ts';
import type { Computer } from './computer.ts';
import { freeFor } from './give.ts';
import type { Job, OtherSystem } from './job.ts';
import { shutSince } from './places.ts';
import { isRentedName } from './rents.ts';
import { isOwn, isSilent, isWaiting, limitOf, type View } from './view.ts';

/** One that gives jobs neither cores nor a card only types or keeps the queue. */
const isForJobs = ({ settings }: View, one: Computer) => limitOf(settings, one) !== 0 || one.facts.gpu || !one.facts.tools;
const isOn = (view: View, one: Computer) => !isSilent(view, one) && one.outs.length === 0 && shutSince(view.settings, one.name) === null;

/** Nothing when it would be no help: the other system has to be all that is in the way. */
export function otherSystemFor(view: View, job: Job, kept: readonly Kept[]): OtherSystem | null {
  const { line } = view;
  const { asks } = job;
  // The line of one computer knows nothing of the others.
  if (asks.system === 'any' || isOwn(job) || !isWaiting(job) || line.of !== null || line.listens !== null) return null;
  if (line.computers.some((one) => one.facts.system === asks.system && isForJobs(view, one) && isOn(view, one))) return null;
  const free = freeFor({ view, kept }, { ...job, asks: { ...asks, system: 'any' } }).flatMap(({ name }) => isRentedName(name) ? [] : [name]);
  return free.length > 0 ? { has: asks.system === 'linux' ? 'macos' : 'linux', free } : null;
}
