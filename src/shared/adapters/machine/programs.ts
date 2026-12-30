// Which programs a job would find on this computer. Linux and a Mac look for them in the same way.
import { access, constants, stat } from 'node:fs/promises';
import { isEmpty, start } from '../../../careful/programs.ts';
import { isName, type Name } from '../../domain/texts.ts';
import type { Machine } from '../../ports/machine.ts';

/** So long a program may take to say its version. */
const SAYS_WITHIN = 20_000;
const NONE = ['ENOENT', 'ENOTDIR', 'EACCES', 'ELOOP', 'ENAMETOOLONG'];
type Is = boolean | 'could not ask';
const none = (error: NodeJS.ErrnoException): Is => NONE.includes(error.code ?? '') ? false : 'could not ask';
const isProgram = (path: string): Promise<Is> => access(path, constants.X_OK).then(async () => (await stat(path)).isFile()).catch(none);
const isThere = (path: string): Promise<Is> => access(path, constants.R_OK).then(() => true, none);
/** The name can hold a number of its own, as in `x264 0.164`, so one with a point goes first. */
function versionIn(text: string): string {
  const [line = ''] = text.trim().split('\n');
  return /\d+(?:\.\d+)+/.exec(line)?.[0] ?? /(?<!\w)v?(\d+)/.exec(line)?.[1] ?? '0';
}
const placesOf = (name: string, path: string): readonly string[] =>
  name.includes('/') ? [] : path.split(':').filter((folder) => folder.startsWith('/')).map((folder) => `${folder}/${name}`);

/** The commands of OrbStack take their words for ones that a virtual machine is to run, and start it for that. So only their file is looked at. */
const WAKES = ['orb', 'orbctl'];
/** `own`: the variables with which a job looks for its programs. */
export const programsFor = (own: { readonly PATH: string; readonly HOME: string }): Machine['program'] => async (name) => {
  if (name.startsWith('/')) {
    const is = await isThere(name);
    return is === 'could not ask' ? is : { version: is ? '0' as Name : null };
  }
  for (const place of placesOf(name, own.PATH)) {
    const is = await isProgram(place);
    if (is === 'could not ask') return is;
    if (!is || isEmpty(place)) continue;
    if (WAKES.includes(name)) return { version: '0' as Name };
    const { out, bad } = await start(place, ['--version'], SAYS_WITHIN, own);
    const version = versionIn(out.trim() || bad);
    return { version: isName(version) ? version : '0' as Name };
  }
  return { version: null };
};
