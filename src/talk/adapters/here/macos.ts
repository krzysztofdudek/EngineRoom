import { access } from 'node:fs/promises';
import { start } from '../../../careful/programs.ts';
import type { Began } from './socket.ts';

const LIMIT = 5_000;
/** In milliseconds since 1970, to the second, as `ps` says it in the time of Greenwich. */
export const beganOnMac: Began = async (number) => {
  const { code, out } = await start('/bin/ps', ['-o', 'lstart=', '-p', String(number)], LIMIT, { TZ: 'UTC', LC_ALL: 'C' });
  if (code === 1 && out.trim() === '') return 'nobody';
  const began = Date.parse(`${out.trim()} UTC`);
  return code === 0 && Number.isFinite(began) ? began : 'could not ask';
};

const isThere = (path: string) => access(path).then(() => true, () => false);
/**
 * Asks launchd to start the service of the installer. It does nothing to one that runs, and answers only when one begins: a service that has
 * just ended is held back for ten seconds. So nobody waits for that answer. While the installer lays the service anew, launchd
 * does not know it for some seconds, and only its file says that it comes back. Another home has a service of the same name.
 */
export const serviceOnMac = (home: string, { account, name = 'engine-room.receiver', launchctl: program = '/bin/launchctl' }: { readonly account: number; readonly name?: string; readonly launchctl?: string }) => async (): Promise<boolean> => {
  const [domain, file] = [`gui/${account}`, `${home}/Library/LaunchAgents/${name}.plist`];
  const launchctl = (...words: readonly string[]) => start(program, words, LIMIT);
  if (!await isThere(file)) return false;
  const { code, out } = await launchctl('print', `${domain}/${name}`);
  if (code === 0) {
    const isOurs = out.includes(`path = ${file}\n`);
    if (isOurs) void launchctl('kickstart', `${domain}/${name}`);
    return isOurs;
  }
  const off = await launchctl('print-disabled', domain);
  return off.code === 0 && !off.out.split('\n').some((line) => line.includes(`"${name}" => `) && /=> (?:disabled|true)$/.test(line.trim()));
};
