// What can be read from a line at one moment: who holds what where, and what a job will need.
import { isMeant } from '../../shared/domain/named.ts';
import type { Name } from '../../shared/domain/texts.ts';
import { withModes } from './by-hand.ts';
import type { Computer, Use } from './computer.ts';
import type { Ceiling, Fewer, Handed, Job, Measured, NoCores, Run } from './job.ts';
import type { Known, Line, Moment } from './line.ts';
import { of, on, type Settings } from './tuning.ts';

export type Held = { readonly job: Job; readonly run: Run };
type Seen = {
  readonly line: Line; readonly now: Moment; readonly settings: Settings;
  /** The runs of each computer that hold a place there, those that do not count any more too. */
  readonly held: ReadonlyMap<Name, readonly Held[]>;
};
/**
 * One look at a line. Nothing in it ever changes, so what was worked out from it once holds until it goes. One that is made from it by
 * `with` begins without answers, and because these are private the compiler refuses one that is made in any other way.
 */
export class View implements Seen {
  readonly line: Seen['line']; readonly now: Seen['now']; readonly settings: Seen['settings']; readonly held: Seen['held'];
  readonly #answers = new Map<unknown, Map<unknown, unknown>>();
  constructor({ line, now, settings, held }: Seen) { this.line = line; this.now = now; this.settings = settings; this.held = held; }
  with(other: Partial<Seen>): View { return new View({ line: this.line, now: this.now, settings: this.settings, held: this.held, ...other }); }
  /** The same moment of a line that may have changed since. While it has not, this very look, with all that is known. */
  of(line: Line): View { return line === this.line ? this : line.jobs === this.line.jobs ? this.with({ line, settings: withModes(line, this.settings) }) : viewOf(line, this.now, this.settings); }
  /** `about` is compared by identity. */
  answer<About, Answer>(work: (view: View, about: About) => Answer, about: About): Answer {
    let known = this.#answers.get(work);
    if (!known) this.#answers.set(work, known = new Map());
    let answer = known.get(about) as Answer | undefined;
    if (answer === undefined) known.set(about, answer = work(this, about));
    return answer;
  }
}
/** The same function, which works out its answer once for each view and what it is asked about. */
export const once = <About, Answer>(work: (view: View, about: About) => Answer) => (view: View, about: About): Answer => view.answer(work, about);
/** The same for two things together. Whoever holds it is an answer of a view, and goes with that. */
export function forBoth<One, Other, Answer>(work: (one: One, other: Other) => Answer): (one: One, other: Other) => Answer {
  const known = new Map<One, Map<Other, Answer>>();
  return (one, other) => {
    let its = known.get(one);
    if (!its) known.set(one, its = new Map());
    let answer = its.get(other);
    if (answer === undefined) its.set(other, answer = work(one, other));
    return answer;
  };
}
export function viewOf(line: Line, now: Moment, settings: Settings): View {
  const held = new Map<Name, Held[]>();
  const note = (job: Job, run: Run | null) => {
    if (!run || run.gone) return;
    const there = held.get(run.on);
    if (there) there.push({ job, run }); else held.set(run.on, [{ job, run }]);
  };
  for (const job of line.jobs) { for (const run of job.before) note(job, run); note(job, job.run); }
  return new View({ line, now, settings: withModes(line, settings), held });
}
export const heldOn = (view: View, name: Name): readonly Held[] => view.held.get(name) ?? [];
export const isWaiting = (job: Job) => job.over === null && job.run === null && job.with === null;
export const isTypedOn = (job: Job, computer: Computer) => job.asks.typed_on === computer.name;
/** It works in the person's folder, so it is that computer or none. */
export const isOwn = (job: Job) => job.asks.runs !== 'copy';

const isIn = (names: readonly Name[], name: Name) => names.some((one) => one.toLowerCase() === name.toLowerCase());
/** Its card names the computers, and nothing else keeps it from them. A card that names none leaves it where it was typed. */
export const mayRunOn = ({ typed_on, may_go }: Handed, name: Name) => may_go === 'home' || may_go.computers.length === 0 ? typed_on === name : isIn(may_go.computers, name);

export const isSilent = ({ line, now, settings }: View, computer: Computer) =>
  computer.facts.asleep || (computer.heard === null ? line.listens === null : now.awake - computer.heard > on(settings, computer.name).silentSeconds * 1000);

/** All that share its processor, itself among them. */
export const besides = (line: Line, computer: Computer): readonly Computer[] => {
  const name = computer.facts.group?.name;
  return name === undefined ? [computer] : line.computers.filter((one) => one.facts.group?.name === name);
};
/** The computer around a silent one, when it answers and sees what the systems inside it use. A virtual machine sees nothing around it. */
function around(view: View, computer: Computer): Computer | undefined {
  const all = besides(view.line, computer);
  const isAround = (one: Computer) => all.every((other) => other === one || (other.facts.memory_mb ?? 0) < (one.facts.memory_mb ?? 0));
  return all.find((one) => one !== computer && one.facts.inside_memory_mb !== null && !isSilent(view, one) && isAround(one));
}
/** Over so many minutes the work beside the jobs is averaged. In a group what one says is taken off what another one says, so all have the number of the one that it names as `alone`. */
export const minutesOf = (settings: Settings, { name, facts }: Pick<Computer, 'name' | 'facts'>) => on(settings, facts.group?.alone ?? name).outsideMinutes;
/** So long the computer around a silent one has to see no work inside. A machine that comes back a little later than the other one, or rests for a moment, is not away. */
const AWAY_MINUTES = 3;
/**
 * Whether it is silent and does nothing any more. Since it was last heard the computer around it has spoken without a silence, and for
 * the last minutes it has seen no system work inside of which nobody told. Until then the silent one may go on by itself.
 */
