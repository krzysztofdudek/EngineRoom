// The brake for memory: while the one that stands for a group has little of it free, no new job should start there. It is on trial like
// the brake for the processor, so it is judged, told and shown, and nothing that gives places reads it.
import type { Name } from '../../shared/domain/texts.ts';
import { nameOf, speaksFor, waitingFor } from './brake.ts';
import type { Computer } from './computer.ts';
import { isLed } from './follow.ts';
import type { Line, Moment } from './line.ts';
import { on, type Settings } from './tuning.ts';
import { isSilent, memoryTogether, togetherOn, viewOf, type View } from './view.ts';

const HOUR_MS = 3_600_000;
const MB = 1_024;

/** One group whose free memory is known. Times are those of the line, but for `since` and those in `hour`. */
export type Shortage = {
  readonly group: Name;
  /** What the one that stands for the group said last, and when. */
  readonly free_mb: number; readonly heard: number;
  /** Since when each of its words has said less than the lower line, and at least the upper one. */
  readonly low_from: number | null; readonly calm_from: number | null;
  /** While it would hold. `lowest_mb`: the least that was free since then. */
  readonly held: { readonly from: number; readonly since: number; readonly lowest_mb: number } | null;
  /** It let go because it had held for so long, and holds nothing until enough was free once. */
  readonly spent: boolean;
  /** The least that was free in this hour of the wall clock, and when. `null`: no word has come in it yet. */
  readonly hour: { readonly nth: number; readonly lowest_mb: number; readonly at: number } | null;
};
type Seen = {
  readonly group: Name; readonly at: number;
  /** `null`: it lets go because nobody says it any more. */
  readonly free_mb: number | null;
  /** What jobs hold there and what all other work holds, at this moment. `null`: nobody has said it. */
  readonly jobs_mb: number | null; readonly others_mb: number | null;
  /** Jobs that wait and could run there. */
  readonly waiting: number;
};
/** The moment in which it would have held or let go, and the least of each hour. It names no project, no program and no job. */
export type Lacking =
  | Seen & { readonly does: 'hold' }
  | Seen & { readonly does: 'let-go'; readonly lowest_mb: number; readonly seconds: number }
  | { readonly does: 'lowest-of-hour'; readonly group: Name; readonly at: number; readonly lowest_mb: number };

const hourOf = (now: number) => Math.floor(now / HOUR_MS);

/** What nobody says is not judged: it breaks what lasted, but it is no memory that was free. */
function unknown(old: Shortage | undefined): Shortage | null {
  if (!old || (!old.spent && !old.hour)) return null;
  return old.low_from === null && old.calm_from === null && !old.held ? old : { ...old, low_from: null, calm_from: null, held: null };
}
function next(view: View, head: Computer, old: Shortage | undefined): Shortage | null {
  const { heard, facts: { memory_free_mb: free_mb } } = head;
  if (free_mb === null || heard === null || isSilent(view, head) || togetherOn(view, head).usual === 0) return unknown(old);
  // Only its own words move it on, so one low number that stands for long is not a shortage that lasts.
  if (old?.heard === heard) return old;
  const { brakeMemoryOnceGb, brakeMemoryGb, brakeMemoryMinutes, brakeMemoryMostMinutes, easeMemoryGb, easeMemorySeconds } = on(view.settings, head.name);
  const { now } = view.now;
  const low_from = free_mb < brakeMemoryGb * MB ? old?.low_from ?? heard : null;
  const calm_from = free_mb >= Math.max(easeMemoryGb, brakeMemoryGb, brakeMemoryOnceGb) * MB ? old?.calm_from ?? heard : null;
  const hour = old?.hour && old.hour.lowest_mb <= free_mb ? old.hour : { nth: hourOf(now), lowest_mb: free_mb, at: now };
  const so = { group: nameOf(head), free_mb, heard, low_from, calm_from, hour, spent: !!old?.spent && calm_from === null };
  const held = old?.held;
  if (held) {
    if (calm_from !== null && heard - calm_from >= easeMemorySeconds * 1000) return { ...so, held: null };
    if (heard - held.from >= brakeMemoryMostMinutes * 60_000) return { ...so, held: null, spent: calm_from === null };
    return { ...so, held: { ...held, lowest_mb: Math.min(held.lowest_mb, free_mb) } };
  }
  const isShort = free_mb < brakeMemoryOnceGb * MB || (low_from !== null && heard - low_from >= brakeMemoryMinutes * 60_000);
  return { ...so, held: isShort && !so.spent ? { from: heard, since: now, lowest_mb: free_mb } : null };
}

/** The line with what the brake for memory would do now, and what has changed in that. A line that follows a queue judges nothing. */
export function shortened(line: Line, now: Moment, settings: Settings): { readonly line: Line; readonly changes: readonly Lacking[] } {
  if (line.shortages.length === 0 && (isLed(line) || !line.computers.some(({ facts }) => facts.memory_free_mb !== null))) return { line, changes: [] };
  const view = viewOf(line, now, settings);
  const heads = new Map(line.computers.filter(speaksFor).map((one) => [nameOf(one), one]));
  const [shortages, changes]: [Shortage[], Lacking[]] = [[], []];
  for (const [group, head] of heads) {
    let old = line.shortages.find((one) => one.group === group);
    if (old?.hour && (isLed(line) || old.hour.nth !== hourOf(now.now))) {
      changes.push({ does: 'lowest-of-hour', group, at: old.hour.at, lowest_mb: old.hour.lowest_mb });
      old = { ...old, hour: null };
    }
    const shortage = isLed(line) ? null : next(view, head, old);
    if (shortage) shortages.push(shortage);
    const [before, after] = [old?.held ?? null, shortage?.held ?? null];
    if (!before === !after) continue;
    const isKnown = !isLed(line) && !isSilent(view, head);
    const free_mb = isKnown ? head.facts.memory_free_mb : null;
    const { jobs, others } = memoryTogether(view, head);
    const seen: Seen = { group, at: now.now, free_mb, jobs_mb: jobs, others_mb: free_mb === null ? null : others, waiting: waitingFor(view, head) };
    changes.push(before ? { does: 'let-go', ...seen, lowest_mb: Math.min(before.lowest_mb, free_mb ?? Infinity), seconds: Math.round((now.awake - before.from) / 1000) } : { does: 'hold', ...seen });
  }
  const isSame = shortages.length === line.shortages.length && shortages.every((one, at) => one === line.shortages[at]);
  return { line: isSame ? line : { ...line, shortages }, changes };
}
