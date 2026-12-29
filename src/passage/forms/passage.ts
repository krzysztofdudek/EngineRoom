/** The number of the passage: of its line, its five calls and what they mean. */
export const FORM = 1;

/** Both sides speak the lower one. */
export const spoken = (theirs: number) => Math.min(FORM, theirs);
