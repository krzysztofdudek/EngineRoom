// What a job prints goes into a file first and is reported from there. While the disk is full it waits in memory.
import type { From } from '../../passage/offers.ts';
import type { Clock } from '../../shared/ports/clock.ts';
import { outputOf, type Next } from '../domain/owed.ts';
import type { Programs } from '../ports/programs.ts';

const TRIES_AGAIN = 2_000;

export type Record = {
  add(from: From, bytes: Uint8Array): void;
  owes(): boolean;
  /** Says later whether all that was printed up to now has been heard. */
  mark(): () => boolean;
  /** The next piece that the receiver lacks, with its bytes. */
  next(most: number): Promise<{ readonly from: From; readonly at: number; readonly bytes: Uint8Array } | undefined>;
  heard(at: number): boolean;
  /** Is told whether the job may go on printing. */
  watch(reads: (goes: boolean) => void): void;
  /** Nothing is taken any more. */
  close(): void;
};

/** `printed` is called for each piece. */
export function recordOf(programs: Programs, clock: Clock, holds: number, printed: () => void): Record {
  const output = outputOf(holds);
  let [open, reads] = [true, true];
  let watcher = (_goes: boolean) => {};
  let writing: Promise<void> | undefined;
  let calm: (() => void) | undefined;
  const look = () => { if (reads === output.isFull()) { reads = !reads; watcher(reads); } };

  async function writes() {
    for (let pieces = output.waits(); pieces.length; pieces = output.waits()) {
      const all = new Uint8Array(pieces.reduce((sum, { bytes }) => sum + bytes.length, 0));
      let at = 0;
      for (const { bytes } of pieces) { all.set(bytes, at); at += bytes.length; }
      if (await programs.write(all) === 'no-room') {
        calm ??= clock.ring(TRIES_AGAIN, () => { calm = undefined; void settle(); });
        return;
      }
      output.filed(pieces);
      look();
    }
  }
  const settle = () => writing ??= writes().finally(() => { writing = undefined; });
  const read = async (piece: Next) => 'bytes' in piece ? piece.bytes : programs.read(piece.inFile, piece.size);
  return {
    add(from, bytes) {
      if (!open) return;
      output.add(from, bytes);
      look();
      // While the disk is full the alarm tries it again, and not each piece.
      if (!calm) void settle();
      printed();
    },
    owes: output.owes, mark: output.mark,
    async next(most) {
      // It lies in memory until it is written. To wait for the disk would be to wait for a job that never pauses.
      const piece = output.next(most);
      return piece && { from: piece.from, at: piece.at, bytes: await read(piece) };
    },
    heard(at) { const goes = output.heard(at); look(); return goes; },
    watch(told) { watcher = told; told(reads); },
    close() { open = false; calm?.(); calm = undefined; },
  };
}
