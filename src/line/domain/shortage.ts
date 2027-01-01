// The brake for memory: while the one that stands for a group has little of it free, no new job starts there. Here it is judged, and
// `isBraked` in the bars holds the jobs back. It also notes what a later look at the record needs.
import type { Name } from '../../shared/domain/texts.ts';
import { isFullFor, nameOf, speaksFor, waitingFor } from './brake.ts';
import type { Computer } from './computer.ts';
import { isLed } from './follow.ts';
import type { Line } from './line.ts';
import { modeOn, type InMode } from './room.ts';
import { besides, coresReckoned, isSilent, memoryReckoned, memoryTogether, usualTogether, type CoresReckoned, type View } from './view.ts';

const HOUR_MS = 3_600_000;
const MINUTE_MS = 60_000;
/** It holds with less than `once` of the memory free at one look, or less than `low` for so many minutes, and lets go when `ease` was free for so long, or after `HOLDS_MINUTES`. */
const PART = { once: 1 / 10, low: 1 / 6, ease: 1 / 5 };
const [LOW_MS, EASE_MS] = [5 * MINUTE_MS, MINUTE_MS];
export const HOLDS_MINUTES = 30;
/** Of a computer that says what is free and not how much there is. */
const USUAL_MB = 65_536;

/** One group whose free memory is known. Times are those of the line, but for `since` and those in `hour`. */
export type Shortage = {
  readonly group: Name;
  /** What the one that stands for the group said last, and when. */
  readonly free_mb: number; readonly heard: number;
  /** Since when each of its words has said less than the lower line, and at least the upper one. */
  readonly low_from: number | null; readonly calm_from: number | null;
  /** While it would hold. `lowest_mb`: the least that was free since then. */
  readonly held: { readonly from: number; readonly since: number; readonly lowest_mb: number } | null;
  /** It let go because it had held for so long, and holds nothing until enough was free for as long as it takes to let go. */
  readonly spent: boolean;
  /** The least that was free in this hour of the wall clock, and when. `null`: no word has come in it yet. */
  readonly hour: { readonly nth: number; readonly lowest_mb: number; readonly at: number } | null;
};
/** What of it outlasts a new start of the line: that it holds and since when, or that it has let go. */
export type Lasting = Pick<Shortage, 'group' | 'held' | 'spent'>;
export const lastingOf = (all: readonly Shortage[]): readonly Lasting[] => all.flatMap(({ group, held, spent }) => held || spent ? [{ group, held, spent }] : []);
/** The same again, before anybody has said what is free now. */
export const goingOn = ({ group, held, spent }: Lasting): Shortage => ({ group, held, spent, free_mb: held?.lowest_mb ?? 0, heard: held?.from ?? 0, low_from: null, calm_from: null, hour: null });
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
  | { readonly does: 'lowest-of-hour'; readonly group: Name; readonly at: number; readonly lowest_mb: number }
  /** Once a minute, of all computers that say what is free: what a later look needs to judge the rules for memory and for cores. */
  | { readonly does: 'free'; readonly at: number; readonly computers: readonly FreeOn[] };
/** The mode stands for the whole processor. `null`: nobody has said one, and no job waits for cores there. `t3`: as in `Facts`.
 * `jobs_mb`: what its own jobs hold. `reckoned_mb`: what was reckoned for them. `over_mb`: what some of them hold beyond that. */
export type FreeOn = { readonly name: Name; readonly memory_mb: number | null; readonly free_mb: number; readonly jobs_mb: number; readonly reckoned_mb: number; readonly over_mb: number; readonly cores: CoresReckoned; readonly mode: InMode | null; readonly t3: Computer['facts']['t3'] };

const minuteOf = (now: number) => Math.floor(now / MINUTE_MS);
const hourOf = (now: number) => Math.floor(now / HOUR_MS);

