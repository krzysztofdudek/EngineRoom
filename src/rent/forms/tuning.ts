// The part `rent` of the file by which the queue is tuned. It holds only what differs from the defaults.
import { PART, readFields, type Wrong } from '../domain/reads.ts';
import { TUNING, type Tuning } from '../domain/state.ts';

export const FORM = 1;

/** What holds now, and the fields that are none. A value that is wrong keeps what held before. */
export function read(some: unknown, before: Tuning = TUNING): { readonly tuning: Tuning; readonly wrong: readonly Wrong[] } {
  if (some === undefined) return { tuning: TUNING, wrong: [] };
  if (typeof some !== 'object' || some === null || Array.isArray(some)) return { tuning: before, wrong: [{ path: [PART], why: 'wrong-value', holds: null }] };
  return readFields(some as Parameters<typeof readFields>[0], before);
}