export const isAway = once((view, computer: Computer): boolean => {
  const by = isSilent(view, computer) ? around(view, computer) : undefined;
  if (!by || by.heard === null || by.steady_since === null) return false;
  const since = Math.max(computer.heard ?? 0, by.steady_since, by.inside_worked ?? 0);
  return by.heard - since >= Math.max(AWAY_MINUTES, minutesOf(view.settings, by)) * 60_000;
});
/** All that share its processor, without those that are away. */
const present = (view: View, computer: Computer) => besides(view.line, computer).filter((one) => one === computer || !isAway(view, one));

/** The areas that it works for. Nothing when it has not said any. */
const areasOf = ({ facts }: Computer) => facts.areas?.length ? facts.areas : null;
/** Those of a job. When its area may not be known here, the computer where it was typed says them, by name or by a mark. */
const areasFor = (line: Line, asks: Handed) => {
  const typed = line.computers.find(({ name }) => name === asks.typed_on);
  return asks.area !== null ? [asks.area] : typed ? areasOf(typed) : null;
};
const isApart = (computer: Computer, areas: readonly Name[] | null) => areas !== null && areasOf(computer)?.some((one) => areas.includes(one)) === false;
/** Whether a job that wants quiet on one computer wants it on another one with the same processor too. One that works only for other areas owes it none. */
export const wantsQuietOn = (line: Line, asks: Handed, on: Name, computer: Computer) => computer.name === on || !isApart(computer, areasFor(line, asks));
/** The same of a run that nobody here knows. */
export const strangerWantsQuietOn = (on: Computer, computer: Computer) => computer.name === on.name || !isApart(computer, areasOf(on));

/**
 * Only the tuning keeps its cores from jobs. One that gives none by itself is no matter of the tuning, but without its tools each says none.
 * One that names no number runs one job at a time, whatever the tuning says.
 */
export function noCoresOn(settings: Settings, { name, facts }: Computer): NoCores | null {
  const { cores, noCoresUntil = null } = of(settings, name);
  return cores === 0 && facts.cores !== null && (facts.cores > 0 || !facts.tools) ? { until: noCoresUntil } : null;
}
/** Cores for jobs there: what it says, or less when the tuning says so. `null`: one job at a time. */
export const limitOf = (settings: Settings, computer: Computer): number | null =>
  computer.facts.cores === null ? null : settings.raised?.get(computer.name)?.own ?? Math.min(computer.facts.cores, of(settings, computer.name).cores ?? Infinity);
export const groupLimitOf = (settings: Settings, computer: Computer): number => settings.raised?.get(computer.name)?.group ?? computer.facts.group?.cores ?? Infinity;
const groupLimit = once((view, computer: Computer): number => Math.min(...present(view, computer).map((one) => groupLimitOf(view.settings, one))));

/** Whether so many seconds have not passed since its last word. */
function isWithin(view: View, computer: Computer, most_seconds: number) {
  if (!isSilent(view, computer)) return true;
  // A new holder has never heard it, and knows only the moment on the wall.
  const passed = computer.heard === null ? view.now.now - computer.heard_at : view.now.awake - computer.heard;
  return passed < most_seconds * 1000;
}
const mostSeconds = (view: View, computer: Computer, { job, run }: Held) => computer.there.find((one) => one.run === run.run)?.most_seconds ?? limitsOf(view.settings, job.asks, run).minutes * 60;
/** Whether the time of a run is not over yet, also when its computer has fallen silent. */
export const isInItsTime = (view: View, computer: Computer, held: Held) => isWithin(view, computer, mostSeconds(view, computer, held));
/** The runs that hold a place there and may still be there. */
export const stillOn = once((view, computer: Computer): readonly Held[] => isAway(view, computer) ? [] : heldOn(view, computer.name).filter((held) => isInItsTime(view, computer, held)));
/**
 * Whether the one that its group names as `alone` may go on by itself, so that the others wait. While a system works inside the computer
 * around it, it may until all its runs have to be over, and at least for as long as a job may take. Where nobody sees that, until it speaks.
 */
export function mayGoOnAlone(view: View, computer: Computer): boolean {
  if (!isSilent(view, computer) || isAway(view, computer)) return false;
  if (!around(view, computer)) return true;
  const most = [...computer.there.map(({ most_seconds }) => most_seconds), ...heldOn(view, computer.name).map((held) => mostSeconds(view, computer, held))];
  return isWithin(view, computer, Math.max(on(view.settings, computer.name).minutes * 60, ...most));
}
/** Runs that are there and that nobody here knows. */
export const strangersOn = (view: View, computer: Computer) => {
  const known = heldOn(view, computer.name);
  return computer.there.filter(({ run }) => !known.some((one) => one.run.run === run));
};
/** Those of them that may still be there. */
export const strangersStillOn = once((view, computer: Computer) => isAway(view, computer) ? [] : strangersOn(view, computer).filter(({ most_seconds }) => isWithin(view, computer, most_seconds)));
const onCard = (computer: Computer, name: Run['run']) => Math.round(computer.on_card.find(({ run }) => run === name)?.cores ?? 0);
/** Cores that a run takes from the others there. One on the graphics card is given none, so what it uses counts. */
export const takenBy = (computer: Computer, { job, run }: Held) => job.asks.gpu ? onCard(computer, run.run) : run.cores;
/** The same of a run that nobody here knows. */
export const takenByStranger = (computer: Computer, { run, cores }: Computer['there'][number]) => Math.max(cores, onCard(computer, run));
const usedOn = once((view, computer: Computer) => {
  let cores = 0;
  for (const held of stillOn(view, computer)) cores += takenBy(computer, held);
  for (const stranger of strangersStillOn(view, computer)) cores += takenByStranger(computer, stranger);
  return cores;
});
/** Whoever has waited for so long goes first, and takes what it can get. */
export const isAged = ({ now, settings }: View, job: Job, times = 1) => now.awake - job.since >= times * settings.agedMinutes * 60_000;

