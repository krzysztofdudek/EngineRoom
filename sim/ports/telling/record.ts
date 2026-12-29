import type { Ended } from '../../../src/telling/domain/ended.ts';
import type { Record } from '../../../src/telling/ports/record.ts';

const DAY_MS = 86_400_000;
/** What lies on an invented disk. `full` refuses every line, and `tears` takes the end off the last one, as a power cut does. */
export type Lines = Record & { full(is: boolean): void; tears(): void };

export function inventedRecord(): Lines {
  let [lines, isFull]: [Ended[], boolean] = [[], false];
  return {
    async add(ended) { if (isFull) return 'not kept'; lines.push(structuredClone(ended)); return 'kept'; },
    async since(at) { return [...new Map(lines.filter(({ endedAt }) => endedAt >= at).map((one) => [one.job, one])).values()]; },
    async forget(before) { lines = lines.filter(({ endedAt }) => Math.floor(endedAt / DAY_MS) >= Math.floor(before / DAY_MS)); },
    full(is) { isFull = is; },
    tears() { lines.pop(); },
  };
}
