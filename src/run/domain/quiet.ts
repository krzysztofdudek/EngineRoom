/** When a command last did something, on a clock that stops while the computer sleeps, and all processor time that it had used by then. In milliseconds. */
export type Stirred = { readonly at: number; readonly worked: number };
/** Less than this part of one core is no work. */
const WORKS = 0.02;

/** Little work adds up: what counts is all of it since the command last did something. */
export const stirredBy = (last: Stirred, now: Stirred, quiet: number): Stirred => now.worked - last.worked > quiet * WORKS ? now : last;
export const isHanging = (last: Stirred, now: Stirred, quiet: number): boolean => now.at - last.at >= quiet;
/** Whether it has done less than work between two looks. Then it may be waiting for somebody who works in its place. */
export const isIdle = (last: Stirred, now: Stirred): boolean => now.worked - last.worked <= (now.at - last.at) * WORKS;
