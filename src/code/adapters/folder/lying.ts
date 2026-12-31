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
export type Found = { readonly about: string; readonly folder: string | null; readonly called: readonly string[]; readonly expected: boolean };
/** `expected`: it lies in a folder to look through `closely`, so what is there may be a client's. */
export type Unseen = { readonly why: 'too-many' | 'cannot-read'; readonly path: string; readonly expected: boolean };
export type Search = { readonly found: readonly Found[]; readonly missed: readonly Unseen[] };
/** A folder of which somebody says what lies in it, from which folder on, and how a folder below that one stands to it. */
export type Named = { readonly root: string; lies(folder: string): 'in' | 'above' | 'beside' };

const codeOf = (error: unknown) => (error as NodeJS.ErrnoException).code;
/** What is not there holds nothing. Of anything else nobody knows what it holds. */
async function unless<T>(ask: Promise<T>, missing: T): Promise<T | 'cannot read'> {
  try { return await ask; } catch (error) { if (codeOf(error) === undefined) throw error; return ['ENOENT', 'ENOTDIR', 'ELOOP'].includes(codeOf(error) as string) ? missing : 'cannot read'; }
}
const isBare = (names: readonly string[]) => ['HEAD', 'objects', 'refs'].every((wanted) => names.includes(wanted));
const under = (folder: string, name: string) => `${folder === '/' ? '' : folder}/${name}`;

/** `at` is where it really lies, and `as` the way on which somebody came there. */
type Step = { readonly at: string; readonly as: string; readonly how: 'in' | 'above' | 'rest' };

/** Looks through the folders `closely` first and with a count of their own. Follows each link to a folder once, and never into the folders of the system. */
export async function repositoriesBelow(roots: readonly string[], closely: readonly Named[]): Promise<Search> {
  const out = new Map<string, Omit<Found, 'called'>>();
  const links: { readonly at: string; readonly leads: string }[] = [];
  const missed: Unseen[] = [];
  const seen = new Set<string>();
  async function leadsTo(at: string, expected: boolean): Promise<string | null> {
    const leads = await unless<string | null>(realpath(at), null);
    if (leads === 'cannot read') { missed.push({ why: 'cannot-read', path: at, expected }); return null; }
    if (leads !== null && leads !== at) links.push({ at, leads });
    return leads;
  }
  async function looksInto({ at: folder, as, how }: Step, isRoot: boolean): Promise<readonly Omit<Step, 'how'>[]> {
    const all = await unless(readdir(folder, { withFileTypes: true }), []);
    if (all === 'cannot read') { missed.push({ why: 'cannot-read', path: folder, expected: how === 'in' || (how === 'above' && isRoot) }); return []; }
    const git = all.find(({ name }) => name === '.git');
    if (git) {
      // One that cannot be read is no repository to Git either, and whoever asks it for the addresses hears so.
      const said = git.isDirectory() ? '' : await unless(readFile(`${folder}/.git`, 'utf8'), '');
      const [, leads] = /^gitdir: (.+)$/m.exec(said) ?? [];
      out.set(folder, { about: leads === undefined ? `${folder}/.git` : resolve(folder, leads).replace(/\/worktrees\/[^/]+$/, ''), folder, expected: how === 'in' });
    } else if (isBare(all.map(({ name }) => name))) { out.set(folder, { about: folder, folder: null, expected: how === 'in' }); return []; }
    const next: Omit<Step, 'how'>[] = [];
    for (const one of all) {
      if (isPassedOver(one.name)) continue;
      const [at, called] = [under(folder, one.name), under(as, one.name)];
      if (one.isDirectory()) { next.push({ at, as: called }); continue; }
      if (!one.isSymbolicLink()) continue;
      const leads = await leadsTo(at, how === 'in');
      const kind = leads === null || (isOfSystem(leads) && !isIn(leads, '/opt')) ? null : await unless(stat(leads), null);
      if (kind !== 'cannot read' && kind?.isDirectory()) next.push({ at: leads as string, as: called });
    }
    return next;
  }

  const machines = new Set<string>();
  /** Nobody has looked into what it gives back. */
  async function walks(from: readonly (Step | null)[], below: (step: Step, next: Omit<Step, 'how'>) => Step['how'] | null): Promise<readonly Step[]> {
    let [level, count] = [from.filter((one) => one !== null), 0];
    for (const { at } of level) machines.add(resolve(at, MACHINES));
    for (let deep = 0; deep <= DEEPEST && level.length; deep += 1) {
      const next: Step[] = [];
      for (let first = 0; first < level.length; first += AT_ONCE) {
        const some = [...new Map(level.slice(first, first + AT_ONCE).map((one) => [one.at, one])).values()].filter(({ at }) => !seen.has(at) && !machines.has(at));
        if (some.length && count >= FOLDERS_MOST) return [...level.slice(first), ...next].filter(({ at }) => !seen.has(at));
        count += some.length;
        // What only leads to a folder of theirs is looked at again with all the rest.
        for (const { at, how } of some) if (how !== 'above') seen.add(at);
        next.push(...(await Promise.all(some.map(async (one) => (await looksInto(one, deep === 0)).flatMap((its) => { const how = below(one, its); return how === null ? [] : [{ ...its, how }]; })))).flat());
      }
      level = next;
    }
    return [];
  }

  for (const { root, lies } of closely) {
    const [at, how] = [await leadsTo(root, true), lies(root)];
    if (at === null || how === 'beside') continue;
    const left = await walks([{ at, as: root, how }], (step, { as }) => { const its = step.how === 'in' ? 'in' : lies(as); return its === 'beside' ? null : its; });
    if (left.length) missed.push({ why: 'too-many', path: root, expected: true });
  }
  const rest = await walks(await Promise.all(roots.map(async (root) => { const at = await leadsTo(root, false); return at === null ? null : { at, as: root, how: 'rest' as const }; })), () => 'rest');
  for (const { at } of rest) missed.push({ why: 'too-many', path: at, expected: false });
  const calledOf = (folder: string | null) => folder === null ? [] : [...new Set(links.filter(({ leads }) => isIn(folder, leads)).map(({ at, leads }) => `${at}${folder.slice(leads.length)}`))];
  return { found: [...out.values()].map((one) => ({ ...one, called: calledOf(one.folder) })), missed };
}

