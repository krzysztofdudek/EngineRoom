import type { Keeper, Rows } from '../../../src/shared/ports/keeper.ts';

/** The place of a state on an invented disk. A program that opens it and is gone leaves it as it was after its last kept move. */
export function shelfForState() {
  let rows: Rows | null = null;
  let [holder, held, damaged, newer, full, shut] = [0, 0, false, false, false, false];
  let tooMuch: string | null = null;
  let [stuck, wipes] = [false, 0];
  const aside: (Rows | null)[] = [];
  const keeper: Keeper = {
    async open() {
      if (held) return 'held';
      if (shut) return 'could not ask';
      if (newer) return 'newer';
      if (full && (damaged || !rows)) return 'no-room';
      const was = damaged ? 'damaged' : rows ? 'there' : 'new';
      if (damaged) { aside.push(rows); rows = null; damaged = false; }
      const mine = holder += 1;
      held = mine;
      rows ??= new Map();
      return {
        rows, was,
        async keep({ puts, drops }) {
          if (holder !== mine) return 'another-holder';
          if (puts.size > 0 && (full || (tooMuch !== null && [...puts.keys()].some((name) => name.includes(tooMuch as string))))) return 'no-room';
          const next = new Map(rows);
          for (const name of drops) next.delete(name);
          for (const [name, text] of puts) next.set(name, text);
          rows = next;
          return 'kept';
        },
        async wipe() { wipes += 1; return holder === mine && !stuck; },
        copy: async () => rows ?? new Map(),
        close: async () => { if (held === mine) held = 0; },
      };
    },
  };
  return {
    keeper,
    /** The program that has it is gone. */
    vanishes() { held = 0; },
    damages() { damaged = true; },
    isNewer(now: boolean) { newer = now; },
    /** The system gives nobody the file. */
    isShut(now: boolean) { shut = now; },
    isFull(now: boolean) { full = now; },
    /** There is room for all but rows with this in their name. */
    lacksRoomFor(rows: string | null) { tooMuch = rows; },
    /** There is room for each change, and none to write the whole file anew. */
    cannotWipe(now: boolean) { stuck = now; },
    /** So often somebody wanted it written anew. */
    get wipes() { return wipes; },
    /** An older copy is put in its place. */
    puts(older: Rows) { rows = older; },
    get rows(): Rows { return rows ?? new Map(); },
    get aside() { return aside.length; },
  };
}
