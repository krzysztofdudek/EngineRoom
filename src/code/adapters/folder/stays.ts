// The program that looks where names lead. A folder on the network can keep whoever looks at it for ever, also from ending, so nobody else does it.
// It ends with 0 when all names stay in the folder and all other folders lie in no repository. Any error ends it with another code.
import { lstatSync, realpathSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { isIn } from '../../domain/folders.ts';

const [top, names, folders] = JSON.parse(process.argv[2] ?? '') as readonly [string, readonly string[], readonly string[]];
/** Nothing can lie below a file. */
function isThere(path: string): boolean {
  try { return lstatSync(path, { throwIfNoEntry: false }) !== undefined; } catch (error) { if ((error as NodeJS.ErrnoException).code === 'ENOTDIR') return false; throw error; }
}
/** Where nothing lies, the folder above it says where it would. A link to nothing is an error. */
function staysIn(name: string): boolean {
  let at = name;
  while (!isThere(at)) at = dirname(at);
  return isIn(realpathSync(at), top);
}
/** Nothing of Git lies in it or above it, a repository without files of its own included. */
function isInNone(folder: string): boolean {
  for (let at = realpathSync(folder); ; at = dirname(at)) {
    if (isThere(join(at, '.git')) || (isThere(join(at, 'HEAD')) && isThere(join(at, 'objects')))) return false;
    if (at === '/') return true;
  }
}
process.exit(names.every(staysIn) && folders.every(isInNone) ? 0 : 1);
