// Who is next.
import type { Name } from '../../shared/domain/texts.ts';
import { projectOf } from './by-hand.ts';
import type { Job, Run } from './job.ts';
import { expectedSeconds, isAged, isWaiting, once, type View } from './view.ts';

const HOUR = 3_600_000;
/** The jobs for whose run a landing waits. */
const withLanding = once(({ line }, _: void) => new Set(line.jobs.flatMap((one) => one.over === null && one.asks.landing ? one.with ?? [] : [])));
export const isLanding = (view: View, job: Job) => job.asks.landing || withLanding(view).has(job.asks.mark);

/** What is not named here belongs to whoever typed it. */
const partyOf = ({ asks }: Job): Name => asks.project ?? asks.typed_on;
/** The seconds of cores that each project has used in the last hour, or will have when what it runs now is over. */
function shares(view: View) {
  const { line, now } = view;
  const used = new Map<Name, number>();
  const add = (job: Job, run: Run | null) => {
    if (!run) return;
    const until = run.ended ?? (run.gone ? run.given : Math.max(now.awake, run.given + expectedSeconds(view, job.asks) * 1000));
    const seconds = Math.max(0, until - Math.max(run.given, now.awake - HOUR)) / 1000;
    used.set(partyOf(job), (used.get(partyOf(job)) ?? 0) + weigh(run.cores, seconds));
  };
  const weigh = (cores: number, seconds: number) => Math.max(1, cores) * seconds;
  for (const job of line.jobs) { for (const run of job.before) add(job, run); add(job, job.run); }
  return { of: (job: Job) => used.get(partyOf(job)) ?? 0, take: (job: Job) => { used.set(partyOf(job), (used.get(partyOf(job)) ?? 0) + weigh(2, expectedSeconds(view, job.asks))); } };
}

/**
 * The same jobs, with a new turn between the projects for each work in parts that has had one. Inside of a project the order stays: a job comes no sooner
 * than one of its project that stands before it. So such a work lets another project in, and none of its own.
 */
function inTurns(jobs: readonly Job[]): readonly Job[] {
  if (!jobs.some(({ turn }) => turn !== undefined)) return jobs;
  const latest = new Map<Name, number>();
  return jobs.map((job) => {
    const at = Math.max(job.turn ?? job.since, latest.get(partyOf(job)) ?? -Infinity);
    latest.set(partyOf(job), at);
    return { job, at };
  }).sort((a, b) => a.at - b.at).map(({ job }) => job);
}
/** All that wait, the next one first. */
export const inOrder = once((view, _: void): readonly Job[] => {
  const { line } = view;
  // Sorting keeps the order in which they came for those that are equal.
  const waiting = line.jobs.filter(isWaiting).sort((a, b) => a.since - b.since);
  if (waiting.length < 2) return waiting;
  const landings = waiting.filter((job) => isLanding(view, job));
  const others = waiting.filter((job) => !landings.includes(job));
  const order = [...inTurns(landings)];

  // Whoever has waited too long has the next turn, but `first` holds inside of a project: such a job takes the turn of an older one.
  const aged = inTurns(others.filter((job) => isAged(view, job)));
  const firsts = others.filter((job) => job.first !== null).sort((a, b) => (b.first ?? 0) - (a.first ?? 0));
  const turns = new Map<Name, Job[]>();
  for (const { asks: { project, typed_on } } of aged) {
    const party = project ?? typed_on;
    if (!turns.has(party)) turns.set(party, [...firsts, ...aged.filter((job) => job.first === null)].filter((job) => partyOf(job) === party));
  }
  for (const job of aged) order.push(...turns.get(partyOf(job))?.splice(0, 1) ?? []);
  order.push(...[...turns.values()].flat());

  const within = (a: Job, b: Job) => (b.first ?? -1) - (a.first ?? -1) || expectedSeconds(view, a.asks) - expectedSeconds(view, b.asks);
  // Behind those that have waited too long, or the jobs of all other projects could stand still for as long as somebody says.
  const { first } = line;
  if (first) { const had = new Set(order); order.push(...others.filter((job) => !had.has(job) && projectOf(job.asks) === first.project).sort(within)); }

  const taken = new Set(order);
  const parties = new Map<Name, Job[]>();
  for (const job of others) if (!taken.has(job)) parties.set(partyOf(job), [...parties.get(partyOf(job)) ?? [], job]);
  for (const jobs of parties.values()) jobs.sort(within);
  const share = shares(view);
  for (;;) {
    let next: Job[] | undefined;
    for (const jobs of parties.values()) if (jobs[0] && (!next?.[0] || share.of(jobs[0]) < share.of(next[0]))) next = jobs;
    const job = next?.shift();
    if (!job) return order;
    share.take(job);
    order.push(job);
  }
});
