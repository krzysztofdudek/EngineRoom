/** One thing that is kept, and changed by several at once: each change begins from the one before, and `now` is always what is on the disk. */
export type Row<T> = {
  readonly now: T;
  /** `keep` is for a change with which something else has to be kept. */
  change(some: Partial<T>, keep?: (next: T) => Promise<boolean>): Promise<boolean>;
};

/** `keep` says whether it is on the disk. What was refused has not happened. */
export function rowOf<T extends object>(first: T, keep: (next: T) => Promise<boolean>): Row<T> {
  let now = first;
  let turn: Promise<unknown> = Promise.resolve();
  return {
    get now() { return now; },
    change(some, its = keep) {
      const mine = turn.then(async () => {
        const next = { ...now, ...some };
        const kept = await its(next);
        if (kept) now = next;
        return kept;
      });
      turn = mine;
      return mine;
    },
  };
}