/** So many files are looked at in a folder that somebody else keeps in no repository. */
const FILES_MOST = 100_000;
/** A file in such a folder, with what changes when somebody writes into it. */
export type Loose = { readonly path: string; readonly bytes: number; readonly said: string };
/**
 * All files below the root for which `lies` says `in`, but not those of packages, of Git itself and of a folder `but` that is `in` too.
 * Where it says `above`, something further down may be in.
 */
export async function filesBelow({ root, lies }: Named, but: ReadonlySet<string>): Promise<{ readonly files: readonly Loose[]; readonly missed: { readonly why: 'too-many-files' | 'cannot-read'; readonly path: string } | null }> {
  const files: Loose[] = [];
  const real = await unless<string | null>(realpath(root), null);
  if (real === null) return { files, missed: null };
  if (real === 'cannot read') return { files, missed: { why: 'cannot-read', path: root } };
  const open = [''];
  for (let way = open.pop(); way !== undefined; way = open.pop()) {
    const [folder, how] = [real === '/' && way ? way : `${real}${way}`, lies(root === '/' && way ? way : `${root}${way}`)];
    if (how === 'beside' || (how === 'in' && but.has(folder))) continue;
    const all = await unless(readdir(folder, { withFileTypes: true }), []);
    if (all === 'cannot read') { if (how === 'in' || way === '') return { files, missed: { why: 'cannot-read', path: folder } }; continue; }
    if (isBare(all.map(({ name }) => name))) continue;
    for (const one of all) {
      const path = under(folder, one.name);
      if (one.isDirectory()) { if (one.name !== '.git' && packagesOf(`${way}/${one.name}`) === null) open.push(`${way}/${one.name}`); continue; }
      if (how !== 'in' || !one.isFile()) continue;
      const it = await unless(stat(path), null);
      if (it === 'cannot read') return { files, missed: { why: 'cannot-read', path } };
      if (it) files.push({ path, bytes: it.size, said: `${it.size} ${it.mtimeMs} ${it.ctimeMs} ${it.ino}` });
      if (files.length > FILES_MOST) return { files, missed: { why: 'too-many-files', path: root } };
    }
  }
  return { files, missed: null };
}
