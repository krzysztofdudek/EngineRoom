import { settled } from '../pace.ts';
import type { Clock } from './clock.ts';

const LONGEST = 100 * 3_600_000;
/** Lets the time of a world pass until something is done, and never longer than anybody would wait. */
export async function passing<T>(clock: Clock, does: Promise<T>): Promise<T> {
  const until = clock.awake() + LONGEST;
  let over = false;
  const done = does.finally(() => { over = true; });
  done.catch(() => {});
  for (let still = 0; !over;) {
    await settled();
    if (over) break;
    if (clock.awake() > until) throw new Error('the world goes on for ever');
    if (clock.next()) still = 0; else if ((still += 1) > 50) throw new Error('the world stands still');
  }
  return done;
}
/** Lets so many milliseconds pass. */
export const passes = (clock: Clock, ms: number): Promise<void> => passing(clock, clock.until(clock.now() + ms));
