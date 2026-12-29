import type { Held } from '../domain/held.ts';
import type { Bytes, CommitNumber, FileName, Mark } from '../domain/texts.ts';

/** The commits of a job. `work` is what it runs on, and `brought` holds what its command took along. */
export type Came = { readonly work: CommitNumber; readonly others: readonly CommitNumber[]; readonly brought: CommitNumber | null };
/**
 * Whoever looks at code before it counts as here, first at its history and then at what was brought. `printed` is what is new since
 * the last look at the same part under the same `rules`, as `git fast-export` prints it. `text` is the one of `file` in the
 * commit of the job, and `held` all that this part holds now, new or not. A `false` ends it.
 */
export type Looks = { readonly rules: string; readonly file: FileName; looks(part: 'history' | 'brought', text: string | null, printed: AsyncIterable<Uint8Array | 'could not ask'>, held: Held): Promise<boolean> };

/**
 * The history of repositories, each in a store of its own, so that only what is new has to travel. Code that has come up counts
 * only when all of it is there and somebody has looked at it, and until then no other job sees anything of it. What is damaged goes
 * as soon as somebody finds out, and whoever has the code brings it whole.
 */
export type Store = {
  /** What a store is called that belongs to this text: the same text has the same name, and no two have one together. 24 digits and letters up to `f`. */
  called(text: string): Mark;
  /** The newest commits that lie there, `most` of them, so that whoever brings more can leave them out. */
  has(store: Mark, most: number): Promise<readonly CommitNumber[]>;
  /** Whether all of it is there and was looked at under these rules. */
  holds(store: Mark, code: Came, rules: string): Promise<boolean>;
  /** Lays aside what comes for a job, and does nothing else with it. */
  gather(job: Mark, bytes: Bytes): Promise<'whole' | 'gone' | 'no room'>;
  /** Takes the commits of a job into the store out of what was gathered for it. Nothing was gathered when all of them lie there. `lacks`: some of it is missing, here or in what came. */
  take(store: Mark, job: Mark, code: Came, look: Looks): Promise<'taken' | 'refused' | 'lacks' | 'no room'>;
  /** What somebody lacks who has these commits, as a bundle, and no bytes when it is nothing. A commit that is not known here is passed over. */
  give(store: Mark, code: Came, has: readonly CommitNumber[]): Promise<Bytes | 'nothing' | 'no room'>;
  /** All stores, with the moment when somebody last took or gave something, and in how many parts each lies. */
  list(): Promise<readonly { readonly store: Mark; readonly used: number; readonly parts: number }[]>;
  /** Lets go of all of it, with what was made ready for somebody. */
  drop(store: Mark): Promise<void>;
  /** Lets go of what was gathered or made ready before this moment and not used since. */
  tidy(before: number): Promise<void>;
};
