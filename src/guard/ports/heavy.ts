import type { Seen } from '../domain/judge.ts';

/** The programs of this account, and ending one. */
export type Heavy = {
  /** Those whose words nobody may read are there as one of a job, so that nobody touches them. */
  look(): Promise<readonly Seen[] | 'could not ask'>;
  /** Only while it is still the same one: its number, its start and its words are looked at once more, right before. */
  end(one: Seen, how: 'ask' | 'force'): Promise<void>;
  /** Writes into its output for errors, where the system lets somebody else do that and something reads it. Never waits for whoever reads. A socket takes nothing from outside. Tells whether it stands there. */
  says(one: Seen, text: string): Promise<boolean>;
};
