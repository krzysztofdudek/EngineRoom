import { readFile } from 'node:fs/promises';
import { start } from '../../../careful/programs.ts';
import { knockOn } from '../../../careful/wires.ts';
import type { Began, Place, Program } from './socket.ts';

/** In ticks since the computer started, which no change of the clock moves. The name of a program may hold spaces and brackets, so what counts stands behind the last one. */
export const beganOnLinux: Began = async (number) => {
  try {
    const stat = await readFile(`/proc/${number}/stat`, 'utf8');
    return Number(stat.slice(stat.lastIndexOf(')') + 2).split(' ')[19]);
  } catch (error) { return ['ENOENT', 'ESRCH'].includes((error as NodeJS.ErrnoException).code ?? '') ? 'nobody' : 'could not ask'; }
};

const runtimeOf = (account: number) => ({ XDG_RUNTIME_DIR: `/run/user/${account}` });
const LIMIT = 5_000;
/**
 * Asks systemd to start the service of the installer. It does nothing to one that runs, and one that is about to begin anew does so by itself.
 * Another home has a service of the same name, so what it starts has to lie in this one.
 */
export const serviceOnLinux = (home: string, { account, variables, name = 'engine-room.receiver' }: { readonly account: number; readonly variables: Program['variables']; readonly name?: string }) => async (): Promise<boolean> => {
  const [unit, all] = [`${name}.service`, { ...runtimeOf(account), ...variables }];
  const systemctl = (...words: readonly string[]) => start('/usr/bin/systemctl', ['--user', ...words], LIMIT, all);
  const { code, out } = await systemctl('show', '--property=UnitFileState', '--property=ExecStart', unit);
  if (code !== 0 || !/^UnitFileState=enabled/m.test(out) || !out.includes(`'${home}/.oma/engine-room/program/start' receiver `)) return false;
  return (await systemctl('start', '--no-block', unit)).code === 0;
};

/**
 * What starts a receiver is often a program that ends all it has started, in its own group of the system: an agent at the end of
 * each turn, or a service. So the person's systemd gives the receiver a group elsewhere, as it does with the workers. A name with a hyphen after `engineroom`
 * would put it into the group of all jobs, and whoever holds those still or gives them less would do it to the receiver too.
 */
export const elsewhere = ({ program, args, variables }: NonNullable<Place['receiver']>, account: number): NonNullable<Place['receiver']> => {
  const all = { ...runtimeOf(account), ...variables };
  return {
    program: '/usr/bin/systemd-run', args: ['--user', '--scope', '--quiet', '--collect', '--slice=engineroomreceivers.slice', program, ...args], variables: all,
    // `systemd-run` says it only on an output that nobody reads any more. It asks at one of these two.
    async can() {
      for (const door of ['systemd/private', 'bus']) { const wire = await knockOn(`${all.XDG_RUNTIME_DIR}/${door}`); if (typeof wire !== 'string') { wire.destroy(); return true; } }
      return false;
    },
  };
};