/** What nobody says is not judged: it breaks what lasted, but it is no memory that was free. */
function unknown(old: Shortage | undefined): Shortage | null {
  if (!old || (!old.spent && !old.hour)) return null;
  return old.low_from === null && old.calm_from === null && !old.held ? old : { ...old, low_from: null, calm_from: null, held: null };
}
/** Where what is used decides, a graphics card takes jobs also while no cores are given, and they fill the memory. */
const hasCard = (view: View, head: Computer) => view.settings.rooms?.has(head.name) === true && besides(view.line, head).some(({ facts }) => facts.gpu && facts.cores !== 0);
function next(view: View, head: Computer, old: Shortage | undefined): Shortage | null {
  const { heard, facts: { memory_free_mb: free_mb, memory_mb } } = head;
  // A line that begins anew has not heard everybody yet, and that is no silence.
  if (heard === null && view.line.listens !== null) return old ?? null;
  if (free_mb === null || heard === null || isSilent(view, head) || (usualTogether(view, head) === 0 && !hasCard(view, head))) return unknown(old);
  // Only its own words move it on, so one low number that stands for long is not a shortage that lasts.
  if (old?.heard === heard) return old;
  const { now } = view.now;
  const all = memory_mb ?? USUAL_MB;
  const low_from = free_mb < all * PART.low ? old?.low_from ?? heard : null;
  const calm_from = free_mb >= all * PART.ease ? old?.calm_from ?? heard : null;
  const isCalm = calm_from !== null && heard - calm_from >= EASE_MS;
  const hour = old?.hour && old.hour.lowest_mb <= free_mb ? old.hour : { nth: hourOf(now), lowest_mb: free_mb, at: now };
  const so = { group: nameOf(head), free_mb, heard, low_from, calm_from, hour, spent: !!old?.spent && !isCalm };
  const held = old?.held;
  if (held) {
    if (isCalm) return { ...so, held: null };
    if (heard - held.from >= HOLDS_MINUTES * MINUTE_MS) return { ...so, held: null, spent: true };
    return { ...so, held: { ...held, lowest_mb: Math.min(held.lowest_mb, free_mb) } };
  }
  const isShort = free_mb < all * PART.once || (low_from !== null && heard - low_from >= LOW_MS);
  return { ...so, held: isShort && !so.spent ? { from: heard, since: now, lowest_mb: free_mb } : null };
}

/** The mode there, when somebody has said it or a job waits for cores there. Else nobody needs it later, and minute by minute it would tell when a person sat there. */
function modeToKeep(view: View, computer: Computer): InMode | null {
  const mode = modeOn(view, besides(view.line, computer));
  return mode.said || isFullFor(view, computer) ? mode : null;
}
/** What is free on each computer that says so, and what is used there, once a minute. */
function noted(view: View): { readonly line: Line; readonly changes: readonly Lacking[] } {
  const { line, now: { now } } = view;
  if (isLed(line) || line.noted_minute === minuteOf(now)) return { line, changes: [] };
  const computers = line.computers.flatMap((one): FreeOn[] => one.facts.memory_free_mb === null || isSilent(view, one) ? [] : [{ name: one.name, memory_mb: one.facts.memory_mb, free_mb: one.facts.memory_free_mb, ...memoryReckoned(view, one), cores: coresReckoned(view, one), mode: modeToKeep(view, one), t3: one.facts.t3 }]);
  return computers.length === 0 ? { line, changes: [] } : { line: { ...line, noted_minute: minuteOf(now) }, changes: [{ does: 'free', at: now, computers }] };
}
/** The line with what the brake for memory does now, and what has changed in that. A line that follows a queue judges nothing. */
export function shortened(view: View): { readonly line: Line; readonly changes: readonly Lacking[] } {
  const { now } = view;
  const { line, changes: free } = noted(view);
  if (line.shortages.length === 0 && (isLed(line) || !line.computers.some(({ facts }) => facts.memory_free_mb !== null))) return { line, changes: free };
  const heads = new Map(line.computers.filter(speaksFor).map((one) => [nameOf(one), one]));
  const [shortages, changes]: [Shortage[], Lacking[]] = [[], [...free]];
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
