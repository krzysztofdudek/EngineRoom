import type { Bytes } from '../../../src/shared/domain/texts.ts';
import type { From, Piece, Shelf } from '../../../src/shared/ports/shelf.ts';

type Thing = { changed: number; readonly bytes: Uint8Array } | { changed: number; readonly pieces: Piece[] };
/** `full` refuses whatever comes, and `leaves` says how much room there is, `null` when the system does not say it. `tears` takes the last piece off an output, as a power cut does that comes while it is written. */
export type Shelves = Shelf & { full(is: boolean): void; leaves(bytes: number | null): void; tears(name: string): void; names(): readonly string[] };

export function inventedShelf(now: () => number): Shelves {
  const things = new Map<string, Thing>();
  let isFull = false;
  let left: number | null = 200e9;
  const printed = (name: string) => { const one = things.get(name); return one && 'pieces' in one ? one.pieces : []; };
  const end = (pieces: readonly Piece[]) => { const last = pieces.at(-1); return last ? last.at + last.bytes.length : 0; };
  async function all(bytes: Bytes): Promise<Uint8Array | 'gone'> {
    const out: Uint8Array[] = [];
    for await (const piece of bytes.pieces()) { if (piece === 'gone') return 'gone'; out.push(piece); }
    return Uint8Array.from(out.flatMap((one) => [...one]));
  }
  return {
    async put(name, bytes) {
      const whole = await all(bytes);
      if (whole === 'gone') return 'gone';
      if (isFull) return 'no room';
      things.set(name, { changed: now(), bytes: whole });
      return 'kept';
    },
    async get(name, part) {
      const one = things.get(name);
      if (!one || !('bytes' in one)) return 'nothing';
      const { at, size } = part ?? { at: 0, size: one.bytes.length };
      if (at + size > one.bytes.length) return 'nothing';
      const bytes = one.bytes.subarray(at, at + size);
      return { size: bytes.length, async *pieces() { if (!things.has(name)) yield 'gone'; else if (bytes.length) yield bytes; } };
    },
    async add(name, from: From, bytes) {
      const pieces = printed(name);
      if (isFull && bytes.length) return 'no room';
      if (bytes.length) things.set(name, { changed: now(), pieces: [...pieces, { from, at: end(pieces), bytes: bytes.slice() }] });
      return { at: end(printed(name)) };
    },
    async cut(name, at) {
      const pieces = printed(name);
      if (end(pieces) < at) return 'lacks';
      if (pieces.length) things.set(name, { changed: now(), pieces: pieces.flatMap((one) => one.at < at ? [{ ...one, bytes: one.bytes.slice(0, at - one.at) }] : []) });
      return 'kept';
    },
    length: async (name) => end(printed(name)),
    async piece(name, at) {
      const one = printed(name).findLast((some) => some.at <= at);
      return one && at < one.at + one.bytes.length ? { from: one.from, at, bytes: one.bytes.slice(at - one.at) } : 'nothing';
    },
    async list(folder) {
      const inside = [...things].filter(([name]) => name.startsWith(`${folder}/`)).map(([name, { changed }]) => ({ name: name.slice(folder.length + 1).split('/')[0] ?? '', changed }));
      return [...Map.groupBy(inside, ({ name }) => name)].map(([name, some]) => ({ name, changed: Math.max(...some.map(({ changed }) => changed)) }));
    },
    async drop(name) { for (const one of things.keys()) if (one === name || one.startsWith(`${name}/`)) things.delete(one); },
    free: async () => left,
    full(is) { isFull = is; }, leaves(bytes) { left = bytes; },
    tears(name) { printed(name).pop(); },
    names: () => [...things.keys()].sort(),
  };
}
