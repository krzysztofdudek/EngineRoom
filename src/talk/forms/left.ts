import { amount, oneOf, orNull, record, text, whole } from '../domain/fields.ts';
import { HOW, type Over } from '../domain/told.ts';
import { isName } from '../../shared/domain/texts.ts';

/** The number of what a computer still knows of a job that was typed there, once the rest of it is deleted. */
export const FORM = 1;
export type Left = { readonly at: number; readonly over: Pick<Over, 'number' | 'how' | 'exit' | 'on'> };

export const readLeft = record<Left & { readonly form: typeof FORM }>({
  form: (some) => some === FORM ? FORM : undefined, at: amount, over: record<Left['over']>({ number: text(isName), how: oneOf(...HOW), exit: orNull(whole), on: orNull(text(isName)) }),
});
export const writtenLeft = (left: Left): Left & { readonly form: typeof FORM } => ({ form: FORM, ...left });
