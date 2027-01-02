// Who is next.
import type { Name } from '../../shared/domain/texts.ts';
import { openIn, waitingIn } from './among.ts';
import { projectOf } from './by-hand.ts';
import type { Job, Run } from './job.ts';
import { expectedSeconds, isAged, once, type View } from './view.ts';

const HOUR = 3_600_000;
/** The jobs for whose run a landing waits. */
const withLanding = once(({ line }, _: void) => new Set(openIn(line.jobs).flatMap((one) => one.asks.landing ? one.with ?? [] : [])));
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

/** Whoever came later than this after a part waits for all parts, or newer work would push an old one back again and again. */
const turnOf = ({ settings }: View, { turn, since }: Job) => Math.min(turn ?? since, since + settings.agedMinutes * 60_000);
/** The same jobs, and a work in parts that has had a turn comes behind those that wait since before that. */
const inTurns = (view: View, jobs: readonly Job[]) => jobs.toSorted((a, b) => turnOf(view, a) - turnOf(view, b));
/** Landings of one project go one after the other, so none of them comes sooner than one of its project that stands before it, parts or not. */
function landingsInTurns(view: View, landings: readonly Job[]): readonly Job[] {
  const latest = new Map<Name, number>();
  return landings.map((job) => {
    const turn = Math.max(turnOf(view, job), latest.get(partyOf(job)) ?? -Infinity);
    latest.set(partyOf(job), turn);
    return { job, turn };
  }).sort((a, b) => a.turn - b.turn).map(({ job }) => job);
}
/** All that wait, the next one first. */
export const inOrder = once((view, _: void): readonly Job[] => {
  const { line } = view;
  // Sorting keeps the order in which they came for those that are equal.
  const waiting = waitingIn(line.jobs).toSorted((a, b) => a.since - b.since);
  if (waiting.length < 2) return waiting;
  const landings = waiting.filter((job) => isLanding(view, job));
  const others = waiting.filter((job) => !landings.includes(job));
  const order = [...landingsInTurns(view, landings)];

  // Whoever has waited too long has the next turn, but `first` holds inside of a project: such a job takes the turn of an older one.
  const aged = inTurns(view, others.filter((job) => isAged(view, job)));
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
