// What the first start made of the files before `computers.json`: for whoever installs it, and for the way back to the version before.
import { isCommandWord, isSettingsText } from '../../shared/domain/texts.ts';
import { list, one, shape, text, whole } from '../domain/read.ts';
import type { Dropped, Made, Wrote } from '../domain/made.ts';

export const FORM = 1;
/** `text`: the new file as it was made. `at`: when, on the clock on the wall. */
export type Moved = Made & { readonly at: number };
const shaped = shape<Moved & { readonly form: typeof FORM }>({
  form: one(FORM), at: whole, text: text(isSettingsText),
  wrote: list(shape<Wrote>({ path: list(text(isCommandWord)), from: one('tuning', 'computer', 'renting') })), dropped: list(shape<Dropped>({ path: list(text(isCommandWord)), why: one('gone', 'default', 'wrong', 'later') })),
});
export const readMoved = (some: unknown): Moved | undefined => shaped(some);
export const writtenMoved = ({ at, text: its, wrote, dropped }: Moved) => ({ form: FORM, at, wrote, dropped, text: its } as const);
