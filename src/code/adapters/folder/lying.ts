// Finds the repositories on this computer without asking Git about each folder.
import { readdir, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';

/** `~/repos/example.com/brook/tidebook`, and two more. */
const DEEPEST = 6;
/** Somebody with a great many folders waits a second and no longer. The ones near the top come first. */
const FOLDERS_MOST = 30_000;
const AT_ONCE = 64;
/** What programs lay there, and on a Mac the folder whose opening asks the person a question. */
const isPassedOver = (name: string) => name.startsWith('.') || name === 'node_modules' || name === 'Library';

/** On a Mac OrbStack shows the files of its virtual machines there, and whoever reads them reaches into those machines. */
const MACHINES = 'OrbStack';

/** `about` is the folder in which Git keeps a repository, the same for all its working copies. */
export type Found = { readonly about: string; readonly folder: string | null };

export async function repositoriesBelow(roots: readonly string[]): Promise<readonly Found[]> {
  const out: Found[] = [];
  let level: readonly string[] = roots;
  const machines = new Set(roots.map((root) => resolve(root, MACHINES)));
  const seen = new Set<string>();
  for (let deep = 0; deep <= DEEPEST && level.length; deep += 1) {
    const next: string[] = [];
    for (let at = 0; at < level.length && seen.size < FOLDERS_MOST; at += AT_ONCE) {
      const some = level.slice(at, at + AT_ONCE).filter((one) => !seen.has(one) && !machines.has(one));
      for (const one of some) seen.add(one);
      next.push(...(await Promise.all(some.map((one) => looksInto(one, out)))).flat());
    }
    level = next;
  }
  return out;
}

/** Gives the folders below. What does not open cannot have been copied by this person either. */
async function looksInto(folder: string, out: Found[]): Promise<readonly string[]> {
  const all = await readdir(folder, { withFileTypes: true }).catch((error: NodeJS.ErrnoException) => { if (error.code) return []; throw error; });
  const git = all.find(({ name }) => name === '.git');
  if (git) {
    const said = git.isDirectory() ? '' : await readFile(`${folder}/.git`, 'utf8').catch((error: NodeJS.ErrnoException) => { if (error.code) return ''; throw error; });
    const [, leads] = /^gitdir: (.+)$/m.exec(said) ?? [];
    out.push({ about: leads === undefined ? `${folder}/.git` : resolve(folder, leads).replace(/\/worktrees\/[^/]+$/, ''), folder });
  } else if (['HEAD', 'objects', 'refs'].every((wanted) => all.some(({ name }) => name === wanted))) { out.push({ about: folder, folder: null }); return []; }
  return all.filter((one) => one.isDirectory() && !isPassedOver(one.name)).map(({ name }) => `${folder === '/' ? '' : folder}/${name}`);
}