const mostOf = (numbers: readonly number[]) => numbers.length > 0 ? Math.max(...numbers) : null;
const heardOf = (view: View, all: readonly Computer[]) => all.filter((one) => !isSilent(view, one));
/**
 * What something else than jobs uses there. Of the whole systems inside it those of its group tell of themselves, so that comes off.
 * What nobody tells of stays: a system in no queue, or one that is silent. While the jobs of a silent one still hold their places, what
 * they used when it was last heard is no other work.
 */
function besideOn(view: View, computer: Computer, use: (one: Computer, of: 'outside' | 'inside' | 'used') => number | null): number {
  const [outside, inside] = [use(computer, 'outside') ?? 0, use(computer, 'inside') ?? 0];
  if (inside === 0) return outside;
  const ofJobs = (one: Computer) => usedOn(view, one) > 0 ? Math.max(0, (use(one, 'used') ?? 0) - (use(one, 'outside') ?? 0)) : 0;
  const told = besides(view.line, computer).reduce((so, one) => so + (one.name === computer.name ? 0 : isSilent(view, one) ? ofJobs(one) : use(one, 'used') ?? 0), 0);
  return Math.max(0, outside - Math.min(inside, told));
}
/** The same in cores by the last words alone. */
export const besideNow = (view: View, computer: Computer) => besideOn(view, computer, ({ facts }, of) => facts[`${of}_cores`]);
/** The same on these together, on average. The cores are no more than the most of the last words, so they come back soon after such work has ended, and the average still knows it when it was only a pause. */
const usedBeside = (view: View, all: readonly Computer[], what: keyof Use) => heardOf(view, all).reduce((so, one) => {
  const average = besideOn(view, one, (its, of) => its[of][what]);
  return so + (what === 'cores' ? Math.min(average, mostLately(view, one)) : average);
}, 0);
/** The most cores of its last words. */
const mostLately = (view: View, computer: Computer) => Math.max(besideNow(view, computer), ...computer.lately.map(({ cores }) => cores));
/** The same, and what stays free beside it. */
function taken(view: View, all: readonly Computer[], what: 'cores' | 'memory_mb', least: number, spare: (one: Computer) => number, sum = usedBeside(view, all, what)): number {
  return sum < least ? 0 : sum + Math.max(...heardOf(view, all).map(spare));
}
/** Whole cores that jobs do not get there. */
const coresTaken = (view: View, all: readonly Computer[], sum?: number) => Math.round(taken(view, all, 'cores', 0.5, ({ name }) => on(view.settings, name).leaveCores, sum));
/** All that share its processor say how many it has, and a virtual machine may see only a part of them. */
const processorsOf = (all: readonly Computer[]) => Math.max(...all.map(({ facts }) => facts.processors));
/** Cores that everything outside of the jobs uses, how many there are, and how many stay free beside it, for all that share its processor. */
export const usesOf = (view: View, computer: Computer): { readonly uses: number; readonly of: number; readonly spare: number } => {
  const all = besides(view.line, computer);
  const [uses, of] = [Math.round(usedBeside(view, all, 'cores')), processorsOf(all)];
  return { uses, of, spare: Math.max(0, Math.min(coresTaken(view, all), of) - uses) };
};
/** Cores for all jobs, there and in its group: at most the number that is given to jobs, and no more than anything else leaves of the whole. `throughout`: what it left during all of the last words. */
function roomBy(view: View, computer: Computer, throughout: boolean): { readonly own: number; readonly group: number } {
  const all = besides(view.line, computer);
  const takenOf = (those: readonly Computer[]) => coresTaken(view, those, throughout ? heardOf(view, those).reduce((so, one) => so + mostLately(view, one), 0) : undefined);
  return {
    own: Math.min(limitOf(view.settings, computer) || Infinity, computer.facts.processors - takenOf([computer])),
    group: Math.min(groupLimit(view, computer), processorsOf(all) - takenOf(all)),
  };
}
const roomOf = once((view, computer: Computer) => roomBy(view, computer, false));
/** What the others with the same processor still run, for a line that decides by itself while the queue is silent. */
export const stillBeside = ({ line, now }: View) => (line.queue?.beside ?? []).filter(({ until }) => now.awake < until);
/** Cores that jobs hold on all that share its processor. */
const usedTogether = once((view, computer: Computer): number => {
  let used = 0;
  for (const one of besides(view.line, computer)) used += usedOn(view, one);
  for (const { cores } of stillBeside(view)) used += cores;
  return used;
});
/** Cores that nobody holds, there and in its group. `whole`: as if nothing but jobs used any. */
export function freeOn(view: View, computer: Computer, whole = false): number {
  const limit = limitOf(view.settings, computer);
  if (limit === 0) return 0;
  return unheld(view, computer, whole ? { own: limit ?? (computer.facts.group ? Infinity : computer.facts.processors), group: groupLimit(view, computer) } : roomOf(view, computer));
}
const unheld = (view: View, computer: Computer, { own, group }: ReturnType<typeof roomOf>) => Math.max(0, Math.min(own - usedOn(view, computer), group - usedTogether(view, computer)));
/** Those of them that work beside the jobs has left free during all of the last words. What begins sooner than its turn would let it takes no others, or it would take those of a person in each pause. */
export const freeThroughout = (view: View, computer: Computer): number => limitOf(view.settings, computer) === 0 ? 0 : unheld(view, computer, roomBy(view, computer, true));
/** The ceiling that is reached first there: that of the computer, or that of its group for all of them. `null`: nobody has set one. */
export const ceilingOf = once((view, computer: Computer): Ceiling | null => {
  const all = besides(view.line, computer);
  const [own, group, used, together] = [limitOf(view.settings, computer), groupLimit(view, computer), usedOn(view, computer), usedTogether(view, computer)];
  const idle = Math.max(0, Math.min(computer.facts.processors - coresTaken(view, [computer]) - used, processorsOf(all) - coresTaken(view, all) - together));
  if (group - together < (own ?? Infinity) - used) return { idle, most: group, used: together, by: 'group' };
  return own === null ? null : { idle, most: own, used, by: own < (computer.facts.cores ?? 0) ? 'tuning' : 'computer' };
});
/** Cores for all jobs on it and on those that share its processor, when nothing else is in the way. */
const usualTogether = (view: View, computer: Computer) => Math.min(groupLimit(view, computer), present(view, computer).reduce((so, one) => so + (limitOf(view.settings, one) ?? 1), 0));
/** The same by the name of one of them. What a member that is away said does not count, as long as another one is there. */
export function coresTogether(line: Line, now: Moment, settings: Settings, name: Name): number {
  const view = viewOf(line, now, settings);
  const its = line.computers.filter((one) => one.name === name).flatMap((one) => besides(line, one));
  const there = its.find((one) => !isAway(view, one));
  return there ? usualTogether(view, there) : 0;
}
/**
 * All that share its processor: the cores that jobs may have there when nothing else is in the way, those that they hold, and what they
 * and all other work use.
 */
