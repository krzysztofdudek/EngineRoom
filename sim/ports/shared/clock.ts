import type { Clock } from '../../../src/shared/ports/clock.ts';
import { stoppedClock, type Clock as World } from '../../things/clock.ts';

/** The clock of a world as the program sees it. */
export const clockOf = (world: World): Clock => ({ now: world.now, awake: world.awake, ring: (after, what) => world.ring(world.now() + after, what) });

/** The same on a computer that sleeps meanwhile. */
export function sleepingClock(world: World, sleep: { readonly from: number; readonly until: number }): Clock {
  const mine = clockOf(stoppedClock(world, sleep));
  return { ...mine, awake: () => world.now() - Math.max(0, Math.min(world.now(), sleep.until) - sleep.from) };
}
