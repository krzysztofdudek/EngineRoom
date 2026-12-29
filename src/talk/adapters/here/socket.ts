import { readFile } from 'node:fs/promises';
import { ownAgain, remove, write } from '../../../careful/files.ts';
import { startApart } from '../../../careful/programs.ts';
import { doorAt, knockOn, type Wire as Socket } from '../../../careful/wires.ts';
import type { End } from '../../../passage/offers.ts';
import type { Mark } from '../../../shared/domain/texts.ts';
import { count, record } from '../../domain/fields.ts';
import type { Here, Holder } from '../../ports/here.ts';

/** When the program with this number began, as its system counts. It is only compared. `nobody`: there is none. */
export type Began = (number: number) => Promise<number | 'nobody' | 'could not ask'>;
export type Program = { readonly program: string; readonly args: readonly string[]; readonly variables: Readonly<Record<string, string>> };
export type Place = {
  /** Where the door hangs, a folder of this account alone. */
  readonly folder: string;
  readonly endOf: (socket: Socket) => End;
  readonly began: Began;
  /** The number of this program. */
  readonly own: number;
  /** What starts a receiver, and the variables it gets. The receiver itself only listens, and starts no other. */
  readonly receiver?: Program & {
    /** Whether the system can do it. */ readonly can?: () => Promise<boolean>;
    /** Asks the service that keeps the receiver of this home. `false`: there is none, or a person has switched it off. */ readonly service?: () => Promise<boolean>;
  };
  /** What starts the worker of a job, and the folder where somebody typed it. */
  readonly waits?: { readonly at: string; of(job: Mark): Program };
};
const readHolder = record<Holder>({ number: count, began: count });

export function hereIn({ folder, endOf, began, own, receiver, waits }: Place): Here {
  const [door, beside] = [`${folder}/here`, `${folder}/here.json`];
  return {
    async hang(comes) {
      const mine = await began(own);
      if (typeof mine === 'string') return 'could not ask';
      await ownAgain(folder);
      await remove(door);
      await write(beside, JSON.stringify({ number: own, began: mine }), 0o600);
      return await doorAt(door, (socket) => comes(endOf(socket))) ?? 'could not ask';
    },
    async knock() {
      const socket = await knockOn(door);
      return typeof socket === 'string' ? socket : endOf(socket);
    },
    async holder() {
      try { return readHolder(JSON.parse(await readFile(beside, 'utf8'))) ?? 'could not ask'; } catch (error) { return (error as NodeJS.ErrnoException).code === 'ENOENT' ? 'nobody' : 'could not ask'; }
    },
    async end({ number, began: its }) {
      const now = await began(number);
      if (now === 'could not ask') return now;
      if (now !== its) return 'ended';
      // It has said nothing for half a minute, so it is not asked to end. Everything it has said lies on the disk already.
      try { process.kill(number, 'SIGKILL'); return 'ended'; } catch (error) { return (error as NodeJS.ErrnoException).code === 'ESRCH' ? 'ended' : 'could not ask'; }
    },
    async startsWorker(job) {
      const its = waits?.of(job);
      return its && await startApart(its.program, its.args, its.variables, waits?.at) ? 'started' : 'could not ask';
    },
    async start(alone = false) {
      if (!receiver) return 'could not ask';
      if (receiver.can && !await receiver.can()) return 'no-services';
      if (!alone && await receiver.service?.()) return 'asked';
      return await startApart(receiver.program, receiver.args, receiver.variables) ? 'started' : 'could not ask';
    },
  };
}