export function togetherOn(view: View, computer: Computer): { readonly usual: number; readonly given: number; readonly jobs: number | null; readonly others: number | null } {
  const all = besides(view.line, computer);
  const its = heardOf(view, all).map(({ used, outside }) => used.cores === null || outside.cores === null ? null : Math.max(0, used.cores - outside.cores));
  return {
    usual: usualTogether(view, computer), given: usedTogether(view, computer),
    jobs: its.length === 0 || its.includes(null) ? null : its.reduce<number>((so, one) => so + (one ?? 0), 0), others: computer.outside.cores === null ? null : usedBeside(view, all, 'cores'),
  };
}
/** Memory that jobs hold now on all that share its processor, and that all other work holds, by what the computer itself sees free. */
export function memoryTogether(view: View, computer: Computer): { readonly jobs: number | null; readonly others: number | null } {
  const { memory_mb, memory_free_mb } = computer.facts;
  const runs = heardOf(view, besides(view.line, computer)).flatMap(({ there }) => there);
  const jobs = runs.some(({ begun, memory_mb: holds }) => begun && holds === null) ? null : runs.reduce((sum, { memory_mb: holds }) => sum + (holds ?? 0), 0);
  return { jobs, others: jobs === null || memory_mb === null || memory_free_mb === null ? null : Math.max(0, memory_mb - memory_free_mb - jobs) };
}
const areEmpty = (view: View, all: readonly Computer[]) =>
  all.every((one) => stillOn(view, one).length === 0 && strangersStillOn(view, one).length === 0) && stillBeside(view).length === 0;
export const isEmpty = once((view, computer: Computer) => areEmpty(view, besides(view.line, computer)));
export const isQuietFor = (view: View, asks: Handed, computer: Computer) => areEmpty(view, besides(view.line, computer).filter((one) => wantsQuietOn(view.line, asks, computer.name, one)));
/**
 * Cores that the others of its group may take while a place is kept there for this job. Before the job begins, so much ends there that it
 * fits within the limit of that computer, and what the group has free by then beside it is nobody's. So it begins no later, in whatever
 * order the runs end.
 */
export function coresSpared(view: View, asks: Handed, computer: Computer): number {
  const wants = wantsFor(view, asks, computer);
  return roomOf(view, computer).group - usedTogether(view, computer) + Math.max(0, usedOn(view, computer) + wants - (limitOf(view.settings, computer) ?? Infinity)) - wants;
}

