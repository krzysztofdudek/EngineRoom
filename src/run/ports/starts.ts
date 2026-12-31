import type { End } from '../../passage/offers.ts';
import type { ContainerNumber, Mark } from '../../shared/domain/texts.ts';

/**
 * What one group of a run has used until now: a worker with all that it started, or a container. Processor time grows, memory is that of
 * the moment, without files that the system only keeps at hand. In milliseconds and bytes. No two groups have the same name.
 */
export type Uses = {
  readonly of: string; readonly processor: number; readonly memory: number;
  /** What the system has moved from its memory to the disk, where `memory` does not count that already. A Mac counts it there. */
  readonly swapped?: number;
  /** The longest time for which the system held it or a group within it still, in milliseconds. `null`: nobody counts that, and nobody does for a container. */
  readonly still: number | null;
};

/** Starts workers, each in a group of its own that the system keeps under the name of its run. Nothing here is asked of a job. */
export type Starts = {
  /** Whether this computer has all that it needs to start a worker and to see what a job leaves behind. `no`: a person has to bring it. */
  ready(): Promise<'yes' | 'no' | 'could not ask'>;
  /**
   * Starts a worker for that run and gives the other end of its connection. The worker outlives this program. It and all that it
   * starts together get no more than `cores`, whatever they try. `null`: nobody has set any aside, so nothing holds it.
   */
  open(run: Mark, cores: number | null): Promise<End | 'could not ask'>;
  /**
   * For a job in the person's own folder. Its command has started a worker that waits under the mark of the job. Has the system hold it to `cores`, and then knocks
   * at its door. `nobody`: none is there, or its door does not hang yet.
   */
  knock(job: Mark, cores: number | null): Promise<End | 'nobody' | 'could not ask'>;
  /** Whether that worker still waits, so that no run has it. */
  waits(job: Mark): Promise<boolean>;
  /** Whether a program of that run is left. `frozen`: one is, and somebody has the system hold it still, so it can say nothing until it is let go. */
  runs(run: Mark): Promise<'yes' | 'frozen' | 'no' | 'could not ask'>;
  /** All runs of which a program is left, also those that an earlier program started. */
  all(): Promise<readonly Mark[] | 'could not ask'>;
  /** Has the system end every program of that run, and nobody else. Only `runs` says what came of it. */
  end(run: Mark): Promise<'asked' | 'could not ask'>;
  /** Of each group that is there now. Docker keeps containers elsewhere, so whoever asks names those of the run. */
  uses(run: Mark, containers: readonly ContainerNumber[]): Promise<readonly Uses[] | 'could not ask'>;
  /** The words of each program that is there now for a job in the person's own folder. They can hold a password, so whoever asks keeps none of them. */
  words(job: Mark): Promise<readonly (readonly string[])[] | 'could not ask'>;
};
