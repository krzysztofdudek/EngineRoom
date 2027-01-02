// What a person says by hand for a while: a pause of all work, how much of a processor jobs may use, which project goes first, and which one keeps off a computer. It ends at its hour by itself.
import type { Name } from '../../shared/domain/texts.ts';
import type { Computer, Out } from './computer.ts';
import type { Handed } from './job.ts';
import { of, on, type Settings } from './tuning.ts';

/** No new job begins on any computer. `since` and `until` are moments of the wall clock. */
export type Pause = { readonly since: number; readonly until: number | null; readonly because: Name | null };
export const MODES = ['full', 'shared'] as const;
/** `full`: jobs may have every core of the processor but those that stay free beside other work. `shared`: what the settings say. */
export type Mode = typeof MODES[number];
/** `of`: the name of a group, or of a computer that is in none. */
export type ModeOf = { readonly of: Name; readonly is: Mode; readonly since: number; readonly until: number };
/** Who has said a word about a project, and whose that project is. `typed_on`: the computer where it was typed. `area`: what was known of it then. `null`: nobody knew it. */
type OfProject = { readonly project: Name; readonly since: number; readonly until: number; readonly typed_on: Name; readonly area: Name | null; readonly seen_outside: Handed['seen_outside'] };
/** Its jobs go before those of all other projects. */
export type First = OfProject;
/** No job of it begins on the computer `of`. */
export type Avoid = OfProject & { readonly of: Name; readonly because: Name };
/** `pauses`: those that are over, for whoever reckons how long something waited. */
export type ByHand = { readonly pause: Pause | null; readonly modes: readonly ModeOf[]; readonly pauses: readonly Span[]; readonly first: First | null; readonly avoids: readonly Avoid[] };
/** Moments of the wall clock. */
export type Span = { readonly from: number; readonly to: number };

const [HOUR, DAY] = [3_600_000, 86_400_000];
/** So long a mode holds when nobody says an end, and so long at the most. */
export const MODE_MS = { usual: 12 * HOUR, most: 14 * DAY } as const;
/** The same for the project that goes first. */
export const FIRST_MS = { usual: 2 * HOUR, most: 7 * DAY } as const;
/** A project keeps off a computer for no longer. */
export const AVOID_MOST_MS = 7 * DAY;
type Lasts = { readonly usual: number; readonly most: number };
export const endOf = ({ usual, most }: Lasts, until: number | null, now: number): number => Math.min(until ?? now + usual, now + most);
/** The record is asked for seven days, and a job of the first one may have waited since the day before. */
const PAUSES_STAY = 9 * DAY;
/** No person comes near it, but a program could pause all day long. */
const PAUSES_MOST = 200;
export const goesOn = <Its extends ByHand>(its: Its, now: number): Its => its.pause === null ? its
  : { ...its, pause: null, pauses: [...its.pauses.filter(({ to }) => now - to < PAUSES_STAY), { from: its.pause.since, to: Math.max(its.pause.since, Math.min(now, its.pause.until ?? now)) }].slice(-PAUSES_MOST) };
/** Whoever pauses once more changes only what they say. An end that was said stays, and so does a reason. */
export function pausedAgain<Its extends ByHand>(line: Its, { until, because }: Pick<Pause, 'until' | 'because'>, now: number): Its {
  const its = line.pause?.until != null && now >= line.pause.until ? goesOn(line, now) : line;
  const { pause } = its;
  const next = { since: pause?.since ?? now, until: until ?? pause?.until ?? null, because: because ?? pause?.because ?? null };
  return pause && pause.until === next.until && pause.because === next.because ? its : { ...its, pause: next };
}
/** The usual end was said by nobody, so the same word once more begins it anew. */
export const hasSaidEnd = ({ usual }: Lasts, { since, until }: Pick<ModeOf, 'since' | 'until'>): boolean => until !== since + usual;
/** The project of a job, also when its code stays at home and its command may be known. Whose work it is alone is only for the status and the record. */
export const projectOf = ({ project, known_as }: Pick<Handed, 'project' | 'known_as'>): Name | null => project ?? (known_as && 'command' in known_as ? known_as.project : null);
/** The word that keeps this job off that computer. */
export const avoidOf = ({ avoids }: Pick<ByHand, 'avoids'>, asks: Pick<Handed, 'project' | 'known_as'>, on: Name): Avoid | undefined =>
  avoids.length === 0 ? undefined : avoids.find((one) => one.of === on && one.project === projectOf(asks));
