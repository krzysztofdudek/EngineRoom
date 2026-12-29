// The output of a job: what was printed, where each piece of it lies, and how much of it the receiver has not heard yet.
import type { From } from '../../passage/offers.ts';

/** The most bytes that go to the disk at once. */
const WRITE_MOST = 1_000_000;

export type Piece = { readonly from: From; readonly at: number; readonly bytes: Uint8Array };
type Filed = { readonly from: From; readonly at: number; size: number; readonly inFile: number };
/** What to report next. Its bytes are here, or lie in the file from there on. */
export type Next = { readonly from: From; readonly at: number; readonly size: number } & ({ readonly bytes: Uint8Array } | { readonly inFile: number });

export type Output = {
  add(from: From, bytes: Uint8Array): void;
  /** Whether the job has to wait until some of it has gone. */
  isFull(): boolean;
  owes(): boolean;
  /** The first piece that nobody has heard, `most` bytes of it. */
  next(most: number): Next | undefined;
  /** Says later whether all that was printed up to now has been heard. */
  mark(): () => boolean;
  /** So many bytes are kept by the receiver. It says `false` when what follows them is not here any more. */
  heard(at: number): boolean;
  /** The pieces that go to the end of the file next, none when nothing waits. */
  waits(): readonly Piece[];
  /** They lie there, one behind the other. */
  filed(pieces: readonly Piece[]): void;
};

/**
 * `most` bytes may wait for the receiver, in memory while the disk takes none and in the file otherwise. Then nothing more is read
 * from the job until some of them have gone. So nothing is lost, and a job that prints without a pause does not run away from its receiver.
 */
export function outputOf(most: number): Output {
  let held: Piece[] = [];
  const filed: Filed[] = [];
  let [all, reported, file] = [0, 0, 0];
  const keepFrom = (at: number) => {
    const kept = held.findIndex((one) => one.at + one.bytes.length > at);
    held = kept < 0 ? [] : held.slice(kept);
  };
  const next = (some: number): Next | undefined => {
    const lies = filed.findLast(({ at }) => at <= reported);
    if (lies && lies.at + lies.size > reported) return { from: lies.from, at: reported, size: Math.min(some, lies.at + lies.size - reported), inFile: lies.inFile + reported - lies.at };
    const one = held.find(({ at, bytes }) => at <= reported && at + bytes.length > reported);
    if (!one) return undefined;
    const bytes = one.bytes.subarray(reported - one.at, reported - one.at + some);
    return { from: one.from, at: reported, size: bytes.length, bytes };
  };
  return {
    next,
    add(from, bytes) {
      if (!bytes.length) return;
      held.push({ from, at: all, bytes });
      all += bytes.length;
    },
    isFull: () => all - reported >= most,
    owes: () => reported < all,
    mark() { const end = all; return () => reported >= end; },
    heard(at) {
      if (at > all) return false;
      reported = at;
      // What has been heard need not go to a disk that has no room for it.
      keepFrom(at);
      return at === all || next(1) !== undefined;
    },
    waits() {
      let sum = 0;
      const end = held.findIndex(({ bytes }) => (sum += bytes.length) > WRITE_MOST);
      return held.slice(0, end < 0 ? held.length : Math.max(1, end));
    },
    filed(pieces) {
      for (const { from, at, bytes } of pieces) {
        const last = filed.at(-1);
        if (last && last.from === from && last.at + last.size === at && last.inFile + last.size === file) last.size += bytes.length;
        else filed.push({ from, at, size: bytes.length, inFile: file });
        file += bytes.length;
      }
      const end = pieces.at(-1);
      if (end) keepFrom(end.at + end.bytes.length);
    },
  };
}
