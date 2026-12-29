import type { End } from '../../../src/passage/offers.ts';
import type { Mark } from '../../../src/shared/domain/texts.ts';
import type { Here, Holder } from '../../../src/talk/ports/here.ts';
import type { Clock } from '../../things/clock.ts';
import { knockThrough, type Ways } from '../../things/way.ts';

/** One invented computer, as far as a command and its receiver find each other there. */
export type Doorway = {
  /** For a command. */
  readonly command: Here;
  /** For the receiver that `starts` was called for. Its door says that number. */
  receiver(holder: Holder): Here;
  /** The number of the next program. */
  next(): Holder;
  /** Somebody deletes the folder in which the door hangs. */
  folderGoes(): void;
};
export type Around = {
  readonly clock: Clock;
  /** Starts a receiver, as the system does. Nothing happens when nobody is given. */
  readonly starts?: (holder: Holder) => void;
  /** Whether a service keeps the receiver. It starts it by itself, so nothing else happens when a command asks for it. */
  readonly keeps?: () => boolean;
  /** Starts the worker of a job, as the system does. */
  readonly works?: (job: Mark) => void;
  /** Whether the system can start programs for this account. */
  readonly can?: () => boolean;
  /** Ends one, whatever it is doing. */
  readonly ends?: (holder: Holder) => void;
  readonly ways?: Ways;
  readonly cut?: (most: number) => number;
};

export function inventedDoorway({ clock, starts = () => {}, keeps = () => false, works = () => {}, can = () => true, ends = () => {}, ways = () => 'whole', cut }: Around): Doorway {
  let hung: { readonly holder: Holder; readonly comes: (end: End) => void } | undefined;
  /** What stands beside the door stays there when its receiver is gone. */
  let beside: Holder | undefined;
  let [nth, number] = [0, 100];
  const next = (): Holder => ({ number: number += 1, began: clock.now() });
  const here = (holder: Holder | undefined): Here => ({
    async hang(comes) {
      if (!holder) return 'could not ask';
      const mine = hung = { holder, comes };
      beside = holder;
      return () => { if (hung === mine) hung = undefined; };
    },
    knock: async () => hung ? knockThrough(ways(nth++), clock, hung.comes, cut) ?? 'nobody' : 'nobody',
    holder: async () => beside ?? 'nobody',
    async end(who) {
      if (hung?.holder.number === who.number && hung.holder.began === who.began) hung = undefined;
      ends(who);
      return 'ended';
    },
    async startsWorker(job) { works(job); return 'started'; },
    async start(alone = false) { if (!can()) return 'no-services'; if (!alone && keeps()) return 'asked'; starts(next()); return 'started'; },
  });
  return { command: here(undefined), receiver: here, next, folderGoes() { hung = beside = undefined; } };
}
