// A line about the brake, as it lies beside the record of the ended jobs. Whoever measures the queue reads the file, so a field keeps
// its name and its meaning, and new ones only come.
import type { Braking } from '../../line/offers.ts';
import type { Instant, Name } from '../../shared/domain/texts.ts';
import type { BrakeDoes } from '../domain/codes.ts';
import { instant } from './status.ts';

export const FORM = 1;

export type BrakeForm = {
  readonly form: number; readonly what: BrakeDoes; readonly group: Name; readonly at: Instant;
  readonly load_per_processor: number | null; readonly processors: number;
  readonly cores_given: number; readonly cores_jobs_use: number | null; readonly cores_others_use: number | null; readonly jobs_waiting: number;
};
const rounded = (some: number | null, parts: number) => some === null ? null : Math.round(some * parts) / parts;
export const brakeForm = ({ what, group, at, load, processors, given, jobs, others, waiting }: Braking): BrakeForm => ({
  form: FORM, what, group, at: instant(at), load_per_processor: rounded(load === null ? null : load / processors, 100), processors,
  cores_given: given, cores_jobs_use: rounded(jobs, 10), cores_others_use: rounded(others, 10), jobs_waiting: waiting,
});
