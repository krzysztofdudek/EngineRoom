// Of a job that has a way for each system, what one computer has to know: the way of its own system, as if there were no other.
import type { Kind } from '../../shared/domain/ways.ts';
import type { Found, JobPart, Work } from './handed.ts';

/** What was typed beside the command holds on each system. */
const withTyped = (way: JobPart, typed: JobPart): JobPart => typed.clean === undefined ? way : { ...way, clean: typed.clean };

/** The same when it has no ways. Nothing of another one is left in it. */
export function foundOn(found: Found, kind: Kind): Found {
  const { on, ...rest } = found;
  const way = on?.[kind];
  return way ? { ...rest, needs: { ...found.needs, programs: way.programs, docker: way.docker }, copy: way.copy, job: withTyped(way.job, found.job) } : found;
}
export function workOn(work: Work, kind: Kind): Work {
  const { on, ...rest } = work;
  const way = on?.[kind];
  return way ? { ...rest, copy: way.copy, job: withTyped(way.job, work.job) } : work;
}
