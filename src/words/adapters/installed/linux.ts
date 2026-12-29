import { readFile } from 'node:fs/promises';
import { start } from '../../../careful/programs.ts';
import type { Installed } from '../../ports/installed.ts';
import { keptIn, laidIn, ourService, versionIn } from './files.ts';

const LIMIT = 5_000;
/** `units` is the folder of the services of the account, where the installer laid them. */
export const installedOnLinux = ({ home, account, units, systemctl = '/usr/bin/systemctl' }: { readonly home: string; readonly account: number; readonly units: string; readonly systemctl?: string }): Installed => {
  const file = (which: 'receiver' | 'queue') => `${units}/engine-room.${which}.service`;
  return {
    laid: () => laidIn(home),
    async service(which) {
      const laid = await ourService(home, file(which), which);
      if (laid !== 'ours') return laid;
      const { code } = await start(systemctl, ['--user', 'is-active', '--quiet', `engine-room.${which}.service`], LIMIT, { XDG_RUNTIME_DIR: `/run/user/${account}` });
      // 3 says that it does not run. Anything else but 0 says that systemd could not be asked.
      return code === 0 ? 'runs' : code === 3 ? 'stopped' : 'could not ask';
    },
    keepsQueue: () => keptIn(home, file('queue')),
    async versionOf(number) {
      try { return versionIn(home, (await readFile(`/proc/${number}/cmdline`, 'utf8')).split('\0').join(' ')); } catch (error) {
        if (['ENOENT', 'ESRCH', 'EACCES'].includes((error as NodeJS.ErrnoException).code ?? '')) return null;
        throw error;
      }
    },
  };
};
