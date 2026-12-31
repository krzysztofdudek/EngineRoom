// Which of the reasons that a job waits for ends first. The queue writes that one down, and a command says it.
import { BARS } from './job.ts';

/** A reason as the line has it, or as a command hears it. */
type Some = { readonly on: string | null; readonly why: string; readonly tuned?: object | null; readonly ceiling?: object; readonly kept_mb?: number | null; readonly brake?: object; readonly card?: { readonly has_mb: number | null } };

/** It leaves the job to another computer, whose own reason says what the job waits for. */
export const STEPS_BACK: readonly string[] = ['with-its-pair', 'others-can', 'only-landings', 'went-silent'];
/** Nobody has heard yet what that computer can do. */
export const UNHEARD: readonly string[] = ['looks-for-program', 'looks-for-card', 'not-heard-yet'];
/** Somebody has to do something there first. */
export const TO_MEND: readonly string[] = ['on-battery', 'hot', 'docker', 'no-tools', 'old-version', 'short-disk', 'only-own-jobs'];
const isHeldBack = ({ why, tuned, ceiling, kept_mb, brake }: Some) => why === 'cores' ? Boolean(tuned ?? ceiling) : why === 'short-memory' && Boolean(kept_mb ?? brake);

/** The whole graphics card has less than the job needs. */
export const isTooBig = ({ why, card }: Pick<Some, 'why' | 'card'>) => why === 'short-memory' && card != null && card.has_mb !== null;
/** Merely busy comes before held back, that before away, and away before never. */
export function rankOf(one: Some): number {
  const { why } = one;
  if (why === 'code-on-its-way') return 0;
  if (why === 'may-not-go') return 8;
  if (TO_MEND.includes(why)) return 5;
  if ((BARS.never as readonly string[]).includes(why) || isTooBig(one)) return 7;
  if (STEPS_BACK.includes(why)) return 6;
  if ((BARS.away as readonly string[]).includes(why)) return 4;
  return UNHEARD.includes(why) ? 3 : isHeldBack(one) ? 2 : 1;
}
/** Of several that end as soon, the one of the computer `last` that was named before, or else the first. */
export function soonest<One extends Some>(reasons: readonly One[], last: string | null = null): One | undefined {
  let best: One | undefined;
  for (const one of reasons) {
    if (!best || rankOf(one) < rankOf(best) || (rankOf(one) === rankOf(best) && one.on === last && best.on !== last)) best = one;
  }
  return best;
}
