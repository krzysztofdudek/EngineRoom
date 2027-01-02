// What stands among the jobs of a line. A line keeps each job for a day after its end, so most of them are over, and most moves leave all
// of them as they are. So what is found here is found once for the same list. A list never changes: whoever changes a job makes a new one.
import type { Name } from '../../shared/domain/texts.ts';
import type { Job, Run } from './job.ts';

type Jobs = readonly Job[];
export type Held = { readonly job: Job; readonly run: Run };

/** Works its answer out once for the same list. */
export const onceFor = <List extends readonly unknown[], Answer extends object>(work: (list: List) => Answer) => {
  const known = new WeakMap<List, Answer>();
  return (list: List): Answer => {
    let answer = known.get(list);
    if (!answer) known.set(list, answer = work(list));
    return answer;
  };
};

export const isWaiting = (job: Job) => job.over === null && job.run === null && job.with === null && !job.split;
/** Those that are not over. */
export const openIn = onceFor((jobs: Jobs): Jobs => jobs.filter(({ over }) => over === null));
export const waitingIn = onceFor((jobs: Jobs): Jobs => openIn(jobs).filter(isWaiting));
/** The runs of each computer that hold a place there, those that do not count any more too. */
export const heldIn = onceFor((jobs: Jobs): ReadonlyMap<Name, readonly Held[]> => {
  const held = new Map<Name, Held[]>();
  const note = (job: Job, run: Run) => {
    if (run.gone) return;
    const there = held.get(run.on);
    if (there) there.push({ job, run }); else held.set(run.on, [{ job, run }]);
  };
  for (const job of jobs) {
    for (const run of job.before) note(job, run);
    if (job.run) note(job, job.run);
  }
  return held;
});
