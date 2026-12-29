import { constants, createReadStream, createWriteStream } from 'node:fs';
import { chmod, copyFile, cp, link, lstat, mkdir, mkdtemp, open, readdir, rename, rm, symlink, utimes, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { createGunzip, createGzip } from 'node:zlib';
import { END, entriesOf, headOf, tailOf } from './tar.ts';

const beside = (path: string) => `${path}.new`;

/** Writes a file whole or not at all: beside its place first, and then there in one move. */
export async function write(path: string, text: string, mode: number): Promise<void> {
  await writeFile(beside(path), text, { mode });
  await chmod(beside(path), mode);
  await rename(beside(path), path);
}
/** The same for what has to be whole or not there after a power cut too. */
export async function writeFirm(path: string, text: string, mode: number): Promise<void> {
  await writeFile(beside(path), text, { mode });
  await chmod(beside(path), mode);
  await firm(beside(path));
  await rename(beside(path), path);
  await firm(dirname(path));
}
/** Makes a folder that is not there yet, and says when one is. */
export async function newFolder(path: string): Promise<'made' | 'there'> {
  try { await mkdir(path, { mode: 0o700 }); return 'made'; } catch (error) { if ((error as NodeJS.ErrnoException).code === 'EEXIST') return 'there'; throw error; }
}
/** Has a file be there, an empty one when there was none. */
export async function fileThere(path: string): Promise<void> {
  try { await (await open(path, 'wx', 0o600)).close(); } catch (error) { if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error; }
}
/** Whether an ordinary file stands there that this account can read and change. A link is none. Nothing when there is nothing. */
export async function isOwnFile(path: string): Promise<boolean | undefined> {
  try { const it = await lstat(path); return it.isFile() && (it.mode & 0o600) === 0o600; } catch (error) { if ((error as NodeJS.ErrnoException).code === 'ENOENT') return undefined; throw error; }
}
export const folder = (path: string, mode = 0o755): Promise<string | undefined> => mkdir(path, { recursive: true, mode });
/** A folder of this account's own, open for it alone whatever mode somebody has given it. */
export async function ownAgain(path: string): Promise<void> { await folder(path, 0o700); await chmod(path, 0o700); }
/** The same, and never through a link: whatever stands there and is no folder goes, and what a link leads to stays as it is. */
export async function firmFolder(path: string): Promise<void> {
  try { if (!(await lstat(path)).isDirectory()) await remove(path); } catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error; }
  await ownAgain(path);
}
/** Gives a folder the rights that a new one has. */
export async function openFolder(path: string): Promise<void> { if (((await lstat(path)).mode & 0o7777) !== 0o755) await chmod(path, 0o755); }
/** Has a file say that it was changed at this moment. It needs no room on the disk. */
export const touch = (path: string, at: number): Promise<void> => utimes(path, new Date(at), new Date(at));
/** A new folder that only this account can open. */
export const ownFolder = (at: string): Promise<string> => mkdtemp(at);
export async function copyOne(from: string, to: string): Promise<void> { await folder(dirname(to)); await copyFile(from, to); }
/** Copies a folder with all in it. A link in it stays the link it was. */
export async function copyAll(from: string, to: string): Promise<void> { await folder(dirname(to)); await cp(from, to, { recursive: true, verbatimSymlinks: true }); }
export const move = (from: string, to: string): Promise<void> => rename(from, to);
/**
 * Has a folder stand there with all its `parts`. `makes` makes a whole one beside it, and that comes to its place in one move, so of
 * many that begin at once each finds a whole one, and none waits. Where only a part of one was left, the rest is put into it in the
 * order of `parts`: until the last is there, the folder counts for nobody as whole. When `makes` could make none, all stays as it is.
 */
