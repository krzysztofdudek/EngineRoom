import { notesIn } from '../../shared/domain/noted.ts';
import type { Mark } from '../../shared/domain/texts.ts';
import type { Kind } from '../../shared/domain/ways.ts';
import type { Shelf } from '../../shared/ports/shelf.ts';

/** Where the output of a run lies on the shelf. */
export const outputOf = (run: Mark) => `runs/${run}/output`;

/** The last `most` bytes that a run printed, each side of its output by itself, first that of the errors. `by`: of a job in shares only what those on this system have printed. */
export async function lastOf(shelf: Pick<Shelf, 'length' | 'piece'>, run: Mark, most: number, by?: Kind): Promise<readonly string[]> {
  const sides: { readonly out: Uint8Array[]; readonly err: Uint8Array[] } = { out: [], err: [] };
  let [rest, system]: [string, Kind | undefined] = ['', undefined];
  const length = await shelf.length(outputOf(run));
  for (let at = Math.max(0, length - most); at < length;) {
    const piece = await shelf.piece(outputOf(run), at);
    if (piece === 'nothing') break;
    if (piece.from === 'programs' && by) {
      const came = notesIn(rest, piece.bytes);
      rest = came.rest;
      for (const one of came.noted) if (one.note === 'share') system = one.system;
    }
    if ((piece.from === 'out' || piece.from === 'err') && system === by) sides[piece.from].push(piece.bytes);
    at = piece.at + piece.bytes.length;
  }
  return [sides.err, sides.out].map((all) => Buffer.concat(all).toString());
}
