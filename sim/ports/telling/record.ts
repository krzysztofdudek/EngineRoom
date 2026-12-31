import type { Braking, Lacking, Resorted, Said } from '../../../src/line/offers.ts';
import type { Changed } from '../../../src/telling/domain/changed.ts';
import type { Ended } from '../../../src/telling/domain/ended.ts';
import type { Record } from '../../../src/telling/ports/record.ts';

const DAY_MS = 86_400_000;
/** What lies on an invented disk. `full` refuses every line, and `tears` takes the end off the last one, as a power cut does. */
export type Lines = Record & { full(is: boolean): void; tears(): void; /** What the brake would have done. */ readonly brakes: readonly Braking[]; readonly lacks: readonly Lacking[]; readonly resorts: readonly Resorted[]; readonly words: readonly Said[]; readonly changes: readonly Changed[] };

export function inventedRecord(): Lines {
  let [lines, isFull]: [Ended[], boolean] = [[], false];
  let [brakes, lacks, resorts, words, changes]: [Braking[], Lacking[], Resorted[], Said[], Changed[]] = [[], [], [], [], []];
  return {
    get brakes() { return brakes; },
    get lacks() { return lacks; },
    get resorts() { return resorts; },
    get words() { return words; },
    get changes() { return changes; },
    async changed(change) { if (isFull) return 'not kept'; changes.push(structuredClone(change)); return 'kept'; },
    async said(change) { if (isFull) return 'not kept'; words.push(structuredClone(change)); return 'kept'; },
    async lastResort(change) { if (isFull) return 'not kept'; resorts.push(structuredClone(change)); return 'kept'; },
    async memory(change) { if (isFull) return 'not kept'; lacks.push(structuredClone(change)); return 'kept'; },
    async brake(change) { if (isFull) return 'not kept'; brakes.push(structuredClone(change)); return 'kept'; },
    async add(ended) { if (isFull) return 'not kept'; lines.push(structuredClone(ended)); return 'kept'; },
    async since(at) { return [...new Map(lines.filter(({ endedAt }) => endedAt >= at).map((one) => [one.job, one])).values()]; },
    async forget(before) {
      const stays = (at: number) => Math.floor(at / DAY_MS) >= Math.floor(before / DAY_MS);
      [lines, brakes, lacks, resorts, words, changes] = [lines.filter(({ endedAt }) => stays(endedAt)), brakes.filter(({ at }) => stays(at)), lacks.filter(({ at }) => stays(at)), resorts.filter(({ at }) => stays(at)), words.filter(({ at }) => stays(at)), changes.filter(({ at }) => stays(at))];
    },
    full(is) { isFull = is; },
    tears() { lines.pop(); },
  };
}
