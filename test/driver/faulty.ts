// A fault in the code of the queue, as a test can have one without changing that code: what is handed to it throws when a file of it reads that.
import type { Facts } from '../../src/line/offers.ts';
import type { asksOf, forQueue } from '../../src/talk/offers.ts';

type Handed = ReturnType<typeof forQueue>;
/** What the fault says, which nobody may hear. */
export const SECRET = 'brook/tidebook of Own work types npm test';
export function faulty() {
  let at: readonly string[] = [];
  let met = 0;
  const only = new Set<string>();
  const breaks = <T extends object>(some: T): T => new Proxy(some, { get(its, key, self): unknown {
    // The line of the reader comes after the two of this function.
    const reader = at.length ? new Error().stack?.split('\n')[2] ?? '' : '';
    if (at.some((file) => reader.includes(`/src/${file}:`))) { met += 1; throw new Error(SECRET); }
    return Reflect.get(its, key, self);
  } });
  return {
    /** From now on it throws in these files. */
    in(...files: readonly string[]) { at = files; met = 0; },
    /** So often it has thrown since. */
    get met() { return met; },
    /** Jobs with one of these names bring it. */
    only,
    hands: (job: Handed): Handed => {
      const asks = job.asks as ReturnType<typeof asksOf>;
      return only.has(asks.mark) ? { ...job, asks: { ...asks, needs: breaks(asks.needs), limits: breaks(asks.limits), ...typeof asks.may_go === 'object' && { may_go: breaks(asks.may_go) } } } : job;
    },
    /** A computer whose word brings it. */
    facts: (its: Facts): Facts => ({ ...its, programs: breaks(its.programs) }),
  };
}
