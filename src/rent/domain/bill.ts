// What is spent and set aside, and whether one more computer can be paid.
import { ASIDE_MINUTES, type Rents, type Size } from '../../line/offers.ts';
import type { Name } from '../../shared/domain/texts.ts';
import { costOf, costOfAll, dayOf, monthOf, type Limits, type Millionths, type Period, type Spell } from './money.ts';
import type { Around, Computer, State } from './state.ts';

export const MINUTE_MS = 60_000;
/** So long a refused key may be a mistake of the service. */
const KEY_MS = 10 * MINUTE_MS;
/** So many minutes pass before a job begins on a new one: as many as the last ones of its project usually needed. One that was slow says nothing of the next. */
export function asideFor({ took }: State, of: Name | null): number {
  const its = took.flatMap(({ project, minutes }) => project === of ? [minutes] : []).toSorted((a, b) => a - b);
  return its[Math.floor((its.length - 1) / 2)] ?? ASIDE_MINUTES;
}

const spellOf = ({ asked_at, paid_until, per_minute }: Computer): Spell => ({ from: asked_at, to: Math.max(asked_at, paid_until), per_minute });
export type Sum = { readonly spent: Millionths; readonly aside: Millionths };
/** What a time has cost until now, and what else is set aside for it. The higher of the own sum and that of the service counts, and what it told is as old as its answer. */
function sumOf(state: State, within: Period, now: number, isMonth: boolean): Sum {
  const until = { from: within.from, to: Math.min(within.to, now) };
  const all = [...state.went, ...state.computers.map(spellOf)];
  const own = costOfAll(all, until);
  const { billed, grown } = state;
  const since = billed ? costOfAll(all, { ...until, from: Math.max(until.from, billed.at) }) : 0;
  const isBilled = billed !== null && billed.at >= within.from && billed.at < within.to && (billed.ends_at === null || billed.ends_at > billed.at);
  const told = isMonth ? isBilled ? billed.spent + since : 0 : grown?.from === within.from ? grown.spent + since : 0;
  return { spent: Math.max(own, told), aside: costOfAll(state.computers.map(spellOf), { from: Math.max(within.from, now), to: within.to }) };
}
export const monthNow = ({ billed }: State, now: number): Period => monthOf(now, billed?.ends_at ?? null);
export const today = (state: State, now: number): Sum => sumOf(state, dayOf(now), now, false);
export const thisMonth = (state: State, now: number): Sum => sumOf(state, monthNow(state, now), now, true);

/** So long something holds, and `Infinity` of the last one. */
export type Phase<What> = What & { readonly to: number };
/** The time until the month is over, cut where a day begins and where something else holds. */
function* stretches<What>(from: number, over: number, phases: readonly Phase<What>[]): Generator<{ readonly from: number; readonly to: number; readonly isNewDay: boolean; readonly its: What }> {
  for (let at = from; at < over;) {
    const its = phases.find(({ to }) => to > at);
    if (!its) return;
    const to = Math.min(dayOf(at).to, over, its.to);
    yield { from: at, to, isNewDay: at !== from && dayOf(at).from === at, its };
    at = to;
  }
}
/** When the money ends if so much goes on being spent in a millisecond, and which limit ends it. On the days after this one that of the day is whole again. Nothing when a new month comes first. */
export function moneyEnds(state: State, now: number, phases: readonly Phase<{ readonly limits: Limits; readonly rate: number }>[]): { readonly at: number; readonly of: 'day' | 'month' } | null {
  let [day, month] = [today(state, now).spent, thisMonth(state, now).spent];
  for (const { from, to, isNewDay, its: { limits, rate } } of stretches(now, monthNow(state, now).to, phases)) {
    if (isNewDay) day = 0;
    if (rate === 0) continue;
    const [ofDay, ofMonth] = [limits.day - day, limits.month - month];
    const at = from + Math.max(0, Math.min(ofDay, ofMonth)) / rate;
    if (at < to) return { at: Math.round(at), of: ofDay <= ofMonth ? 'day' : 'month' };
    [day, month] = [day + (to - from) * rate, month + (to - from) * rate];
  }
  return null;
}
/** The most that this month can have cost at its end. Nobody can say how fast money goes, so each time may use all that its limits leave. */
export function mostSpent(state: State, now: number, phases: readonly Phase<{ readonly limits: Limits; readonly rents: boolean }>[]): Millionths {
  const { spent, aside } = thisMonth(state, now);
  let [day, month] = [today(state, now).spent, spent];
  for (const { isNewDay, its: { limits, rents } } of stretches(now, monthNow(state, now).to, phases)) {
    if (isNewDay) day = 0;
    const more = rents ? Math.max(0, Math.min(limits.day - day, limits.month - month)) : 0;
    [day, month] = [day + more, month + more];
  }
  return Math.max(month, spent + aside);
}

