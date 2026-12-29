import type { Mark, WholePath } from '../../shared/domain/texts.ts';
import type { Cut } from './terminal.ts';

export type Running = {
  /** The exit code as a shell would say it, once all of its output was dealt with. */
  readonly ended: Promise<number | 'not found' | 'could not ask'>;
  /** Hands on what cut this program. */
  cut(by: Cut): void;
};
/**
 * Starts a command as if it had been typed without this program, with the same variables and the same input. With a `run` it is told that it
 * has its place, as `LEASE_RUN`: whoever ends heavy work without a place leaves it alone, and a `lease` inside it asks for no second one.
 */
export type Runs = { start(words: readonly string[], folder: WholePath, run: Mark | null, prints: (from: 'out' | 'err', bytes: Uint8Array) => Promise<void>): Running };
