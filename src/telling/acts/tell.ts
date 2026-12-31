import type { Ended } from '../domain/ended.ts';
import { reportFor } from '../domain/ended.ts';
import { seesMoney, type Sees } from '../domain/sees.ts';
import type { Stands } from '../domain/stands.ts';
import { statusFor } from '../domain/status.ts';
import { endedForm, type EndedForm } from '../forms/ended.ts';
import { rentForm, type RentForm } from '../forms/rented.ts';
import { statusForm, type Status } from '../forms/status.ts';
import { latelyOf, latelySince, midnightOf, type Lately } from '../domain/today.ts';
import type { Record } from '../ports/record.ts';

/** So long the line about a job stays after its end. */
const KEPT_MS = 90 * 86_400_000;

/** How the computers stand, cut to what this reader may see. */
export const status = (stands: Stands, sees: Sees): Status => statusForm(statusFor(sees, stands));
/** How renting stands, or nothing for a reader who may not see the money. `fault_at`: when it last had a fault. */
export const rented = (stands: Stands, sees: Sees, fault_at: number | null): RentForm | null =>
  stands.rented && !seesMoney(sees, stands.rented) ? null : rentForm(statusFor(sees, stands), stands.rented || sees.steers ? fault_at : null);
/** Each job that ended since that moment, the first one first. */
export const report = async (record: Record, sees: Sees, since: number): Promise<readonly EndedForm[]> => reportFor(sees, await record.since(since), since).map(endedForm);

const HOUR_MS = 3_600_000;
/** What the record says of the days before today, read anew each hour, because whoever looks at a page asks often. */
export function latelyIn(record: Record): (now: number) => Promise<Lately> {
  let known: { readonly at: number; readonly lately: Promise<Lately> } | null = null;
  return (now) => {
    if (!known || now < known.at || now - known.at >= HOUR_MS || midnightOf(known.at) !== midnightOf(now)) {
      const mine = known = { at: now, lately: record.since(latelySince(now)).then((all) => latelyOf(all, now)) };
      mine.lately.catch(() => {
        // Whoever asked hears of it, and the next one has it read again.
        if (known === mine) known = null;
      });
    }
    return known.lately;
  };
}
/** Writes a job down and lets go of what is older than that. A line that was refused has to come again. */
export async function writeDown(record: Record, ended: Ended, now: number): Promise<'kept' | 'not kept'> {
  const kept = await record.add(ended);
  if (kept === 'kept') await record.forget(now - KEPT_MS);
  return kept;
}
