import type { Command, Programs, Started } from '../../../src/run/ports/programs.ts';
import type { Mark } from '../../../src/shared/domain/texts.ts';
import type { Variables } from '../../../src/run/domain/variables.ts';
import { FORCED, type Does, type System } from '../../things/system.ts';

export type Stands = {
  readonly system: System;
  /** Whether anybody stood in its group before the worker did. */
  readonly alone: boolean;
  /** Whether this write finds room. */
  room(): boolean;
  /** Whether the system answers when somebody asks who is there. */
  answers?(): boolean;
  /** Whether the system still holds something of the job when it is told to give it up, such as a disk. */
  holds?(): boolean;
  /** What a command does, from its words, with what it was given. */
  does(what: Command, folder: string, variables: Variables): Does;
};
export const saysOf = (what: Command): string => 'text' in what ? `bash -c ${what.text}` : what.words.join(' ');

export function programsOf({ system, alone, room, answers = () => true, holds = () => false, does }: Stands): Programs {
  let mine: Mark | undefined;
  const pieces: Uint8Array[] = [];
  return {
    async begin(run) { mine = run; return alone ? 'the group' : 'only its own'; },
    async start(what, folder, variables, prints) {
      const [exit, silent] = [Promise.withResolvers<number>(), Promise.withResolvers<void>()];
      system.start(saysOf(what), does(what, folder, variables), mine ?? null, { prints, ended: exit.resolve, silent: silent.resolve });
      const started: Started = { exit: exit.promise, silent: silent.promise, reads(goes) { if (mine) system.reads(mine, goes); } };
      return started;
    },
    running: async () => !answers() ? 'could not ask' : [...system.programs.values()].filter(({ job }) => job === mine).map(({ number, start, command }) => ({ number, start, command })),
    shows: async (run) => !answers() ? 'could not ask' : [...system.programs.values()].some(({ job }) => job === run) ? 'yes' : 'no',
    async end({ number, start }, how) {
      const one = system.programs.get(number);
      if (one?.start !== start) return;
      if (how === 'force') one.end(FORCED); else one.asked();
    },
    release: async () => holds() ? 'something' : 'nothing',
    async write(bytes) { if (!room()) return 'no-room'; pieces.push(bytes); return 'kept'; },
    async read(at, size) {
      const out = new Uint8Array(size);
      let from = 0;
      for (const piece of pieces) {
        const [begins, ends] = [Math.max(at, from), Math.min(at + size, from + piece.length)];
        if (begins < ends) out.set(piece.subarray(begins - from, ends - from), begins - at);
        from += piece.length;
      }
      return out;
    },
  };
}
