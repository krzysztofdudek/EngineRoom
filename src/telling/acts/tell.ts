import type { Ended } from '../domain/ended.ts';
import { reportFor } from '../domain/ended.ts';
import { seesMoney, type Sees } from '../domain/sees.ts';
import type { Stands } from '../domain/stands.ts';
import { statusFor } from '../domain/status.ts';
import { endedForm, type EndedForm } from '../forms/ended.ts';
import { rentForm, type RentForm } from '../forms/rented.ts';
import { statusForm, type Status } from '../forms/status.ts';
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

/** Writes a job down and lets go of what is older than that. A line that was refused has to come again. */
export async function writeDown(record: Record, ended: Ended, now: number): Promise<'kept' | 'not kept'> {
  const kept = await record.add(ended);
  if (kept === 'kept') await record.forget(now - KEPT_MS);
  return kept;
}
