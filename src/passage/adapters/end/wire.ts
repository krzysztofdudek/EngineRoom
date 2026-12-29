import { remove } from '../../../careful/files.ts';
import { doorAt, wireOn, wireTo, type Wire } from '../../../careful/wires.ts';
import { inRun } from '../../../shared/domain/run-folder.ts';
import type { Doors, End } from '../../ports/end.ts';

const LINE_FEED = 10;

export function endOf(wire: Wire): End {
  let held: Buffer = Buffer.alloc(0);
  let closed = false;
  /** Every way in which a connection ends comes as `end` or `close`, an error too. */
  let over = wire.destroyed || wire.readableEnded;
  let wake = () => {};
  const look = () => wake();
  wire.on('readable', look);
  wire.on('error', look);
  for (const event of ['end', 'close']) wire.on(event, () => { over = true; wake(); });

  /** Waits until more is held than before, or until nothing can come any more. */
  async function more(): Promise<boolean> {
    for (;;) {
      if (closed) return false;
      const come = wire.read() as Buffer | null;
      if (come) { held = held.length ? Buffer.concat([held, come]) : come; return true; }
      if (over) return false;
      await new Promise<void>((resolve) => { wake = resolve; });
    }
  }
  const take = (size: number) => { const taken = held.subarray(0, size); held = held.subarray(size); return taken; };
  return {
    async line(most) {
      for (;;) {
        if (closed) return 'gone';
        const at = held.subarray(0, most).indexOf(LINE_FEED);
        if (at >= 0) return { line: take(at + 1).subarray(0, at).toString('latin1') };
        if (held.length >= most) return 'no line';
        if (!await more()) return 'gone';
      }
    },
    async some(most) {
      if (closed || (!held.length && !await more())) return 'gone';
      return take(most);
    },
    write: (bytes) => new Promise((resolve) => {
      if (closed) resolve('gone');
      else wire.write(bytes, (error) => resolve(error ? 'gone' : 'written'));
    }),
    close() {
      closed = true;
      wire.destroy();
      wake();
    },
  };
}

/** The end of a worker, which reads and writes on its own input. */
export const ownInput = (): End => endOf(wireOn(0));

/** The end of whoever knocks at a door. */
export async function throughDoor(path: string): Promise<End | 'could not ask'> {
  const wire = await wireTo(path);
  return wire ? endOf(wire) : 'could not ask';
}

/** The doors of the runs at work, each in the folder of its run. */
export const doorsIn = (runs: string): Doors => ({
  hang: async (run, comes) => await doorAt(inRun(runs, run, 'door'), (wire) => comes(endOf(wire))) ?? 'could not ask',
  knock: (run) => throughDoor(inRun(runs, run, 'door')),
});
/** The one door of a worker that waits for its job. Whoever hung one there before has gone. */
export const waitsAt = (path: string) => async (comes: (end: End) => void): Promise<(() => void) | 'could not ask'> => {
  await remove(path);
  return await doorAt(path, (wire) => comes(endOf(wire))) ?? 'could not ask';
};
