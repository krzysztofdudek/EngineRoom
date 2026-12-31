// How long a copy or a result stays, how much room all of them may take, and which of them goes for room.
import { RESULTS_BYTES_MOST, TIGHT_ROOM } from '../../shared/domain/room.ts';
import { isBeside } from './prepared.ts';

const HOUR = 3_600_000;
const GB = 1024 ** 3;
/** A copy goes this long after its last job. */
export const COPY_STAYS = 24 * HOUR;
/** With less free on the disk than `TIGHT_ROOM` it goes this long after its last job. */
export const COPY_STAYS_TIGHT = 6 * HOUR;
/** With less free than this nobody begins a copy beside another one, and one that stands there goes as soon as nobody works on it. */
export const SHORT_OF_ROOM = 30 * GB;
/** All copies of an account together. Above it the one that was used longest ago goes first. */
export const COPIES_BYTES_MOST = 6 * GB;
/** So many copies are measured in one tidying at most, because each is walked file by file. */
export const MEASURED_MOST = 10;

/** The files that a job brought home go this long after they came. */
export const RESULT_STAYS = 3 * 24 * HOUR;
/** Where a job ran, its files go this long after the queue has them: a queue that loses its state is mostly back before that, and asks for them. */
export const FILES_STAY = 10 * 60_000;
/** So long after it came a result never goes for room. */
export const RESULT_STAYS_AT_LEAST = HOUR;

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

/** `bytes` is nothing for one that could not be measured: it does not count, and stays. */
export type Result = { readonly name: string; readonly came: number; readonly bytes: number | null };

/**
 * Takes away, one at a time and the oldest first, until the rest fit. The newest one stays, and each that has only just come. `goes`
 * says whether it went.
 */
export async function fitResults(all: readonly Result[], now: number, goes: (one: Result) => Promise<boolean>): Promise<void> {
  const byAge = all.toSorted((one, other) => one.came - other.came);
  let bytes = byAge.reduce((sum, one) => sum + (one.bytes ?? 0), 0);
  for (const one of byAge.slice(0, -1)) {
    if (bytes <= RESULTS_BYTES_MOST) return;
    if (one.bytes !== null && now - one.came >= RESULT_STAYS_AT_LEAST && await goes(one)) bytes -= one.bytes;
  }
}