/** What earlier runs show of a job. */
type Shown = Pick<Known, 'seconds' | 'red_seconds'> & {
  readonly cores: number | null; readonly memory_mb: number | null;
  /** The runs used up what they `had`, so the next one gets `to`, which is only a guess. */
  readonly grows: { readonly had: number; readonly to: number } | null;
};
const HELD = 0.75;
const knownBy = once(({ line }, _: void) => Map.groupBy(line.known, ({ command }) => command));
const shownBy = once((view, { project, command, entry, gpu, needs: { arm } }: Handed): { readonly by: 'itself' | 'others'; readonly shown: Shown } | null => {
  const find = (words: Handed['command']) => project === null || words === null ? undefined : knownBy(view).get(words)?.find((one) => one.project === project && one.arm === arm);
  const own = find(command);
  if (own) return { by: 'itself', shown: byItself(own) };
  const others = find(entry);
  // One high run of a few would keep every new command for the card waiting, and none of them could lower the number.
  return others ? { by: 'others', shown: { ...byOthers(others), ...gpu && { memory_mb: usual(others.memory_mb, 0.5) } } } : null;
});
/** Those of its own words. Only when there is none, those of the entry that named it, which are a guess about this command. `sure`: no guess. */
function shownOf(view: View, asks: Handed, sure = false): Shown | null {
  const its = shownBy(view, asks);
  return its && (!sure || its.by === 'itself') ? its.shown : null;
}
/**
 * What its last runs used. A computer may hold a run to what it was given, so when the last one used that up and none of the last ten
 * had more, the next one gets twice as many. When that shows no more use, it goes back.
 */
function byItself({ seconds, red_seconds, cores, given, memory_mb }: Known): Shown {
  const [used, last, had] = [mostOf(cores), cores.at(-1), given.at(-1)];
  const grows = used !== null && last !== undefined && !!had && last >= HELD * had && had >= Math.max(...given) ? { had, to: Math.max(used, 2 * had) } : null;
  return { seconds, red_seconds, cores: used, memory_mb: mostOf(memory_mb), grows };
}
/** So much that eight of ten runs fit. Of fewer than five it is the most. With a `share` of a half it is the middle, and the lower one of two. */
const usual = (numbers: readonly number[], share = 0.8) => [...numbers].sort((a, b) => a - b)[Math.ceil(share * numbers.length) - 1] ?? null;
/**
 * The same from the runs of other commands under its entry. One that used up what it was given counts as twice that, until three of the
 * others had more. So a few that take whatever they get change nothing, and each doubling has to be shown anew.
 */
function byOthers({ seconds, red_seconds, cores, given, memory_mb }: Known): Shown {
  const used = usual(cores);
  const to = usual(cores.map((one, at) => {
    const had = given[given.length - cores.length + at] ?? 0;
    return had > 0 && one >= HELD * had && given.filter((more) => more > had).length < 3 ? Math.max(one, 2 * had) : one;
  }));
  return { seconds, red_seconds, cores: used, memory_mb: usual(memory_mb), grows: used !== null && to !== null && to > used ? { had: Math.ceil(to / 2), to } : null };
}
/** The same as the computer where it was typed has said it. */
const saidOf = ({ measured }: Handed, sure: boolean) => sure && measured?.guess ? null : measured;
const middle = (numbers: readonly number[]) => [...numbers].sort((a, b) => a - b)[Math.floor(numbers.length / 2)] ?? null;

/** How long its runs mostly took, when somebody has measured it. */
export const secondsKnown = (view: View, asks: Handed, sure = false): number | null => middle(shownOf(view, asks, sure)?.seconds ?? []) ?? saidOf(asks, sure)?.seconds ?? null;
/** How long it mostly runs, or nothing when nobody knows. */
export function usualSeconds(view: View, asks: Handed): number | null {
  const seconds = secondsKnown(view, asks);
  return asks.short ? Math.min(seconds ?? 60, 60) : seconds;
}
export const expectedSeconds = once((view, asks: Handed) => usualSeconds(view, asks) ?? view.settings.unknownSeconds);
/** What its last runs held, when somebody has measured it. */
export const memoryKnown = (view: View, asks: Handed, sure = false): number | null => shownOf(view, asks, sure)?.memory_mb ?? saidOf(asks, sure)?.memory_mb ?? null;
export function memoryFor(view: View, asks: Handed, sure = false): number | null {
  const known = memoryKnown(view, asks, sure);
  return asks.needs.memory ? Math.max(known ?? 0, 7168) : known;
}
/**
 * What a job for the graphics card takes there, and what stays free beside it. While its own words are not
 * measured, what its entry suggests or else a large guess counts, because a model fills the memory in minutes, but never more than a
 * quarter of the memory, so that it can start and be measured. `null`: it wants no card.
 */
export function cardFor(view: View, asks: Handed, { name, facts: { memory_mb } }: Computer): { readonly takes_mb: number; readonly spare_mb: number; readonly guess: boolean } | null {
  if (!asks.gpu) return null;
  const { guessCardMemoryGb, cardSpareGb } = on(view.settings, name);
  const atMost = (gb: number, part: number) => Math.floor(Math.min(gb * 1024, (memory_mb ?? Infinity) / part));
  const guess = memoryKnown(view, asks, true) === null;
  const suggested = memoryKnown(view, asks);
  const takes_mb = Math.max(memoryFor(view, asks, true) ?? 0, guess ? atMost(suggested === null ? guessCardMemoryGb : suggested / 1024, 4) : 0);
  return { takes_mb, spare_mb: takes_mb === 0 ? 0 : atMost(cardSpareGb, 6), guess };
}
/** What has to be free there before it starts. `sure`: without what only an entry suggests, but for a job on the graphics card nothing ends that. */
export function memoryAwaited(view: View, { asks }: Job, computer: Computer, sure: boolean): number {
  const card = cardFor(view, asks, computer);
  return card ? card.takes_mb + card.spare_mb : memoryFor(view, asks, sure) ?? 0;
}

