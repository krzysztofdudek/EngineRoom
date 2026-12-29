import { counted } from '../../domain/awake.ts';
import type { Clock } from '../../ports/clock.ts';
import { realClock } from './node.ts';

const LOOKS_EVERY = 1_000;
/**
 * On a Mac `performance.now` goes on while the computer sleeps (libuv asks `mach_continuous_time`), and on Linux it stands still. On
 * both it goes on while somebody holds this one program still, and here that time does not count either.
 */
export function clockThatRests(): Clock {
  let awake = { sum: 0, at: performance.now() };
  const look = () => { awake = counted(awake, performance.now()); return awake.sum; };
  setInterval(look, LOOKS_EVERY).unref();
  return { ...realClock, awake: look };
}
