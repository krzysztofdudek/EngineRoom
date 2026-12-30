import type { Disk } from '../../../src/shared/ports/disk.ts';

export type OnDisk = { readonly text: string; readonly runs: boolean };
/** Its files, by their whole path. What is packed there says so in its first bytes and is no real gzip: nothing here has to unpack one. */
export const PACKED = 'packed ';

const plain = (all: Uint8Array, length: number): string | null => {
  const text = new TextDecoder().decode(all);
  return text.startsWith(PACKED) && text.length - PACKED.length === length ? text.slice(PACKED.length) : null;
};

/** `unpacks` says what stands in packed bytes, or that they are none, for a world whose files are packed in another way. */
export function inventedDisk(unpacks = plain, now = () => 0) {
  const laid = new Map<string, number>();
  const files = new Map<string, OnDisk>();
  let isFull = false;
  const disk: Disk = {
    async read(at) {
      const one = files.get(at);
      if (!one) return 'nothing';
      const bytes = new TextEncoder().encode(one.text);
      return { size: bytes.length, async *pieces() { if (bytes.length) yield bytes; } };
    },
    isEmpty: async (at) => ![...files.keys()].some((name) => name === at || name.startsWith(`${at}/`)),
    async unpack(at, { length, runs, bytes }) {
      if (files.has(at)) return 'taken';
      const all: Uint8Array[] = [];
      for await (const piece of bytes.pieces()) { if (piece === 'gone') return 'other'; all.push(piece); }
      const text = unpacks(Uint8Array.from(all.flatMap((one) => [...one])), length);
      if (text === null) return 'other';
      if (isFull) return 'no room';
      files.set(at, { text, runs });
      laid.set(at, now());
      return 'there';
    },
    async move(from, to) {
      if (!await disk.isEmpty(to)) return 'taken';
      for (const [name, one] of [...files]) if (name.startsWith(`${from}/`)) {
        const at = `${to}${name.slice(from.length)}`;
        files.set(at, one);
        laid.set(at, laid.get(name) ?? 0);
        files.delete(name);
        laid.delete(name);
      }
      return 'done';
    },
    async drop(at) { for (const name of [...files.keys()]) if (name === at || name.startsWith(`${at}/`)) files.delete(name); return 'done'; },
    async changed(at) { const inside = [...files.keys()].filter((one) => one === at || one.startsWith(`${at}/`)).map((one) => laid.get(one) ?? 0); return inside.length ? Math.max(...inside) : 'nothing'; },
    async folders(at) {
      const inside = [...files.keys()].filter((one) => one.startsWith(`${at}/`)).map((one) => ({ one, parts: one.slice(at.length + 1).split('/') })).filter(({ parts }) => parts.length > 1);
      return [...Map.groupBy(inside, ({ parts }) => parts[0] as string)].map(([name, all]) => ({ name, changed: Math.max(...all.map(({ one }) => laid.get(one) ?? 0)) }));
    },
    async takes(at) { return [...files].reduce((sum, [name, { text }]) => name === at || name.startsWith(`${at}/`) ? sum + text.length : sum, 0); },
    async tidy(folder, before) {
      const inside = [...files.keys()].filter((one) => one.startsWith(`${folder}/`));
      for (const all of Map.groupBy(inside, (one) => one.slice(folder.length + 1).split('/')[0]).values()) if (Math.max(...all.map((one) => laid.get(one) ?? 0)) < before) for (const one of all) files.delete(one);
      return 'done';
    },
  };
  return { disk, files, laid, full(is: boolean) { isFull = is; } };
}
