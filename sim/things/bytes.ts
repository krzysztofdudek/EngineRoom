import type { Bytes } from '../../src/shared/domain/texts.ts';

/** Invented bytes, the same ones for one key each time: what stands at a place says whose place it is. */
export const byteAt = (key: number, at: number) => (key * 31 + at * 7 + (at >> 8)) & 0xff;

const PIECE = 60_000;
export const inventedBytes = (key: number, size: number): Bytes => ({
  size,
  async *pieces() {
    for (let at = 0; at < size; at += PIECE) {
      const piece = new Uint8Array(Math.min(PIECE, size - at));
      for (let one = 0; one < piece.length; one += 1) piece[one] = byteAt(key, at + one);
      yield piece;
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
    for (let one = 0; one < piece.length; one += 1) if (piece[one] !== byteAt(key, at + one)) right = false;
    at += piece.length;
  }
  return at !== bytes.size ? 'gone' : right ? 'right' : 'other bytes';
}
