import type { Doors, End } from '../../../src/passage/ports/end.ts';
import type { Mark } from '../../../src/shared/domain/texts.ts';

/** How much a connection takes before whoever writes has to wait for the one that reads. */
const ROOM = 200_000;
const LINE_FEED = 10;

/** One direction. */
function way() {
  const held: Uint8Array[] = [];
  let [size, writes, reads] = [0, true, true];
  let waiting: { readonly for: () => boolean; readonly wake: () => void }[] = [];
  function changed() {
    const now = waiting.filter((one) => one.for());
    if (!now.length) return;
    waiting = waiting.filter((one) => !now.includes(one));
    for (const { wake } of now) wake();
  }
  const until = (what: () => boolean) => new Promise<void>((wake) => { waiting.push({ for: what, wake }); });
  return {
    async write(bytes: Uint8Array): Promise<'written' | 'gone'> {
      if (!reads || !writes) return 'gone';
      if (bytes.length) { held.push(bytes); size += bytes.length; changed(); }
      const goes = () => size <= ROOM || !reads || !writes;
      while (!goes()) await until(goes);
      return reads && writes ? 'written' : 'gone';
    },
    has: (more: number) => reads && size > more,
    /** Waits for the first byte, and says whether there is one. */
    async comes(more = 0): Promise<boolean> {
      const goes = () => size > more || !writes || !reads;
      while (!goes()) await until(goes);
      return reads && size > more;
    },
    held: (at: number): number | undefined => {
      let left = at;
      for (const one of held) { if (left < one.length) return one[left]; left -= one.length; }
      return undefined;
    },
    /** Never more than the first piece holds, as on a real connection. */
    take(most: number): Uint8Array {
      const first = held.shift() ?? new Uint8Array(0);
      const taken = first.subarray(0, most);
      if (taken.length < first.length) held.unshift(first.subarray(most));
      size -= taken.length;
      changed();
      return taken;
    },
    stopWriting() { writes = false; changed(); },
    stopReading() { reads = false; held.length = 0; size = 0; changed(); },
  };
}

/** Both ends of an invented connection. `cut` says how many of so many bytes come at once, one at least. */
export function invented(cut: (most: number) => number = (most) => most): readonly [End, End] {
  const [there, back] = [way(), way()];
  const end = (mine: ReturnType<typeof way>, theirs: ReturnType<typeof way>): End => ({
    async line(most) {
      const said: number[] = [];
      for (let at = 0; at < most; at += 1) {
        // Most lines are there as a whole, and a wait for each byte of them would be most of what a world does.
        if (!theirs.has(at) && !await theirs.comes(at)) return 'gone';
        const byte = theirs.held(at) as number;
        if (byte !== LINE_FEED) { said.push(byte); continue; }
        for (let left = at + 1; left > 0;) left -= theirs.take(left).length;
        return { line: String.fromCharCode(...said) };
      }
      return 'no line';
    },
    some: (most) => theirs.has(0) ? Promise.resolve(theirs.take(cut(most))) : theirs.comes().then((some) => some ? theirs.take(cut(most)) : 'gone'),
    write: (bytes) => mine.write(bytes),
    close() { mine.stopWriting(); theirs.stopReading(); },
  });
  return [end(there, back), end(back, there)];
}

/** The doors of all runs on one invented computer. What `Doors` promises, and beside it the same at once, for a world that counts its steps. */
export function inventedDoors(cut?: (most: number) => number): Doors & { open(run: Mark, comes: (end: End) => void): () => void; knocked(run: Mark): End | undefined } {
  const hung = new Map<Mark, (end: End) => void>();
  const open = (run: Mark, comes: (end: End) => void) => { hung.set(run, comes); return () => { if (hung.get(run) === comes) hung.delete(run); }; };
  function knocked(run: Mark): End | undefined {
    const comes = hung.get(run);
    if (!comes) return undefined;
    const [near, far] = invented(cut);
    comes(far);
    return near;
  }
  return { open, knocked, hang: async (run, comes) => open(run, comes), knock: async (run) => knocked(run) ?? 'could not ask' };
}
