// What held a job, for the record: one row for each change, and few of them.
import type { Because, Given } from './give.ts';
import type { HeldBy, Job } from './job.ts';
import type { Moment } from './line.ts';
import { mayBeRented } from './rents.ts';
import { rankOf, soonest } from './soonest.ts';
import { ceilingOf, coresFor, freeOn, mayRunOn, memoryAwaited, memoryLeft } from './view.ts';

const MOST = 20;
type What = Omit<HeldBy, 'from' | 'from_at'>;
type Row = Pick<What, 'why' | 'on'>;
const NOTHING = { free_cores: null, needs_cores: null, ceiling: null, ceiling_by: null, free_memory_mb: null, needs_memory_mb: null } as const;
const isSame = (a: Row, b: Row) => a.why === b.why && a.on === b.on;

/** A computer that never sees the job is nothing for whoever reads of it, neither its name nor its numbers. */
function whatHolds({ view }: Given, job: Job, { why, on, reasons }: Because): Row {
  const rented = job.asks.project === null ? undefined : view.settings.rents?.there;
  const its = reasons.filter((one) => one.why !== 'may-not-go' && (rented?.get(one.on)?.project === job.asks.project || mayRunOn(job.asks, one.on)));
  const best = soonest(its, job.held?.at(-1)?.on);
  if (reasons.length > 0 && (!best || rankOf(best) === 7) && mayBeRented(view, job)) return { why: 'rented-only', on: null };
  if (best) return { why: best.why, on: best.on };
  return reasons.length > 0 ? { why: 'may-not-go', on: null } : { why, on };
}
function measured({ view }: Given, job: Job, { why, on }: Row): What {
  const computer = view.line.computers.find(({ name }) => name === on);
  if (!computer) return { ...NOTHING, why, on };
  const [free, needs, ceiling] = [memoryLeft(view, computer), memoryAwaited(view, job, computer, false), ceilingOf(view, computer)];
  return {
    why, on, free_cores: Math.floor(freeOn(view, computer)), needs_cores: coresFor(view, job, computer), ceiling: ceiling?.most ?? null, ceiling_by: ceiling?.by ?? null,
    free_memory_mb: free === null ? null : Math.max(0, Math.round(free)), needs_memory_mb: needs === 0 ? null : Math.round(needs),
  };
}
/** Two neighbours become one row with what the longer one says, and first those that together lasted the shortest. */
function joined(rows: readonly HeldBy[], now: number): readonly HeldBy[] {
  const lasted = rows.map(({ from }, at) => (rows[at + 1]?.from ?? now) - from);
  const both = (at: number) => (lasted[at] ?? 0) + (lasted[at + 1] ?? 0);
  let least = 0;
  for (let at = 1; at < rows.length - 1; at += 1) if (both(at) < both(least)) least = at;
  const [a, b] = [rows[least], rows[least + 1]];
  if (!a || !b) return rows;
  const into = (longer: HeldBy, first: HeldBy, then: HeldBy): HeldBy => ({ ...longer, from: first.from, from_at: first.from_at, joined: (first.joined ?? 1) + (then.joined ?? 1) });
  const one = into((lasted[least] ?? 0) >= (lasted[least + 1] ?? 0) ? a : b, a, b);
  const next: HeldBy[] = [];
  for (const row of [...rows.slice(0, least), one, ...rows.slice(least + 2)]) {
    const before = next.at(-1);
    if (before && isSame(before, row)) next.splice(-1, 1, into(before, before, row)); else next.push(row);
  }
  return next;
}

/** The same rows when nothing else holds it than before. */
export function heldNow(given: Given, job: Job, because: Because, now: Moment): readonly HeldBy[] {
  const rows = job.held ?? [];
  const last = rows.at(-1);
  const what = whatHolds(given, job, because);
  // Since a run ended without a result it waits anew.
  if (last && last.why === what.why && last.on === what.on && last.from >= (job.before.at(-1)?.ended ?? 0)) return rows;
  return [...rows.length >= MOST ? joined(rows, now.awake) : rows, { ...measured(given, job, what), from: now.awake, from_at: now.now }];
}
