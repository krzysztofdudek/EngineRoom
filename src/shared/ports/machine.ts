import type { Name } from '../domain/texts.ts';

/** How a computer is at one moment, as its system says it. In bytes and milliseconds. */
export type Now = {
  /** All that do the work in `busy`, also when this program may use only some of them. */
  readonly processors: number;
  /**
   * Time that all processors together have worked for this computer since it began. It only grows, and says something between two
   * moments. One system inside another counts only itself, and the outer one counts both.
   */
  readonly busy: number;
  readonly memory: number; readonly memory_free: number;
  /** What the programs here hold, without what the system gives back by itself. */
  readonly memory_held: number;
  /** So little is free that the system itself is in need. */
  readonly memory_short: boolean;
  /** So little that the system ends programs to get some back. `false` also where the system does not say it. */
  readonly memory_spent: boolean;
  /** Free for this account where the jobs lie. `null`: the system did not say it. */
  readonly disk_free: number | null;
  /** Programs that run or want to, on the average of the last minute. `null`: the system does not say it, or counts others too. */
  readonly load: number | null;
  readonly battery: boolean; readonly hot: boolean;
  /** So long nobody has been at this computer, 0 while somebody is. `null`: it cannot tell. It never asks the person for a permission. */
  readonly untouched: number | null;
  /** Whether a program that a job starts here can calculate on a graphics card. The rest of the look counts without it. */
  readonly gpu: boolean | 'could not ask';
  /**
   * What whole systems inside this one have used of `busy` and hold of `memory_held`. Each may be a computer with a receiver of its
   * own. `null`: this side cannot tell. One that it cannot see is only in the numbers above. `busy` grows here too, unless whoever
   * counts it has begun anew.
   */
  readonly inside: { readonly busy: number; readonly memory_held: number } | null;
};
/** What is left at this moment, in bytes. `disk_free` as in `Now`. */
export type Room = Pick<Now, 'memory' | 'memory_free' | 'disk_free'>;
export type Machine = {
  now(): Promise<Now | 'could not ask'>;
  /** Only this, and at once, also while everything here is slow. It starts nothing new, and an answer that takes seconds is none. */
  room(): Promise<Room | 'could not ask'>;
  /**
   * The version of a program that a job started here would find by its name on the path. `0` when it tells none, and `null` when
   * there is no such program. A whole path is never started: `0` when this account may read what lies there, a folder too.
   */
  program(name: Name): Promise<{ readonly version: Name | null } | 'could not ask'>;
};
