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
/** An option without a path, or a number with a point or without one: nobody has to look for it on the disk. */
export const namesNothing = (word: string): boolean => /^-[^=/]*$/.test(word) || /^\d+(\.\d+)?$/.test(word);
/** A path that only a shell or the program itself would find, in the middle of a text or of an option, and one that goes back behind a name, which may be a link. */
export const hidesPath = (word: string): boolean => (/\s/.test(word) && /[/$~]|\.\./.test(word)) || (word.startsWith('-') && partsOf(word).before === '' && word.includes('/')) || /(^|\/)(?!\.\.?\/)[^/]+\/\.\.(\/|$)/.test(word);
/** `MINUTES=15`, as it stands behind `env`. */
export const variableIn = (word: string): string | null => /^[A-Za-z_]\w*=([\s\S]*)$/.exec(word)?.[1] ?? null;
/** A program that begins in another folder finds other files under the same names. */
export const movesFolder = (word: string): boolean => /^(-C|--chdir|--directory|--cwd)(=|$)/.test(word);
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
