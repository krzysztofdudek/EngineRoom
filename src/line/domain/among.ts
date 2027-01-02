// What stands among the jobs of a line. A line keeps each job for a day after its end, so most of them are over, and most moves leave all
// of them as they are. So what is found here is found once for the same list. A list never changes: whoever changes a job makes a new one.
import type { Name } from '../../shared/domain/texts.ts';
import type { There } from './computer.ts';
import type { Job, Run } from './job.ts';
import type { Line } from './line.ts';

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

/** The only way to leave jobs out of a line from which somebody is told something: it goes on knowing which runs are theirs. */
export function without(line: Line, isOut: (job: Job) => boolean): Line {
  const those = new Set(line.jobs.filter(isOut));
  if (those.size === 0) return line;
  const { marks = [], runs = [] } = line.left_out ?? {};
  return { ...line, jobs: line.jobs.filter((job) => !those.has(job)), left_out: { marks: new Set([...marks, ...[...those].map(({ asks }) => asks.mark)]), runs: [...runs, ...[...those].flatMap(({ run, before }) => run ? [run, ...before] : before)] } };
}
/** Whose run it is this line cannot say, and nobody is told to end it for that. */
export const isOfLeftOut = ({ left_out: out }: Line, { run, mark }: Pick<There, 'run' | 'mark'>) => out !== undefined && (out.marks.has(mark) || out.runs.some((one) => one.run === run));
