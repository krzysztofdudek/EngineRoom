import type { Clock } from '../../shared/ports/clock.ts';

export const rest = (clock: Clock, ms: number): Promise<void> => new Promise((resolve) => { clock.ring(ms, resolve); });

/** What a promise gives, or `late` when that takes longer. No alarm stays behind. */
export function within<T>(clock: Clock, ms: number, what: Promise<T>): Promise<T | 'late'> {
  const { promise, resolve } = Promise.withResolvers<'late'>();
  const calm = clock.ring(ms, () => resolve('late'));
  return Promise.race([what.finally(calm), promise]);
}

/** Lets others wait for something that can happen again and again. */
export function bell(): { ring(): void; next(): Promise<void> } {
  let one = Promise.withResolvers<void>();
  return { ring() { one.resolve(); one = Promise.withResolvers<void>(); }, next: () => one.promise };
}
