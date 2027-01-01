import { record, orNull } from '../domain/fields.ts';
import { readSaidThere, type SaidThere } from '../domain/said.ts';

/** The number of what the queue has said of this computer. It has to hold also when this program begins anew while the queue is silent. */
export const FORM = 1;
type Kept = { readonly [K in keyof SaidThere]: SaidThere[K] | null };

export const readHeard = record<Kept & { readonly form: typeof FORM }>({ form: (some) => some === FORM ? FORM : undefined, group: orNull(readSaidThere.group), own_programs: orNull(readSaidThere.own_programs) });
export const writtenHeard = ({ group, own_programs }: Kept) => ({ form: FORM, group, own_programs } as const);
