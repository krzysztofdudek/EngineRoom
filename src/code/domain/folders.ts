import type { WholePath } from '../../shared/domain/texts.ts';

export const isIn = (path: string, folder: string): boolean => path === folder || path.startsWith(folder === '/' ? '/' : `${folder}/`);

const partsOf = (path: string) => path.split('/').filter((name) => name !== '');
const nameFits = (pattern: string, name: string) => new RegExp(`^${pattern.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*+/g, '.*')}$`, 'us').test(name);

/** `/home/alice/films/**` and `/home/alice/films` both mean the folder and all below it. A star in the middle stands for one name. */
export function names(pattern: WholePath, folder: WholePath): boolean {
  const patterns = partsOf(pattern.replace(/(\/\*\*?)?\/*$/, ''));
  const parts = partsOf(folder);
  return patterns.length > 0 && parts.length >= patterns.length && patterns.every((one, at) => nameFits(one, parts[at] as string));
}
/** Whether a file has one of these names, wherever it lies. A star stands for any signs. */
export const isCalled = (names: readonly string[], file: string): boolean => names.some((one) => nameFits(one, file.slice(file.lastIndexOf('/') + 1)));
/** Whether something that a card names could lie below this folder, so that a picture of it would hold that too. */
export function holds(folder: WholePath, pattern: WholePath): boolean {
  const patterns = partsOf(pattern);
  return partsOf(folder).every((name, at) => { const one = patterns[at]; return one !== undefined && nameFits(one, name); });
}
/** The way from a folder to what a card names below it, as Git takes one with stars. */
export const below = (folder: WholePath, pattern: WholePath): string => partsOf(pattern.replace(/(\/\*\*?)?\/*$/, '')).slice(partsOf(folder).length).map((name) => name.replace(/[?[\]\\]/g, '\\$&').replace(/\*+/g, '*')).join('/') || '**';
/** The same for a file of the repository and what its settings say. `**` stands for any folders, none included, and a folder means all in it. */
export function isNamed(patterns: readonly string[], file: string): boolean {
  const fits = (wanted: readonly string[], parts: readonly string[]): boolean => {
    const [first, ...rest] = wanted;
    if (first === undefined) return true;
    if (first === '**') return fits(rest, parts) || (parts.length > 0 && fits(wanted, parts.slice(1)));
    return parts[0] !== undefined && nameFits(first, parts[0]) && fits(rest, parts.slice(1));
  };
  return patterns.some((one) => { const wanted = partsOf(one).filter((name) => name !== '.'); return wanted.length > 0 && fits(wanted, partsOf(file)); });
}