const usesMemory = (view: View, { run }: Held) => view.line.computers.find(({ name }) => name === run.on)?.there.find((one) => one.run === run.run)?.memory_mb ?? 0;
/** So long a run is measured before it has shown what an unknown command takes, and so long one on the graphics card, which loads a model first. */
const [SHOWN_MS, CARD_SHOWN_MS] = [60_000, 300_000];
export const hasShown = ({ begun }: Run, { heard }: Computer, within = SHOWN_MS): boolean => begun !== null && heard !== null && heard - begun >= within;
/** What its earlier runs held is set aside for it from the start, or what it holds when that is more. */
const memoryOf = once((view, held: Held): number => Math.max(memoryFor(view, held.job.asks, true) ?? 0, usesMemory(view, held)));
/** What runs that have just begun may still take beside what they hold, by computer. */
export type Guesses = ReadonlyMap<Name, number>;
/**
 * The runs there and in its group for which this job waits because nobody knows yet what they take. One that is long on its way to its
 * beginning counts again once it begins. New ones that go on coming do not hold a job back for ever: of those that begin when it has
 * waited for a minute none counts, unless the job is unknown itself and theirs came before it. One on the graphics card may take much more,
 * so it counts from its place on, also for a job with `--now`, and until a job has waited for `agedMinutes`.
 */
export function guessesFor(view: View, job: Job, computer: Computer): Guesses {
  const { line, now, settings } = view;
  const isUnknown = memoryFor(view, job.asks, true) === null;
  const guesses = new Map<Name, number>();
  for (const one of besides(line, computer)) {
    if (isSilent(view, one)) continue;
    for (const held of heldOn(view, one.name)) {
      const { run, job: { asks, since } } = held;
      const from = run.begun ?? run.given;
      if (run.end || hasShown(run, one, asks.gpu ? CARD_SHOWN_MS : SHOWN_MS) || (!asks.gpu && (job.asks.now || (run.begun === null && now.awake - run.given >= SHOWN_MS)))) continue;
      if (from >= job.since + (asks.gpu ? settings.agedMinutes * 60_000 : SHOWN_MS) && !(isUnknown && since <= job.since)) continue;
      const card = cardFor(view, asks, one);
      const guess = card ? card.takes_mb : memoryFor(view, asks, true) === null ? memoryFor(view, asks) ?? guessOn(settings, one.name) : 0;
      if (guess > 0) guesses.set(one.name, (guesses.get(one.name) ?? 0) + Math.max(0, guess - memoryOf(view, held)));
    }
  }
  return guesses;
}
/** Memory for a command of which nobody knows it. */
export const guessOn = (settings: Settings, name: Name): number => on(settings, name).guessMemoryGb * 1024;
const NONE: Guesses = new Map();
const guessed = (guesses: Guesses, all: readonly Computer[]) => all.reduce((sum, { name }) => sum + (guesses.get(name) ?? 0), 0);
/** What programs of the person on these will still take, or hold. */
const keptOn = (view: View, all: readonly Computer[], what: 'will_mb' | 'held_mb') => heardOf(view, all).reduce((sum, { facts }) => sum + (facts.kept_memory?.[what] ?? 0), 0);
/** Both together, there and in its group. 0: none runs. */
export const memoryKept = once((view, computer: Computer): number => { const all = besides(view.line, computer); return keptOn(view, all, 'will_mb') + keptOn(view, all, 'held_mb'); });
/** What was free a moment ago, without what those that run there will still fill. `whole`: when they are over. */
function memoryFree(view: View, computer: Computer, whole: boolean, guesses: Guesses): number | null {
  const all = besides(view.line, computer);
  // The largest of a group has the memory of all of them.
  const largest = all.reduce((most, one) => (one.facts.memory_mb ?? 0) > (most.facts.memory_mb ?? 0) ? one : most, computer);
  const free = [...largest === computer ? [] : [[computer, [computer]] as const], [largest, all] as const].flatMap(([one, those]) => one.facts.memory_free_mb === null || isSilent(view, one) ? []
    : [one.facts.memory_free_mb - those.flatMap((its) => stillOn(view, its)).reduce((sum, held) => sum + (whole ? 0 : memoryOf(view, held)) - usesMemory(view, held), 0) - keptOn(view, those, 'will_mb') - guessed(guesses, those)]);
  return free.length > 0 ? Math.min(...free) : null;
}
function memoryBeside(view: View, all: readonly Computer[], whole: boolean, guesses = NONE): number | null {
  const total = mostOf(all.flatMap(({ facts }) => facts.memory_mb ?? []));
  const held = whole ? 0 : all.flatMap((one) => stillOn(view, one)).reduce((sum, one) => sum + memoryOf(view, one), 0);
  return total === null ? null : total - held - taken(view, all, 'memory_mb', 1, ({ name }) => on(view.settings, name).leaveMemoryGb * 1024) - keptOn(view, all, 'will_mb') - guessed(guesses, all);
}
/** Memory that is left for one more job there and in its group, or nothing when nobody has said how much there is. `whole`: as if no job ran. `guesses`: less these. */
export const memoryLeft = (view: View, computer: Computer, whole = false, guesses = NONE): number | null => whole || guesses !== NONE ? memoryBy(view, computer, whole, guesses) : memoryNow(view, computer);
const memoryNow = once((view, computer: Computer) => memoryBy(view, computer, false, NONE));
function memoryBy(view: View, computer: Computer, whole: boolean, guesses: Guesses): number | null {
  const both = [memoryBeside(view, [computer], whole, guesses), memoryBeside(view, besides(view.line, computer), whole, guesses), memoryFree(view, computer, whole, guesses)].filter((one) => one !== null);
  return both.length > 0 ? Math.min(...both) : null;
}
/** The same line and computer as if no program ran there and in its group for which the person has memory kept. */
export const withoutPrograms = once((view, computer: Computer): readonly [View, Computer] => {
  const all = besides(view.line, computer);
  const held = (one: Computer) => one.facts.kept_memory?.held_mb ?? 0;
  const most = mostOf(all.flatMap(({ facts }) => facts.memory_mb ?? []));
  const without = (one: Computer): Computer => {
    if (!all.includes(one)) return one;
    const { memory_mb, memory_free_mb: free } = one.facts;
    // The largest of a group has the memory of all of them.
    const comes = memory_mb === most ? all.reduce((sum, its) => sum + held(its), 0) : held(one);
    return {
      ...one, facts: { ...one.facts, kept_memory: null, memory_free_mb: free === null ? null : free + comes },
      outside: { ...one.outside, memory_mb: one.outside.memory_mb === null ? null : Math.max(0, one.outside.memory_mb - held(one)) },
    };
  };
  return [view.with({ line: { ...view.line, computers: view.line.computers.map(without) } }), without(computer)];
});
/** The same as `coresSpared`, of the memory. For a guess none is kept. */
export function memorySpared(view: View, job: Job, computer: Computer): number {
  const needs = memoryAwaited(view, job, computer, true);
  if (needs === 0) return Infinity;
  const all = besides(view.line, computer);
  const [largest] = [...all].sort((a, b) => (b.facts.memory_mb ?? 0) - (a.facts.memory_mb ?? 0));
  const left = memoryLeft(view, largest ?? computer);
  return left === null ? Infinity : left + Math.max(0, needs - (memoryBeside(view, [computer], false) ?? Infinity)) - needs;
}