/** Whose a project is, as its last job says. */
export function whoseIs(jobs: readonly { readonly asks: Handed }[], project: Name): Pick<OfProject, 'area' | 'seen_outside'> | undefined {
  const asks = jobs.findLast((one) => projectOf(one.asks) === project)?.asks;
  return asks && { area: asks.area ?? asks.known_as?.area ?? null, seen_outside: asks.known_as?.seen_outside ?? asks.seen_outside };
}
/** All that share a processor go by one name. */
export const processorOf = ({ name, facts }: Pick<Computer, 'name' | 'facts'>): Name => facts.group?.name ?? name;

/** The same when nothing has ended, so that whoever compares two moments sees that they are equal. */
export function stillSaid<Its extends ByHand>(its: Its, now: number): Its {
  const { pause, modes, first, avoids } = its;
  const isOver = pause !== null && pause.until !== null && now >= pause.until;
  const going = isOver ? goesOn(its, now) : its;
  const led = first !== null && now >= first.until ? { ...going, first: null } : going;
  const next = avoids.some(({ until }) => now >= until) ? { ...led, avoids: avoids.filter(({ until }) => now < until) } : led;
  return modes.some(({ until }) => now >= until) ? { ...next, modes: modes.filter(({ until }) => now < until) } : next;
}

/** Whether a computer gives cores of which there can be more. One of which nobody said how many it gives runs one job at a time. */
export const givesCores = (settings: Settings, { name, facts }: Computer): boolean => (settings.rooms?.has(name) ? facts.cores !== 0 : Boolean(facts.cores)) && of(settings, name).cores !== 0;
/** The settings with the ceilings of each processor that is full. Whoever looks at a line looks with these. */
export function withModes({ computers, modes }: Pick<ByHand, 'modes'> & { readonly computers: readonly Computer[] }, settings: Settings): Settings {
  const full = modes.filter(({ is }) => is === 'full');
  if (full.length === 0) {
    if (!settings.raised) return settings;
    const { raised: _, ...asSaid } = settings;
    return asSaid;
  }
  const raised = new Map<Name, { readonly own: number; readonly group: number }>();
  for (const mode of full) {
    const all = computers.filter((one) => processorOf(one) === mode.of);
    const processors = Math.max(...all.map(({ facts }) => facts.processors)) - Math.max(...all.map(({ name }) => on(settings, name).leaveCores));
    for (const one of all) {
      // A computer that gives more than that by its settings loses nothing by the word, and one in no group has no ceiling of a group.
      const group = one.facts.group ? Math.max(processors, one.facts.group.cores) : Infinity;
      if (givesCores(settings, one)) raised.set(one.name, { own: Math.max(one.facts.cores ?? 0, Math.min(one.facts.processors, Math.max(processors, one.facts.group?.cores ?? 0))), group });
      else raised.set(one.name, { own: 0, group });
    }
  }
  return { ...settings, raised };
}

