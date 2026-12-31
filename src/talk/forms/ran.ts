import type { RunEnd } from '../../line/offers.ts';
import { amount, record, withLater, yesOrNo } from '../domain/fields.ts';
import { readRunEnd } from '../domain/said.ts';

/** The number of what a computer still knows of a run that it had, once the rest of it is deleted. With this it never starts it again. */
export const FORM = 1;
export type Ran = {
  readonly at: number; readonly end: RunEnd;
  /** What it printed and brought went before its day. A queue that asks for it within that day has lost it, and the job has to run again. */
  readonly let_go?: boolean;
};

export const readRan = withLater(record<Omit<Ran, 'let_go'> & { readonly form: typeof FORM }>({ form: (some) => some === FORM ? FORM : undefined, at: amount, end: readRunEnd }), { let_go: yesOrNo });
export const writtenRan = (ran: Ran): Ran & { readonly form: typeof FORM } => ({ form: FORM, ...ran });
