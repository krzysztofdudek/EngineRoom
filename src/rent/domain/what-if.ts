// What would be so with other limits, another number or with renting switched on. It asks the questions that decide about the next computer, of a state that nobody keeps.
import { leastFor, thisMonth, today, monthNow, MINUTE_MS } from './bill.ts';
import { dayOf, type Limits, type Millionths } from './money.ts';
import type { Around, Sees, State } from './state.ts';
import { mostOf, nextToRent, whyNot } from './step.ts';

/** What a person could set otherwise, each by itself. */
export type Other = { readonly on?: boolean; readonly most?: number; readonly limits?: Limits };
/** What the line would say then. Which jobs could go to a rented computer depends on the state. */
export type SeesWith = (state: State) => Sees;
/** In the way of the next computer. `at_least`: the lowest number that would do, for money in millionths, and `null` for the switch. */
export type Mend = { readonly of: 'on' | 'most' | 'day' | 'month'; readonly at_least: number | null };

const ALL: Limits = { day: Infinity, month: Infinity };

/** Nothing when one comes anyway, when no job needs one, or when something else is in the way too. */
export function mendsOf(state: State, sees: SeesWith, around: Around): readonly Mend[] {
  const { now, offer, tuning } = around;
  const { limits, computers } = state;
  if (!limits) return [];
  const at = (its: State) => {
    const seen = sees(its);
    const next = seen.listens || seen.paused ? undefined : nextToRent(its, seen, around);
    return next && { next, why: whyNot(its, next.to, offer.sizes[next.job.size].per_minute, around) };
  };
  if (at(state)?.why === null) return [];
  const freed = at({ ...state, on: true, until: state.on ? state.until : null, wanted: Infinity, limits: ALL });
  if (!freed || freed.why !== null) return [];
  const least = leastFor(state, now, freed.next.to, offer.sizes[freed.next.job.size].per_minute);
  return [
    ...state.on ? [] : [{ of: 'on', at_least: null } as const], ...computers.length >= mostOf(state, tuning) ? [{ of: 'most', at_least: computers.length + 1 } as const] : [],
    ...least.day > limits.day ? [{ of: 'day', at_least: least.day } as const] : [], ...least.month > limits.month ? [{ of: 'month', at_least: least.month } as const] : [],
  ];
}

/** `ends_at`: when the money ends when as many work as jobs need now. `costs_at_most`: the most that this month can cost, with what is spent. `until`: when it ends, as far as the service has named that. */
export type Expected = { readonly ends_at: number | null; readonly costs_at_most: Millionths | null; readonly until: number | null };
export function expectedWith(state: State, { on, most, limits: other }: Other, sees: SeesWith, around: Around): Expected {
  const { now, offer, tuning } = around;
  const limits = other ?? state.limits;
  const next: State = { ...state, on: on ?? state.on, limits, ...most !== undefined && { wanted: most } };
  const [day, month, its] = [today(next, now), thisMonth(next, now), monthNow(next, now)];
  const until = state.billed?.ends_at == null ? null : its.to;
  // What is spent is not known before the service has said it once.
  if (!limits || state.billed === null) return { ends_at: null, costs_at_most: null, until };
  const wanted = mostOf(next, tuning);
  const cost = (): Millionths => {
    if (on === false || wanted === 0) return month.spent + month.aside;
    let all = month.spent + Math.max(0, limits.day - day.spent);
    for (let at = dayOf(now).to; at < its.to; at = dayOf(at).to) all += limits.day;
    return Math.max(month.spent, Math.min(limits.month, all));
  };
  const there = next.computers.length;
  const waits = sees(next).waits.filter(({ not }) => not === null).length;
  const price = next.computers.reduce((sum, one) => sum + one.per_minute, 0);
  const rate = (there > wanted ? price * wanted / there : price + Math.min(wanted - there, waits) * offer.sizes.default.per_minute) / MINUTE_MS;
  const ends = !next.on || rate === 0 ? [] : ([[limits.day - day.spent, dayOf(now).to], [limits.month - month.spent, its.to]] as const)
    .flatMap(([left, over]) => { const at = now + Math.max(0, left) / rate; return at < over ? [Math.round(at)] : []; });
  return { ends_at: ends.length ? Math.min(...ends) : null, costs_at_most: cost(), until };
}
