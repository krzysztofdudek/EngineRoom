/** The number of the passage: of its line, its five calls and what they mean. */
export const FORM = 2;
/** From this number on several files may go in one `files`. */
export const TOGETHER = 2;

/** Both sides speak the lower one. */
export const spoken = (theirs: number) => Math.min(FORM, theirs);
