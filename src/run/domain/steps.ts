// The steps of one job, and which one comes next after which answer.
import type { Job, NotReady } from '../../passage/offers.ts';

export const STEPS = ['docker', 'code', 'packages', 'lay', 'door', 'prepare', 'place', 'command', 'clear', 'pack', 'ended', 'files'] as const;
export type Step = (typeof STEPS)[number];
/**
 * What came of a step. `end` and `leave` were heard from the receiver, also while something else went on. With a reason the copy
 * is not ready.
 */
export type Came = 'done' | 'wait' | 'end' | 'leave' | NotReady;
export type Following = Step | 'over' | { readonly tells: NotReady };

const has = (job: Job, step: Step): boolean =>
  step === 'docker' ? job.docker && job.copy !== null : step === 'code' || step === 'lay' ? job.code !== null : step === 'packages' ? job.packages !== null : step === 'prepare' ? job.prepare !== null : true;
const from = (job: Job, at: number): Step | 'over' => STEPS.slice(at).find((step) => has(job, step)) ?? 'over';

export const firstOf = (job: Job): Step | 'over' => from(job, 0);

/**
 * `leave` ends everything at once. `end` skips what has not begun, but the job still says what it has printed and brings what it
 * has: the receiver waits for an end. Once the command is over there is nothing left to end.
 */
export function after(job: Job, step: Step, came: Came): Following {
  const at = STEPS.indexOf(step);
  if (came === 'leave') return 'over';
  if (typeof came === 'object') return { tells: came };
  if (came === 'end' && at <= STEPS.indexOf('command')) return 'clear';
  return came === 'wait' ? step : from(job, at + 1);
}
