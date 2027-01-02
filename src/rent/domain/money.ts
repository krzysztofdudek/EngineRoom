// What rented computers cost, and which day and month it counts for.

/** Money, in millionths of its currency, so that a price of a minute is a whole number. */
export type Millionths = number;
/** A rented computer from the moment when it was asked for to the one when it was gone. */
export type Spell = { readonly from: number; readonly to: number; readonly per_minute: Millionths };
export type Period = { readonly from: number; readonly to: number };
/** `null`: any sum. Nobody can set that, because nothing is rented before both are named. */
export type Limits = { readonly day: Millionths; readonly month: Millionths };

const MINUTE_MS = 60_000;
export const costOf = ({ from, to, per_minute }: Spell, within: Period = { from: -Infinity, to: Infinity }): number =>
  Math.max(0, Math.min(to, within.to) - Math.max(from, within.from)) / MINUTE_MS * per_minute;
/** Rounded up, so that no sum is ever told too small. */
export const costOfAll = (spells: readonly Spell[], within?: Period): Millionths => Math.max(0, Math.ceil(spells.reduce((sum, one) => sum + costOf(one, within), 0) - 1e-6));

/** By the clock on the wall of the computer that keeps the queue. */
export const dayOf = (at: number): Period => at >= day.from && at < day.to ? day : day = dayAt(at);
/** Every look at the money asks for the day and the month again, and nearly always for the same ones. */
let day: Period = { from: 0, to: 0 };
function dayAt(at: number): Period {
  const day = new Date(at);
  const from = (more: number) => new Date(day.getFullYear(), day.getMonth(), day.getDate() + more).getTime();
  return { from: from(0), to: from(1) };
}
/** So many months later, at the same hour. The 31st of a month that has none is its last day. */
function monthsLater(at: number, months: number): number {
  const from = new Date(at);
  const last = new Date(from.getFullYear(), from.getMonth() + months + 1, 0).getDate();
  return new Date(from.getFullYear(), from.getMonth() + months, Math.min(from.getDate(), last), from.getHours(), from.getMinutes(), from.getSeconds(), from.getMilliseconds()).getTime();
}
/** The month that the service bills, when it has said when one ends. Otherwise that of the calendar. */
export function monthOf(at: number, ends_at: number | null): Period {
  if (ends_at !== month.ends_at || at < month.its.from || at >= month.its.to) month = { ends_at, its: monthAt(at, ends_at) };
  return month.its;
}
let month: { readonly ends_at: number | null; readonly its: Period } = { ends_at: null, its: { from: 0, to: 0 } };
function monthAt(at: number, ends_at: number | null): Period {
  if (ends_at === null) { const day = new Date(at); return { from: new Date(day.getFullYear(), day.getMonth(), 1).getTime(), to: new Date(day.getFullYear(), day.getMonth() + 1, 1).getTime() }; }
  let months = 0;
  while (monthsLater(ends_at, months) <= at) months += 1;
  while (monthsLater(ends_at, months - 1) > at) months -= 1;
  return { from: monthsLater(ends_at, months - 1), to: monthsLater(ends_at, months) };
}
