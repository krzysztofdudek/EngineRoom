import type { Terminal } from '../ports/terminal.ts';
import type { Shows } from '../domain/hears.ts';
import type { Says } from '../domain/says.ts';
import type { Held, Speaks } from '../domain/speaks.ts';

/** More than this of a preparation, or of what still ran, is of no use to anybody. The end counts. */
const HOLDS_MOST = 1_000_000;

export type Show = {
  /** What the job printed. What only matters when something went wrong waits for that. */
  piece(from: 'out' | 'err' | Held, bytes: Uint8Array): Promise<void>;
  /** Lines of this program, each on a line of its own, and what was held back. */
  lines(shows: readonly Shows[]): Promise<void>;
  /** An answer that somebody asked for. It goes to the output. */
  answer(what: Says): Promise<void>;
  /** A form for a program, as it came. */
  form(bytes: Uint8Array): Promise<void>;
  /** Prints what may still have become a line of this program, and did not. */
  rest(): Promise<void>;
  /** A new run begins: what the last one held back is worth nothing any more. */
  anew(): void;
};

/** Prints a job and what this program says about it, so that nobody can take the one for the other. */
export function show(terminal: Terminal, { say, showing, heldLines }: Speaks): Show {
  const shown = showing();
  const held: Record<Held, Uint8Array[]> = { prepare: [], programs: [], files: [] };
  const print = async (pieces: readonly { readonly stream: 'out' | 'err'; readonly bytes: Uint8Array }[]) => { for (const { stream, bytes } of pieces) await terminal.write(stream, bytes); };
  const own = async (what: Says) => {
    await print(shown.rest());
    const line = say(what);
    await terminal.write('err', new TextEncoder().encode(`${shown.clears()}${line}\n`));
    shown.said(line);
  };
  return {
    async piece(from, bytes) {
      if (from === 'out' || from === 'err') return print(shown.pass(from, bytes));
      const pieces = held[from];
      pieces.push(bytes);
      for (let size = pieces.reduce((sum, one) => sum + one.length, 0); size > HOLDS_MOST && pieces.length > 1;) size -= pieces.shift()?.length ?? 0;
    },
    async lines(shows) {
      for (const one of shows) {
        if ('say' in one) await own(one);
        else if ('ifHeld' in one) { if (held.prepare.length) await own({ say: one.ifHeld }); }
        else { await print(shown.pass('err', heldLines(one.held, held[one.held]))); held[one.held] = []; }
      }
    },
    answer: (what) => terminal.write('out', new TextEncoder().encode(`${say(what)}\n`)),
    form: (bytes) => terminal.write('out', bytes.at(-1) === 10 ? bytes : Uint8Array.of(...bytes, 10)),
    rest: () => print(shown.rest()),
    anew() { held.prepare = []; held.programs = []; held.files = []; },
  };
}
