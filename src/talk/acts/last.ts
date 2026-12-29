import type { Mark } from '../../shared/domain/texts.ts';
import type { Shelf } from '../../shared/ports/shelf.ts';

/** Where the output of a run lies on the shelf. */
export const outputOf = (run: Mark) => `runs/${run}/output`;

/** The last `most` bytes that a run printed, each side of its output by itself, first that of the errors. */
export async function lastOf(shelf: Pick<Shelf, 'length' | 'piece'>, run: Mark, most: number): Promise<readonly string[]> {
  const sides: { readonly out: Uint8Array[]; readonly err: Uint8Array[] } = { out: [], err: [] };
  const length = await shelf.length(outputOf(run));
  for (let at = Math.max(0, length - most); at < length;) {
    const piece = await shelf.piece(outputOf(run), at);
    if (piece === 'nothing') break;
    if (piece.from === 'out' || piece.from === 'err') sides[piece.from].push(piece.bytes);
    at = piece.at + piece.bytes.length;
  }
  return [sides.err, sides.out].map((all) => Buffer.concat(all).toString());
}