export async function wholeFolder(to: string, parts: readonly string[], makes: () => Promise<string | null>): Promise<void> {
  const isWhole = async () => { for (const part of parts) if (await changedAt(`${to}/${part}`) === null) return false; return true; };
  if (await isWhole()) return;
  const from = await makes();
  if (from === null) return;
  try { await rename(from, to); return; } catch (error) { if (!['ENOTEMPTY', 'EEXIST'].includes((error as NodeJS.ErrnoException).code ?? '')) throw error; }
  if (await isWhole()) return;
  for (const part of parts) {
    if ((await lstat(`${from}/${part}`)).isDirectory()) await folder(`${to}/${part}`, 0o700); else await rename(`${from}/${part}`, `${to}/${part}`);
  }
}
/** Has a link lead somewhere else in one move, so that nobody ever finds none. */
export async function turn(link: string, to: string): Promise<void> {
  await rm(beside(link), { force: true });
  await symlink(to, beside(link));
  await rename(beside(link), link);
}
/** Deletes the one thing that is named, with all in it. */
export const remove = (path: string): Promise<void> => rm(path, { recursive: true, force: true });
/** The first bytes of a file, fewer when it is shorter. */
export async function beginningOf(path: string, most: number): Promise<Buffer> {
  const file = await open(path, 'r');
  try { const { buffer, bytesRead } = await file.read(Buffer.alloc(most), 0, most, 0); return buffer.subarray(0, bytesRead); } finally { await file.close(); }
}

/** Whether only this account can open what stands there, or change it. */
const isOursAlone = ({ mode, uid }: { readonly mode: number; readonly uid: number }) => (mode & 0o077) === 0 && uid === process.getuid?.();
const whyNot = (error: unknown): 'absent' | 'no file' | 'could not ask' => {
  const code = (error as NodeJS.ErrnoException).code ?? '';
  return code === 'ENOENT' ? 'absent' : ['ELOOP', 'EISDIR', 'ENOTDIR', 'ENXIO'].includes(code) ? 'no file' : 'could not ask';
};
/** The first bytes of a file that is open to this account alone. It is judged and read as one and the same file, and a link is none. */
export async function secretIn(path: string, most: number): Promise<Uint8Array | 'absent' | 'open-to-others' | 'no file' | 'could not ask'> {
  try {
    const file = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
    try {
      const it = await file.stat();
      if (!it.isFile()) return 'no file';
      if (!isOursAlone(it)) return 'open-to-others';
      const { buffer, bytesRead } = await file.read(Buffer.alloc(most), 0, most, 0);
      return Uint8Array.from(buffer.subarray(0, bytesRead));
    } finally { await file.close(); }
  } catch (error) { /* whatever it is, there is no key, and whoever asked hears why */ return whyNot(error); }
}
/** What stands in a folder that is open to this account alone. */
export async function secretsIn(path: string): Promise<readonly string[] | 'absent' | 'open-to-others' | 'no file' | 'could not ask'> {
  try {
    const it = await lstat(path);
    return !it.isDirectory() ? 'no file' : isOursAlone(it) ? (await readdir(path)).sort() : 'open-to-others';
  } catch (error) { /* whatever it is, there is no key, and whoever asked hears why */ return whyNot(error); }
}

/** Whether something went wrong only because the disk is full. */
export const isNoRoom = (error: unknown): boolean => ['ENOSPC', 'EDQUOT', 'EFBIG'].includes((error as NodeJS.ErrnoException).code ?? '');

export type Appends = { write(bytes: Uint8Array): Promise<void>; read(at: number, size: number): Promise<Uint8Array>; close(): Promise<void> };
/** Begins an empty file that only grows. A write that fails leaves nothing of it behind. */
export async function appendTo(path: string): Promise<Appends> {
  const file = await open(path, 'w+', 0o600);
  let size = 0;
  return {
    async write(bytes) {
      try {
        for (let at = 0; at < bytes.length;) at += (await file.write(bytes, at, bytes.length - at, size + at)).bytesWritten;
        size += bytes.length;
      } catch (error) { await file.truncate(size); throw error; }
    },
    async read(at, most) {
      const bytes = new Uint8Array(most);
      for (let have = 0; have < most;) {
        const { bytesRead } = await file.read(bytes, have, most - have, at + have);
        if (!bytesRead) return bytes.subarray(0, have);
        have += bytesRead;
      }
      return bytes;
    },
    close: () => file.close(),
  };
}

/** Adds a text to what another program has open for its output. One that nobody reads, or that is full, takes nothing, and nobody waits for it. */
export async function sayInto(path: string, text: string): Promise<boolean> {
  let file: Awaited<ReturnType<typeof open>> | undefined;
  try {
    file = await open(path, constants.O_WRONLY | constants.O_APPEND | constants.O_NONBLOCK | constants.O_NOCTTY);
    await file.write(text);
    return true;
  } catch { /* It is told in another place too. */ return false; } finally { await file?.close(); }
}

