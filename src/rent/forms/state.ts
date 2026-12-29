// Renting as it lies on the disk, beside the line.
import { count, shape } from '../../line/offers.ts';
import { readState } from '../domain/reads.ts';
import type { State } from '../domain/state.ts';

export const FORM = 1;
const readForm = shape<{ readonly form: number }>({ form: count });

export const written = (state: State): { readonly form: number } & State => ({ form: FORM, ...state });
/** Nothing when it cannot be read. Then nobody knows what is spent, and renting begins anew. */
export function read(some: unknown): State | undefined {
  return (readForm(some)?.form ?? Infinity) > FORM ? undefined : readState(some);
}
