// How many jobs there were today, and how many there usually are by this hour. What was asked of the record is kept in `Lately`, without a name.
import type { Span } from '../../line/offers.ts';
import type { Name } from '../../shared/domain/texts.ts';
import type { Ended } from './ended.ts';
import { seen, seenJob, type Sees } from './sees.ts';
import type { Whose } from './stands.ts';

/** Fewer days than that, or fewer than that with jobs, say nothing of a usual one. */
export const [DAYS, DAYS_LEAST] = [7, 4];
/** A job of an earlier day. `waited`: until its command began. Nothing when it never did. */
export type Earlier = Whose & { readonly typedAt: number; readonly waited: number | null };
/** `midnight`: the one that began the day on which it was asked. Only days before that are in it. */
export type Lately = { readonly midnight: number; readonly jobs: readonly Earlier[] };
export type Typed = Whose & { readonly typedOn: Name; readonly project: Name | null; readonly typedAt: number };
export type Today = { readonly since: number; readonly jobs: number; readonly byProject: readonly { readonly project: Name; readonly jobs: number }[]; readonly hidden: number; readonly usualByNow: number | null };

/** The same hour by the clock on the wall, so many days ago. */
function daysAgo(at: number, days: number): number { const day = new Date(at); day.setDate(day.getDate() - days); return day.getTime(); }
export function midnightOf(at: number): number { const day = new Date(at); day.setHours(0, 0, 0, 0); return day.getTime(); }
export const latelySince = (now: number): number => daysAgo(midnightOf(now), DAYS);
export const latelyOf = (record: readonly Ended[], now: number): Lately => {
  const [midnight, from] = [midnightOf(now), latelySince(now)];
  return { midnight, jobs: record.filter(({ typedAt }) => typedAt >= from && typedAt < midnight).map(({ typedAt, startedAt, known }) => ({ area: known?.area ?? null, outside: known?.outside ?? 'counts', typedAt, waited: startedAt === null ? null : Math.max(0, startedAt - typedAt) })) };
};
/** Those of each of the last days that had any, up to this hour. */
function byThisHour(jobs: readonly Earlier[], now: number): readonly number[] {
  return Array.from({ length: DAYS }, (_, at) => at + 1).flatMap((days) => {
    const [from, by, to] = [daysAgo(midnightOf(now), days), daysAgo(now, days), daysAgo(midnightOf(now), days - 1)];
    const its = jobs.filter(({ typedAt }) => typedAt >= from && typedAt < to);
    return its.length ? [its.filter(({ typedAt }) => typedAt <= by).length] : [];
  });
}
function middle(all: readonly number[]): number {
  const [sorted, half] = [all.toSorted((a, b) => a - b), all.length / 2];
  return Math.round(((sorted[Math.ceil(half) - 1] ?? 0) + (sorted[Math.floor(half)] ?? 0)) / 2);
}
export function todayFor(sees: Sees, typed: readonly Typed[], lately: Lately | null, now: number): Today {
  const since = midnightOf(now);
  const its = typed.filter(({ typedAt }) => typedAt >= since).map((one) => ({ project: one.project, how: seenJob(sees, one) })).filter(({ how }) => how !== 'untold');
  const named = Map.groupBy(its.flatMap(({ project, how }) => how === 'whole' && project !== null ? [project] : []), (project) => project);
  const days = byThisHour((lately?.jobs ?? []).filter((one) => seen(sees, one) !== 'untold'), now);
  const byProject = [...named].map(([project, all]) => ({ project, jobs: all.length })).toSorted((a, b) => b.jobs - a.jobs || (a.project < b.project ? -1 : 1));
  return { since, jobs: its.length, byProject, hidden: its.length - byProject.reduce((sum, { jobs }) => sum + jobs, 0), usualByNow: days.length < DAYS_LEAST ? null : middle(days) };
}

const MINUTE_MS = 60_000;
/** One after another. After the clock was set back two of them can share some time. */
function apart(pauses: readonly Span[]): readonly Span[] {
  const all: Span[] = [];
  for (const one of pauses.toSorted((a, b) => a.from - b.from)) {
    const last = all.at(-1);
    if (last && one.from <= last.to) all[all.length - 1] = { from: last.from, to: Math.max(last.to, one.to) };
    else all.push(one);
  }
  return all;
}
/** How long something waited in that time. While all work was paused nobody waited for the queue. */
export const waitedIn = ({ from, to }: Span, pauses: readonly Span[]): number => Math.max(0, apart(pauses).reduce((sum, one) => sum - Math.max(0, Math.min(to, one.to) - Math.max(from, one.from)), to - from));
/** When it had waited for so long. */
export function waitedFor(ms: number, from: number, pauses: readonly Span[]): number {
  return apart(pauses).reduce((at, one) => one.to > from && one.from < at ? at + one.to - Math.max(from, one.from) : at, from + ms);
}
/** So long a job waits before that is slow: longer than nine of ten did in the last days, and never less than ten minutes. */
export function slowAfter(lately: Lately | null, pauses: readonly Span[]): number {
  const jobs = lately?.jobs ?? [];
  if (new Set(jobs.map(({ typedAt }) => midnightOf(typedAt))).size < DAYS_LEAST) return 30 * MINUTE_MS;
  const waited = jobs.flatMap((one) => one.waited === null ? [] : [waitedIn({ from: one.typedAt, to: one.typedAt + one.waited }, pauses)]).toSorted((a, b) => a - b);
  return Math.max(10 * MINUTE_MS, waited[Math.ceil(waited.length * 0.9) - 1] ?? 0);
}
