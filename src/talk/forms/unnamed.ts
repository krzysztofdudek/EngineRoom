import { isName, type Name } from '../../shared/domain/texts.ts';
import { listOf, record, text } from '../domain/fields.ts';
import type { Unnamed } from '../domain/unnamed.ts';

/** The number of the marks under which the queue knows what never leaves this computer. */
export const FORM = 1;
/** A command can miss another program each time. Whoever loses an old mark reads it in place of the name. */
const MOST = 200;
type One = { readonly mark: Name; readonly name: Name };

export const readUnnamed = record<{ readonly form: typeof FORM; readonly names: readonly One[] }>({ form: (some) => some === FORM ? FORM : undefined, names: listOf(record<One>({ mark: text(isName), name: text(isName) })) });
export const writtenUnnamed = (marks: Unnamed) => ({ form: FORM, names: [...marks].slice(-MOST).map(([mark, name]) => ({ mark, name })) } as const);
