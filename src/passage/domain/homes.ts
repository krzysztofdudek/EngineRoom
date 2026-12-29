import { isFileName, type FileName } from '../../shared/domain/texts.ts';
import { isInTmpdir, withoutPlace } from './brings.ts';

const ASIDE = 'TMPDIR';

/**
 * Where the files of a result lie below one folder, each under its own name. One from `$TMPDIR` lies without that word, or below
 * `TMPDIR/` when something of the copy is in its way there. One whose place is taken there too stays behind, and is not named here.
 */
export function homesOf(names: readonly FileName[]): ReadonlyMap<FileName, FileName> {
  const homes = new Map<FileName, FileName>();
  const [files, folders] = [new Set<string>(), new Set<string>()];
  function lay(name: FileName, at: string): boolean {
    if (!isFileName(at)) return false;
    const parts = at.split('/');
    const above = parts.slice(1).map((_, nth) => parts.slice(0, nth + 1).join('/'));
    if (files.has(at) || folders.has(at) || above.some((one) => files.has(one))) return false;
    files.add(at);
    for (const one of above) folders.add(one);
    homes.set(name, at);
    return true;
  }
  for (const name of names) if (!isInTmpdir(name)) lay(name, name);
  for (const name of names) if (isInTmpdir(name) && !homes.has(name) && !lay(name, withoutPlace(name))) lay(name, `${ASIDE}/${withoutPlace(name)}`);
  return homes;
}
