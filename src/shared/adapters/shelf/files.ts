import { createReadStream } from 'node:fs';
import { readdir, stat, statfs } from 'node:fs/promises';
import { growing, isNoRoom, lay, ownAgain, remove } from '../../../careful/files.ts';
import { fault } from '../../domain/fault.ts';
import type { From, Piece, Shelf } from '../../ports/shelf.ts';

const FROM: readonly From[] = ['out', 'err', 'prepare', 'programs', 'files'];
/** In front of each piece stand its side and its size, so that a piece that a power cut tore can be told from a whole one. */
const HEAD = 5;
/** So much of a piece is given out at once. */
const MOST = 1_000_000;
const NAME = /^[a-z0-9][a-z0-9.-]*(?:\/[a-z0-9][a-z0-9.-]*)*$/;

type At = { readonly from: From; readonly at: number; readonly size: number; readonly lies: number };
type Output = { readonly file: Awaited<ReturnType<typeof growing>>; readonly pieces: At[]; printed: number; lies: number };
const isMissing = (error: unknown) => (error as NodeJS.ErrnoException).code === 'ENOENT';
const headOf = (from: From, size: number) => { const head = Buffer.alloc(HEAD); head[0] = FROM.indexOf(from); head.writeUInt32BE(size, 1); return head; };

/** Reads what an output has, and cuts off a last piece that is not whole. */
async function openOutput(path: string): Promise<Output> {
  const file = await growing(path);
  const out: Output = { file, pieces: [], printed: 0, lies: 0 };
  while (out.lies < file.has) {
    const head = Buffer.from(await file.read(out.lies, HEAD));
    const from = head.length === HEAD ? FROM[head[0] ?? -1] : undefined;
    const size = from ? head.readUInt32BE(1) : 0;
    if (!from || out.lies + HEAD + size > file.has) { await file.cut(out.lies); break; }
    out.pieces.push({ from, at: out.printed, size, lies: out.lies + HEAD });
    out.printed += size;
    out.lies += HEAD + size;
  }
  return out;
}

export function shelfIn(place: string): Shelf {
  const path = (name: string) => { if (!NAME.test(name)) throw fault('a name that no shelf has'); return `${place}/${name}`; };
  /** One thing is done to an output at a time, and its file is open only meanwhile. */
  const turns = new Map<string, Promise<unknown>>();
  function inTurn<T>(name: string, does: () => Promise<T>): Promise<T> {
    const mine = (turns.get(name) ?? Promise.resolve()).then(does, does);
    turns.set(name, mine);
    const over = () => { if (turns.get(name) === mine) turns.delete(name); };
    mine.then(over, over);
    return mine;
  }
  /** What is known of each output that was asked for. A piece never changes once it is there. */
  const known = new Map<string, Pick<Output, 'pieces' | 'printed' | 'lies'>>();
  const inOutput = <T>(name: string, does: (output: Output) => Promise<T>): Promise<T> => inTurn(name, async () => {
    const before = known.get(name);
    const output = before ? { file: await growing(path(name)), pieces: [...before.pieces], printed: before.printed, lies: before.lies } : await openOutput(path(name));
    try { const said = await does(output); known.set(name, output); return said; } finally { await output.file.close(); }
  });
  async function adds(output: Output, from: From, bytes: Uint8Array): Promise<boolean> {
    if (!bytes.length) return true;
    try { await output.file.add([headOf(from, bytes.length), bytes]); } catch (error) { if (isNoRoom(error)) return false; throw error; }
    output.pieces.push({ from, at: output.printed, size: bytes.length, lies: output.lies + HEAD });
    output.printed += bytes.length;
    output.lies += HEAD + bytes.length;
    return true;
  }
  const isThere = async (name: string) => { try { await stat(path(name)); return true; } catch (error) { if (isMissing(error)) return false; throw error; } };

  return {
    async put(name, bytes) {
      try { return await lay(path(name), bytes.pieces()) === 'whole' ? 'kept' : 'gone'; } catch (error) { if (isNoRoom(error)) return 'no room'; throw error; }
    },
    async get(name, part) {
      try {
        const all = (await stat(path(name))).size;
        const { at, size } = part ?? { at: 0, size: all };
        return at + size > all ? 'nothing' : { size, async *pieces() {
          try { if (size) yield* createReadStream(path(name), { start: at, end: at + size - 1 }); } catch (error) { if (!isMissing(error)) throw error; yield 'gone'; }
        } };
      } catch (error) { if (isMissing(error)) return 'nothing'; throw error; }
    },
    add: (name, from, bytes) => inOutput(name, async (output) => await adds(output, from, bytes) ? { at: output.printed } : 'no room'),
    async cut(name, at) {
      if (!await isThere(name)) return at === 0 ? 'kept' : 'lacks';
      return inOutput(name, async (output) => {
        if (output.printed <= at) return output.printed === at ? 'kept' : 'lacks';
        const nth = output.pieces.findIndex((one) => one.at + one.size > at);
        const [first] = output.pieces.splice(nth) as [At];
        const left = await output.file.read(first.lies, at - first.at);
        await output.file.cut(first.lies - HEAD);
        output.printed = first.at;
        output.lies = first.lies - HEAD;
        return await adds(output, first.from, left) ? 'kept' : 'no room';
      });
    },
    async length(name) { return await isThere(name) ? inOutput(name, async ({ printed }) => printed) : 0; },
    async piece(name, at): Promise<Piece | 'nothing'> {
      if (!await isThere(name)) return 'nothing';
      return inOutput(name, async ({ file, pieces }) => {
        const one = pieces.findLast((some) => some.at <= at);
        const skip = at - (one?.at ?? 0);
        return one && skip < one.size ? { from: one.from, at, bytes: await file.read(one.lies + skip, Math.min(MOST, one.size - skip)) } : 'nothing';
      });
    },
    async list(folder) {
      try {
        const names = await readdir(path(folder));
        const all = await Promise.all(names.filter((name) => NAME.test(name) && !name.endsWith('.new')).map(async (name) => {
          try { return [{ name, changed: (await stat(`${path(folder)}/${name}`)).mtimeMs }]; } catch (error) { if (isMissing(error)) return []; throw error; }
        }));
        return all.flat();
      } catch (error) { if (isMissing(error)) return []; throw error; }
    },
    async free() {
      try { const { bavail, bsize } = await statfs(place); return bavail * bsize; } catch (error) { if (isMissing(error)) return null; throw error; }
    },
    async drop(name) {
      for (const one of known.keys()) if (one === name || one.startsWith(`${name}/`)) known.delete(one);
      await remove(path(name));
    },
  };
}

/** Makes the folder in which a program keeps everything of its own, open for its account alone. */
export const placeAt = (folder: string): Promise<void> => ownAgain(folder);
