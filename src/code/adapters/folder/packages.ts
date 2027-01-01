// The packages of a project without settings, as they lie in the folder of the person.
import { createHash } from 'node:crypto';
import { lstat, readdir, readFile, readlink, stat } from 'node:fs/promises';
import { beginningOf, folder as makes, isNoRoom, move, packAll, remove, touch, write, type ToPack } from '../../../careful/files.ts';
import { fault } from '../../../shared/domain/fault.ts';
import { isSum, isWholePath, type FileName, type Mark, type Sum } from '../../../shared/domain/texts.ts';
import { staysInside } from '../../domain/paths.ts';
import { isBuilt, isNamedLikeBuilt } from '../../domain/packages.ts';
import type { Folder } from '../../ports/folder.ts';

type One = ToPack & { readonly said: string };
/** Tools keep what they have made there, and make it again. */
const MADE = /^\.(cache|vite|vite-temp)$/;
/** So often it is packed when somebody installs meanwhile. */
const LOOKS_MOST = 3;
const codeOf = (error: unknown) => (error as NodeJS.ErrnoException).code ?? '';

/** Everything in these folders, in the same order each time. */
async function within(top: string, folders: readonly string[]): Promise<readonly One[]> {
  const out: One[] = [];
  async function walks(name: string): Promise<void> {
    out.push({ name, kind: 'folder', leads: '', mode: 0o755, said: '' });
    for (const one of (await readdir(`${top}/${name}`, { withFileTypes: true })).toSorted((a, b) => a.name < b.name ? -1 : 1)) {
      const path = `${name}/${one.name}`;
      if (one.isDirectory()) { if (!MADE.test(one.name)) await walks(path); continue; }
      if (one.isSymbolicLink()) { const leads = await readlink(`${top}/${path}`); out.push({ name: path, kind: 'link', leads, mode: 0o777, said: '' }); continue; }
      if (!one.isFile()) continue;
      const { mode, size, mtimeMs, ctimeMs } = await lstat(`${top}/${path}`);
      out.push({ name: path, kind: 'file', leads: '', mode: mode & 0o100 ? 0o755 : 0o644, said: `${size} ${mtimeMs} ${ctimeMs}` });
    }
  }
  for (const folder of folders.toSorted()) {
    const leads = (await lstat(`${top}/${folder}`)).isSymbolicLink() ? await readlink(`${top}/${folder}`) : null;
    // What it leads to goes along in its own place.
    if (leads !== null && staysInside(folder, leads)) out.push({ name: folder, kind: 'link', leads, mode: 0o777, said: '' }); else await walks(folder);
  }
  return out;
}
const leadsOut = ({ kind, name, leads }: ToPack) => kind === 'link' && !staysInside(name, leads);
/** What of them can be packed: through a link that leads out a job could change what lies outside of its copy. */
const carried = async (top: string, folders: readonly string[]) => (await within(top, folders)).filter((one) => !leadsOut(one));
/** `out`: the links in them that stay behind. `moves`: there is none, and nothing in them was made for this system alone. */
export async function looked(top: string, folders: readonly string[]): Promise<{ readonly moves: boolean; readonly out: readonly string[] }> {
  const all = await within(top, folders);
  const out = all.filter(leadsOut).map(({ name }) => name);
  if (out.length) return { moves: false, out };
  for (const one of all) if (one.kind === 'file' && (isNamedLikeBuilt(one.name) || (one.mode === 0o755 && isBuilt(await beginningOf(`${top}/${one.name}`, 4))))) return { moves: false, out };
  return { moves: true, out };
}

/** Where the sum of these files stands, as they lie there now. */
const notedAt = (at: string, top: string, rules: Mark, all: readonly One[]) => `${at}/${createHash('sha256').update(JSON.stringify([top, rules, all])).digest('hex')}.noted`;
/** The sum of what was packed before out of the same files, wherever that lies in the cache. */
export async function known(at: string, top: string, folders: readonly FileName[], rules: Mark, now: number): Promise<{ readonly sum: Sum } | null> {
  const noted = notedAt(at, top, rules, await carried(top, folders));
  const sum = await textIn(noted);
  if (!isSum(sum) || await packed(at, sum) === 'gone') return null;
  for (const one of [noted, fileOf(at, sum)]) await touch(one, now);
  return { sum };
}
/** What is packed lies there until it is whole. */
export const halfOf = (at: string, rules: Mark, now: number) => `${at}/${rules}-${now}.half`;
/** `at` is the folder of the repository in the cache. */
export async function packs(at: string, top: string, folders: readonly FileName[], rules: Mark, look: () => (piece: Uint8Array) => boolean, now: number): Promise<Exclude<Awaited<ReturnType<Folder['pack']>>, 'could not ask' | 'no-room'>> {
  await makes(at, 0o700);
  const half = halfOf(at, rules, now);
  try {
    for (let looks = 0; looks < LOOKS_MOST; looks += 1) {
      const all = await carried(top, folders);
      const noted = notedAt(at, top, rules, all);
      const sum = createHash('sha256');
      let [last, sees, found]: [string | null, ReturnType<typeof look>, string | undefined] = [null, look(), undefined];
      try {
        await packAll(top, all, half, (piece, of) => {
          sum.update(piece);
          if (of === null || found !== undefined) return;
          if (of !== last) { last = of; sees = look(); }
          if (sees(piece)) found = of;
        });
      } catch (error) { if (['CHANGED', 'ENOENT', 'ENOTDIR'].includes(codeOf(error)) && !isNoRoom(error)) continue; throw error; }
      if (found !== undefined) return { found };
      if (JSON.stringify(await carried(top, folders)) !== JSON.stringify(all)) continue;
      const said = sum.digest('hex');
      if (!isSum(said)) throw fault('a sum has a sign that no sum has');
      await move(half, fileOf(at, said));
      await touch(fileOf(at, said), now);
      await write(noted, said, 0o600);
      await touch(noted, now);
      return { sum: said };
    }
    return 'still changes';
  } finally { await remove(half); }
}
const fileOf = (at: string, sum: Sum) => `${at}/${sum}.packages`;
async function textIn(path: string): Promise<string> { try { return await readFile(path, 'utf8'); } catch (error) { if (codeOf(error) === 'ENOENT') return ''; throw error; } }
export async function packed(at: string, sum: Sum): Promise<Exclude<Awaited<ReturnType<Folder['packed']>>, 'could not ask'>> {
  const file = fileOf(at, sum);
  try { const { size } = await stat(file); return isWholePath(file) ? { file, bytes: size } : 'gone'; } catch (error) { if (codeOf(error) === 'ENOENT') return 'gone'; throw error; }
}
