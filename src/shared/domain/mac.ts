// What a Mac says of its memory and its heat, as the rest of the program means it.

/** How many pages of its memory hold what, and how large one is. A Mac counts each page of `internal` or of `external`, by where its content came from. */
export type Pages = {
  readonly size: number;
  /** Made by programs, and in no file. Of these, `purgeable` ones may be taken back at any moment. */
  readonly internal: number; readonly purgeable: number;
  /** The system's own, which never go out. */
  readonly wired: number;
  /** What holds other pages, pressed together. */
  readonly compressor: number;
};
/** The bytes that somebody holds. All others are free, or hold a copy of a file, which the system gives back by itself. */
export const heldOnMac = ({ size, internal, purgeable, wired, compressor }: Pages): number => (Math.max(0, internal - purgeable) + wired + compressor) * size;

/** The system calls it 1 as long as all is well, 2 when programs should give memory back, and 4 when it ends them. */
export const isShortOnMac = (pressure: number): boolean => pressure >= 2;
export const isSpentOnMac = (pressure: number): boolean => pressure >= 4;

const [HEAVY, SERIOUS] = [2, 2];
/**
 * `pressure` is how much the system holds itself back because of its heat, from 0 to 4. A Mac without a fan is at 2 in ordinary work,
 * so there `state` decides, which is what the system tells programs: 2 is "serious". `null`: nobody has asked for it.
 */
export const isHotOnMac = (pressure: number, state: number | null): boolean => pressure > HEAVY || (pressure === HEAVY && state !== null && state >= SERIOUS);
