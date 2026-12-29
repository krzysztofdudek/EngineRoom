import { isMark, isName, type Mark, type Name } from '../../shared/domain/texts.ts';
import { amount, oneOf, orNull, record, text, yesOrNo } from '../domain/fields.ts';
import { readHandIn, type HandIn } from '../domain/handed.ts';
import { readOver, type Over } from '../domain/told.ts';

/** The number of a job as the computer keeps it on which it was typed, whole, until a day after its end. */
export const FORM = 1;
export type Typed = {
  readonly job: HandIn; readonly typed_at: number;
  /** What it is called, by the queue or by the line of this computer. */
  readonly number: Name | null;
  readonly withdrawn: boolean;
  readonly over: Over | null; readonly over_at: number | null;
  /** It did not get the place that it asked for, and that was its end. */
  readonly refused: 'not-for-here' | null;
  /** The run whose output lies here. */
  readonly result: Mark | null;
};
export const newTyped = (job: HandIn, typed_at: number): Typed => ({ job, typed_at, number: null, withdrawn: false, over: null, over_at: null, refused: null, result: null });

export const readTyped = record<Typed & { readonly form: typeof FORM }>({
  form: (some) => some === FORM ? FORM : undefined, job: readHandIn, typed_at: amount, number: orNull(text(isName)), withdrawn: yesOrNo, over: orNull(readOver), over_at: orNull(amount), refused: orNull(oneOf('not-for-here')), result: orNull(text(isMark)),
});
export const writtenTyped = (typed: Typed): Typed & { readonly form: typeof FORM } => ({ form: FORM, ...typed });
