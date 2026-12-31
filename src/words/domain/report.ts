// What a report says of the jobs that have ended: who waited for what, and what came to no result.
import type { Name } from '../../shared/domain/texts.ts';
import type { Ended, Waited } from '../../telling/offers.ts';

const MOST_ROWS = 5;
/** What a person would do nothing about is no end without a result. */
const WITHOUT = ['too-long', 'hung', 'did-not-run', 'withdrawn', 'short-disk', 'last-resort'] as const;
type Known = NonNullable<Ended['known']>;
export type Without = (typeof WITHOUT)[number];
type Work = { readonly command: string | null; readonly project: Name };
export type WaitedRow = Work & { readonly seconds: number; readonly what: readonly Pick<Waited, 'why' | 'on' | 'seconds'>[] };
export type AreaReport = {
  readonly area: Name; readonly jobs: number; readonly work_seconds: number; readonly waited_seconds: number;
  readonly waited: readonly WaitedRow[]; readonly others: { readonly count: number; readonly seconds: number };
  readonly without: readonly (Work & { readonly times: number; readonly how: Without; readonly because: Known['because'] })[];
};
/** `hidden` are jobs of which this computer may only know the times. */
export type Report = { readonly areas: readonly AreaReport[]; readonly hidden: { readonly jobs: number; readonly work_seconds: number } };

const sum = (all: readonly number[]) => all.reduce((one, more) => one + more, 0);
function grouped<T>(all: readonly T[], by: (one: T) => string): readonly (readonly [T, ...T[]])[] {
  const groups = new Map<string, [T, ...T[]]>();
  for (const one of all) { const group = groups.get(by(one)); if (group) group.push(one); else groups.set(by(one), [one]); }
  return [...groups.values()];
}
const workOf = ({ command, what, project }: Known): Work => ({ command: command ?? what, project });
const waitOf = ({ waited }: Known) => sum(waited.map(({ seconds }) => seconds));
const ranFor = ({ runs }: Known) => sum(runs.map(({ begunAt, endedAt }) => begunAt === null ? 0 : (endedAt - begunAt) / 1_000));

function areaOf(all: readonly [Known, ...Known[]]): AreaReport {
  const rows = grouped(all, (one) => JSON.stringify(workOf(one))).map((those): WaitedRow => ({
    ...workOf(those[0]), seconds: sum(those.map(waitOf)),
    what: grouped(those.flatMap(({ waited }) => waited), ({ why, on }) => JSON.stringify([why, on])).map((parts) => ({ why: parts[0].why, on: parts[0].on, seconds: sum(parts.map(({ seconds }) => seconds)) }))
      .filter(({ seconds }) => seconds >= 1).toSorted((a, b) => b.seconds - a.seconds),
  })).filter(({ seconds }) => seconds >= 1).toSorted((a, b) => b.seconds - a.seconds);
  // One row more takes no more room than the line that would count it.
  const shown = rows.length > MOST_ROWS + 1 ? rows.slice(0, MOST_ROWS) : rows;
  const rest = rows.slice(shown.length);
  const ends = all.flatMap((one) => { const how = one.lastResort ? 'last-resort' : WITHOUT.find((code) => code === one.how); return how ? [{ ...workOf(one), how, because: one.because }] : []; });
  return {
    area: all[0].area, jobs: all.length, work_seconds: sum(all.map(ranFor)), waited_seconds: sum(all.map(waitOf)), waited: shown, others: { count: rest.length, seconds: sum(rest.map(({ seconds }) => seconds)) },
    without: grouped(ends, (one) => JSON.stringify(one)).map((those) => ({ ...those[0], times: those.length })).toSorted((a, b) => b.times - a.times),
  };
}

/** `project` leaves out all others, and then nobody hears of hidden ones, which may be of any project. */
export function reportOf(all: readonly Ended[], project: Name | null): Report {
  const known = all.flatMap(({ known: one }) => one && (project === null || one.project === project) ? [one] : []);
  const hidden = project === null ? all.filter((one) => one.known === null) : [];
  return {
    areas: grouped(known, ({ area }) => area).map(areaOf).toSorted((a, b) => b.jobs - a.jobs),
    hidden: { jobs: hidden.length, work_seconds: sum(hidden.map(({ startedAt, endedAt }) => startedAt === null ? 0 : (endedAt - startedAt) / 1_000)) },
  };
}
