// Files that go in one message: their packed bytes one after the other, and beside the first file a word of each other one.
import type { Bytes, FileName } from './texts.ts';

/** So many bytes go together. A connection that breaks costs no more than that, and one larger file goes alone. */
const BYTES_MOST = 8_000_000;
/** So many bytes of names and what stands around them, far below what the JSON of any message may have. */
const [NAMES_MOST, AROUND] = [250_000, 80];

/** `size` is how many bytes it has packed. */
export type Also = { readonly name: FileName; readonly length: number; readonly runs: boolean; readonly size: number };
/** One file of a message, and where its bytes begin there. */
export type Part = Also & { readonly at: number };
/** Where a file lies that came with others: with so many in all, the first of which has this number, from that byte on. */
export type Lies = { readonly first: number; readonly all: number; readonly at: number; readonly size: number };

/** Says of one file after the other whether it still goes into the same message. The first one always does. */
export function roomTogether(): (file: { readonly name: string; readonly size: number }) => boolean {
  let [bytes, names, isFirst] = [0, 0, true];
  return ({ name, size }) => {
    bytes += size;
    names += new TextEncoder().encode(JSON.stringify(name)).length + AROUND;
    const fits = isFirst || (bytes <= BYTES_MOST && names <= NAMES_MOST);
    isFirst = false;
    return fits;
  };
}

/** Every file of a message with `size` bytes. What the others do not say of them belongs to the first. Nothing when they say more than there is. */
export function partsOf({ name, length, runs }: Omit<Also, 'size'>, also: readonly Also[], size: number): readonly [Part, ...Part[]] | undefined {
  let at = size - also.reduce((sum, one) => sum + one.size, 0);
  if (at < 0) return undefined;
  const first: Part = { name, length, runs, size: at, at: 0 };
  return [first, ...also.map((one) => { const part = { ...one, at }; at += one.size; return part; })];
}

/** The bytes of all, one after the other. */
export const inOne = (all: readonly Bytes[]): Bytes => ({ size: all.reduce((sum, { size }) => sum + size, 0), async *pieces() { for (const one of all) yield* one.pieces(); } });
