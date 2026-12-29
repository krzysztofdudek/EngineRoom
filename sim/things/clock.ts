export type Clock = {
  now(): number;
  /** The same without the time that everybody has slept. */
  awake(): number;
  /** Does something at a moment, unless the function that comes back was called before. */
  ring(at: number, what: () => void): () => void;
  until(at: number): Promise<void>;
  /** Moves to the next moment for which somebody waits, and says whether there was one. */
  next(): boolean;
  /** Every computer of the world sleeps for so long. What was to ring rings that much later. */
  sleeps(ms: number): void;
};

/** The clock of a program that stands still for a while: what was to ring meanwhile rings when it goes on. */
export function stoppedClock(clock: Clock, { from, until }: { readonly from: number; readonly until: number }): Clock {
  const stands = () => clock.now() >= from && clock.now() < until;
  const mine: Clock = {
    ...clock,
    ring(at, what) {
      let calm = clock.ring(at, () => { if (stands()) calm = clock.ring(until, what); else what(); });
      return () => calm();
    },
    until: (at) => new Promise((resolve) => { mine.ring(at, resolve); }),
  };
  return mine;
}

/** Milliseconds since the world began. They pass only when somebody calls `next`. */
export function inventedClock(): Clock {
  let [now, slept] = [0, 0];
  const waiting = new Set<{ at: number; what: () => void }>();
  const clock: Clock = {
    now: () => now,
    awake: () => now - slept,
    ring(at, what) { const one = { at: Math.max(at, now), what }; waiting.add(one); return () => { waiting.delete(one); }; },
    until: (at) => new Promise((resolve) => { clock.ring(at, resolve); }),
    next() {
      let first: { at: number; what: () => void } | undefined;
      for (const one of waiting) if (!first || one.at < first.at) first = one;
      if (!first) return false;
      waiting.delete(first);
      now = first.at;
      first.what();
      return true;
    },
    sleeps(ms) { now += ms; slept += ms; for (const one of waiting) one.at += ms; },
  };
  return clock;
}
