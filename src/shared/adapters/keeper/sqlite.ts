import { isNoRoom } from '../../../careful/files.ts';
import { lock, state, type Lock } from '../../../careful/kept.ts';
import type { WholePath } from '../../domain/texts.ts';
import type { Keeper } from '../../ports/keeper.ts';

/** Far more than a line ever needs, so whoever gets there has a defect and not a full disk. */
const MOST_BYTES = 2 ** 30;

/** Keeps a state in the file at this path, with its lock in one of its own beside it. */
export const sqliteKeeper = (path: WholePath, mostBytes = MOST_BYTES): Keeper => ({
  async open() {
    let taken: Lock | undefined;
    try {
      const its = await lock(`${path}.lock`);
      if (its === 'held') return 'held';
      taken = its;
      const file = await state(path, mostBytes);
      if (typeof file === 'string') { its.free(); return file; }
      return {
        rows: file.rows(), was: file.was,
        keep: async ({ puts, drops, wipes }) => {
          const how = file.keep(puts, drops);
          if (how === 'kept' && wipes) file.wipe();
          return how;
        },
        copy: async () => file.rows(),
        // The state first, or for a moment two programs could have it.
        close: async () => { file.close(); its.free(); },
      };
    } catch (error) {
      taken?.free();
      if (isNoRoom(error)) return 'no-room';
      // The system and SQLite give each of their faults a code. One without it is ours.
      if ((error as NodeJS.ErrnoException).code === undefined) throw error;
      return 'could not ask';
    }
  },
});
