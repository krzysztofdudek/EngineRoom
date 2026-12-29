import { access, lstat, readFile, readlink } from 'node:fs/promises';
import { isName, type Name } from '../../../shared/domain/texts.ts';
import type { Installed } from '../../ports/installed.ts';

const codeOf = (error: unknown) => (error as NodeJS.ErrnoException).code ?? '';
export async function isThere(path: string): Promise<boolean | 'could not ask'> {
  try { await access(path); return true; } catch (error) { return codeOf(error) === 'ENOENT' ? false : 'could not ask'; }
}
/** Whatever bears the name counts: another program there is somebody's, and the installer leaves it. */
async function isNamed(path: string): Promise<boolean | 'could not ask'> {
  try { await lstat(path); return true; } catch (error) { return codeOf(error) === 'ENOENT' ? false : 'could not ask'; }
}
const rootOf = (home: string) => `${home}/.oma/engine-room/program`;

export async function laidIn(home: string): ReturnType<Installed['laid']> {
  const root = rootOf(home);
  let version: string;
  try { version = await readlink(`${root}/current`); } catch (error) { return codeOf(error) === 'ENOENT' ? 'absent' : codeOf(error) === 'EINVAL' ? 'incomplete' : 'could not ask'; }
  if (!isName(version)) return 'incomplete';
  // The release names each file of its program in `files`.
  let files: readonly string[];
  try { files = (await readFile(`${root}/${version}/files`, 'utf8')).split('\n').filter(Boolean); } catch (error) { return codeOf(error) === 'ENOENT' ? 'incomplete' : 'could not ask'; }
  const parts = await Promise.all([
    ...['node', 'src/programs/command.ts', ...files].map((one) => isThere(`${root}/${version}/${one}`)),
    isThere(`${root}/start`), isThere(`${root}/lease`), isNamed(`${home}/.local/bin/lease`),
  ]);
  return parts.includes('could not ask') ? 'could not ask' : parts.every(Boolean) ? { version } : 'incomplete';
}

/** The file of a service, when it starts the program of this home. Another home has a service of the same name. */
export async function ourService(home: string, file: string, which: 'receiver' | 'queue'): Promise<'ours' | 'absent' | 'could not ask'> {
  try { return (await readFile(file, 'utf8')).includes(`'${rootOf(home)}/start' ${which}`) ? 'ours' : 'absent'; } catch (error) { return codeOf(error) === 'ENOENT' ? 'absent' : 'could not ask'; }
}

export async function keptIn(home: string, file: string): Promise<boolean | 'could not ask'> {
  const service = await ourService(home, file, 'queue');
  return service === 'ours' ? true : service === 'could not ask' ? service : isThere(`${home}/.oma/engine-room/data/queue`);
}

/** Each program of an installation is started by the whole path of its version. */
export function versionIn(home: string, words: string): Name | null {
  const from = `${rootOf(home)}/`;
  const [, version = ''] = /^([^/]+)\/src\/programs\/receiver\.ts/.exec(words.slice(words.lastIndexOf(from) + from.length)) ?? [];
  return words.includes(from) && isName(version) ? version : null;
}
