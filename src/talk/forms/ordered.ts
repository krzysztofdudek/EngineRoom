import { readOutOrIn, type OutOrIn } from '../domain/asked.ts';
import { listOf, record } from '../domain/fields.ts';

/** The number of what a computer still has to tell its queue: that a person or a program there took it out, or back in. */
export const FORM = 1;

export const readOrdered = record<{ readonly form: typeof FORM; readonly orders: readonly OutOrIn[] }>({ form: (some) => some === FORM ? FORM : undefined, orders: listOf(readOutOrIn) });
export const writtenOrdered = (orders: readonly OutOrIn[]) => ({ form: FORM, orders } as const);

/** One more. A person who comes back ends all that was begun for the same computers, so nobody has to hear of it. The rest is told as it was typed, or an end would find no beginning. */
export const orderedAlso = (orders: readonly OutOrIn[], order: OutOrIn): readonly OutOrIn[] =>
  [...orders.filter(({ of }) => order.do === 'out' || order.as !== null || of !== order.of), order];
