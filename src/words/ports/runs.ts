import type { Mark, WholePath } from '../../shared/domain/texts.ts';
import type { Cut } from './terminal.ts';

export type Running = {
  /** The exit code as a shell would say it, once all of its output was dealt with. */
  readonly ended: Promise<number | 'not found' | 'could not ask'>;
  /** Hands on what cut this program. */
  cut(by: Cut): void;
};
export type Asking = {
  /** All that it printed, once it has ended with 0. Whatever else came of it is that it could not be asked. */
  readonly said: Promise<{ readonly text: string } | 'could not ask'>;
  /** Ends it with all that it has started, when it has not ended yet. */
  end(): void;
};
export type Runs = {
  /**
   * Starts a command as if it had been typed without this program, with the same variables and the same input. With a `run` it is told that it
   * has its place, as `LEASE_RUN`: whoever ends heavy work without a place leaves it alone, and a `lease` inside it asks for no second one.
   */
  start(words: readonly string[], folder: WholePath, run: Mark | null, prints: (from: 'out' | 'err', bytes: Uint8Array) => Promise<void>): Running;
  /** Asks a program of the person, with the same variables and an empty input. It has no limit here: whoever asks has a clock, and calls `end`. */
  asks(words: readonly string[], folder: WholePath): Asking;
};
