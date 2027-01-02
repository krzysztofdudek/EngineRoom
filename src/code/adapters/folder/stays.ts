// The program that looks where names lead. A folder on the network can keep whoever looks at it for ever, also from ending, so nobody else does it.
// It ends with 0 when all names stay in the folder and all other folders lie in no repository. Any error ends it with another code.
import { lstat, realpath } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { isIn } from '../../domain/folders.ts';

/** Whoever asks ends it sooner than this, unless that one was ended itself. A look that hangs holds back every other way to end. */
AbortSignal.timeout(Number(process.argv[3] ?? 1_500)).addEventListener('abort', () => process.kill(process.pid, 'SIGKILL'));
const [top, names, folders] = JSON.parse(process.argv[2] ?? '') as readonly [string, readonly string[], readonly string[]];
/** Nothing can lie below a file. */
async function isThere(path: string): Promise<boolean> {
  try { await lstat(path); return true; } catch (error) { if (['ENOENT', 'ENOTDIR'].includes((error as NodeJS.ErrnoException).code ?? '')) return false; throw error; }
}
/** Where nothing lies, the folder above it says where it would. A link to nothing is an error. */
async function staysIn(name: string): Promise<boolean> {
  let at = name;
  while (!await isThere(at)) at = dirname(at);
  return isIn(await realpath(at), top);
}
/** Nothing of Git lies in it or above it, a repository without files of its own included. */
async function isInNone(folder: string): Promise<boolean> {
  for (let at = await realpath(folder); ; at = dirname(at)) {
    if (await isThere(join(at, '.git')) || (await isThere(join(at, 'HEAD')) && await isThere(join(at, 'objects')))) return false;
    if (at === '/') return true;
  }
}
for (const name of names) if (!await staysIn(name)) process.exit(1);
for (const folder of folders) if (!await isInNone(folder)) process.exit(1);
process.exit(0);
