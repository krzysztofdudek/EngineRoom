// What is in use of a whole processor, by everything on it and by jobs, as the computers that share it have just measured it.
import type { Name } from '../../shared/domain/texts.ts';
import type { Computer } from './computer.ts';
import type { Line, Moment } from './line.ts';
import type { Settings } from './tuning.ts';
import { besides, isAway, isSilent, groupLimitOf, limitOf, mayGoOnAlone, stillOn, strangersStillOn, viewOf, type View } from './view.ts';

/** `of`: the computer that measured all of it. `jobs`: how much of `cores` jobs use, those that nobody here knows included. `at`: when it was heard, on the wall clock. */
export type InUse = { readonly of: Name; readonly cores: number; readonly jobs: number; readonly at: number };
/** `ceiling`: cores that jobs may have there when nothing else is in the way. `used`: `null` when nobody can say it, and never a part. */
export type Whole = { readonly processors: number; readonly ceiling: number; readonly used: InUse | null };

/**
 * The one whose numbers hold what all of them use. Of a group that is the computer around the others: it alone sees systems inside it,
 * and has more memory than each of them. A virtual machine counts only itself.
 */
const wholeAmong = (all: readonly Computer[]): Computer | undefined => all.find((one) => one.facts.group === null
  || (one.facts.inside_cores !== null && all.every((other) => other === one || (other.facts.memory_mb ?? 0) < (one.facts.memory_mb ?? 0))));

/** Cores that jobs on this one computer use, since its word before the last. `null`: it may have some, and does not say. */
function byJobsOn(view: View, one: Computer): number | null {
  const { used_cores, outside_cores, group } = one.facts;
  const isStill = isSilent(view, one);
  if (!isStill && used_cores !== null && outside_cores !== null) return Math.max(0, used_cores - outside_cores);
  if (isAway(view, one)) return 0;
  const hasJobs = stillOn(view, one).length > 0 || strangersStillOn(view, one).length > 0;
  return hasJobs || (isStill && group?.alone === one.name && mayGoOnAlone(view, one)) ? null : 0;
}
function usedOf(view: View, all: readonly Computer[]): InUse | null {
  const whole = wholeAmong(all);
  if (!whole || whole.heard === null || isSilent(view, whole) || whole.facts.used_cores === null || whole.facts.outside_cores === null) return null;
  const each = all.map((one) => byJobsOn(view, one));
  if (each.includes(null)) return null;
  const sum = each.reduce<number>((so, one) => so + (one ?? 0), 0);
  // They do not measure at the same moment, so the parts can come to more than the whole.
  return { of: whole.name, cores: whole.facts.used_cores, jobs: Math.min(whole.facts.used_cores, Math.round(sum * 10) / 10), at: whole.heard_at };
}

/** Of all that share the processor of this one. */
export function wholeOf(line: Line, now: Moment, settings: Settings, computer: Computer): Whole {
  const view = viewOf(line, now, settings);
  const all = besides(line, computer);
  const there = all.filter((one) => !isAway(view, one));
  const processors = Math.max(...all.map(({ facts }) => facts.processors));
  // One of which nobody said how many cores it gives runs one job at a time, and that may take all.
  const each = there.map((one) => Math.min(one.facts.processors, limitOf(view.settings, one) ?? Infinity));
  return {
    processors, used: usedOf(view, all),
    ceiling: Math.min(processors, ...there.map((one) => groupLimitOf(view.settings, one)), each.reduce((so, one) => so + one, 0)),
  };
}
