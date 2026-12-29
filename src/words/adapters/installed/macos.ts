import { start } from '../../../careful/programs.ts';
import type { Installed } from '../../ports/installed.ts';
import { keptIn, laidIn, ourService, versionIn } from './files.ts';

const LIMIT = 5_000;
export const installedOnMac = ({ home, account, launchctl = '/bin/launchctl', ps = '/bin/ps' }: { readonly home: string; readonly account: number; readonly launchctl?: string; readonly ps?: string }): Installed => {
  const file = (which: 'receiver' | 'queue') => `${home}/Library/LaunchAgents/engine-room.${which}.plist`;
  return {
    laid: () => laidIn(home),
    async service(which) {
      const laid = await ourService(home, file(which), which);
      if (laid !== 'ours') return laid;
      const { code, out } = await start(launchctl, ['print', `gui/${account}/engine-room.${which}`], LIMIT);
      // 113: launchd knows no such service.
      if (code === 113) return 'stopped';
      return code !== 0 ? 'could not ask' : /^\s*pid = \d+$/m.test(out) ? 'runs' : 'stopped';
    },
    keepsQueue: () => keptIn(home, file('queue')),
    async versionOf(number) {
      const { code, out } = await start(ps, ['-ww', '-o', 'command=', '-p', String(number)], LIMIT);
      return code === 0 ? versionIn(home, out.trim()) : null;
    },
  };
};