/** When something was changed last that stands there, and nothing when nothing does. */
export async function changedAt(path: string): Promise<number | null> {
  try { return (await lstat(path)).mtimeMs; } catch (error) { if (['ENOENT', 'ENOTDIR'].includes((error as NodeJS.ErrnoException).code ?? '')) return null; throw error; }
}
/** Has the disk hold all of a file or a folder, so that a power cut takes nothing of it. */
export async function firm(path: string): Promise<void> {
  const it = await open(path, 'r');
  try { await it.sync(); } finally { await it.close(); }
}

/** Writes what comes, and says whether all of it came. When it broke off, no file is left. */
export async function gather(path: string, pieces: AsyncIterable<Uint8Array | 'gone'>): Promise<'whole' | 'gone'> {
  const file = await appendTo(path);
  let how: 'whole' | 'gone' = 'gone';
  try {
    for await (const piece of pieces) { if (piece === 'gone') return how; await file.write(piece); }
    how = 'whole';
    return how;
  } finally { await file.close(); if (how === 'gone') await remove(path); }
}

/** Packs one file with gzip, and says how many bytes it had. */
export async function pack(from: string, to: string): Promise<number> {
  const source = createReadStream(from);
  await pipeline(source, createGzip(), createWriteStream(to, { mode: 0o600 }));
  return source.bytesRead;
}

export type ToPack = { readonly name: string; readonly kind: 'file' | 'folder' | 'link'; readonly leads: string; readonly mode: number };
/**
 * Packs what lies below a folder into a `tar.gz`, in this order. `sees` gets every piece of the archive before it is packed, and of
 * which file it is. A file that is another one while it is read is an error.
 */
export async function packAll(from: string, all: readonly ToPack[], to: string, sees: (piece: Uint8Array, of: string | null) => void): Promise<void> {
  async function* pieces(): AsyncGenerator<Uint8Array> {
    const plain = (piece: Uint8Array) => { sees(piece, null); return piece; };
    for (const one of all) {
      if (one.kind !== 'file') { yield plain(headOf({ ...one, size: 0 })); continue; }
      const file = await open(`${from}/${one.name}`, 'r');
      try {
        const { size } = await file.stat();
        yield plain(headOf({ ...one, size }));
        let left = size;
        for await (const piece of file.createReadStream({ autoClose: false }) as AsyncIterable<Uint8Array>) { left -= piece.length; sees(piece, one.name); yield piece; }
        if (left !== 0) throw Object.assign(new Error('changed'), { code: 'CHANGED' });
        yield plain(tailOf(size));
      } finally { await file.close(); }
    }
    yield plain(END);
  }
  await pipeline(pieces(), createGzip({ level: 1 }), createWriteStream(to, { mode: 0o600 }));
}

/**
 * Unpacks what comes beside its place, and puts it there in one move when nothing lies there. `other` when it broke off, is no gzip
 * or is not `length` bytes long, and then nothing is left of it.
 */
export async function unpackOne(packed: AsyncIterable<Uint8Array | 'gone'>, to: string, length: number, mode: number): Promise<'there' | 'taken' | 'other'> {
  await folder(dirname(to));
  await remove(beside(to));
  const file = await open(beside(to), 'wx', mode);
  const wrong = Object.assign(new Error('Z_DATA_ERROR'), { code: 'Z_DATA_ERROR' });
  const came = async function* () { for await (const piece of packed) { if (piece === 'gone') throw wrong; yield piece; } };
  let size = 0;
  try {
    await pipeline(came, createGunzip(), async (plain) => { for await (const piece of plain as AsyncIterable<Uint8Array>) { size += piece.length; if (size > length) throw wrong; await file.writeFile(piece); } });
    if (size !== length) return 'other';
    await link(beside(to), to);
    return 'there';
  } catch (error) {
    const { code = '' } = error as NodeJS.ErrnoException;
    if (code === 'EEXIST') return 'taken';
    if (!code.startsWith('Z_')) throw error;
    return 'other';
  } finally { await file.close(); await remove(beside(to)); }
}

/**
 * Unpacks a `tar.gz` below a folder, and says what the archive names outermost: `web/node_modules`, and not `web`, when it says
 * nothing of `web` itself. What would lie elsewhere is left out.
 */
