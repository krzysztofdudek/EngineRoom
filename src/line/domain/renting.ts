// What whoever rents computers has to know of the line: the jobs that wait, and what the rented ones do.
import type { CommandWord, Mark, Name } from '../../shared/domain/texts.ts';
import { closed, isBusy, reasonsOf, restsFor, waitsShortly } from './bars.ts';
import type { Facts } from './computer.ts';
import { KILLED, type Job, type Run } from './job.ts';
import type { Line, Moment } from './line.ts';
import { inOrder } from './order.ts';
import { cameAt, coresThere, isLeftToOthers, isRentedName, isSmall, noneComes, sizeFor, type NotThere, type Size } from './rents.ts';
import type { Settings } from './tuning.ts';
import { asksOn, programsOf } from './ways.ts';
import { expectedSeconds, freeOn, heldOn, isSilent, limitsOf, minutesFor, strangersOn, viewOf, type View } from './view.ts';

export type Rentable = {
  readonly mark: Mark; readonly number: Name; readonly project: Name | null; readonly area: Name | null;
  readonly size: Size; readonly waits_seconds: number;
  /** What it mostly takes, and what it may take at most. By the second one the money is set aside. */
  readonly expected_seconds: number; readonly minutes: number;
  /** Cores that it would get on a rented one. */
  readonly cores: number;
  /** It mostly takes less than a computer needs to come up. */
  readonly small: boolean;
  /** Whether a computer that is there will take it later. If not, renting is its only way. */
  readonly others_can: boolean;
  readonly programs: readonly Name[];
  /** Why it goes to no rented computer. */
  readonly not: NotThere | null;
};
const isSpared = ({ ends, end }: Run) => ends !== null || end?.how === 'withdrawn' || end?.how === 'not-prepared';
const notRented = (view: View, job: Job): Rentable['not'] => noneComes(view, job) ?? (job.code_here && !restsFor(view, job) ? null : 'code-on-its-way');

/** All that wait for a place and for no other job, the next one first. One that only a guess or the brake for memory holds back starts soon, so none is rented for it, and none for a short share beside others. */
export function toRent(line: Line, now: Moment, settings: Settings): readonly Rentable[] {
  if (line.listens !== null || line.pause) return [];
  const view = viewOf(line, now, settings);
  return inOrder(view).filter((job) => !isLeftToOthers(view, job) && !line.computers.some((one) => waitsShortly(view, job, one))).map((job) => {
    return {
      mark: job.asks.mark, number: job.number, project: job.asks.project, area: job.asks.area, size: sizeFor(settings, job.asks),
      waits_seconds: Math.round((now.awake - job.since) / 1000), expected_seconds: expectedSeconds(view, asksOn(job.asks, 'linux')), minutes: minutesFor(settings, job.asks, job.asks.typed_on),
      cores: coresThere(view, job.asks),
      small: isSmall(view, job.asks), others_can: reasonsOf(view, job).some(isBusy), programs: programsOf(job, 'linux').map(({ name }) => name), not: notRented(view, job),
    };
  });
}

