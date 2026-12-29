// What somebody types about rented computers, and what the queue is asked then.
import { SIZE_MOST, type RentOrder } from '../../talk/offers.ts';

export type RentTyped =
  /** Money in millionths of a dollar. */
  | { readonly do: 'limit'; readonly day: number; readonly month: number }
  /** `until` is an hour on the wall, in minutes since midnight. */
  | { readonly do: 'on'; readonly until: number | null }
  | { readonly do: 'off'; readonly now: boolean }
  | { readonly do: 'size'; readonly most: number };


const CENT = 10_000;
/** `6`, `6.00` or `$6`. */
function money(text: string | undefined): number | undefined {
  const [, whole, part = ''] = /^\$?(\d{1,6})(?:\.(\d{1,2}))?$/.exec(text ?? '') ?? [];
  return whole === undefined ? undefined : (Number(whole) * 100 + Number(part.padEnd(2, '0'))) * CENT;
}
/** `18:00`, `9:30` or `18`. */
function hour(text: string | undefined): number | undefined {
  const [, hours, minutes = '0'] = /^([01]?\d|2[0-3])(?::([0-5]\d))?$/.exec(text ?? '') ?? [];
  return hours === undefined ? undefined : Number(hours) * 60 + Number(minutes);
}
/** Nothing when it is no such command, and `null` when somebody only asks. */
export function rentTyped(words: readonly string[]): RentTyped | null | undefined {
  const [what, first, second, ...more] = words;
  if (what === undefined) return null;
  if (more.length) return undefined;
  if (what === 'limit') {
    const [day, month] = [money(first), money(second)];
    return day === undefined || month === undefined ? undefined : { do: what, day, month };
  }
  if (what === 'off') return first === undefined ? { do: what, now: false } : first === '--now' && second === undefined ? { do: what, now: true } : undefined;
  if (what === 'size') return /^\d{1,3}$/.test(first ?? '') && second === undefined && Number(first) <= SIZE_MOST ? { do: what, most: Number(first) } : undefined;
  if (what !== 'on') return undefined;
  if (first === undefined) return { do: what, until: null };
  const until = first === '--until' ? hour(second) : first.startsWith('--until=') && second === undefined ? hour(first.slice('--until='.length)) : undefined;
  return until === undefined ? undefined : { do: what, until };
}
/** An hour that is over today is that of tomorrow. */
export function rentOrder(typed: RentTyped, now: number): RentOrder {
  if (typed.do === 'limit') return { ...typed, key: null };
  if (typed.do === 'off' || typed.do === 'size') return typed;
  const { do: on, until } = typed;
  if (until === null) return { do: on, until };
  const day = new Date(now);
  const at = (days: number) => new Date(day.getFullYear(), day.getMonth(), day.getDate() + days, 0, until).getTime();
  return { do: on, until: at(0) > now ? at(0) : at(1) };
}