/** A program whose average is a little over a number of cores needs no other one. */
const whole = (cores: number) => Math.max(1, Math.ceil(cores - 0.15));
const setFor = ({ settings }: View, { project, command }: Handed, name: Name) =>
  settings.setAside.find((one) => one.project === project && command !== null && isMeant(one.command, command.split(' ')) && (one.on === null || one.on.includes(name)))?.cores;

/** What it is reckoned with, a guess that it takes more included. */
function measuredFor(view: View, asks: Handed, sure = false): number | null {
  const shown = shownOf(view, asks, sure);
  return shown?.grows?.to ?? shown?.cores ?? saidOf(asks, sure)?.cores ?? null;
}
/** Cores for a job on a computer that stands empty. None there can hold more than there are. */
export function mostFor(view: View, asks: Handed, computer: Computer): number {
  if (asks.gpu && computer.facts.cores !== null) return 0;
  const { guessCores, briefSeconds, briefCores } = on(view.settings, computer.name);
  const shown = shownOf(view, asks);
  const measured = measuredFor(view, asks);
  const longest = mostOf([...shown?.seconds ?? [], ...shown?.red_seconds ?? []]);
  const isBrief = asks.short || (longest !== null && longest <= briefSeconds);
  const cores = setFor(view, asks, computer.name) ?? (measured === null ? guessCores : isBrief ? Math.min(briefCores, whole(measured)) : whole(measured));
  return Math.max(1, Math.min(cores, limitOf(view.settings, computer) || computer.facts.processors, groupLimit(view, computer)));
}
/** Those to set aside for it now. That a command which still grows can use twice as many is a guess, so it waits for no more than it had. */
export function wantsFor(view: View, asks: Handed, computer: Computer): number {
  const [most, shown] = [mostFor(view, asks, computer), shownOf(view, asks)];
  if (!shown?.grows || setFor(view, asks, computer.name) !== undefined) return most;
  return Math.min(most, Math.max(whole(shown.cores ?? 0), shown.grows.had, freeOn(view, computer)));
}
/** Seconds until a run is usually over, less than none when it is late, or nothing when nobody knows it. */
const leftOf = once((view, { job, run }: Held): number | null => {
  const usual = usualSeconds(view, job.asks);
  return usual === null ? null : usual * slowed(run) - (view.now.awake - (run.begun ?? run.given)) / 1000;
});
/** The same, and nothing when it is late. */
export const remaining = (view: View, held: Held): number | null => {
  const left = leftOf(view, held);
  return left === null || left <= 0 ? null : left;
};
/** A run that is late may take as long again as it is late already, but never less than so many seconds. */
const LATE_LEAST = 10;
/** Seconds until runs have ended that hold so many cores there, or nothing when one has to that nobody ever measured. */
export function freeWithin(view: View, computer: Computer, cores: number): number | null {
  const { own, group } = roomOf(view, computer);
  let [here, together] = [own - usedOn(view, computer), group - usedTogether(view, computer)];
  const within = (held: Held) => {
    const left = held.run.end ? 0 : leftOf(view, held) ?? Infinity;
    return left < 0 ? Math.min(view.settings.fillSeconds, Math.max(LATE_LEAST, -left)) : left;
  };
  const ends = besides(view.line, computer).flatMap((one) => stillOn(view, one).map((held) => ({ cores: takenBy(one, held), isHere: one === computer, seconds: within(held) }))).sort((a, b) => a.seconds - b.seconds);
  for (const one of ends) {
    if (one.isHere) here += one.cores;
    together += one.cores;
    if (Math.min(here, together) >= cores) return one.seconds === Infinity ? null : one.seconds;
  }
  return null;
}
/** So long a job waits for all of its cores when nobody can tell when they come free. */
const FEWER_MS = 300_000;
/**
 * Whether it is over sooner on the cores that are free now than on all of those that it could wait for. One that wants quiet measures
 * itself, for a number that a person has set nobody else decides, and of an unknown command nobody knows what half of it is.
 */
