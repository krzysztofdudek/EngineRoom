// What the rule by use would have done with each job, while the limits of the settings still decide. It is only for the record: whoever
// judges it reads there how much sooner or later jobs would have begun. No place is given by it.
import { waitingIn } from './among.ts';
import { busy, closed } from './bars.ts';
import { isLed } from './follow.ts';
import { give, withJob } from './give.ts';
import type { ByUse, Job } from './job.ts';
import type { Line, Moment } from './line.ts';
import { isRentedName } from './rents.ts';
import type { Settings } from './tuning.ts';
import { coresFor, isWaiting, settingsFor, viewOf } from './view.ts';

/** Those that wait are looked at no more often, because that is a second whole look at the line. */
const LOOKS_MS = 30_000;
const LATER: ByUse = { from: null, from_at: null, on: null, cores: null };

function allByUse(settings: Settings): Settings {
  const some = new Map([...settings.some].map(([name, { room: _, ...rest }]) => [name, rest]));
  return { ...settings, everywhere: { ...settings.everywhere, room: 'by-use' }, some };
}
/** The jobs that have just got a place, in the order in which they did. */
function justGiven(before: Line, after: Line): readonly Job[] {
  if (before.jobs === after.jobs) return [];
  const had = new Set(before.jobs.flatMap(({ run }) => run ? [run.run] : []));
  const orderOf = ({ run }: Job) => run?.run ?? '';
  return after.jobs.filter(({ run, by_use }) => run && run.given === after.awake && !by_use && !had.has(run.run)).toSorted((a, b) => orderOf(a).length - orderOf(b).length || (orderOf(a) < orderOf(b) ? -1 : 1));
}
/** `before`: the line as it was when places were given in this move. */
export function shadowed(before: Line, after: Line, now: Moment, tuned: Settings): Line {
  if (isLed(after) || after.queue !== null || after.listens !== null || after.computers.length === 0) return after;
  const [given, isDue] = [justGiven(before, after), now.awake - (after.shadow_looked ?? -Infinity) >= LOOKS_MS];
  if (given.length === 0 && !(isDue && waitingIn(after.jobs).some(({ by_use }) => !by_use))) return after;
  const { rooms } = settingsFor(after, now, tuned);
  if (after.computers.every(({ name }) => rooms?.has(name) || isRentedName(name))) return after;
  const settings = allByUse(tuned);
  let [line, next] = [before, after];
  for (const job of given) {
    const view = viewOf(line, now, settings);
    const [waits, computer] = [view.line.jobs.find(({ asks }) => asks.mark === job.asks.mark), view.line.computers.find(({ name }) => name === job.run?.on)];
    if (!waits || !computer) continue;
    const isOpen = (closed(view, waits, computer) ?? busy(view, waits, computer)) === null;
    next = withJob(next, { ...job, by_use: isOpen ? { from: now.awake, from_at: now.now, on: computer.name, cores: coresFor(view, waits, computer) } : LATER });
    line = withJob(line, job);
  }
  if (!isDue || !next.jobs.some((job) => isWaiting(job) && !job.by_use)) return next;
  for (const { asks: { mark }, run } of give(viewOf(next, now, settings)).view.line.jobs) {
    const job = run && next.jobs.find((one) => one.asks.mark === mark);
    if (job && isWaiting(job) && !job.by_use) next = withJob(next, { ...job, by_use: { from: now.awake, from_at: now.now, on: run.on, cores: run.cores } });
  }
  return { ...next, shadow_looked: now.awake };
}