export type NoMoney = 'money-set-aside' | 'money-of-the-day' | 'money-of-the-month';
/** Whether a computer can be paid from now until then beside all others, in each day and month that this touches. */
export function noMoneyFor(state: State, from: number, to: number, per_minute: Millionths): NoMoney | null {
  const { limits, billed } = state;
  if (!limits) return 'money-of-the-day';
  const one: Spell = { from, to, per_minute };
  let why: NoMoney | null = null;
  for (const at of [from, to - 1]) for (const [limit, within, code] of [[limits.day, dayOf(at), 'money-of-the-day'], [limits.month, monthOf(at, billed?.ends_at ?? null), 'money-of-the-month']] as const) {
    const { spent, aside } = sumOf(state, within, from, code === 'money-of-the-month');
    const cost = Math.ceil(costOf(one, within) - 1e-6);
    if (spent + cost > limit) return code;
    if (spent + aside + cost > limit) why = 'money-set-aside';
  }
  return why;
}
/** The lowest limits with which that could be paid. */
export function leastFor(state: State, from: number, to: number, per_minute: Millionths): Limits {
  const ends_at = state.billed?.ends_at ?? null;
  const least = (within: (at: number) => Period, isMonth: boolean) => Math.max(...[from, to - 1].map((at) => {
    const { spent, aside } = sumOf(state, within(at), from, isMonth);
    return spent + aside + Math.ceil(costOf({ from, to, per_minute }, within(at)) - 1e-6);
  }));
  return { day: least(dayOf, false), month: least((at) => monthOf(at, ends_at), true) };
}
/** What the line hears of it. */
export function paysFor(state: State, { now, offer: { sizes }, tuning: { shut } }: Around): NonNullable<Rents['pays']> | null {
  const { on, limits, stopped, listed_at, billed, pause, wanted } = state;
  // With none wanted no job may step aside for one.
  if (!on || wanted === 0 || shut || !limits || (stopped?.why === 'refuses-key' && now - stopped.since >= KEY_MS)) return null;
  const [day, month] = [today(state, now), thisMonth(state, now)];
  const isKnown = listed_at !== null && billed !== null && stopped === null && now >= (pause?.until ?? 0);
  const minutes = (money: Millionths) => { const of = (size: Size) => Math.max(0, Math.floor(money / sizes[size].per_minute)); return { default: of('default'), large: of('large') }; };
  return {
    now: minutes(isKnown ? Math.min(limits.day - day.spent - day.aside, limits.month - month.spent - month.aside) : 0),
    day: minutes(limits.day - day.spent), month: minutes(limits.month - month.spent), ever: minutes(Math.min(limits.day, limits.month)),
  };
}
/** For so long rented computers have been there in the month of the bill, each counted by itself. */
export function ranThisMonth(state: State, now: number): number {
  const { from, to } = monthNow(state, now);
  return [...state.went, ...state.computers.map(spellOf)].reduce((sum, one) => sum + Math.max(0, Math.min(one.to, to, now) - Math.max(one.from, from)), 0);
}
/** What the last hour has cost. */
export const lastHour = (state: State, now: number): Millionths => costOfAll([...state.went, ...state.computers.map(spellOf)], { from: now - 60 * MINUTE_MS, to: now });