export function isSoonerOn(view: View, job: Job, computer: Computer): boolean {
  const { asks } = job;
  const { own, group } = roomOf(view, computer);
  const [wants, free] = [wantsFor(view, asks, computer), freeThroughout(view, computer)];
  const half = Math.ceil(wants / 2);
  const all = Math.min(wants, Math.max(half, Math.min(own, group)));
  if (free < half || freeOn(view, computer) >= all || asks.alone || asks.gpu || setFor(view, asks, computer.name) !== undefined || measuredFor(view, asks, true) === null) return false;
  const [usual, within] = [usualSeconds(view, asks), freeWithin(view, computer, all)];
  if (usual === null || within === null) return view.now.awake - job.since >= FEWER_MS;
  return usual * wants / free < within + usual * wants / all;
}
/**
 * Those that it gets. Where something else always runs a wide job would never fit, so it may start with half of what it takes. Beside
 * other jobs that holds when it is over sooner so, and after a long wait in any case. After twice as long it takes whatever is free.
 */
export function coresFor(view: View, job: Job, computer: Computer): number {
  const wants = wantsFor(view, job.asks, computer);
  const { own, group } = roomOf(view, computer);
  const mayShare = isAged(view, job) && limitOf(view.settings, computer) !== 0;
  const room = mayShare ? freeOn(view, computer) : isSoonerOn(view, job, computer) ? freeThroughout(view, computer) : Math.min(own, group);
  return Math.min(wants, Math.max(isAged(view, job, 2) ? 1 : Math.ceil(wants / 2), room));
}
/** A run with fewer cores than it takes needs so many times as long. */
export const slowed = ({ cores, wants }: Run) => cores > 0 && cores < wants ? wants / cores : 1;
/**
 * How many processes it is told to start. Until it is known what a command takes, those cores that it gets, because more processes than
 * cores make each one slow. From then on the same number each time, or a runner that obeys it would get fewer with every run, but at most
 * twice its cores: a command that waits a lot is given few, and with many processes on them each test would reach its limit. One that
 * gets fewer cores than it takes is told so too, and from such a run nobody learns.
 */
export function toldFor(view: View, asks: Handed, computer: Computer, cores: number): number {
  const all = setFor(view, asks, computer.name) ?? of(view.settings, computer.name).told ?? (limitOf(view.settings, computer) || computer.facts.processors);
  const isHeld = computer.facts.cores !== null && cores > 0;
  const isOpen = measuredFor(view, asks) === null || !!shownOf(view, asks)?.grows;
  return Math.max(1, cores < wantsFor(view, asks, computer) ? cores : isHeld ? Math.min(all, isOpen ? cores : 2 * cores) : all);
}
/** A run of a command whose own words nobody has measured is weighed while it runs. */
export const isWeighed = (view: View, asks: Handed, name: Name) =>
  !asks.gpu && setFor(view, asks, name) === undefined && measuredFor(view, asks, true) === null;
export const weighed = whole;

/** So coarse are the numbers of a job without names. Exact ones would show which of them were the same command. */
const [STEP_MB, STEP_SECONDS] = [256, 30];
/**
 * What a job that stays at home says of its earlier runs. The queue cannot see that such a command still grows, so the cores are worked
 * out on the computer where it was typed, with what is free there now. More memory than it ever has for jobs would keep the job waiting
 * for good, and nobody would measure it again. A job for the graphics card says it all the same, or it would start into a lack of memory. This line knows no run that the queue gave out, so what is free now would say too little.
 */
export function measuredFrom(now: View, asks: Handed, its: Computer): Measured | null {
  // A program of the person goes again, so what it takes is no reason to say less.
  const [view, computer] = withoutPrograms(now, its);
  const shown = shownOf(view, asks);
  if (!shown) return null;
  const [held, seconds] = [memoryKnown(view, asks), usualSeconds(view, asks)];
  const memory_mb = held === null ? null : Math.max(0, Math.min(held, asks.gpu ? Infinity : memoryBeside(view, [computer], true) ?? Infinity));
  return {
    cores: shown.cores !== null ? wantsFor(view, asks, computer) : null,
    memory_mb: memory_mb === null ? null : Math.floor(memory_mb / STEP_MB) * STEP_MB, seconds: seconds === null ? null : Math.ceil(seconds / STEP_SECONDS) * STEP_SECONDS,
    ...!shownOf(view, asks, true) && { guess: true },
  };
}

/** How long a run may take, and may do nothing. */
export const limitsOf = (settings: Settings, asks: Handed, run: Run) => ({
  minutes: Math.ceil(minutesFor(settings, asks, run.on) * slowed(run)), quiet_minutes: Math.ceil(quietMinutesFor(settings, asks, run.on) * slowed(run)),
});
export const fewerOf = (settings: Settings, asks: Handed, run: Run): Fewer | null =>
  run.cores < run.wants ? { cores: run.cores, usual_cores: run.wants, minutes: limitsOf(settings, asks, run).minutes, usual_minutes: minutesFor(settings, asks, run.on), ...run.sooner && { sooner: true } } : null;
export const minutesFor = (settings: Settings, asks: Handed, name: Name) => asks.short ? 1 : asks.limits.minutes ?? on(settings, name).minutes;
export const quietMinutesFor = (settings: Settings, asks: Handed, name: Name) => asks.limits.quiet_minutes ?? on(settings, name).quietMinutes;
