// A job that its computer has ended because it had hardly any memory and disk left.
import type { Name } from '../../shared/domain/texts.ts';
import type { Job, LastResort, Run } from './job.ts';
import type { Line, Moment } from './line.ts';

/** The computer or the group on which one was ended, for whoever looks after it. */
export type Resorted = LastResort & { readonly group: Name; readonly at: number };

const groupOf = (line: Line, name: Name): Name => line.computers.find((one) => one.name === name)?.facts.group?.name ?? name;
/** The runs of these jobs that ended so, each with what its computer said of it. */
export const resortedIn = (jobs: readonly Job[]): readonly { readonly run: Run; readonly its: LastResort }[] =>
  jobs.flatMap(({ run, before }) => [...before, ...run ? [run] : []]).flatMap((run) => run.end && 'last_resort' in run.end && run.end.last_resort ? [{ run, its: run.end.last_resort }] : []);
/** Those of which this line has just heard. */
export function resortedBetween(before: Line, after: Line, now: Moment): readonly Resorted[] {
  if (before.jobs === after.jobs) return [];
  const those = new Set(before.jobs);
  const all = resortedIn(after.jobs.filter((one) => !those.has(one)));
  if (all.length === 0) return [];
  const old = new Set(resortedIn(before.jobs).map(({ run }) => run.run));
  return all.flatMap(({ run, its }) => old.has(run.run) ? [] : [{ ...its, group: groupOf(after, run.on), at: run.ended_at ?? now.now }]);
}
