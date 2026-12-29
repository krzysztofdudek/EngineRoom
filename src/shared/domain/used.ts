/** What was counted at one moment: the time that all processors have worked, and of it that of the jobs and that of whole systems inside this one. */
export type Counted = { readonly at: number; readonly busy: number; readonly ours: number; readonly inside: number | null };
/** Cores in use between two moments. `outside` is what is no job, and `inside` a part of it. `null`: nobody can tell. */
export type Used = { readonly used: number | null; readonly outside: number | null; readonly inside: number | null };

/** The parts are not measured at quite the same moment, so none may be more than the whole it is taken from. */
export function usedBetween(before: Counted | undefined, now: Counted, processors: number): Used {
  if (!before || now.at <= before.at) return { used: null, outside: null, inside: null };
  const cores = (time: number, most: number) => Math.min(most, Math.max(0, time / (now.at - before.at)));
  const busy = now.busy - before.busy;
  const outside = cores(busy - Math.max(0, now.ours - before.ours), processors);
  return { used: cores(busy, processors), outside, inside: now.inside === null || before.inside === null ? null : cores(now.inside - before.inside, outside) };
}
