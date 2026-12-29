import type { Job } from '../../passage/offers.ts';
import { isMark, type Mark } from '../../shared/domain/texts.ts';

export type Prepare = NonNullable<Job['prepare']>;

/**
 * What a copy was prepared with: the text, the Node that ran it, and the files after whose change it runs again. `sums` has one entry
 * for each of those files, `null` for one that is not there. A copy whose note says the same is ready. Of the folders that stay it
 * says nothing: a copy that keeps others than before loses its note.
 */
export const preparedWith = ({ text, again_for }: Prepare, node: string, sums: readonly (string | null)[]): string =>
  JSON.stringify([text, node, again_for.map((name, at) => [name, sums[at] ?? null])]);

/** So many copies of one folder stand beside each other at most. With a third digit their names would be too long. */
const COPIES_MOST = 99;
/** A copy, and those that stand beside it when jobs of one folder run at once. */
export const besidesOf = (copy: Mark): readonly Mark[] => [copy, ...Array.from({ length: COPIES_MOST - 1 }, (_, nth) => `${copy}${nth + 2}`).filter(isMark)];
/** Whether it was made only because another one was in use. */
export const isBeside = (copy: string, all: readonly string[]): boolean => all.some((one) => one !== copy && copy.startsWith(one) && /^\d{1,2}$/.test(copy.slice(one.length)));
