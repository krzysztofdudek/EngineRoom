// A fault in the code of the queue, as a test can have one without changing that code: what is handed to it throws when a file of it reads that.
import type { Facts, Handed as OfLine } from '../../src/line/offers.ts';
import type { asksOf, forQueue } from '../../src/talk/offers.ts';

type Handed = ReturnType<typeof forQueue>;
/** What the fault says, which nobody may hear. */
export const SECRET = 'brook/tidebook of Own work types npm test';
export function faulty() {
  let at: readonly string[] = [];
  let met = 0;
  const only = new Set<string>();
  const isHere = (reader: string) => at.some((file) => reader.endsWith(`/src/${file}`));
  /** The file that reads, and those that called it. Only as many as are looked at and never as text, because whole days of a queue read a great deal. */
  const readers = (most: number): readonly string[] => {
    const usual = [Error.stackTraceLimit, Error.prepareStackTrace] as const;
    Error.stackTraceLimit = most + 2;
    Error.prepareStackTrace = (_, sites) => sites;
    const sites = new Error().stack as unknown as readonly NodeJS.CallSite[];
    [Error.stackTraceLimit, Error.prepareStackTrace] = usual;
    // The reader comes after this function and the one that asks.
    return sites.slice(2).map((site) => site.getFileName() ?? '');
  };
  const breaks = <T extends object>(some: T): T => new Proxy(some, { get(its, key, self): unknown {
    if (at.length && isHere(readers(1)[0] ?? '')) { met += 1; throw new Error(SECRET); }
    return Reflect.get(its, key, self);
  } });
  const [FOLLOW, STEP] = ['line/domain/follow.ts', 'line/domain/step.ts'] as const;
  /** Throws only where a move of a line with a queue reads the name, and where a move reads on which computer it was typed. Anywhere else no job would be found without them. */
  const nameless = <T extends OfLine>(asks: T): T => new Proxy(asks, { get(its, key, self): unknown {
    const from = key === 'mark' ? FOLLOW : key === 'typed_on' ? STEP : null;
    // The whole stack is dear, and a name is read all the time.
    if (from && at.includes(from) && readers(1)[0]?.endsWith(`/src/${from}`) && (key !== 'mark' || readers(8).slice(1).some((one) => one.endsWith(STEP)))) { met += 1; throw new Error(SECRET); }
    return Reflect.get(its, key, self);
  } });
  const broken = <T extends OfLine>(asks: T): T => ({ ...asks, needs: breaks(asks.needs), limits: breaks(asks.limits), ...typeof asks.may_go === 'object' && { may_go: breaks(asks.may_go) } });
  return {
    /** From now on it throws in these files. */
    in(...files: readonly string[]) { at = files; met = 0; },
    /** So often it has thrown since. */
    get met() { return met; },
    /** Jobs with one of these names bring it. */
    only,
    hands: (job: Handed): Handed => {
      const asks = job.asks as ReturnType<typeof asksOf>;
      return only.has(asks.mark) ? { ...job, asks: broken(asks) } : job;
    },
    /** The same for a job in a line. `whole`: it throws too when a move only reads its name or where it was typed. */
    asks: (asks: OfLine, whole = false): OfLine => !only.has(asks.mark) ? asks : whole ? nameless(broken(asks)) : broken(asks),
    /** A computer whose word brings it. */
    facts: (its: Facts): Facts => ({ ...its, programs: breaks(its.programs) }),
  };
}
