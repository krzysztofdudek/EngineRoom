// A line about the brake for memory. It lies in the same file as those about the brake, so whoever reads that file tells them apart by
// `what`. A field keeps its name and its meaning, and new ones only come.
import type { Lacking, Mode } from '../../line/offers.ts';
import type { Instant, Name } from '../../shared/domain/texts.ts';
import { OF_MEMORY, type MemoryDoes, type ModeFrom } from '../domain/codes.ts';
import { instant } from './status.ts';

export const FORM = 1;

export type MemoryForm = {
  readonly form: number; readonly what: typeof OF_MEMORY; readonly does: Exclude<MemoryDoes, 'free'>; readonly group: Name; readonly at: Instant;
  readonly memory_free_mb?: number | null; readonly memory_jobs_hold_mb?: number | null; readonly memory_others_hold_mb?: number | null; readonly jobs_waiting?: number;
  /** No new job starts there while it holds. Without it, before 0.12.0, the brake only said that it would hold. */
  readonly acts?: true;
  readonly lowest_free_mb?: number; readonly held_seconds?: number;
};
/**
 * Once a minute, what is free on each computer that says so, in megabytes: of how much, what its own jobs hold, what was reckoned for them,
 * and what some of them hold beyond that. Of several that share a processor the largest has the memory of all of them. `cores`: of how many,
 * and what other work and jobs used of them in the last minute, and how many its jobs were given. `mode`: what jobs may have there, and
 * whether that was seen or said, only when it was said or a job waited for cores there. Each minute it would tell when somebody was there. `t3`: how T3 answered there.
 */
export type FreeForm = {
  readonly form: number; readonly what: typeof OF_MEMORY; readonly does: 'free'; readonly at: Instant;
  readonly computers: readonly { readonly on: Name; readonly memory_mb: number | null; readonly free_mb: number; readonly jobs_mb: number; readonly reckoned_mb: number; readonly over_mb: number;
    readonly cores: { readonly of: number; readonly others: number | null; readonly jobs: number | null; readonly given: number };
    readonly mode?: Mode; readonly mode_by?: ModeFrom;
    readonly t3: readonly { readonly on: Name; readonly ms: number | null; readonly late: boolean }[] | null }[];
};
const tenth = (some: number | null) => some === null ? null : Math.round(some * 10) / 10;
const whole = (some: number | null) => some === null ? null : Math.round(some);
export function memoryForm(change: Lacking): MemoryForm | FreeForm {
  if (change.does === 'free') return { form: FORM, what: OF_MEMORY, does: change.does, at: instant(change.at), computers: change.computers.map((one) => ({
    on: one.name, memory_mb: whole(one.memory_mb), free_mb: Math.round(one.free_mb), jobs_mb: Math.round(one.jobs_mb), reckoned_mb: Math.round(one.reckoned_mb), over_mb: Math.round(one.over_mb),
    cores: { of: one.cores.processors, others: tenth(one.cores.others), jobs: tenth(one.cores.jobs), given: one.cores.given }, ...one.mode && { mode: one.mode.is, mode_by: one.mode.said ? 'said' as const : 'seen' as const }, t3: one.t3?.map((its) => ({ ...its, on: its.on ?? one.name })) ?? null,
  })) };
  const front = { form: FORM, what: OF_MEMORY, does: change.does, group: change.group, at: instant(change.at) } as const;
  if (change.does === 'lowest-of-hour') return { ...front, lowest_free_mb: Math.round(change.lowest_mb) };
  const seen = { ...front, memory_free_mb: whole(change.free_mb), memory_jobs_hold_mb: whole(change.jobs_mb), memory_others_hold_mb: whole(change.others_mb), jobs_waiting: change.waiting, acts: true as const };
  return change.does === 'hold' ? seen : { ...seen, lowest_free_mb: Math.round(change.lowest_mb), held_seconds: change.seconds };
}
