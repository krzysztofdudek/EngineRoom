// A line about a job that was ended as a last resort. It lies in the same file as those about the brakes, so whoever reads that file
// tells them apart by `what`. A field keeps its name and its meaning, and new ones only come.
import type { LastResort, Resorted } from '../../line/offers.ts';
import type { Instant, Name } from '../../shared/domain/texts.ts';
import { LAST_RESORT } from '../domain/codes.ts';
import { instant } from './status.ts';

export const FORM = 1;

export type LastResortForm = { readonly form: number; readonly what: typeof LAST_RESORT; readonly group: Name; readonly at: Instant } & LastResort;
export const lastResortForm = ({ group, at, memory_free_mb, disk_free_mb, held_mb }: Resorted): LastResortForm => ({
  form: FORM, what: LAST_RESORT, group, at: instant(at), memory_free_mb: Math.round(memory_free_mb), disk_free_mb: Math.round(disk_free_mb), held_mb: Math.round(held_mb),
});
