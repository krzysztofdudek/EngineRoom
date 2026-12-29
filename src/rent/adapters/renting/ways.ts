// Holds a way open from the computer that keeps the queue to each rented one, and opens it again whenever it breaks.
import type { Mark } from '../../../shared/domain/texts.ts';
import type { Clock } from '../../../shared/ports/clock.ts';

/** Where a rented computer lets the queue in, and the key by which that computer is known. */
export type WayIn = { readonly host: string; readonly port: number; readonly user: string; readonly host_key: string };
export type Way = { /** It has broken, or could never be opened, or somebody has ended it. */ readonly ended: Promise<'could not ask' | undefined>; ends(): void };
export type Opens = (called: Mark, to: WayIn) => Way;
export type Held = {
  /** From now on there is a way to this one, until that moment. A second time it only gets more time. */
  holds(called: Mark, id: string, goes_at: number): void;
  drops(called: Mark): void;
};

/** A new computer lets nobody in for some seconds, and one that broke off may be back at once. */
const PAUSE_MS = 5_000;

export function holdsWays({ clock, lets, opens }: { readonly clock: Clock; lets(id: string): Promise<WayIn | 'not-there' | 'not yet'>; readonly opens: Opens }): Held {
  type One = { goes_at: number; isOver: boolean; stops: () => void };
  const all = new Map<Mark, One>();
  /** One way, until it is over. Whatever goes wrong on it, the queue goes on. */
  async function goes(called: Mark, id: string, one: One): Promise<'not-there' | 'over' | 'could not ask'> {
    try {
      const to = await lets(id);
      if (to === 'not-there') return to;
      if (one.isOver || to === 'not yet') return 'over';
      const way = opens(called, to);
      one.stops = way.ends;
      return await way.ended ?? 'over';
    } catch { return 'could not ask'; }
  }
  async function keeps(called: Mark, id: string, one: One): Promise<void> {
    while (!one.isOver && clock.now() < one.goes_at) {
      if (await goes(called, id, one) === 'not-there') break;
      if (one.isOver) return;
      await new Promise<void>((resolve) => {
        const calm = clock.ring(PAUSE_MS, resolve);
        one.stops = () => { calm(); resolve(); };
      });
    }
    if (all.get(called) === one) all.delete(called);
  }
  return {
    holds(called, id, goes_at) {
      const there = all.get(called);
      if (there) { there.goes_at = Math.max(there.goes_at, goes_at); return; }
      const one: One = { goes_at, isOver: false, stops() {} };
      all.set(called, one);
      void keeps(called, id, one);
    },
    drops(called) {
      const one = all.get(called);
      if (!one) return;
      all.delete(called);
      one.isOver = true;
      one.stops();
    },
  };
}