/** A word that a person or a program has said, or that has ended, for the record. `to` holds until `until`. */
export type Said = { readonly at: number; readonly by: 'person' | 'program'; readonly until: number | null } & (
  | { readonly what: 'pause'; readonly of: null; readonly from: 'works' | 'paused'; readonly to: 'works' | 'paused' }
  | { readonly what: 'mode'; readonly of: Name; readonly from: Mode | null; readonly to: Mode | null }
  | { readonly what: 'out'; readonly of: Name; readonly from: 'in' | 'out'; readonly to: 'in' | 'out' }
  /** `of`: the project. */
  | { readonly what: 'first'; readonly of: Name; readonly from: 'first' | null; readonly to: 'first' | null; readonly typed_on: Name | null }
  /** `of`: the computer. */
  | { readonly what: 'avoid'; readonly of: Name; readonly project: Name; readonly from: 'avoids' | null; readonly to: 'avoids' | null; readonly typed_on: Name | null });
type Has = ByHand & { readonly computers: readonly Computer[] };
/** Until when it is out by all of its words together. Nothing: until somebody ends it. */
const endOfAll = (outs: readonly Out[]): number | null | 'in' => outs.length === 0 ? 'in' : outs.some(({ until }) => until === null) ? null : Math.max(...outs.map(({ until }) => until ?? 0));
/** What was said between two moments. A word that ended at its hour ends by a program. */
export function saidBetween(before: Has, after: Has, now: number): readonly Said[] {
  const all: Said[] = [];
  const hasPassed = (until: number | null) => until !== null && now >= until;
  const [was, is] = [before.pause, after.pause];
  if (was !== is) all.push({ what: 'pause', of: null, from: was ? 'paused' : 'works', to: is ? 'paused' : 'works', at: now, by: !is && hasPassed(was?.until ?? null) ? 'program' : 'person', until: is?.until ?? null });
  if (before.modes !== after.modes) for (const name of new Set([...before.modes, ...after.modes].map((one) => one.of))) {
    const [old, next] = [before.modes, after.modes].map((some) => some.find((one) => one.of === name));
    if (old !== next) all.push({ what: 'mode', of: name, from: old?.is ?? null, to: next?.is ?? null, at: now, by: !next && hasPassed(old?.until ?? null) ? 'program' : 'person', until: next?.until ?? null });
  }
  const [led, leads] = [before.first, after.first];
  if (led && led !== leads && led.project !== leads?.project) all.push({ what: 'first', of: led.project, from: 'first', to: null, at: now, by: !leads && hasPassed(led.until) ? 'program' : 'person', until: null, typed_on: null });
  if (leads && led !== leads) all.push({ what: 'first', of: leads.project, from: led?.project === leads.project ? 'first' : null, to: 'first', at: now, by: 'person', until: leads.until, typed_on: leads.typed_on });
  if (before.avoids !== after.avoids) {
    const among = (one: Avoid, all: readonly Avoid[]) => all.find(({ of, project }) => of === one.of && project === one.project);
    for (const one of before.avoids) if (!among(one, after.avoids)) all.push({ what: 'avoid', of: one.of, project: one.project, from: 'avoids', to: null, at: now, by: hasPassed(one.until) ? 'program' : 'person', until: null, typed_on: null });
    for (const one of after.avoids) { const old = among(one, before.avoids); if (old !== one) all.push({ what: 'avoid', of: one.of, project: one.project, from: old ? 'avoids' : null, to: 'avoids', at: now, by: 'person', until: one.until, typed_on: one.typed_on }); }
  }
  for (const one of after.computers) {
    const outs = before.computers.find(({ name }) => name === one.name)?.outs ?? [];
    if (outs === one.outs) continue;
    const [old, next] = [endOfAll(outs), endOfAll(one.outs)];
    // Another word may hold it for as long, and then nothing is different for that computer.
    if (old === next) continue;
    const [came, went] = [one.outs.filter((out) => !outs.includes(out)), outs.filter((out) => !one.outs.includes(out))];
    const isPersons = (came.length ? came : went.filter(({ until }) => !hasPassed(until))).some(({ as }) => as === null);
    all.push({ what: 'out', of: one.name, from: old === 'in' ? 'in' : 'out', to: next === 'in' ? 'in' : 'out', at: now, by: isPersons ? 'person' : 'program', until: next === 'in' ? null : next });
  }
  return all;
}
