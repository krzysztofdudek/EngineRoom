import type { Clock } from '../../ports/clock.ts';

export const realClock: Clock = {
  now: () => Date.now(),
  awake: () => performance.now(),
  ring(after, what) { const timer = setTimeout(what, after); return () => clearTimeout(timer); },
};
