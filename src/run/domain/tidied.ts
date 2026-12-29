// How long a copy stays, how much room all of them may take, and which of them goes for room.
import { isBeside } from './prepared.ts';

const HOUR = 3_600_000;
const GB = 1024 ** 3;
/** A copy goes this long after its last job. */
export const COPY_STAYS = 24 * HOUR;
/** With less free on the disk than `TIGHT_ROOM` it goes this long after its last job. */
export const COPY_STAYS_TIGHT = 6 * HOUR;
export const TIGHT_ROOM = 40 * GB;
/** With less free than this nobody begins a copy beside another one, and one that stands there goes as soon as nobody works on it. */
export const SHORT_OF_ROOM = 30 * GB;
/** All copies of an account together. Above it the one that was used longest ago goes first. */
export const COPIES_BYTES_MOST = 6 * GB;
/** So many copies are measured in one tidying at most, because each is walked file by file. */
export const MEASURED_MOST = 10;

/** How long after its last job this copy stays, with so many bytes free. */
export const staysFor = (copy: string, all: readonly string[], free: number): number =>
  free < SHORT_OF_ROOM && isBeside(copy, all) ? 0 : free < TIGHT_ROOM ? COPY_STAYS_TIGHT : COPY_STAYS;

/** `bytes` is nothing for a copy that nobody has measured yet. */
export type Weighed = { readonly name: string; readonly used: number; readonly bytes: number | null };

/**
 * Takes away, one at a time and the longest unused first, until the rest fit. The one that was used last stays, and `ended`, on which
 * a job has just ended. `goes` says whether it went: one that somebody works on does not.
 */
export async function fit(all: readonly Weighed[], ended: string | null, goes: (one: Weighed) => Promise<boolean>): Promise<void> {
  const byUse = all.toSorted((one, other) => one.used - other.used);
  let bytes = byUse.reduce((sum, one) => sum + (one.bytes ?? 0), 0);
  for (const one of byUse.slice(0, -1)) {
    if (bytes <= COPIES_BYTES_MOST) return;
    if (one.name !== ended && one.bytes !== null && await goes(one)) bytes -= one.bytes;
  }
}
