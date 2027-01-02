import type { WholePath } from '../../shared/domain/texts.ts';
import { isIn } from './folders.ts';

/** Joins and takes out `.` and `..`, as a program would that is started in this folder. Links are not followed here. */
export function joined(folder: string, path: string): string {
  const out: string[] = [];
  for (const name of (path.startsWith('/') ? path : `${folder}/${path}`).split('/')) {
    if (name === '..') out.pop();
    else if (name !== '' && name !== '.') out.push(name);
  }
  return `/${out.join('/')}`;
}
/** From one folder to a path, with `..` where it has to go up. */
export function relative(from: string, to: string): string {
  const [a, b] = [from, to].map((path) => path.split('/').filter((name) => name !== '')) as [string[], string[]];
  let same = 0;
  while (same < a.length && same < b.length && a[same] === b[same]) same += 1;
  return [...a.slice(same).map(() => '..'), ...b.slice(same)].join('/') || '.';
}
/**
 * Whether a link leads to a place in its own folder, also when that folder lies elsewhere: it says the way from where it lies and goes up no
 * further than to the top. A `..` behind a name would go on from wherever that name leads, so it counts as a way out.
 */
export function staysInside(name: string, leads: string): boolean {
  const ways = leads.split('/').filter((one) => one !== '' && one !== '.');
  const down = ways.findIndex((one) => one !== '..');
  const up = down < 0 ? ways.length : down;
  return !leads.startsWith('/') && up < name.split('/').length && !ways.slice(up).includes('..');
}
export const nameOf = (path: string): string => path.split('/').at(-1) as string;
export const folderOf = (path: string): string => path.slice(0, path.lastIndexOf('/')) || '/';

/** `--config=/tmp/one.json` is an option and a path. */
export function partsOf(word: string): { readonly before: string; readonly path: string } {
  const [, before = '', path = ''] = /^(--?[\w-]+=)?([\s\S]*)$/.exec(word) ?? [];
  return { before, path };
}
/** Another computer has these of its own. */
export const isOfSystem = (path: string): boolean => /^\/(bin|sbin|lib\d*|usr|opt|etc|dev|proc|sys|run|nix|System|Library|Applications)(\/|$)/.test(path);
/** What the running system shows there can lead anywhere, also into any folder. */
export const isOfRunning = (path: string): boolean => /^\/(dev|proc)(\/|$)/.test(path);
/** Only what no shell and no program takes for more than a name, a path or an option. Anything else can hide a path. */
export const isPlain = (word: string): boolean => /^[\p{L}\d._+/-]*(=[\p{L}\d._+/-]*)?$/u.test(word) && !/\.\.|\/\//.test(word);
/** The paths that a plain word names, or nothing when one is glued to an option. */
export function pathsOf(word: string): readonly string[] | null {
  const [name = '', value = ''] = word.split('=');
  if (!name.startsWith('-')) return [name, value].filter((one) => one !== '');
  return name.includes('/') ? null : value === '' ? [] : [value];
}
/** An option that holds a command (`sh -c`, `env -S`) or begins in another folder (`env -C`, `--directory`), also among others or with more behind it. */
export const turnsWords = (word: string): boolean => /^-([A-Za-z]*c$|[A-Za-z]*[CS]|-(ch|sp|dir|cwd|pref))/.test(word);
/** A program in the home of the person, by its whole path. A job gets a copy, which it finds by the name alone. */
export const isProgram = (path: string): boolean => /\/bin\/[^/]+$/.test(path);

export type Known = { readonly home: WholePath; readonly temporary: readonly WholePath[] };
/** A temporary folder that holds the home of the person would open all of it. */
const temporaryOf = ({ home, temporary }: Known) => temporary.filter((one) => one !== '/' && !isIn(home, one));
export const isTemporary = (path: string, known: Known): boolean => temporaryOf(known).some((one) => isIn(path, one));
/** Folders in which many pieces of work lie: the home and what is above it, the hidden ones in it, and the temporary folder itself. */
export function isOfMany(path: string, known: Known): boolean {
  if (path === '/' || isIn(known.home, path) || temporaryOf(known).includes(path as WholePath)) return true;
  return isIn(path, known.home) && /^(\.|Library(\/|$))/.test(path.slice(known.home.length + 1));
}

const HERE = /(?<![\w./~-])\/(?:Users|home|root|private|tmp|var\/folders|var\/tmp|Volumes|mnt|srv)\/[^\s"'`;|&)<>:,]+/g;
/** Paths in the middle of a text, such as a script that stands in the command itself. */
export const pathsIn = (text: string): readonly string[] => [...new Set([...text.matchAll(HERE)].map(([path]) => path))];
