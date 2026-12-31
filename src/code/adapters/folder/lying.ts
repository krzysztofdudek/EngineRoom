// Finds the repositories on this computer without asking Git about each folder.
import { readdir, readFile, realpath, stat } from 'node:fs/promises';
import { resolve } from 'node:path';
import { isIn } from '../../domain/folders.ts';
import { packagesOf } from '../../domain/packages.ts';
import { isOfSystem } from '../../domain/paths.ts';

/** `~/repos/example.com/brook/tidebook`, and two more. */
const DEEPEST = 6;
/** Somebody with a great many folders waits a second and no longer. The ones near the top come first. */
const FOLDERS_MOST = 30_000;
const AT_ONCE = 64;
/** What programs lay there, and on a Mac the folder whose opening asks the person a question. */
const isPassedOver = (name: string) => name.startsWith('.') || name === 'node_modules' || name === 'Library';

/** On a Mac OrbStack shows the files of its virtual machines there, and whoever reads them reaches into those machines. */
const MACHINES = 'OrbStack';

/** `about` is the folder in which Git keeps a repository, the same for all its working copies. `called` are the ways to `folder` through a link. */
export type Found = { readonly about: string; readonly folder: string | null; readonly called: readonly string[] };
export type Search = { readonly found: readonly Found[]; readonly missed: { readonly why: 'too-many' | 'cannot-read'; readonly path: string } | null };

const codeOf = (error: unknown) => (error as NodeJS.ErrnoException).code;
/** What is not there holds nothing. Of anything else nobody knows what it holds. */
async function unless<T>(ask: Promise<T>, missing: T): Promise<T | 'cannot read'> {
  try { return await ask; } catch (error) { if (codeOf(error) === undefined) throw error; return ['ENOENT', 'ENOTDIR', 'ELOOP'].includes(codeOf(error) as string) ? missing : 'cannot read'; }
}
const isBare = (names: readonly string[]) => ['HEAD', 'objects', 'refs'].every((wanted) => names.includes(wanted));
const under = (folder: string, name: string) => `${folder === '/' ? '' : folder}/${name}`;

/** Follows each link to a folder once, and never into the folders of the system. */
export async function repositoriesBelow(roots: readonly string[]): Promise<Search> {
  const out: Omit<Found, 'called'>[] = [];
  const links: { readonly at: string; readonly leads: string }[] = [];
  let missed: Search['missed'] = null;
  const misses = (why: NonNullable<Search['missed']>['why'], path: string) => { missed ??= { why, path }; };
  const seen = new Set<string>();
  async function leadsTo(at: string): Promise<string | null> {
    const leads = await unless<string | null>(realpath(at), null);
    if (leads === 'cannot read') misses('cannot-read', at);
    if (leads === 'cannot read' || leads === null) return null;
    if (leads !== at) links.push({ at, leads });
    return leads;
  }
  async function looksInto(folder: string): Promise<readonly string[]> {
    const all = await unless(readdir(folder, { withFileTypes: true }), []);
    if (all === 'cannot read') { misses('cannot-read', folder); return []; }
    const git = all.find(({ name }) => name === '.git');
    if (git) {
      const said = git.isDirectory() ? '' : await unless(readFile(`${folder}/.git`, 'utf8'), '');
      if (said === 'cannot read') misses('cannot-read', folder);
      const [, leads] = /^gitdir: (.+)$/m.exec(said) ?? [];
      out.push({ about: leads === undefined ? `${folder}/.git` : resolve(folder, leads).replace(/\/worktrees\/[^/]+$/, ''), folder });
    } else if (isBare(all.map(({ name }) => name))) { out.push({ about: folder, folder: null }); return []; }
    const next: string[] = [];
    for (const one of all) {
      if (isPassedOver(one.name)) continue;
      const at = under(folder, one.name);
      if (one.isDirectory()) { next.push(at); continue; }
      if (!one.isSymbolicLink()) continue;
      const leads = await leadsTo(at);
      const kind = leads === null || (isOfSystem(leads) && !isIn(leads, '/opt')) ? null : await unless(stat(leads), null);
      if (kind !== 'cannot read' && kind?.isDirectory()) next.push(leads as string);
    }
    return next;
  }

  let level: readonly string[] = (await Promise.all(roots.map(leadsTo))).filter((one) => one !== null);
  const machines = new Set(level.map((root) => resolve(root, MACHINES)));
  for (let deep = 0; deep <= DEEPEST && level.length; deep += 1) {
    const next: string[] = [];
    for (let at = 0; at < level.length; at += AT_ONCE) {
      const some = [...new Set(level.slice(at, at + AT_ONCE))].filter((one) => !seen.has(one) && !machines.has(one));
      if (some.length && seen.size >= FOLDERS_MOST) { misses('too-many', roots[0] ?? '/'); break; }
      for (const one of some) seen.add(one);
      next.push(...(await Promise.all(some.map(looksInto))).flat());
    }
    level = next;
  }
  const calledOf = (folder: string | null) => folder === null ? [] : links.filter(({ leads }) => isIn(folder, leads)).map(({ at, leads }) => `${at}${folder.slice(leads.length)}`);
  return { found: out.map((one) => ({ ...one, called: calledOf(one.folder) })), missed };
}

/** So many files are looked at in a folder that somebody else keeps in no repository. */
const FILES_MOST = 100_000;
/** A file in such a folder, with what changes when somebody writes into it. */
export type Loose = { readonly path: string; readonly bytes: number; readonly said: string };
/**
 * All files below this folder for which `lies` says `in`, but not those in one of the folders `but`, those of packages and those of Git itself.
 * Where `lies` says `above`, something further down may be in.
 */
export async function filesBelow(root: string, lies: (folder: string) => 'in' | 'above' | 'beside', but: ReadonlySet<string>): Promise<{ readonly files: readonly Loose[]; readonly missed: string | null }> {
  const files: Loose[] = [];
  const open = [root];
  for (let folder = open.pop(); folder !== undefined; folder = open.pop()) {
    const how = lies(folder);
    if (how === 'beside' || but.has(folder)) continue;
    const all = await unless(readdir(folder, { withFileTypes: true }), []);
    if (all === 'cannot read') return { files, missed: folder };
    if (isBare(all.map(({ name }) => name))) continue;
    for (const one of all) {
      const path = under(folder, one.name);
      if (one.isDirectory()) { if (one.name !== '.git' && packagesOf(path.slice(root.length)) === null) open.push(path); continue; }
      if (how !== 'in' || !one.isFile()) continue;
      const it = await unless(stat(path), null);
      if (it === 'cannot read') return { files, missed: path };
      if (it) files.push({ path, bytes: it.size, said: `${it.size} ${it.mtimeMs} ${it.ctimeMs} ${it.ino}` });
      if (files.length > FILES_MOST) return { files, missed: root };
    }
  }
  return { files, missed: null };
}
