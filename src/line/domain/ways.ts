// What a job asks on one system, where its project names a way for each.
import { each, KINDS, only, type Kind, type On } from '../../shared/domain/ways.ts';
import type { Name } from '../../shared/domain/texts.ts';
import type { Handed, Job, Program, Run, Shares } from './job.ts';
import type { Line } from './line.ts';

/** Kept beside the job, because whoever asks compares what is asked by identity. */
const made = new WeakMap<Handed, On<Handed>>();
function make(asks: Handed): On<Handed> {
  const { on, ...rest } = asks;
  return on ? each(on, ({ to_rented, ...needs }, way): Handed => ({ ...rest, way, needs: { ...asks.needs, ...needs }, ...to_rented && { to_rented } })) : {};
}
/**
 * The same job as if it had only the way of this system. It is the very same object when it has no ways, when it has none there, and when
 * nobody knows the system. What comes out is for a reckoning, and is never kept or sent.
 */
export function asksOn(asks: Handed, kind: Kind | undefined): Handed {
  if (asks.on === undefined || kind === undefined) return asks;
  let its = made.get(asks);
  if (!its) made.set(asks, its = make(asks));
  return its[kind] ?? asks;
}
/** The same for a run, by the computer on which it is. */
export const asksOfRun = (line: Pick<Line, 'computers'>, asks: Handed, { on }: Pick<Run, 'on'>): Handed => asks.on === undefined ? asks : asksOn(asks, kindOf(line, on));
/** The system of a computer, as long as the line knows it. */
export const kindOf = ({ computers }: Pick<Line, 'computers'>, name: Name): Kind | undefined => computers.find((one) => one.name === name)?.facts.system;
/** Of which system a result speaks. Nothing for a job without ways. */
export const wayOf = (line: Pick<Line, 'computers'>, asks: Handed, on: Name): { readonly system?: Kind } => { const { way } = asksOfRun(line, asks, { on }); return way === undefined ? {} : { system: way }; };

/** What a job has to find on a computer of this system. Nothing where it has no way. */
export function programsOf({ asks, also_needs }: Pick<Job, 'asks' | 'also_needs'>, kind: Kind): readonly Program[] {
  if (asks.on === undefined) return [...asks.needs.programs, ...also_needs];
  return [...asks.on[kind]?.programs ?? [], ...also_needs.filter(({ system }) => system === kind)];
}

/** Where no computer is meant, the system whose runs are the latest tells most of the job. */
export function latestWay(known: Line['known'], asks: Handed): Handed {
  const { on, project, command, entry } = asks;
  if (!on) return asks;
  const last = known.reduce<Line['known'][number] | undefined>((so, one) => one.system !== undefined && on[one.system] && one.project === project && (one.command === command || one.command === entry) && (!so || one.at > so.at) ? one : so, undefined);
  return asksOn(asks, last?.system ?? KINDS.find((kind) => on[kind]));
}

/** A share that was red runs again where it was red. */
export function narrowed(asks: Handed, k: number, shares: Shares | undefined): Pick<Handed, 'system' | 'on'> {
  const { system, on } = asks;
  const kind = on && KINDS.find((one) => shares?.only?.on?.[one]?.includes(k));
  return kind && on[kind] ? { system: kind, on: only(on, kind) } : { system, ...on && { on } };
}
