import { createReadStream } from 'node:fs';
import { lstat, readdir, stat } from 'node:fs/promises';
import { isNoRoom, move, remove, unpackOne } from '../../../careful/files.ts';
import type { WholePath } from '../../domain/texts.ts';
import type { Disk } from '../../ports/disk.ts';

const isMissing = (error: unknown) => (error as NodeJS.ErrnoException).code === 'ENOENT';
async function goes(at: string, before: number): Promise<'done' | 'could not ask'> {
  try { if ((await lstat(at)).mtimeMs < before) await remove(at); return 'done'; } catch { return 'could not ask'; }
}

/** One thing after the other, so that whoever else waits has a turn between two. */
async function takenBy(at: string): Promise<number> {
  try {
    const found = await lstat(at);
    let bytes = found.blocks * 512;
    if (found.isDirectory()) for (const name of await readdir(at)) bytes += await takenBy(`${at}/${name}`);
    return bytes;
  } catch (error) { if (isMissing(error)) return 0; throw error; }
}

export const realDisk: Disk = {
  async read(at) {
    try { const { size } = await stat(at); return { size, async *pieces() { yield* createReadStream(at); } }; } catch (error) { if (isMissing(error)) return 'nothing'; throw error; }
  },
  async isEmpty(at) {
    try { return (await readdir(at)).length === 0; } catch (error) {
      const { code } = error as NodeJS.ErrnoException;
      if (code === 'ENOENT') return true;
      if (code === 'ENOTDIR') return false;
      throw error;
    }
  },
  async unpack(at, { length, runs, bytes }) {
    try { return await unpackOne(bytes.pieces(), at, length, runs ? 0o700 : 0o600); } catch (error) { return isNoRoom(error) ? 'no room' : 'could not ask'; }
  },
  async move(from, to) {
    try { await move(from, to); return 'done'; } catch (error) { return ['ENOTEMPTY', 'EEXIST', 'ENOTDIR'].includes((error as NodeJS.ErrnoException).code ?? '') ? 'taken' : 'could not ask'; }
  },
  async drop(at) { try { await remove(at); return 'done'; } catch { return 'could not ask'; } },
  async changed(at) { try { return (await lstat(at)).mtimeMs; } catch (error) { if (isMissing(error)) return 'nothing'; throw error; } },
  async folders(at) {
    try {
      const all = [];
      for (const one of await readdir(at, { withFileTypes: true })) {
        const changed = one.isDirectory() ? await realDisk.changed(`${at}/${one.name}` as WholePath) : 'nothing';
        if (changed !== 'nothing') all.push({ name: one.name, changed });
      }
      return all;
    } catch (error) { return isMissing(error) ? [] : 'could not ask'; }
  },
  async takes(at) { try { return await takenBy(at); } catch { return 'could not ask'; } },
  async tidy(folder, before) {
    if (await realDisk.changed(folder) === 'nothing') return 'done';
    try {
      const all = await Promise.all((await readdir(folder)).map((name) => goes(`${folder}/${name}`, before)));
      return all.every((how) => how === 'done') ? 'done' : 'could not ask';
    } catch { return 'could not ask'; }
  },
};
