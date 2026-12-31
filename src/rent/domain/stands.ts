// How renting stands, for whoever tells of it: what was spent, what still can be, and what keeps the next computer away.
import { asideFor, lastHour, MINUTE_MS, monthNow, ranThisMonth, thisMonth, today, type Sum } from './bill.ts';
import type { Name } from '../../shared/domain/texts.ts';
import { dayOf, type Limits, type Millionths } from './money.ts';
import type { Around, Computer, Sees, State, Stopped } from './state.ts';
import { endOfStay, isComing, mostOf, nextToRent, whyNot, type WhyNot } from './step.ts';

const HOUR_MS = 60 * MINUTE_MS;
const MONEY: readonly WhyNot[] = ['money-set-aside', 'money-of-the-day', 'money-of-the-month'];

export type Rented = {
  /** Nothing before a person has set one. Then nothing can be rented. */
  readonly limits: Limits | null;
  readonly on: boolean; readonly until: number | null; readonly switched: State['switched'];
  /** What all that are there cost in an hour, and when the money ends if they stay. Nothing when there are none, or when a new day or month comes first. */
  readonly price_hour: Millionths; readonly ends_with_these: number | null;
  readonly today: Sum; readonly month: Sum;
  /** `billed`: the service has named this end. Otherwise it is that of the calendar. */
  readonly month_ends: { readonly at: number; readonly billed: boolean };
  /** When the money ends if the last hour goes on like that, or, with one there that never goes for being empty, when all that are there stay. Nothing when a new day or month comes first, or when none is left already. */
  readonly money_ends: { readonly at: number; readonly of: 'day' | 'month' } | null;
  /** What keeps away a computer for the next job, or for one of the usual length when none waits, and what that may cost. */
  readonly why_not: WhyNot | null; readonly next_cost: Millionths;
  /** So many have to go before there is one more. Nothing when that would not help, or when an empty one goes for whoever needs it. */
  readonly must_go: number | null;
  /** When it goes on by itself, so far as that is known. */
  readonly goes_on_at: number | null;
  readonly stopped: Stopped | null;
  /** Those that are there, or may be: the service has not said that they are gone. */
  readonly there: readonly Name[];
  /** So many at once are wanted, and so many milliseconds they have been there in the month of the bill. */
  readonly wanted: number; readonly ran_month_ms: number;
  /** Those of `there` that are not up yet, and those that take nothing new. */
  readonly coming: readonly Name[]; readonly leaving: readonly Name[];
  /** Those that stay empty because the tuning says for how many minutes. `until`: nothing when no end is known. `money_ends`: there is money until then and no longer. */
  readonly empty: readonly { readonly name: Name; readonly project: Name; readonly since: number; readonly until: number | null; readonly minutes: number; readonly money_ends: boolean }[];
};

/** After how many of them, the next to go first, one more can be rented. */
function mustGo(state: State, to: number, per_minute: Millionths, around: Around): number | null {
  const all = state.computers.toSorted((a, b) => a.paid_until - b.paid_until);
  const without = (gone: readonly Computer[]): State => ({
    ...state, computers: all.filter((one) => !gone.includes(one)), went: [...state.went, ...gone.map(({ called, asked_at, per_minute: price }) => ({ called, from: asked_at, to: around.now, per_minute: price }))],
  });
  for (let many = 1; many <= all.length; many += 1) if (whyNot(without(all.slice(0, many)), to, per_minute, around) === null) return many;
  return null;
}

/** `minutes`: the limit of a job that says none. */
export function rentedNow(state: State, sees: Sees, around: Around, minutes: number): Rented {
  const { now, offer, tuning } = around;
  const { on, until, limits, stopped, pause, computers, billed } = state;
  const [day, month, its] = [today(state, now), thisMonth(state, now), monthNow(state, now)];
  const paid = nextToRent(state, sees, around);
  const next = paid ?? nextToRent(state, sees, around, Infinity);
  const [to, per_minute] = next ? [next.to, offer.sizes[next.job.size].per_minute] : [now + (minutes + asideFor(state, null)) * MINUTE_MS, offer.sizes.default.per_minute];
  const stands = whyNot(state, to, per_minute, around);
  // Neither midnight nor one that goes brings enough for it.
  const why_not = !paid && next && (stands === null || MONEY.includes(stands)) ? 'over-the-limit' : stands;
  const free = computers.flatMap((one) => one.phase === 'up' && one.idle_since !== null && one.passed_since === null ? [{ one, since: one.idle_since }] : []);
  const { emptyMinutes } = tuning;
  const empty = emptyMinutes === null ? [] : free.map(({ one, since }) => ({ name: one.name, project: one.project, since, minutes: emptyMinutes, ...endOfStay(state, one, since, around) }));
  const staying = computers.filter(({ phase }) => phase !== 'empties' && phase !== 'goes').reduce((sum, one) => sum + one.per_minute, 0);
  const rate = emptyMinutes === 0 && free.length ? staying / MINUTE_MS : lastHour(state, now) / HOUR_MS;
  const price = computers.reduce((sum, one) => sum + one.per_minute, 0);
  const endOf = (rate: number): readonly { readonly at: number; readonly of: 'day' | 'month' }[] => !limits || rate === 0 ? [] : ([['day', limits.day - day.spent, dayOf(now).to], ['month', limits.month - month.spent, its.to]] as const)
    .flatMap(([of, left, over]) => { const at = now + Math.max(0, left) / rate; return left > 0 && at < over ? [{ at: Math.round(at), of }] : []; }).toSorted((a, b) => a.at - b.at);
  // Without money for one minute more each goes when what is set aside for it is over.
  const isSpent = limits !== null && (limits.day <= day.spent || limits.month <= month.spent);
  const ends_with_these = computers.length === 0 ? null : isSpent ? Math.max(...computers.map(({ paid_until }) => paid_until)) : endOf(price / MINUTE_MS)[0]?.at ?? null;
  const ends = !on || state.wanted === 0 || stopped ? [] : endOf(rate);
  const isUsedUp = why_not === 'money-of-the-day' || why_not === 'money-of-the-month';
  const goesOn = { 'money-of-the-day': dayOf(now).to, 'money-of-the-month': its.to, pause: pause?.until ?? null, 'starts-of-the-day': pause?.until ?? null } as const;
  const goes_on_at = why_not && why_not in goesOn ? goesOn[why_not as keyof typeof goesOn] : null;
  return {
    limits, on, until, switched: state.switched, price_hour: price * 60, ends_with_these, today: day, month, month_ends: { at: its.to, billed: billed?.ends_at != null }, money_ends: isUsedUp ? null : ends[0] ?? null,
    why_not, next_cost: Math.ceil((to - now) / MINUTE_MS * per_minute - 1e-6), must_go: (why_not === 'money-set-aside' || why_not === 'most-at-once') && (!free.length || state.starts_left === 0) ? mustGo(state, to, per_minute, around) : null,
    goes_on_at: goes_on_at !== null && until !== null && goes_on_at >= until ? null : goes_on_at, stopped, there: computers.map(({ name }) => name),
    wanted: mostOf(state, around.tuning), ran_month_ms: ranThisMonth(state, now),
    coming: computers.filter(isComing).map(({ name }) => name), leaving: computers.filter(({ phase }) => phase === 'empties' || phase === 'goes').map(({ name }) => name),
    empty,
  };
}
