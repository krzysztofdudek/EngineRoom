// What is told of rented computers and their money.
import { isRentedName, NEVER_RENTED, type Line, type NeverRented, type Rentable } from '../../line/offers.ts';
import type { Rented } from '../../rent/offers.ts';
import type { Name } from '../../shared/domain/texts.ts';
import { NOT_RENTED, WHY_NOT_MORE, type NotRented } from './codes.ts';
import type { Money, Unusual } from './stands.ts';

/** What the queue knows of renting. `areas`: those whose card on its computer lets work go there. */
export type Renting = { readonly now: Rented; readonly jobs: readonly Rentable[]; readonly areas: readonly Name[] };

const HOUR_MS = 3_600_000;
const [DOLLAR, TENTH] = [1_000_000, 0.1];
const dollars = (money: number) => money / DOLLAR;

/** Nothing before somebody has set a limit. */
export function moneyOf(line: Line, renting: Renting): Money | null {
  const { limits, on, until, today, month, month_ends, money_ends, why_not, next_cost, must_go, goes_on_at, stopped, there, wanted, ran_month_ms, coming, leaving, empty } = renting.now;
  if (!limits) return null;
  const theirs = line.jobs.flatMap(({ asks: { area, may_go } }) => area !== null && may_go !== 'home' && may_go.rented ? [area] : []);
  const ends = [...until === null ? [] : [until], ...money_ends ? [money_ends.at] : []];
  const busy = new Set(line.jobs.flatMap(({ run }) => run && !run.gone && isRentedName(run.on) ? [run.on] : []));
  const emptyOf = (its: Name) => empty.flatMap(({ name, ...one }) => name === its && !busy.has(name) ? [{ empty: one }] : [])[0];
  return {
    areas: [...new Set([...renting.areas, ...theirs])].toSorted(), on, currency: 'USD',
    works: busy.size,
    spentToday: dollars(today.spent), limitDay: dollars(limits.day), spentMonth: dollars(month.spent), limitMonth: dollars(limits.month),
    endsAt: ends.length ? Math.min(...ends) : null, whyNotMore: WHY_NOT_MORE.find((code) => code === why_not) ?? null,
    more: {
      until, aside: dollars(Math.max(today.aside, month.aside)), monthEnds: month_ends.at, isBilled: month_ends.billed, moneyEnds: money_ends?.at ?? null, moneyOf: money_ends?.of ?? null,
      whyNot: why_not, nextCost: dollars(next_cost), mustGo: must_go, goesOnAt: goes_on_at, stopped: stopped?.why ?? null, stoppedAt: stopped?.since ?? null, isAwaited: renting.jobs.some(({ not }) => not === null), there,
      // To a hundredth, and upwards, so that a short while is not nothing.
      wanted, hoursMonth: Math.ceil(ran_month_ms / (HOUR_MS / 100)) / 100,
      each: there.map((name) => ({ name, state: busy.has(name) ? 'runs' : coming.includes(name) ? 'comes' : 'free', leaves: leaving.includes(name), ...emptyOf(name) })),
    },
  };
}
/** Why each job that waits goes to no rented computer, while there may be any. The codes of `not` are closed, and what fits none of them stands in `never`. */
export const notRentedOf = ({ now, jobs }: Renting): ReadonlyMap<string, { readonly not: NotRented | null; readonly never: NeverRented | null }> =>
  new Map(!now.limits || !now.on || now.wanted === 0 ? [] : jobs.map(({ mark, not: its }) => {
    const not = NOT_RENTED.find((one) => one === its) ?? null;
    return [mark, { not, never: not ? null : NEVER_RENTED.find((one) => one === its) ?? null }];
  }));

export function unusualIn({ now }: Renting, at: number): readonly Unusual[] {
  const { limits, on, stopped, money_ends, month, wanted } = now;
  if (!limits || !on) return [];
  if (stopped) return [{ what: 'renting-stopped', computer: null, since: stopped.since }];
  if (wanted === 0) return [];
  const isNear = money_ends !== null && money_ends.at - at <= HOUR_MS;
  return isNear || limits.month - month.spent <= limits.month * TENTH ? [{ what: 'money-ends', computer: null, since: at }] : [];
}