export type AtRented = {
  /** It has spoken, and is not silent. */
  readonly speaks: boolean;
  /** Something of a job is still there. */
  readonly runs: boolean;
  readonly free: number;
  /** The same, and those of small jobs, which are over in a moment. */
  readonly soon: number;
  /** When the last run began there. */
  readonly begun_at: number | null;
  /** When the last run was given to it that ended because its job was withdrawn, or could not be prepared. The computer can do nothing for that. */
  readonly spared_at: number | null;
  /** When the last run was given to it that never began there and ended for a reason of its own, so that it is no good computer. */
  readonly failed_at: number | null;
  /** So many milliseconds what runs there may last at the most. */
  readonly lasts_ms: number;
  /** Jobs that it could take if it stayed for long enough, the next one first. */
  readonly waits: readonly Mark[];
  /** Only its Docker keeps a job from it, and that can come up after the computer itself. */
  readonly looks_for_docker: boolean;
  /** Jobs that found no Docker there. That is counted for itself, and not as a computer that came in vain. */
  readonly no_docker: readonly Mark[];
  /** Those for which it was asked, with their versions. */
  readonly programs: Facts['programs'];
};
/** The rented computers of which the line knows. */
export function atRented(line: Line, now: Moment, settings: Settings): ReadonlyMap<Name, AtRented> {
  const { rents } = settings;
  if (!rents) return new Map();
  // As if none of them went away.
  const stays = viewOf(line, now, { ...settings, rents: { ...rents, until: null, there: new Map([...rents.there].map(([name, one]) => [name, { ...one, takes: true, goes_at: Infinity }])) } });
  const waiting = line.listens === null ? inOrder(stays) : [];
  return new Map(line.computers.filter(({ name }) => rents.there.has(name)).map((computer) => {
    const held = heldOn(stays, computer.name);
    const all = [...line.left_out?.runs ?? [], ...line.jobs.flatMap(({ run, before }) => run ? [run, ...before] : before)].filter((one) => one.on === computer.name);
    const last = (times: readonly (number | null)[]) => times.reduce((most, one) => one === null ? most : Math.max(most ?? one, one), null);
    const stand = waiting.map((job) => ({ mark: job.asks.mark, reason: closed(stays, job, computer) }));
    return [computer.name, {
      speaks: computer.heard !== null && !isSilent(stays, computer), runs: held.length > 0 || strangersOn(stays, computer).length > 0, free: freeOn(stays, computer),
      soon: freeOn(stays, computer) + held.reduce((sum, { job, run }) => sum + (isSmall(stays, job.asks) ? run.cores : 0), 0),
      begun_at: last(all.map(({ begun_at }) => begun_at)), spared_at: last(all.filter(isSpared).map(({ given_at }) => given_at)), failed_at: last(all.filter((one) => one.end !== null && one.begun_at === null && !isSpared(one)).map(({ given_at }) => given_at)),
      // Those of which the line knows no job stay as long as their computer says.
      lasts_ms: Math.max(0, ...held.map(({ job, run }) => limitsOf(settings, job.asks, run).minutes * 60_000 - (run.begun === null ? 0 : now.awake - run.begun)), ...strangersOn(stays, computer).map(({ most_seconds }) => most_seconds * 1_000)),
      waits: stand.flatMap(({ mark, reason }) => reason ? [] : [mark]), looks_for_docker: stand.some(({ reason }) => reason?.why === 'docker'),
      no_docker: waiting.flatMap(({ asks, before }) => before.some(({ on, end, given_at }) => on === computer.name && end?.how === 'no-docker' && given_at >= cameAt(settings, on, now.now)) ? [asks.mark] : []),
      programs: computer.facts.programs,
    }];
  }));
}
type Command = { readonly project: Name; readonly command: CommandWord };
/**
 * Commands that ran out of memory on a rented computer, as long as their jobs stand in the line, and those of which a run on no more
 * cores has come to its end there since, and not for lack of memory.
 */
export function tooLargeThere(line: Line): { readonly large: readonly Command[]; readonly passed: readonly Command[] } {
  const all = new Map<string, Command & { short: Run | null; readonly ran: Run[] }>();
  for (const { asks: { project, command }, before, run } of line.jobs) {
    if (project === null || command === null) continue;
    for (const one of run ? [...before, run] : before) {
      if (!one.end || !isRentedName(one.on) || (one.end.how !== 'no-memory' && one.end.how !== 'ran')) continue;
      const key = `${project}\n${command}`;
      const its = all.get(key) ?? { project, command, short: null, ran: [] };
      all.set(key, its);
      if (one.end.how === 'ran') { if (one.end.exit !== KILLED) its.ran.push(one); } else if ((one.ended ?? 0) >= (its.short?.ended ?? 0)) its.short = one;
    }
  }
  const [large, passed]: [Command[], Command[]] = [[], []];
  for (const { project, command, short, ran } of all.values()) if (short) (ran.some((one) => one.cores <= short.cores && (one.ended ?? 0) > (short.ended ?? 0)) ? passed : large).push({ project, command });
  return { large, passed };
}
