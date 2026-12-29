// The way to a rented computer by SSH. There the queue answers at an address of that computer itself, so nobody there hears where it is.
import { readFile } from 'node:fs/promises';
import { folder, remove, write } from '../../../careful/files.ts';
import { start } from '../../../careful/programs.ts';
import type { Mark } from '../../../shared/domain/texts.ts';
import type { Opens, WayIn } from './ways.ts';

/** Where the receiver of a rented computer finds the queue. */
export const THERE = { host: '127.0.0.1', port: 4520 } as const;
export type Door = { readonly host: string; readonly port: number };
/** The longest that a timer of this system can wait. Then the way is opened anew. */
const [LONGEST, KEY_MS] = [2_147_483_647, 20_000];

/** Only the computer whose key the service has told may answer, and nothing of this account's own SSH counts. */
export const wordsFor = ({ host, port, user }: WayIn, { called, door, key, known }: { readonly called: Mark; readonly door: Door; readonly key: string; readonly known: string }): readonly string[] => [
  '-F', 'none', '-N', '-T', '-i', key, '-p', String(port), '-l', user,
  ...[
    'IdentitiesOnly=yes', 'IdentityAgent=none', 'BatchMode=yes', 'ForwardAgent=no', 'StrictHostKeyChecking=yes', `UserKnownHostsFile=${known}`, 'GlobalKnownHostsFile=/dev/null', `HostKeyAlias=${called}`, 'UpdateHostKeys=no',
    'ConnectTimeout=10', 'ServerAliveInterval=5', 'ServerAliveCountMax=3', 'ExitOnForwardFailure=yes',
  ].flatMap((one) => ['-o', one]),
  '-R', `${THERE.host}:${THERE.port}:${door.host.includes(':') ? `[${door.host}]` : door.host}:${door.port}`, '--', host,
];

/** `door`: where the queue answers on this computer. `at`: a folder of this account alone, for the key that opens rented computers and nothing else. */
export function waysBySsh({ at, door }: { readonly at: string; readonly door: Door }): { readonly opens: Opens; key(): Promise<string | 'could not ask'>; close(): void } {
  const key = `${at}/key`;
  const all = new AbortController();
  const read = async () => { try { return (await readFile(`${key}.pub`, 'utf8')).trim(); } catch (error) { if ((error as NodeJS.ErrnoException).code === 'ENOENT') return undefined; throw error; } };
  async function make(): Promise<string | 'could not ask'> {
    const there = await read();
    if (there !== undefined) return there;
    await folder(at, 0o700);
    // One without its other half was never whole.
    await remove(key);
    const { code } = await start('ssh-keygen', ['-q', '-t', 'ed25519', '-N', '', '-C', 'engine-room', '-f', key], KEY_MS);
    return code === 0 ? await read() ?? 'could not ask' : 'could not ask';
  }
  let made: Promise<string | 'could not ask'> | undefined;
  return {
    async key() {
      const its = await (made ??= make().catch(() => 'could not ask' as const));
      if (its === 'could not ask') made = undefined;
      return its;
    },
    opens(called, to) {
      const mine = new AbortController();
      const known = `${at}/${called}`;
      const goes = async (): Promise<'could not ask' | undefined> => {
        try {
          await write(known, `${called} ${to.host_key}\n`, 0o600);
          await start('ssh', wordsFor(to, { called, door, key, known }), LONGEST, {}, AbortSignal.any([mine.signal, all.signal]));
          await remove(known);
          return undefined;
        } catch { return 'could not ask'; }
      };
      return { ended: goes(), ends: () => mine.abort() };
    },
    close: () => all.abort(),
  };
}
