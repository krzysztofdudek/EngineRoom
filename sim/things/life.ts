import type { End } from '../../src/passage/offers.ts';

/** An invented program. Whatever it does outside itself is a step, and before any step it can vanish. */
export type Life = {
  readonly name: string;
  alive(): boolean;
  steps(): number;
  /**
   * The steps at which it has to vanish so that every world is seen that this can leave behind. What it knew goes with it, so only what it
   * has changed outside of it counts, and in a row of steps in one moment in which it only listened or looked that is always the same.
   */
  moments(): readonly number[];
  /** Does one step. A program that has vanished never hears what came of it. `looks`: it only listens or looks, and changes nothing. */
  step<T>(what: () => T | Promise<T>, looks?: boolean): Promise<T>;
  end(): void;
  /** What the system does when the program is gone. */
  atEnd(what: () => void): void;
};
/** A new one each time: whoever waits for the same one is held by it, and so is the whole world around it, until the process ends. */
const never = () => new Promise<never>(() => {});
const AT_ONCE = Promise.resolve();

/** `still` lasts for as long as the program stands still. What came meanwhile it hears only after that. Without `now` each step is a moment of its own. */
export function lifeOf(name: string, vanishesAt = Infinity, still?: () => Promise<void> | undefined, now?: () => number): Life {
  let [alive, steps] = [true, 0];
  /** The first step of each row in which it did nothing but look, in one moment. */
  const rows: number[] = [];
  let [isLooking, moment] = [false, NaN];
  const notes = (looks: boolean) => {
    const at = now?.() ?? steps;
    if (!isLooking || moment !== at) rows.push(steps);
    [isLooking, moment] = [looks, at];
  };
  const last: (() => void)[] = [];
  /** Hears what came of a step, unless the program has vanished meanwhile. */
  const heard = <T>(out: T) => alive ? out : never();
  const heardLate = async <T>(out: T) => { for (let wait = still?.(); wait; wait = still?.()) await wait; return heard(out); };
  const hears = still ? heardLate : heard;
  const end = () => { if (!alive) return; alive = false; for (const what of last) what(); };
  return {
    name, end,
    alive: () => alive,
    steps: () => steps,
    moments: () => rows,
    atEnd: (what) => { if (alive) last.push(what); else what(); },
    step<T>(what: () => T | Promise<T>, looks = false): Promise<T> {
      if (alive) { steps += 1; notes(looks); if (steps === vanishesAt) end(); }
      if (!alive) return never();
      const does = what();
      return does instanceof Promise ? does.then(hears<T>) : AT_ONCE.then(() => hears(does));
    },
  };
}

/** An end in the hands of a program. The system closes it when the program is gone. */
export function heldBy(life: Life, end: End): End {
  life.atEnd(() => end.close());
  return {
    line: (most) => life.step(() => end.line(most), true),
    some: (most) => life.step(() => end.some(most), true),
    write: (bytes) => life.step(() => end.write(bytes)),
    close: () => { if (life.alive()) end.close(); },
  };
}