export async function unpack(archive: string, to: string): Promise<readonly string[]> {
  const outermost: string[] = [];
  const below = (name: string) => !name.startsWith('/') && !name.split('/').includes('..') && name !== '';
  const source = createReadStream(archive);
  const plain = createGunzip();
  source.once('error', (error) => plain.destroy(error));
  for await (const { name, kind, leads, mode, bytes } of entriesOf(source.pipe(plain))) {
    const path = `${to}/${name}`;
    if (!below(name)) continue;
    if (!outermost.some((one) => name === one || name.startsWith(`${one}/`))) outermost.push(name);
    if (kind === 'folder') { await folder(path); continue; }
    await folder(dirname(path));
    if (kind === 'link') { await remove(path); await symlink(leads, path); }
    // A file that was named twice comes as a second name of itself.
    else if (kind === 'same') { if (below(leads) && leads !== name) { await remove(path); await link(`${to}/${leads}`, path); } }
    else {
      const file = await open(path, 'w', mode);
      try { for await (const piece of bytes) await file.write(piece); } finally { await file.close(); }
      await chmod(path, mode);
    }
  }
  return outermost;
}

/**
 * Opens every folder in a folder that was closed to this account by itself. One that belongs to another account stays an error,
 * and one that goes meanwhile is passed over.
 */
export async function unlock(path: string): Promise<void> {
  try {
    if (!(await lstat(path)).isDirectory()) return;
    await chmod(path, 0o700);
    for (const one of await readdir(path, { withFileTypes: true })) if (one.isDirectory()) await unlock(`${path}/${one.name}`);
  } catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error; }
}
/** Deletes a folder also when folders in it were closed to this account by itself. */
export async function removeLocked(path: string): Promise<void> {
  try { await remove(path); } catch (error) {
    if (!['EACCES', 'EPERM', 'ENOTEMPTY'].includes((error as NodeJS.ErrnoException).code ?? '')) throw error;
    await unlock(path);
    await remove(path);
  }
}

/** Adds whole lines to a file and has them on the disk before it says so. When that fails nothing of them is left, and what a power cut left of an older one does not run into them. */
export async function addLines(path: string, lines: readonly string[]): Promise<void> {
  const file = await open(path, 'a+', 0o600);
  try {
    const { size } = await file.stat();
    const { buffer } = await file.read(Buffer.alloc(1), 0, 1, Math.max(0, size - 1));
    const torn = size > 0 && buffer[0] !== 10;
    try { await file.appendFile(`${torn ? '\n' : ''}${lines.map((line) => `${line}\n`).join('')}`); await file.datasync(); } catch (error) { await file.truncate(size); throw error; }
  } finally { await file.close(); }
}

/** Opens a file that grows, a new one or one that is there, and hands over the bytes it has. */
export async function growing(path: string): Promise<{ readonly has: number; add(bytes: readonly Uint8Array[]): Promise<void>; cut(size: number): Promise<void>; read(at: number, size: number): Promise<Uint8Array>; close(): Promise<void> }> {
  await folder(dirname(path), 0o700);
  const file = await open(path, 'a+', 0o600);
  let { size } = await file.stat();
  return {
    has: size,
    async add(bytes) {
      const all = Buffer.concat(bytes);
      try { await file.appendFile(all); await file.datasync(); size += all.length; } catch (error) { await file.truncate(size); throw error; }
    },
    async cut(to) { await file.truncate(to); size = to; },
    async read(at, most) {
      const bytes = new Uint8Array(Math.max(0, Math.min(most, size - at)));
      for (let have = 0; have < bytes.length;) {
        const { bytesRead } = await file.read(bytes, have, bytes.length - have, at + have);
        if (!bytesRead) return bytes.subarray(0, have);
        have += bytesRead;
      }
      return bytes;
    },
    close: () => file.close(),
  };
}

/** Writes what comes beside its place, has it on the disk, and moves it there when all of it came. */
export async function lay(path: string, pieces: AsyncIterable<Uint8Array | 'gone'>): Promise<'whole' | 'gone'> {
  await folder(dirname(path), 0o700);
  if (await gather(beside(path), pieces) === 'gone') return 'gone';
  const file = await open(beside(path), 'r');
  try { await file.sync(); } finally { await file.close(); }
  await rename(beside(path), path);
  return 'whole';
}
