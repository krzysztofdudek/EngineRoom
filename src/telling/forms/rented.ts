// What `lease rent` reads of the queue: how renting stands, and what keeps the next computer away.
import type { Instant, Name } from '../../shared/domain/texts.ts';
import type { MoneyOf } from '../domain/codes.ts';
import type { Currency, Standing } from '../domain/stands.ts';
import type { SeenStands } from '../domain/status.ts';
import { instant, noMore, orNull, runs, type NoMore, type RunForm } from './status.ts';

export const FORM = 1;

type EachForm = Standing & {
  /** Only of one that stays empty because of `empty_minutes` in `computers.json`. Older queues do not say it. */
  readonly empty?: { readonly project: Name; readonly since: Instant; readonly until: Instant | null; readonly minutes: number; readonly money_ends: boolean };
};
/** Money in whole units of the currency. */
export type RentForm = {
  readonly form: number; readonly at: Instant;
  /** When renting last went wrong in a way that nobody has foreseen. */
  readonly fault_at: Instant | null;
  /** Nothing before somebody has set a limit. */
  readonly rented: (NoMore & {
    readonly on: boolean; readonly until: Instant | null; readonly currency: Currency;
    readonly spent_today: number; readonly limit_day: number | null; readonly spent_month: number; readonly limit_month: number | null;
    readonly month_ends: Instant; readonly month_is_billed: boolean; readonly areas: readonly Name[];
    readonly money_ends: Instant | null; readonly money_of: MoneyOf | null;
    readonly computers: number;
    /** Their names. */
    readonly there: readonly Name[];
    readonly runs: readonly RunForm[]; readonly hidden: { readonly jobs: number };
    /** The next three came later. Older queues do not say them. */
    readonly wanted?: number; readonly hours_month?: number; readonly each?: readonly EachForm[];
  }) | null;
};
export function rentForm({ at, rented }: SeenStands, fault_at: number | null = null): RentForm {
  if (!rented) return { form: FORM, at: instant(at), fault_at: orNull(fault_at), rented };
  const { on, currency, areas, spentToday, limitDay, spentMonth, limitMonth, hidden, more } = rented;
  return {
    form: FORM, at: instant(at), fault_at: orNull(fault_at),
    rented: {
      on, until: orNull(more.until), currency, spent_today: spentToday, limit_day: limitDay, spent_month: spentMonth, limit_month: limitMonth,
      month_ends: instant(more.monthEnds), month_is_billed: more.isBilled, areas, money_ends: orNull(more.moneyEnds), money_of: more.moneyOf,
      ...noMore(more), computers: more.there.length, there: more.there,
      runs: runs(rented.runs), hidden: { jobs: hidden },
      wanted: more.wanted, hours_month: more.hoursMonth, each: more.each.map(({ empty, ...one }) => ({ ...one, ...empty && { empty: { ...empty, since: instant(empty.since), until: orNull(empty.until) } } })),
    },
  };
}
