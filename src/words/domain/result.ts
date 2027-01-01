// What a program reads in the file that it named in LEASE_RESULT. A field keeps its name and its meaning, and new ones only come.
import type { CommitNumber, Name } from '../../shared/domain/texts.ts';
import type { LastResort } from '../../line/offers.ts';
import type { Over, Was } from '../../talk/offers.ts';

const FORM = 1;
/** Whose disk it was is said in the line above the last one. */
type Full = 'full-disk' | 'full-queue';
export type Result = {
  readonly form: number; readonly job: Name | null; readonly how: Exclude<Over['how'], Full> | 'short-disk' | 'refused'; readonly exit: number | null; readonly computer: Name | null; readonly result_of: Name | null;
  readonly commit: CommitNumber | null; readonly uncommitted: number | null; readonly tree: CommitNumber | null;
  /** Beside `short-disk`: its computer had hardly any memory left either, and the job held the most of it. */
  readonly last_resort?: LastResort;
  /** It was cut into so many shares, these of them were red, and these did not run. Only for a job in shares. */
  readonly shares?: { readonly of: number; readonly red: readonly number[]; readonly did_not_run: readonly number[] };
};
const codeOf = (was: Was | null) => ({ commit: was?.commit ?? null, uncommitted: was?.changed ?? null, tree: was?.tree ?? null });
export const REFUSED_RESULT: Result = { form: FORM, job: null, how: 'refused', exit: null, computer: null, result_of: null, ...codeOf(null) };
export const resultOf = ({ number, how, exit, on, result_of, last_resort, shares }: Pick<Over, 'number' | 'how' | 'exit' | 'on' | 'result_of' | 'last_resort' | 'shares'>, was: Was | null): Result =>
  ({ form: FORM, job: number, how: how === 'full-disk' || how === 'full-queue' ? 'short-disk' : how, exit, computer: on, result_of, ...codeOf(was), ...last_resort && { last_resort }, ...shares && { shares: { of: shares.n, red: shares.red, did_not_run: shares.not_run } } });
/** It ran at once in the folder, without a job. */
export const ranHere = (exit: number): Result => ({ ...REFUSED_RESULT, how: 'ran', exit });
