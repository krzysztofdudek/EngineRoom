// What can be read from a line at one moment: who holds what where, and what a job will need.
import { isMeant } from '../../shared/domain/named.ts';
import type { Name } from '../../shared/domain/texts.ts';
import type { Computer, Use } from './computer.ts';
import type { Fewer, Handed, Job, Measured, Run } from './job.ts';
import type { Known, Line, Moment } from './line.ts';
import { of, on, type Settings } from './tuning.ts';

export type Held = { readonly job: Job; readonly run: Run };
export type View = {
  readonly line: Line; readonly now: Moment; readonly settings: Settings;
  /** The runs of each computer that hold a place there, those that do not count any more too. */
  readonly held: ReadonlyMap<Name, readonly Held[]>;
};
export function viewOf(line: Line, now: Moment, settings: Settings): View {
  const held = new Map<Name, Held[]>();
  const note = (job: Job, run: Run | null) => {
    if (!run || run.gone) return;
    const there = held.get(run.on);
    if (there) there.push({ job, run }); else held.set(run.on, [{ job, run }]);
  };
  for (const job of line.jobs) { for (const run of job.before) note(job, run); note(job, job.run); }
  return { line, now, settings, held };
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

/** Cores for jobs there: what it says, or less when the tuning says so. `null`: one job at a time. */
export const limitOf = (settings: Settings, computer: Computer): number | null =>
  computer.facts.cores === null ? null : Math.min(computer.facts.cores, of(settings, computer.name).cores ?? Infinity);
const groupLimit = (view: View, computer: Computer): number => Math.min(...besides(view.line, computer).map((one) => one.facts.group?.cores ?? Infinity));

/** What is held there for longer than its computer can have it, when that one cannot be asked, holds nothing for the others. */
function mayBeThere(view: View, computer: Computer, { run }: Held) {
  if (!isSilent(view, computer)) return true;
  const most = computer.there.find((one) => one.run === run.run)?.most_seconds;
  return most === undefined || computer.heard === null || view.now.awake - computer.heard < most * 1000;
}
/** Runs that are there and that nobody here knows. */
export const strangersOn = (view: View, computer: Computer) => {
  const known = heldOn(view, computer.name);
  return computer.there.filter(({ run }) => !known.some((one) => one.run.run === run));
};
const onCard = (computer: Computer, name: Run['run']) => Math.round(computer.on_card.find(({ run }) => run === name)?.cores ?? 0);
/** Cores that a run takes from the others there. One on the graphics card is given none, so what it uses counts. */
export const takenBy = (computer: Computer, { job, run }: Held) => job.asks.gpu ? onCard(computer, run.run) : run.cores;
/** The same of a run that nobody here knows. */
export const takenByStranger = (computer: Computer, { run, cores }: Computer['there'][number]) => Math.max(cores, onCard(computer, run));
const usedOn = (view: View, computer: Computer) => {
  let cores = 0;
  for (const held of heldOn(view, computer.name)) if (mayBeThere(view, computer, held)) cores += takenBy(computer, held);
  for (const stranger of strangersOn(view, computer)) cores += takenByStranger(computer, stranger);
  return cores;
};
/** Whoever has waited for so long goes first, and takes what it can get. */
export const isAged = ({ now, settings }: View, job: Job, times = 1) => now.awake - job.since >= times * settings.agedMinutes * 60_000;

const mostOf = (numbers: readonly number[]) => numbers.length > 0 ? Math.max(...numbers) : null;
const heardOf = (view: View, all: readonly Computer[]) => all.filter((one) => !isSilent(view, one));
/**
 * What something else than jobs uses there. Of the whole systems inside it those of its group tell of themselves, so that comes off.
 * What nobody tells of stays: a system in no queue, or one that is silent. Only the jobs of a silent one still hold their places, so what
 * they used when it was last heard is no other work.
 */
function besideOn(view: View, computer: Computer, what: keyof Use): number {
  const [outside, inside] = [computer.outside[what] ?? 0, computer.inside[what] ?? 0];
  if (inside === 0) return outside;
  const ofJobs = (one: Computer) => usedOn(view, one) > 0 ? Math.max(0, (one.used[what] ?? 0) - (one.outside[what] ?? 0)) : 0;
  const told = besides(view.line, computer).reduce((so, one) => so + (one.name === computer.name ? 0 : isSilent(view, one) ? ofJobs(one) : one.used[what] ?? 0), 0);
  return Math.max(0, outside - Math.min(inside, told));
}
/** The same on these together. */
const usedBeside = (view: View, all: readonly Computer[], what: keyof Use) => heardOf(view, all).reduce((so, one) => so + besideOn(view, one, what), 0);
/** The same, and what stays free beside it. */
function taken(view: View, all: readonly Computer[], what: 'cores' | 'memory_mb', least: number, spare: (one: Computer) => number): number {
  const sum = usedBeside(view, all, what);
  return sum < least ? 0 : sum + Math.max(...heardOf(view, all).map(spare));
}
/** Whole cores that jobs do not get there. */
const coresTaken = (view: View, all: readonly Computer[]) => Math.round(taken(view, all, 'cores', 0.5, ({ name }) => on(view.settings, name).leaveCores));
/** All that share its processor say how many it has, and a virtual machine may see only a part of them. */
const processorsOf = (all: readonly Computer[]) => Math.max(...all.map(({ facts }) => facts.processors));
/** Cores that everything outside of the jobs uses, how many there are, and how many stay free beside it, for all that share its processor. */
export const usesOf = (view: View, computer: Computer): { readonly uses: number; readonly of: number; readonly spare: number } => {
  const all = besides(view.line, computer);
  const [uses, of] = [Math.round(usedBeside(view, all, 'cores')), processorsOf(all)];
  return { uses, of, spare: Math.max(0, Math.min(coresTaken(view, all), of) - uses) };
};
/** Cores for all jobs, there and in its group: at most the number that is given to jobs, and no more than anything else leaves of the whole. */
function roomOf(view: View, computer: Computer): { readonly own: number; readonly group: number } {
  const all = besides(view.line, computer);
  return {
    own: Math.min(limitOf(view.settings, computer) || Infinity, computer.facts.processors - coresTaken(view, [computer])),
    group: Math.min(groupLimit(view, computer), processorsOf(all) - coresTaken(view, all)),
  };
}
/** What the others with the same processor still run, for a line that decides by itself while the queue is silent. */
export const stillBeside = ({ line, now }: View) => (line.queue?.beside ?? []).filter(({ until }) => now.awake < until);
/** Cores that jobs hold on all that share its processor. */
function usedTogether(view: View, computer: Computer): number {
  let used = 0;
  for (const one of besides(view.line, computer)) used += usedOn(view, one);
  for (const { cores } of stillBeside(view)) used += cores;
  return used;
}
/** Cores that nobody holds, there and in its group. `whole`: as if nothing but jobs used any. */
export function freeOn(view: View, computer: Computer, whole = false): number {
  const limit = limitOf(view.settings, computer);
  if (limit === 0) return 0;
  const { own, group } = whole ? { own: limit ?? (computer.facts.group ? Infinity : computer.facts.processors), group: groupLimit(view, computer) } : roomOf(view, computer);
  return Math.max(0, Math.min(own - usedOn(view, computer), group - usedTogether(view, computer)));
}
const areEmpty = (view: View, all: readonly Computer[]) =>
  all.every((one) => heldOn(view, one.name).every((held) => !mayBeThere(view, one, held)) && strangersOn(view, one).length === 0) && stillBeside(view).length === 0;
export const isEmpty = (view: View, computer: Computer) => areEmpty(view, besides(view.line, computer));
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

export const knownOf = (line: Line, asks: Handed): Known | undefined =>
  asks.project === null || asks.command === null ? undefined : line.known.find((one) => one.project === asks.project && one.command === asks.command && one.arm === asks.needs.arm);
const middle = (numbers: readonly number[]) => [...numbers].sort((a, b) => a - b)[Math.floor(numbers.length / 2)] ?? null;

/** How long it mostly runs, or nothing when nobody knows. */
export function usualSeconds(line: Line, asks: Handed): number | null {
  const known = knownOf(line, asks);
  const seconds = middle(known?.seconds ?? []) ?? asks.measured?.seconds ?? null;
  return asks.short ? Math.min(seconds ?? 60, 60) : seconds;
}
export const expectedSeconds = ({ line, settings }: View, asks: Handed) => usualSeconds(line, asks) ?? settings.unknownSeconds;
/** The most that its last runs held, when somebody has measured it. */
export const memoryKnown = (line: Line, asks: Handed): number | null => mostOf(knownOf(line, asks)?.memory_mb ?? []) ?? asks.measured?.memory_mb ?? null;
export function memoryFor(line: Line, asks: Handed): number | null {
  const known = memoryKnown(line, asks);
  return asks.needs.memory ? Math.max(known ?? 0, 7168) : known;
}

const usesMemory = (view: View, { run }: Held) => view.line.computers.find(({ name }) => name === run.on)?.there.find((one) => one.run === run.run)?.memory_mb ?? 0;
/** What its earlier runs held is set aside for it from the start, or what it holds when that is more. */
const memoryOf = (view: View, held: Held) => Math.max(memoryFor(view.line, held.job.asks) ?? 0, usesMemory(view, held));
/** What programs of the person on these will still take, or hold. */
const keptOn = (view: View, all: readonly Computer[], what: 'will_mb' | 'held_mb') => heardOf(view, all).reduce((sum, { facts }) => sum + (facts.kept_memory?.[what] ?? 0), 0);
/** Both together, there and in its group. 0: none runs. */
export const memoryKept = (view: View, computer: Computer): number => { const all = besides(view.line, computer); return keptOn(view, all, 'will_mb') + keptOn(view, all, 'held_mb'); };
/** What was free a moment ago, without what those that run there will still fill. `whole`: when they are over. */
function memoryFree(view: View, computer: Computer, whole: boolean): number | null {
  const all = besides(view.line, computer);
  // The largest of a group has the memory of all of them.
  const largest = all.reduce((most, one) => (one.facts.memory_mb ?? 0) > (most.facts.memory_mb ?? 0) ? one : most, computer);
  const free = [[computer, [computer]] as const, [largest, all] as const].flatMap(([one, those]) => one.facts.memory_free_mb === null || isSilent(view, one) ? []
    : [one.facts.memory_free_mb - those.flatMap(({ name }) => heldOn(view, name)).reduce((sum, held) => sum + (whole ? 0 : memoryOf(view, held)) - usesMemory(view, held), 0) - keptOn(view, those, 'will_mb')]);
  return free.length > 0 ? Math.min(...free) : null;
}
function memoryBeside(view: View, all: readonly Computer[], whole: boolean): number | null {
  const total = mostOf(all.flatMap(({ facts }) => facts.memory_mb ?? []));
  const held = whole ? 0 : all.flatMap(({ name }) => heldOn(view, name)).reduce((sum, one) => sum + memoryOf(view, one), 0);
  return total === null ? null : total - held - taken(view, all, 'memory_mb', 1, ({ name }) => on(view.settings, name).leaveMemoryGb * 1024) - keptOn(view, all, 'will_mb');
}
/** Memory that is left for one more job there and in its group, or nothing when nobody has said how much there is. `whole`: as if no job ran. */
export function memoryLeft(view: View, computer: Computer, whole = false): number | null {
  const both = [memoryBeside(view, [computer], whole), memoryBeside(view, besides(view.line, computer), whole), memoryFree(view, computer, whole)].filter((one) => one !== null);
  return both.length > 0 ? Math.min(...both) : null;
}
/** The same line and computer as if no program ran there and in its group for which the person has memory kept. */
export function withoutPrograms(view: View, computer: Computer): readonly [View, Computer] {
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
  return [{ ...view, line: { ...view.line, computers: view.line.computers.map(without) } }, without(computer)];
}
/** The same as `coresSpared`, of the memory. */
export function memorySpared(view: View, asks: Handed, computer: Computer): number {
  const needs = memoryFor(view.line, asks) ?? 0;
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

/**
 * What its last runs used. A computer may hold a run to what it was given, so when the last one used that up and none of the last ten
 * had more, the next one gets twice as many. When that shows no more use, it goes back.
 */
function measuredFor({ line }: View, asks: Handed): number | null {
  const known = knownOf(line, asks);
  const used = mostOf(known?.cores ?? []);
  if (used === null) return asks.measured?.cores ?? null;
  return grows(known) ? Math.max(used, 2 * (known?.given.at(-1) ?? 0)) : used;
}
function grows(known: Known | undefined): boolean {
  const [last, given] = [known?.cores.at(-1), known?.given.at(-1)];
  return last !== undefined && !!given && last >= HELD * given && given >= Math.max(...known?.given ?? []);
}
const HELD = 0.75;
/** Cores for a job on a computer that stands empty. None there can hold more than there are. */
export function mostFor(view: View, asks: Handed, computer: Computer): number {
  if (asks.gpu && computer.facts.cores !== null) return 0;
  const { guessCores, briefSeconds, briefCores } = on(view.settings, computer.name);
  const known = knownOf(view.line, asks);
  const measured = measuredFor(view, asks);
  const longest = mostOf([...known?.seconds ?? [], ...known?.red_seconds ?? []]);
  const isBrief = asks.short || (longest !== null && longest <= briefSeconds);
  const cores = setFor(view, asks, computer.name) ?? (measured === null ? guessCores : isBrief ? Math.min(briefCores, whole(measured)) : whole(measured));
  return Math.max(1, Math.min(cores, limitOf(view.settings, computer) || computer.facts.processors, groupLimit(view, computer)));
}
/** Those to set aside for it now. That a command which still grows can use twice as many is a guess, so it waits for no more than it had. */
export function wantsFor(view: View, asks: Handed, computer: Computer): number {
  const [most, known] = [mostFor(view, asks, computer), knownOf(view.line, asks)];
  if (!known || !grows(known) || setFor(view, asks, computer.name) !== undefined) return most;
  return Math.min(most, Math.max(whole(mostOf(known.cores) ?? 0), known.given.at(-1) ?? 0, freeOn(view, computer)));
}
/**
 * Those that it gets. Where something else always runs a wide job would never fit, so it may start with half of what it takes. After a
 * long wait that holds beside other jobs too, and after twice as long it takes whatever is free.
 */
export function coresFor(view: View, job: Job, computer: Computer): number {
  const wants = wantsFor(view, job.asks, computer);
  const { own, group } = roomOf(view, computer);
  const mayShare = isAged(view, job) && limitOf(view.settings, computer) !== 0;
  return Math.min(wants, Math.max(isAged(view, job, 2) ? 1 : Math.ceil(wants / 2), mayShare ? freeOn(view, computer) : Math.min(own, group)));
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
  const isOpen = measuredFor(view, asks) === null || grows(knownOf(view.line, asks));
  return Math.max(1, cores < wantsFor(view, asks, computer) ? cores : isHeld ? Math.min(all, isOpen ? cores : 2 * cores) : all);
}
/** A run of an unknown command is weighed while it runs. */
export const isWeighed = (view: View, asks: Handed, name: Name) =>
  !asks.gpu && setFor(view, asks, name) === undefined && (knownOf(view.line, asks)?.cores.length ?? 0) === 0 && asks.measured?.cores == null;
export const weighed = whole;

/** So coarse are the numbers of a job without names. Exact ones would show which of them were the same command. */
const [STEP_MB, STEP_SECONDS] = [256, 30];
/**
 * What a job that stays at home says of its earlier runs. The queue cannot see that such a command still grows, so the cores are worked
 * out on the computer where it was typed, with what is free there now. More memory than it ever has for jobs would keep the job waiting
 * for good, and nobody would measure it again. This line knows no run that the queue gave out, so what is free now would say too little.
 */
export function measuredFrom(now: View, asks: Handed, its: Computer): Measured | null {
  // A program of the person goes again, so what it takes is no reason to say less.
  const [view, computer] = withoutPrograms(now, its);
  const { line } = view;
  const known = knownOf(line, asks);
  if (!known) return null;
  const [held, seconds] = [memoryKnown(line, asks), usualSeconds(line, asks)];
  const memory_mb = held === null ? null : Math.max(0, Math.min(held, memoryBeside(view, [computer], true) ?? Infinity));
  return {
    cores: known.cores.length ? wantsFor(view, asks, computer) : null,
    memory_mb: memory_mb === null ? null : Math.floor(memory_mb / STEP_MB) * STEP_MB, seconds: seconds === null ? null : Math.ceil(seconds / STEP_SECONDS) * STEP_SECONDS,
  };
}

/** How long a run may take, and may do nothing. */
export const limitsOf = (settings: Settings, asks: Handed, run: Run) => ({
  minutes: Math.ceil(minutesFor(settings, asks, run.on) * slowed(run)), quiet_minutes: Math.ceil(quietMinutesFor(settings, asks, run.on) * slowed(run)),
});
export const fewerOf = (settings: Settings, asks: Handed, run: Run): Fewer | null =>
  run.cores < run.wants ? { cores: run.cores, usual_cores: run.wants, minutes: limitsOf(settings, asks, run).minutes, usual_minutes: minutesFor(settings, asks, run.on) } : null;
export const minutesFor = (settings: Settings, asks: Handed, name: Name) => asks.short ? 1 : asks.limits.minutes ?? on(settings, name).minutes;
export const quietMinutesFor = (settings: Settings, asks: Handed, name: Name) => asks.limits.quiet_minutes ?? on(settings, name).quietMinutes;
