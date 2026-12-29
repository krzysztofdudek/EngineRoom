import type { End } from '../../passage/offers.ts';
import type { Mark } from '../../shared/domain/texts.ts';

/** The receiver that has hung the door: the number of its program and when that began, because a number is given out again. */
export type Holder = { readonly number: number; readonly began: number };

/** The door between the commands and the receiver of one account on one computer. Nobody else can open it. A queue has one of its own there, and starts and ends nobody through it. */
export type Here = {
  /** Hands over everybody who comes, until the function that comes back is called. Only for whoever holds the line, because it takes away a door that somebody left. */
  hang(comes: (end: End) => void): Promise<(() => void) | 'could not ask'>;
  /** `nobody`: there is no receiver, or it is just ending. */
  knock(): Promise<End | 'nobody' | 'could not ask'>;
  /** Whose door it is, as that one wrote it down before it opened. */
  holder(): Promise<Holder | 'nobody' | 'could not ask'>;
  /** Ends that receiver, and nothing else that has got its number since. Its jobs live on. */
  end(holder: Holder): Promise<'ended' | 'could not ask'>;
  /**
   * Has the service start the receiver, where one keeps it (`asked`), and otherwise starts one that outlives whoever started it. That one
   * waits for the lock by itself. `alone` leaves the service out. `no-services`: the part of the system that starts programs for this
   * account does not answer.
   */
  start(alone?: boolean): Promise<'started' | 'asked' | 'no-services' | 'could not ask'>;
  /** Starts the worker of a job, which waits for its place in the folder and with all variables of this program. It outlives whoever started it. */
  startsWorker(job: Mark): Promise<'started' | 'could not ask'>;
};
