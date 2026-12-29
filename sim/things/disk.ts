// The invented disk of one run: every write is there whole and for good, or not at all.
import type { Files, From, Keeps } from '../../src/passage/offers.ts';
import type { Run } from './line.ts';

type Done = 'kept' | 'not kept';
export type Store = {
  /** A disk with little room can take only a part of it. That is no write, and what it took goes with the next `cut`. */
  output(printed: { readonly from: From; readonly bytes: Uint8Array }, isPart?: boolean): Done;
  cut(at: number): 'kept' | 'lacks';
  /** `how` says what the bytes of the file were like. One that broke off is not kept. */
  file(file: Files, how: string): Done;
  progress(kept: Parameters<Keeps['progress']>[0]): Done;
};
export const sizeOf = (output: Run['output']) => output.reduce((sum, { bytes }) => sum + bytes.length, 0);

export const storeOf = (run: Run): Store => ({
  output({ from, bytes }, isPart = false) {
    run.output.push({ from, bytes: isPart ? bytes.subarray(0, Math.ceil(bytes.length / 2)) : bytes });
    return isPart ? 'not kept' : 'kept';
  },
  cut(at) {
    if (sizeOf(run.output) < at) return 'lacks';
    let left = at;
    run.output = run.output.flatMap(({ from, bytes }) => { const some = bytes.subarray(0, left); left -= some.length; return some.length ? [{ from, bytes: some }] : []; });
    return 'kept';
  },
  file({ name, length, runs, bytes }, how) {
    if (how === 'gone') return 'not kept';
    run.files.set(name, { length, runs, packed: bytes.size, how });
    return 'kept';
  },
  progress(kept) { run.state = JSON.stringify(kept); return 'kept'; },
});
