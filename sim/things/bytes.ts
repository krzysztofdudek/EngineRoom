import type { Bytes } from '../../src/shared/domain/texts.ts';

/** Invented bytes, the same ones for one key each time: what stands at a place says whose place it is. */
export const byteAt = (key: number, at: number) => (key * 31 + at * 7 + (at >> 8)) & 0xff;

const PIECE = 60_000;
/** `byteAt` comes round after so many places. */
const ROUND = 65_536;
const rounds = new Map<number, Uint8Array>();
/** The bytes of a key from `at` on, out of one row that is made once: a world writes and reads the same ones again and again. */
function standing(key: number, at: number, length: number): Uint8Array {
  // Keys that differ by a multiple of 256 have the same bytes.
  const same = key & 0xff;
  let row = rounds.get(same);
  if (!row) {
    rounds.set(same, row = new Uint8Array(ROUND + PIECE));
    for (let one = 0; one < row.length; one += 1) row[one] = byteAt(same, one);
  }
  return row.subarray(at % ROUND, at % ROUND + length);
}
export const inventedBytes = (key: number, size: number): Bytes => ({
  size,
  async *pieces() {
    for (let at = 0; at < size; at += PIECE) {
      // A copy, because whoever gets it may write into it.
      yield new Uint8Array(standing(key, at, Math.min(PIECE, size - at)));
    }
  },
});

/** Many bytes that nobody looks at, so that a size can be tried without its cost. */
export function manyBytes(size: number): Bytes {
  const piece = new Uint8Array(Math.min(size, 1_000_000));
  return { size, async *pieces() { for (let left = size; left > 0; left -= piece.length) yield left < piece.length ? piece.subarray(0, left) : piece; } };
}

/** Reads all of it and says how it was: whether each byte stood at its place, and whether it was whole. */
export async function lookedAt(key: number, bytes: Bytes): Promise<'right' | 'other bytes' | 'gone'> {
  let at = 0;
  let right = true;
  for await (const piece of bytes.pieces()) {
    if (piece === 'gone') return 'gone';
    for (let from = 0; from < piece.length; from += PIECE) {
      const part = piece.subarray(from, from + PIECE);
      if (Buffer.compare(part, standing(key, at + from, part.length)) !== 0) right = false;
    }
    at += piece.length;
  }
  return at !== bytes.size ? 'gone' : right ? 'right' : 'other bytes';
}
