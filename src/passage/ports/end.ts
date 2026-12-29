import type { Mark } from '../../shared/domain/texts.ts';

/**
 * One end of an open connection. What was written before the other end closed or vanished still arrives, and then every
 * reading says `gone`.
 */
export type End = {
  /** The next line without its line feed. `no line` when none ends within so many bytes. */
  line(most: number): Promise<{ readonly line: string } | 'no line' | 'gone'>;
  /** What has come, one byte at least and never more than `most`. */
  some(most: number): Promise<Uint8Array | 'gone'>;
  /** Resolves when the connection has taken all of it. */
  write(bytes: Uint8Array): Promise<'written' | 'gone'>;
  /** Says nothing to the other end. Whoever still reads or writes here hears `gone`. */
  close(): void;
};

/** The doors of the runs that are at work, which only this account can open. */
export type Doors = {
  /** Hands over everybody who comes, until the function that comes back is called. */
  hang(run: Mark, comes: (end: End) => void): Promise<(() => void) | 'could not ask'>;
  /** Nobody opens when the worker of that run is gone. */
  knock(run: Mark): Promise<End | 'could not ask'>;
};
