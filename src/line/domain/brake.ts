// The brake: while more programs want the processor of a group than it can serve, no new job should start there. It is on trial, so it
// is judged, told and shown, and nothing that gives places reads it.
import type { Name } from '../../shared/domain/texts.ts';
import { isClosedForGood } from './bars.ts';
import type { Computer } from './computer.ts';
import { isLed } from './follow.ts';
import type { Line, Moment } from './line.ts';
import { isRentedName } from './rents.ts';
import { on, type Settings } from './tuning.ts';
import { besides, isSilent, isWaiting, togetherOn, viewOf, type View } from './view.ts';

/** One group whose load is high, or was high until a moment ago. Times are those of the line, but for `since`. */
export type Brake = {
  readonly group: Name;
  /** What the one that stands for the group said last. */
  readonly load: number; readonly processors: number;
  /** Since when each of its words has said a load over the upper line, and one under the lower line. */
  readonly high_from: number | null; readonly low_from: number | null;
  /** When it would have braked, on the wall clock. `null`: not yet. */
  readonly since: number | null;
  /** So many cores all jobs there might hold. `null` while no new one would start. */
  readonly cores: number | null;
  /** When the last core came back. */
  readonly stepped: number;
};
/** The moment in which it would have braked or let go. It names no project, no program and no job. */
export type Braking = {
  readonly what: 'brake' | 'let-go'; readonly group: Name; readonly at: number;
  /** `null`: it lets go because nobody says the load any more. */
  readonly load: number | null; readonly processors: number;
  /** Cores that jobs hold there, that they use, and that all other work uses. The last two on the average of the line, and `null` when nobody has said them. */
  readonly given: number; readonly jobs: number | null; readonly others: number | null;
  /** Jobs that wait and could run there. */
  readonly waiting: number;
};
const holds = (brake: Brake | undefined): boolean => !!brake && brake.since !== null && brake.cores === null;

export const nameOf = ({ name, facts }: Computer) => facts.group?.name ?? name;
/** A virtual machine does not see what the computer around it lacks, so only the one that stands for a group speaks for it. */
export const speaksFor = ({ name, facts }: Computer) => !isRentedName(name) && (facts.group === null || facts.group.alone === name);
/** So many jobs wait and could run there. */
export const waitingFor = (view: View, head: Computer): number =>
  view.line.jobs.filter((job) => isWaiting(job) && besides(view.line, head).some((one) => !isClosedForGood(view, job, one))).length;

function next(view: View, head: Computer, old: Brake | undefined): Brake | null {
  const { heard, facts: { load, processors } } = head;
  // Only its own words move it on, so one high number that stands for long is not a load that lasts.
  if (load === null || heard === null || isSilent(view, head)) return null;
  const { usual, given } = togetherOn(view, head);
  if (usual === 0) return null;
  const { brakeLoad, brakeSeconds, easeLoad, easeMinutes, easeCoreSeconds } = on(view.settings, head.name);
  const each = load / processors;
  const high_from = each >= brakeLoad ? old?.high_from ?? heard : null;
  const low_from = each < Math.min(easeLoad, brakeLoad) ? old?.low_from ?? heard : null;
  const so: Brake = { since: null, cores: null, stepped: heard, ...old, group: nameOf(head), load, processors, high_from, low_from };
  if (high_from !== null && heard - high_from >= brakeSeconds * 1000) return holds(old) ? so : { ...so, since: view.now.now, cores: null };
  if (so.since === null) return high_from === null ? null : so;
  if (low_from === null) return so;
  const comes = so.cores === null ? heard - low_from >= easeMinutes * 60_000 : heard - Math.max(so.stepped, low_from) >= easeCoreSeconds * 1000;
  if (!comes) return so;
  const cores = (so.cores ?? given) + 1;
  return cores >= usual ? null : { ...so, cores, stepped: heard };
}

/** The line with what the brake would do now, and what has changed in that. A line that follows a queue judges nothing. */
export function braked(line: Line, now: Moment, settings: Settings): { readonly line: Line; readonly changes: readonly Braking[] } {
  if (line.brakes.length === 0 && (isLed(line) || !line.computers.some(({ facts }) => facts.load !== null))) return { line, changes: [] };
  const view = viewOf(line, now, settings);
  const heads = new Map(line.computers.filter(speaksFor).map((one) => [nameOf(one), one]));
  const [brakes, changes]: [Brake[], Braking[]] = [[], []];
  for (const [group, head] of heads) {
    const old = line.brakes.find((one) => one.group === group);
    const brake = isLed(line) ? null : next(view, head, old);
    if (brake) brakes.push(brake);
    if (holds(old) === holds(brake ?? undefined)) continue;
    const { given, jobs, others } = togetherOn(view, head);
    changes.push({
      what: holds(old) ? 'let-go' : 'brake', group, at: now.now, load: isLed(line) || isSilent(view, head) ? null : head.facts.load, processors: head.facts.processors, given, jobs, others,
      waiting: waitingFor(view, head),
    });
  }
  return { line: brakes.length || line.brakes.length ? { ...line, brakes } : line, changes };
}
