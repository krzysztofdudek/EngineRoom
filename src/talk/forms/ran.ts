import type { RunEnd } from '../../line/offers.ts';
import { amount, record } from '../domain/fields.ts';
import { readRunEnd } from '../domain/said.ts';

/** The number of what a computer still knows of a run that it had, once the rest of it is deleted. With this it never starts it again. */
export const FORM = 1;
export type Ran = { readonly at: number; readonly end: RunEnd };

export const readRan = record<Ran & { readonly form: typeof FORM }>({ form: (some) => some === FORM ? FORM : undefined, at: amount, end: readRunEnd });
export const writtenRan = (ran: Ran): Ran & { readonly form: typeof FORM } => ({ form: FORM, ...ran });
