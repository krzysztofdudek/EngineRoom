/** The longest step between two looks that counts whole. A longer one was a sleep, or a program that stood still. */
export const LONGEST_STEP = 5_000;
export type Counted = { readonly sum: number; readonly at: number };
/** The time awake, out of a clock that goes on while the computer sleeps. Somebody has to look more often than `LONGEST_STEP`. */
export const counted = ({ sum, at }: Counted, now: number): Counted => ({ sum: sum + Math.min(Math.max(0, now - at), LONGEST_STEP), at: now });
