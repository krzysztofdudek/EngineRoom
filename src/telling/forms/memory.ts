// A line about the brake for memory. It lies in the same file as those about the brake, so whoever reads that file tells them apart by
// `what`. A field keeps its name and its meaning, and new ones only come.
import type { Lacking } from '../../line/offers.ts';
import type { Instant, Name } from '../../shared/domain/texts.ts';
import { OF_MEMORY, type MemoryDoes } from '../domain/codes.ts';
import { instant } from './status.ts';

export const FORM = 1;

export type MemoryForm = {
  readonly form: number; readonly what: typeof OF_MEMORY; readonly does: MemoryDoes; readonly group: Name; readonly at: Instant;
  readonly memory_free_mb?: number | null; readonly memory_jobs_hold_mb?: number | null; readonly memory_others_hold_mb?: number | null; readonly jobs_waiting?: number;
  /** No new job starts there while it holds. Without it the brake only says that it would hold. */
  readonly acts?: true;
  readonly lowest_free_mb?: number; readonly held_seconds?: number;
};
const whole = (some: number | null) => some === null ? null : Math.round(some);
export function memoryForm(change: Lacking): MemoryForm {
  const front = { form: FORM, what: OF_MEMORY, does: change.does, group: change.group, at: instant(change.at) } as const;
  if (change.does === 'lowest-of-hour') return { ...front, lowest_free_mb: Math.round(change.lowest_mb) };
  const seen = { ...front, memory_free_mb: whole(change.free_mb), memory_jobs_hold_mb: whole(change.jobs_mb), memory_others_hold_mb: whole(change.others_mb), jobs_waiting: change.waiting, ...change.acts ? { acts: true as const } : {} };
  return change.does === 'hold' ? seen : { ...seen, lowest_free_mb: Math.round(change.lowest_mb), held_seconds: change.seconds };
}
