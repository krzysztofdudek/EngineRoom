// What can be read from a line at one moment: who holds what where, and what a job will need.
import { isMeant } from '../../shared/domain/named.ts';
import type { Mark, Name } from '../../shared/domain/texts.ts';
import { heldIn, isWaiting, onceFor, type Held } from './among.ts';
import { withModes } from './by-hand.ts';
import type { Computer, Use } from './computer.ts';
import type { Ceiling, Fewer, Handed, Job, Measured, NoCores, Run } from './job.ts';
import type { Known, Line, Moment } from './line.ts';
import { isSilent, withRooms, type Room } from './room.ts';
import { of, on, type Settings } from './tuning.ts';
import { asksOfRun, asksOn, latestWay } from './ways.ts';

export { isWaiting, type Held };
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
  readonly #answers: Map<unknown, unknown>[] = [];
  constructor({ line, now, settings, held }: Seen) { this.line = line; this.now = now; this.settings = settings; this.held = held; }
  with(other: Partial<Seen>): View { return new View({ line: this.line, now: this.now, settings: this.settings, held: this.held, ...other }); }
  /** The same moment of a line that may have changed since. While it has not, this very look, with all that is known. */
  of(line: Line): View { return line === this.line ? this : line.jobs === this.line.jobs ? this.with({ line, settings: settingsFor(line, this.now, this.settings) }) : viewOf(line, this.now, this.settings); }
  /** `nth`: the number of the work among all that is asked `once`. `about` is compared by identity. */
  answer<About, Answer>(nth: number, work: (view: View, about: About) => Answer, about: About): Answer {
    const known = this.#answers[nth] ??= new Map();
    let answer = known.get(about) as Answer | undefined;
    if (answer === undefined) known.set(about, answer = work(this, about));
    return answer;
  }
}
let works = -1;
/** The same function, which works out its answer once for each view and what it is asked about. */
export function once<About, Answer>(work: (view: View, about: About) => Answer): (view: View, about: About) => Answer {
  const nth = works += 1;
  return (view, about) => view.answer(nth, work, about);
}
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
/** What holds at this moment on each computer: the settings, what was said by hand, and who is there. */
export const settingsFor = (line: Line, now: Moment, settings: Settings): Settings => withRooms({ line, now, settings: withModes(line, settings) });
export function viewOf(line: Line, now: Moment, settings: Settings): View {
  return new View({ line, now, settings: settingsFor(line, now, settings), held: heldIn(line.jobs) });
}
export const heldOn = (view: View, name: Name): readonly Held[] => view.held.get(name) ?? [];
export const isTypedOn = (job: Job, computer: Computer) => job.asks.typed_on === computer.name;
/** It works in the person's folder, so it is that computer or none. */
export const isOwn = (job: Job) => job.asks.runs !== 'copy';

const isIn = (names: readonly Name[], name: Name) => names.includes(name) || names.some((one) => one.toLowerCase() === name.toLowerCase());
/** In the place of a computer: every one that works for the area of the job. An older version reads it as the name of none, and so does this one where the code is a client's. */
export const EVERY = '*' as Name;
const goesToEvery = ({ may_go, client }: Handed) => !client && may_go !== 'home' && may_go.computers.includes(EVERY);
/** Its card names the computers, and nothing else keeps it from them. A card that names none leaves it where it was typed. Of a name alone nobody can tell for whom it works. */
export const mayRunOn = (asks: Handed, name: Name): boolean => asks.may_go === 'home' || asks.may_go.computers.length === 0 ? asks.typed_on === name : isIn(asks.may_go.computers, name) || goesToEvery(asks);
/** The same of a computer that is known: one works for an area when a card of that area lies on it, and lets jobs run there. */
export function mayRunThere(asks: Handed, { name, facts }: Pick<Computer, 'name' | 'facts'>): boolean {
  if (asks.may_go === 'home' || asks.may_go.computers.length === 0) return asks.typed_on === name;
  if (isIn(asks.may_go.computers, name)) return true;
  return goesToEvery(asks) && [asks.area, ...asks.also ?? []].every((area) => area !== null && facts.areas?.includes(area) === true);
}

export { isSilent };

/** All that share its processor, itself among them. */
export const besides = (line: Line, computer: Computer): readonly Computer[] => {
  const name = computer.facts.group?.name;
  return name === undefined ? [computer] : groupsIn(line.computers).get(name) ?? [];
};
const groupsIn = onceFor((computers: readonly Computer[]) => Map.groupBy(computers, ({ facts }) => facts.group?.name));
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
  if (settings.rooms?.has(name)) return cores === 0 && (facts.cores !== 0 || !facts.tools) ? { until: noCoresUntil } : null;
  return cores === 0 && facts.cores !== null && (facts.cores > 0 || !facts.tools) ? { until: noCoresUntil } : null;
}
/** Cores for jobs there: what it says, or less when the tuning says so. `null`: one job at a time. Where what is used decides, all that it has, or none. */
export const limitOf = (settings: Settings, computer: Computer): number | null =>
  settings.rooms?.has(computer.name) ? (computer.facts.cores === 0 || of(settings, computer.name).cores === 0 ? 0 : computer.facts.processors)
    : computer.facts.cores === null ? null : settings.raised?.get(computer.name)?.own ?? Math.min(computer.facts.cores, of(settings, computer.name).cores ?? Infinity);
/** All jobs of a processor together, by what is used. */
const roomFor = ({ rooms }: Settings, { name }: Computer): number | undefined => { const room = rooms?.get(name); return room && Math.min(room.most, room.of - room.spare); };
export const groupLimitOf = (settings: Settings, computer: Computer): number => roomFor(settings, computer) ?? settings.raised?.get(computer.name)?.group ?? computer.facts.group?.cores ?? Infinity;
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
const roomAt = ({ settings }: View, { name }: Computer): Room | undefined => settings.rooms?.get(name);
/** No run counts with less, because each of them has moments in which it needs more than it shows. */
const LEAST_CORES = 0.5;
/** A rest that is so small comes from the reckoning. */
const REST = 1e-6;
/** Whole cores, where they are reckoned from what is used. */
const fullOf = (view: View, computer: Computer, cores: number) => roomAt(view, computer) ? Math.floor(cores + REST) : cores;
const NO_RUN = { cores: null, last: null };
/** What a run used in the last minute, and the last time that anybody could say it. `null`: nobody can. */
const usesOfRun = ({ minute }: Computer, name: Run['run']): { readonly cores: number | null; readonly last: number | null } => minute?.runs.find(({ run }) => run === name) ?? NO_RUN;
/**
 * With so many cores a run counts there. Where what is used decides that is the most of what it uses now, what its command usually uses and
 * a half. In its first minute, and when it has got fewer than it takes, what it was given stands in the place of the second.
 */
export function countOf(view: View, computer: Computer, held: Held): number {
  const { run } = held;
  if (!roomAt(view, computer)) return takenBy(computer, held);
  const asks = asksOn(held.job.asks, computer.facts.system);
  const { cores: now, last } = usesOfRun(computer, run.run);
  if (asks.gpu) return last ?? 0;
  if (now === null || !hasShown(run, computer) || run.cores < run.wants) return Math.max(LEAST_CORES, run.cores, last ?? 0);
  return Math.max(LEAST_CORES, now, shownOf(view, asks, true)?.middle ?? saidOf(asks, true)?.cores ?? 0);
}
const countOfStranger = (view: View, computer: Computer, its: Computer['there'][number]) =>
  roomAt(view, computer) ? Math.max(its.gpu ? 0 : LEAST_CORES, its.cores, usesOfRun(computer, its.run).last ?? 0) : takenByStranger(computer, its);
const usedOn = once((view, computer: Computer) => {
  let cores = 0;
  for (const held of stillOn(view, computer)) cores += countOf(view, computer, held);
  for (const stranger of strangersStillOn(view, computer)) cores += countOfStranger(view, computer, stranger);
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
  if (what === 'cores' && roomAt(view, one)) return so + otherOn(view, one);
  const average = besideOn(view, one, (its, of) => its[of][what]);
  return so + (what === 'cores' ? Math.min(average, mostLately(view, one)) : average);
}, 0);
/** The same over one minute, where what is used decides. One that says nothing of it does what it did before, and no less than a quarter of its cores. */
function otherOn(view: View, one: Computer, throughout = false): number {
  if (one.facts.outside_cores === null || one.facts.blind) return Math.max(one.facts.processors / 4, one.facts.blind ? besideNow(view, one) : one.minute?.outside ?? 0);
  const most = mostLately(view, one);
  return throughout ? most : Math.min(most, besideOn(view, one, (its, of) => its.minute?.[of] ?? its.facts[`${of}_cores`]));
}
/** The most cores of its last words. */
const mostLately = once((view, computer: Computer) => Math.max(besideNow(view, computer), ...computer.lately.map(({ cores }) => cores)));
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
  const room = roomAt(view, computer);
  if (room) return { uses, of, spare: room.spare };
  return { uses, of, spare: Math.max(0, Math.min(coresTaken(view, all), of) - uses) };
};
/** Cores for all jobs, there and in its group: at most the number that is given to jobs, and no more than anything else leaves of the whole. `throughout`: what it left during all of the last words. */
function roomBy(view: View, computer: Computer, throughout: boolean): { readonly own: number; readonly group: number } {
  const all = besides(view.line, computer);
  const room = roomAt(view, computer);
  if (room) {
    const other = (those: readonly Computer[]) => heardOf(view, those).reduce((so, one) => so + otherOn(view, one, throughout), 0);
    return { own: computer.facts.processors - other([computer]), group: Math.min(room.most, room.of - room.spare - other(all)) };
  }
  const takenOf = (those: readonly Computer[]) => coresTaken(view, those, throughout ? heardOf(view, those).reduce((so, one) => so + mostLately(view, one), 0) : undefined);
  return {
    own: Math.min(limitOf(view.settings, computer) || Infinity, computer.facts.processors - takenOf([computer])),
    group: Math.min(groupLimit(view, computer), processorsOf(all) - takenOf(all)),
  };
}
const roomOf = once((view, computer: Computer) => roomBy(view, computer, false));
const roomThroughout = once((view, computer: Computer) => roomBy(view, computer, true));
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
function unheld(view: View, computer: Computer, { own, group }: ReturnType<typeof roomOf>): number {
  const free = Math.max(0, fullOf(view, computer, Math.min(own - usedOn(view, computer), group - usedTogether(view, computer))));
  return free === 0 && isOpenAlone(view, computer, Math.min(own, group + (roomAt(view, computer)?.spare ?? 0))) ? 1 : free;
}
/** One job may always begin on a processor where none runs, when a whole core is free there. Of a single core no work leaves all of it, so there a half is enough. */
const isOpenAlone = (view: View, computer: Computer, free: number) => roomAt(view, computer) !== undefined && free + REST >= (computer.facts.processors === 1 ? LEAST_CORES : 1) && isEmpty(view, computer);
/** Those of them that work beside the jobs has left free during all of the last words. What begins sooner than its turn would let it takes no others, or it would take those of a person in each pause. */
export const freeThroughout = (view: View, computer: Computer): number => limitOf(view.settings, computer) === 0 ? 0 : unheld(view, computer, roomThroughout(view, computer));
/** The ceiling that is reached first there: that of the computer, or that of its group for all of them. `null`: nobody has set one. */
export const ceilingOf = once((view, computer: Computer): Ceiling | null => {
  const all = besides(view.line, computer);
  const [own, group, used, together] = [limitOf(view.settings, computer), groupLimit(view, computer), usedOn(view, computer), usedTogether(view, computer)];
  const room = roomAt(view, computer);
  if (room) {
    const its = roomOf(view, computer);
    const free = Math.min(its.own - used, room.of - room.spare - usedBeside(view, all, 'cores') - together);
    return { idle: Math.max(0, fullOf(view, computer, free)), most: group, used: Math.ceil(together - REST), by: computer.facts.group ? 'group' : 'computer' };
  }
  const idle = Math.max(0, Math.min(computer.facts.processors - coresTaken(view, [computer]) - used, processorsOf(all) - coresTaken(view, all) - together));
  if (group - together < (own ?? Infinity) - used) return { idle, most: group, used: together, by: 'group' };
  return own === null ? null : { idle, most: own, used, by: own < (computer.facts.cores ?? 0) ? 'tuning' : 'computer' };
});
/** Cores for all jobs on it and on those that share its processor, when nothing else is in the way. */
export const usualTogether = (view: View, computer: Computer) => Math.min(groupLimit(view, computer), present(view, computer).reduce((so, one) => so + (limitOf(view.settings, one) ?? 1), 0));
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
  const its = heardOf(view, all).map(({ used, outside, facts }) => facts.blind || used.cores === null || outside.cores === null ? null : Math.max(0, used.cores - outside.cores));
  return {
    usual: usualTogether(view, computer), given: usedTogether(view, computer),
    jobs: its.length === 0 || its.includes(null) ? null : its.reduce<number>((so, one) => so + (one ?? 0), 0), others: computer.outside.cores === null || computer.facts.blind ? null : usedBeside(view, all, 'cores'),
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
  readonly cores: number | null;
  /** The most of all runs that are remembered, that of the last three on all of their cores, and what each held on its cores. */
  readonly memory_mb: number | null; readonly last_mb: number | null; readonly by_cores: NonNullable<Known['by_cores']>;
  /** The runs used up what they `had`, so the next one gets `to`, which is only a guess. */
  readonly grows: { readonly had: number; readonly to: number } | null;
  /** What it usually uses: the middle of its last ten runs. */
  readonly middle: number | null;
};
const HELD = 0.75;
const knownBy = onceFor((known: Line['known']) => Map.groupBy(known, ({ command }) => command));
/** The same for every look until a run brings something new. */
const shownIn = onceFor((known: Line['known']) => {
  const all = new WeakMap<Handed, ReturnType<typeof shownOnce>>();
  return (asks: Handed) => {
    let its = all.get(asks);
    if (!its) all.set(asks, its = shownOnce(known, asks));
    return its;
  };
});
function shownOnce(known: Line['known'], asks: Handed): { readonly sure: Shown | null; readonly shown: Shown | null } {
  if (asks.on) return shownOnce(known, latestWay([asks.command, asks.entry].flatMap((words) => words === null ? [] : knownBy(known).get(words) ?? []), asks));
  const { project, command, entry, gpu, needs: { arm }, way } = asks;
  const all = (words: Handed['command']) => project === null || words === null ? [] : knownBy(known).get(words)?.filter((one) => one.project === project && one.arm === arm) ?? [];
  const find = (words: Handed['command']) => all(words).find(({ system }) => system === way);
  const own = find(command);
  const sure = own ? byItself(own) : null;
  // Of a command that has only run on fewer cores than it wants nothing but the memory is known.
  if (own && [own.cores, own.seconds, own.red_seconds].some((numbers) => numbers.length > 0)) return { sure, shown: sure };
  const others = find(entry);
  // One high run of a few would keep every new command for the card waiting, and none of them could lower the number.
  const guess = others ? byOthers(others, gpu) : way === undefined ? null : elsewhere();
  return { sure, shown: sure && guess ? { ...guess, last_mb: sure.last_mb, memory_mb: sure.memory_mb, by_cores: sure.by_cores } : sure ?? guess };
  /** On the other system, or before there was a way for each: only a guess, whatever it was. */
  function elsewhere(): Shown | null {
    const latest = (words: Handed['command']) => all(words).filter((one) => one.system !== way && one.cores.length + one.seconds.length + one.red_seconds.length > 0).toSorted((a, b) => b.at - a.at)[0];
    const [same, like] = [latest(command), latest(entry)];
    return same ? byItself(same) : like ? byOthers(like, gpu) : null;
  }
}
/** Those of its own words. Only when there is none, those of the entry that named it, which are a guess about this command. `sure`: no guess. */
function shownOf(view: View, asks: Handed, sure = false): Shown | null {
  const its = shownIn(view.line.known)(asks);
  return sure ? its.sure : its.shown;
}
/**
 * What its last runs used. A computer may hold a run to what it was given, so when the last one used that up and none of the last ten
 * had more, the next one gets twice as many. When that shows no more use, it goes back.
 */
function byItself({ seconds, red_seconds, cores, given, memory_mb, by_cores = [], uses = cores }: Known): Shown {
  const [used, last, had] = [mostOf(cores), cores.at(-1), given.at(-1)];
  const grows = used !== null && last !== undefined && !!had && last >= HELD * had && had >= Math.max(...given) ? { had, to: Math.max(used, 2 * had) } : null;
  // Ten runs on few cores would hide what it holds on all of them, and an older version has kept the three alone.
  const most = mostOf([...memory_mb, ...by_cores.map((one) => one.memory_mb)]);
  return { seconds, red_seconds, cores: used, last_mb: mostOf(memory_mb) ?? most, memory_mb: most, by_cores: by_cores.length < memory_mb.length ? [] : by_cores, grows, middle: usuallyUsed(uses, given) };
}
/**
 * The middle of its last ten runs. One that used up what it was given may have been held to that, so where others had more only those count
 * that did not. Else a command that once got fewer would be given fewer for good.
 */
function usuallyUsed(uses: readonly number[], given: readonly number[]): number | null {
  const each = uses.map((cores, at) => ({ cores, had: given[given.length - uses.length + at] ?? 0 }));
  const most = Math.max(...each.map(({ had }) => had));
  const isHeld = ({ cores, had }: (typeof each)[number]) => had > 0 && had < most && cores >= HELD * had;
  return middle(each.filter((one) => !isHeld(one)).map(({ cores }) => cores));
}
/** So much that eight of ten runs fit. Of fewer than five it is the most. With a `share` of a half it is the middle, and the lower one of two. */
const usual = (numbers: readonly number[], share = 0.8) => [...numbers].sort((a, b) => a - b)[Math.ceil(share * numbers.length) - 1] ?? null;
/**
 * The same from the runs of other commands under its entry. One that used up what it was given counts as twice that, until three of the
 * others had more. So a few that take whatever they get change nothing, and each doubling has to be shown anew.
 */
function byOthers({ seconds, red_seconds, cores, given, memory_mb: all }: Known, gpu: boolean): Shown {
  const used = usual(cores);
  const to = usual(cores.map((one, at) => {
    const had = given[given.length - cores.length + at] ?? 0;
    return had > 0 && one >= HELD * had && given.filter((more) => more > had).length < 3 ? Math.max(one, 2 * had) : one;
  }));
  const memory_mb = usual(all, gpu ? 0.5 : 0.8);
  return { seconds, red_seconds, cores: used, memory_mb, last_mb: memory_mb, by_cores: [], grows: used !== null && to !== null && to > used ? { had: Math.ceil(to / 2), to } : null, middle: used };
}
/** The same as the computer where it was typed has said it. */
const saidOf = ({ measured }: Handed, sure: boolean) => sure && measured?.guess ? null : measured;
const middle = (numbers: readonly number[]) => [...numbers].sort((a, b) => a - b)[Math.floor(numbers.length / 2)] ?? null;

/** How long its runs mostly took, when somebody has measured it. */
export const secondsKnown = (view: View, asks: Handed, sure = false): number | null => middle(shownOf(view, asks, sure)?.seconds ?? []) ?? saidOf(asks, sure && !asks.measured?.reckoned)?.seconds ?? null;
/** How long it mostly runs, or nothing when nobody knows. */
export function usualSeconds(view: View, asks: Handed, sure = false): number | null {
  const seconds = secondsKnown(view, asks, sure);
  return asks.short ? Math.min(seconds ?? 60, 60) : seconds;
}
export const expectedSeconds = once((view, asks: Handed) => usualSeconds(view, asks) ?? view.settings.unknownSeconds);
/**
 * By which runs the memory of a command is reckoned: the last three on all of their cores (`last`), as for a job that has waited for long,
 * the most of the last ten on whatever cores (`most`), or on a rented computer those for the cores that a job gets there.
 */
export type Runs = 'last' | 'most' | { readonly cores: number };
const heldBy = ({ last_mb, memory_mb, by_cores }: Shown, runs: Runs): number | null => runs === 'last' ? last_mb : runs === 'most' || by_cores.length === 0 ? memory_mb : mostWith(by_cores, runs.cores);
/** What runs on no more cores held. Of runs on more cores only a share is taken, but never less than the least that any of them held. */
function mostWith(all: NonNullable<Known['by_cores']>, cores: number): number {
  const few = all.filter((one) => one.cores <= cores);
  if (few.length > 0) return Math.max(...few.map(({ memory_mb }) => memory_mb));
  return Math.max(Math.min(...all.map(({ memory_mb }) => memory_mb)), ...all.map((one) => one.memory_mb * cores / one.cores));
}
/** What its runs held, when somebody has measured it. */
export const memoryKnown = (view: View, asks: Handed, sure = false, runs: Runs = 'most'): number | null => {
  const shown = shownOf(view, asks, sure);
  return (shown && heldBy(shown, runs)) ?? saidOf(asks, sure)?.memory_mb ?? null;
};
export function memoryFor(view: View, asks: Handed, sure = false, runs: Runs = 'most'): number | null {
  const known = memoryKnown(view, asks, sure, runs);
  return asks.needs.memory ? Math.max(known ?? 0, 7168) : known;
}
/** Memory for a command of which nobody knows it, and for one on the graphics card, whose model fills the memory in minutes. */
export const GUESS_MB = 2_048;
const CARD_GUESS_MB = 24_576;
/**
 * How the memory of a computer is counted for a job. `now`: by what is free, less what runs there may still grow and a spare of a tenth.
 * `late`: as it was counted before 0.12.0, with a spare of 1 GB. A job that has waited for `agedMinutes` may begin by either of them, or a
 * computer that is always rather full would never take it. Where no job runs it may do so at once, because waiting frees nothing there.
 */
export type Count = 'now' | 'late';
export const countsFor = (view: View, job: Job, computer: Computer): readonly Count[] => isAged(view, job) || isEmpty(view, computer) ? COUNTS : ['now'];
export const COUNTS: readonly Count[] = ['now', 'late'];
const LATE_SPARE_MB = 1_024;
/** Then a job for the graphics card leaves so much more free, but never more than a sixth of the memory. */
const LATE_CARD_SPARE_MB = 10_240;
/** So much stays free beside the jobs. Nobody has said how much there is: nothing. */
export const spareOf = (memory_mb: number | null): number => (memory_mb ?? 0) / 10;
const isRented = ({ settings }: View, { name }: Computer) => settings.rents?.there.has(name) ?? false;
const runsFor = (view: View, computer: Computer, count: Count, cores: () => number): Runs => count === 'late' ? 'last' : isRented(view, computer) ? { cores: cores() } : 'most';
/** By which runs the memory of a job is reckoned that waits for this computer. */
export const runsThere = (view: View, job: Job, computer: Computer, count: Count = 'now'): Runs => runsFor(view, computer, count, () => coresFor(view, job, computer));
/**
 * What a job for the graphics card takes there, and what stays free beside it. While its own words are not
 * measured, what its entry suggests or else a large guess counts, because a model fills the memory in minutes, but never more than a
 * quarter of the memory, so that it can start and be measured. `null`: it wants no card.
 */
export function cardFor(view: View, all: Handed, { facts: { memory_mb, system } }: Computer, count: Count = 'now'): { readonly takes_mb: number; readonly spare_mb: number; readonly guess: boolean } | null {
  if (!all.gpu) return null;
  const asks = asksOn(all, system);
  const runs = count === 'late' ? 'last' : 'most';
  const guess = memoryKnown(view, asks, true, runs) === null;
  const takes_mb = Math.max(memoryFor(view, asks, true, runs) ?? 0, guess ? Math.floor(Math.min(memoryKnown(view, asks, false, runs) ?? CARD_GUESS_MB, (memory_mb ?? Infinity) / 4)) : 0);
  return { takes_mb, spare_mb: takes_mb === 0 ? 0 : count === 'late' ? Math.floor(Math.min(LATE_CARD_SPARE_MB, (memory_mb ?? Infinity) / 6)) : Math.round(spareOf(memory_mb)), guess };
}
/** The most that the shares of one job hold just now. They do the same work, so the next one will hold about as much. */
const heldBySharesOf = once((view, of: Mark): number => Math.max(0, ...[...view.held.values()].flatMap((all) => all.flatMap((held) => held.job.share?.of === of ? usesMemory(view, held) : []))));
const leastOfShare = (view: View, { share }: Job): number => share ? heldBySharesOf(view, share.of) : 0;
/** What has to be free there before it starts. `sure`: without a guess, but for a job on the graphics card nothing ends that. */
export function memoryAwaited(view: View, job: Job, computer: Computer, sure: boolean, count: Count = 'now'): number {
  const asks = asksOn(job.asks, computer.facts.system);
  const card = cardFor(view, asks, computer, count);
  // The tenth is taken off what is free, for every job.
  if (card) return card.takes_mb + (count === 'late' ? card.spare_mb : 0);
  return Math.max(memoryFor(view, asks, sure, runsThere(view, job, computer, count)) ?? (sure ? 0 : GUESS_MB), leastOfShare(view, job));
}

const usesMemory = (view: View, { run }: Held) => view.line.computers.find(({ name }) => name === run.on)?.there.find((one) => one.run === run.run)?.memory_mb ?? 0;
/** The same as this one can have seen it at its own last word. What a run in its group took after that is still in the number of what is free here. */
function seenBy(view: View, { name, heard }: Computer, held: Held): number {
  const there = view.line.computers.find((one) => one.name === held.run.on);
  return there && there.name !== name && (there.heard ?? 0) >= (heard ?? 0) ? there.there_before?.find(({ run }) => run === held.run.run)?.memory_mb ?? 0 : usesMemory(view, held);
}
/** What the jobs of one computer hold, what was reckoned for them, and what some of them hold beyond that. */
export function memoryReckoned(view: View, computer: Computer): { readonly jobs_mb: number; readonly reckoned_mb: number; readonly over_mb: number } {
  let [jobs_mb, reckoned_mb, over_mb] = [0, 0, 0];
  for (const held of stillOn(view, computer)) {
    const [holds, reckoned] = [usesMemory(view, held), memoryFor(view, asksOn(held.job.asks, computer.facts.system), true, runsFor(view, computer, 'now', () => held.run.cores)) ?? GUESS_MB];
    jobs_mb += holds; reckoned_mb += reckoned; over_mb += Math.max(0, holds - reckoned);
  }
  return { jobs_mb, reckoned_mb, over_mb };
}
/** What a later look needs to judge a rule for cores: those that other work and jobs used in the last minute, and those that its jobs were given. `null`: nobody has said it. */
export type CoresReckoned = { readonly processors: number; readonly others: number | null; readonly jobs: number | null; readonly given: number };
export function coresReckoned(view: View, computer: Computer): CoresReckoned {
  const { facts, minute, there } = computer;
  const [all, outside] = facts.blind ? [null, null] : [minute?.used ?? null, minute?.outside ?? null];
  return {
    processors: facts.processors, given: there.reduce((so, { cores }) => so + cores, 0), jobs: all === null || outside === null ? null : Math.max(0, all - outside),
    others: outside === null || facts.outside_cores === null ? null : besideOn(view, computer, (one, of) => one.minute?.[of] ?? one.facts[`${of}_cores`]),
  };
}
/** So long a run is measured before it has shown what an unknown command takes, and so long one on the graphics card, which loads a model first. */
const [SHOWN_MS, CARD_SHOWN_MS] = [60_000, 300_000];
export const hasShown = ({ begun }: Run, { heard }: Computer, within = SHOWN_MS): boolean => begun !== null && heard !== null && heard - begun >= within;
/** What its earlier runs held is set aside for it from the start, or what it holds when that is more. */
const memoryBy = (count: Count) => once((view, held: Held): number => {
  const { run } = held;
  const asks = asksOfRun(view.line, held.job.asks, run);
  const there = view.line.computers.find(({ name }) => name === run.on);
  return Math.max(leastOfShare(view, held.job), memoryFor(view, asks, true, there ? runsFor(view, there, count, () => run.cores) : 'last') ?? 0, usesMemory(view, held));
});
const memoryOf: Readonly<Record<Count, ReturnType<typeof memoryBy>>> = { now: memoryBy('now'), late: memoryBy('late') };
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
  const isUnknown = memoryFor(view, asksOn(job.asks, computer.facts.system), true) === null;
  const guesses = new Map<Name, number>();
  for (const one of besides(line, computer)) {
    if (isSilent(view, one)) continue;
    for (const held of heldOn(view, one.name)) {
      const { run, job: { since } } = held;
      const asks = asksOn(held.job.asks, one.facts.system);
      const from = run.begun ?? run.given;
      if (run.end || hasShown(run, one, asks.gpu ? CARD_SHOWN_MS : SHOWN_MS) || (!asks.gpu && (job.asks.now || (run.begun === null && now.awake - run.given >= SHOWN_MS)))) continue;
      if (from >= job.since + (asks.gpu ? settings.agedMinutes * 60_000 : SHOWN_MS) && !(isUnknown && since <= job.since)) continue;
      const card = cardFor(view, asks, one);
      const guess = card ? card.takes_mb : memoryFor(view, asks, true) === null ? memoryFor(view, asks) ?? GUESS_MB : 0;
      if (guess > 0) guesses.set(one.name, (guesses.get(one.name) ?? 0) + Math.max(0, guess - memoryOf.now(view, held)));
    }
  }
  return guesses;
}
const NONE: Guesses = new Map();
const guessed = (guesses: Guesses, all: readonly Computer[]) => all.reduce((sum, { name }) => sum + (guesses.get(name) ?? 0), 0);
/** What programs of the person on these will still take, or hold. */
const keptOn = (view: View, all: readonly Computer[], what: 'will_mb' | 'held_mb') => heardOf(view, all).reduce((sum, { facts }) => sum + (facts.kept_memory?.[what] ?? 0), 0);
/** Both together, there and in its group. 0: none runs. */
export const memoryKept = once((view, computer: Computer): number => { const all = besides(view.line, computer); return keptOn(view, all, 'will_mb') + keptOn(view, all, 'held_mb'); });
type Counted = { readonly count: Count; readonly whole: boolean; readonly guesses: Guesses };
/**
 * What is free on one of these, without what those that run there will still fill. `whole`: when they are over. `null`: it does not say.
 * What is free now is the lower one of its last two words, because one look can meet a pause.
 */
function memoryFree(view: View, one: Computer, those: readonly Computer[], { count, whole, guesses }: Counted): number | null {
  const { facts: { memory_free_mb: last, memory_mb }, free_before } = one;
  if (last === null || isSilent(view, one)) return null;
  const free = count === 'late' ? last : Math.min(last, free_before ?? last) - spareOf(memory_mb);
  return free - those.flatMap((its) => stillOn(view, its)).reduce((sum, held) => sum + (whole ? 0 : memoryOf[count](view, held)) - seenBy(view, one, held), 0) - keptOn(view, those, 'will_mb') - guessed(guesses, those);
}
/** The same from all that there is, less what everything else holds on average. */
function memoryBeside(view: View, all: readonly Computer[], { count, whole, guesses }: Counted): number | null {
  const total = mostOf(all.flatMap(({ facts }) => facts.memory_mb ?? []));
  const held = whole ? 0 : all.flatMap((one) => stillOn(view, one)).reduce((sum, one) => sum + memoryOf[count](view, one), 0);
  return total === null ? null : total - held - taken(view, all, 'memory_mb', 1, () => count === 'late' ? LATE_SPARE_MB : spareOf(total)) - keptOn(view, all, 'will_mb') - guessed(guesses, all);
}
/** What is free counts, and where nobody says it the average. */
const leftThere = (view: View, one: Computer, those: readonly Computer[], counted: Counted): number | null => memoryFree(view, one, those, counted) ?? memoryBeside(view, those, counted);
/** Memory that is left for one more job there and in its group, or nothing when nobody has said how much there is. `whole`: as if no job ran. `guesses`: less these. */
export const memoryLeft = (view: View, computer: Computer, count: Count = 'now', whole = false, guesses = NONE): number | null => whole || guesses !== NONE ? leftBy(view, computer, { count, whole, guesses }) : leftNow[count](view, computer);
const leftNow = { now: once((view, computer: Computer) => leftBy(view, computer, { count: 'now', whole: false, guesses: NONE })), late: once((view, computer: Computer) => leftBy(view, computer, { count: 'late', whole: false, guesses: NONE })) };
/** The one around the others of its group, by its name, because a machine inside may say as much memory as it has. What that one says of the memory goes for all of them. */
const isOuter = ({ name, facts }: Computer) => facts.group === null || facts.group.alone === name;
/** All whose jobs lie in the memory of which this one speaks. */
export const insideOf = (line: Line, computer: Computer): readonly Computer[] => isOuter(computer) ? besides(line, computer) : [computer];
/** The jobs of a virtual machine have to fit into its own memory, and all of the group into that of the computer around it. */
function leftBy(view: View, computer: Computer, counted: Counted): number | null {
  return least([isOuter(computer) ? null : leftIn(view, computer, [computer], counted), leftTogether(view, besides(view.line, computer), counted)]);
}
const least = (all: readonly (number | null)[]): number | null => { const known = all.filter((one) => one !== null); return known.length > 0 ? Math.min(...known) : null; };
const leftIn = (view: View, one: Computer, those: readonly Computer[], counted: Counted): number | null =>
  counted.count === 'now' ? leftThere(view, one, those, counted) : least([memoryFree(view, one, those, counted), memoryBeside(view, those, counted)]);
/** In a group of which nobody speaks for the memory of all, the most that one of them has is taken for it. */
function leftTogether(view: View, all: readonly Computer[], counted: Counted): number | null {
  const around = all.find(isOuter);
  return around ? leftIn(view, around, all, counted) : memoryBeside(view, all, counted);
}
/** The same line and computer as if no program ran there and in its group for which the person has memory kept. */
export const withoutPrograms = once((view, computer: Computer): readonly [View, Computer] => {
  const all = besides(view.line, computer);
  const held = (one: Computer) => one.facts.kept_memory?.held_mb ?? 0;
  const without = (one: Computer): Computer => {
    if (!all.includes(one)) return one;
    const { memory_free_mb: free } = one.facts;
    const comes = insideOf(view.line, one).reduce((sum, its) => sum + held(its), 0);
    return {
      ...one, ...one.free_before != null && { free_before: one.free_before + comes }, facts: { ...one.facts, kept_memory: null, memory_free_mb: free === null ? null : free + comes },
      outside: { ...one.outside, memory_mb: one.outside.memory_mb === null ? null : Math.max(0, one.outside.memory_mb - held(one)) },
    };
  };
  return [view.with({ line: { ...view.line, computers: view.line.computers.map(without) } }), without(computer)];
});
/** The same as `coresSpared`, of the memory. For a guess none is kept. */
export const memorySpared = (view: View, job: Job, computer: Computer): number => Math.max(...countsFor(view, job, computer).map((count) => sparedBy(view, job, computer, count)));
function sparedBy(view: View, job: Job, computer: Computer, count: Count): number {
  const needs = memoryAwaited(view, job, computer, true, count);
  if (needs === 0) return Infinity;
  const counted: Counted = { count, whole: false, guesses: NONE };
  const left = leftTogether(view, besides(view.line, computer), counted);
  const own = count === 'now' ? leftThere(view, computer, [computer], counted) : memoryBeside(view, [computer], counted);
  return left === null ? Infinity : left + Math.max(0, needs - (own ?? Infinity)) - needs;
}

/** A program whose average is a little over a number of cores needs no other one. */
const whole = (cores: number) => Math.max(1, Math.ceil(cores - 0.15));
const setFor = ({ settings }: View, { project, command, limits }: Handed, name: Name) => settings.rooms?.has(name) ? limits.cores
  : settings.setAside.find((one) => one.project === project && command !== null && isMeant(one.command, command.split(' ')) && (one.on === null || one.on.includes(name)))?.cores;

/** Cores that its runs show there: what they usually use, or the most of the last ones. */
const shownCores = ({ settings }: View, shown: Shown | null, name: Name) => settings.rooms?.has(name) ? shown?.middle : shown?.cores;
/** What it is reckoned with, a guess that it takes more included. */
export function measuredFor(view: View, all: Handed, name: Name, sure = false): number | null {
  const asks = asksOfRun(view.line, all, { on: name });
  const shown = shownOf(view, asks, sure);
  return shown?.grows?.to ?? shownCores(view, shown, name) ?? saidOf(asks, sure)?.cores ?? null;
}
/** Where what is used decides, a command that nobody has measured gets so many. */
const UNKNOWN_CORES = 2;
/** Cores for a job on a computer that stands empty. None there can hold more than there are. */
export function mostFor(view: View, all: Handed, computer: Computer): number {
  const asks = asksOn(all, computer.facts.system);
  const room = roomAt(view, computer);
  if (asks.gpu && (room || computer.facts.cores !== null)) return 0;
  const { guessCores, briefSeconds, briefCores } = on(view.settings, computer.name);
  const shown = shownOf(view, asks);
  const measured = measuredFor(view, asks, computer.name);
  if (room) return Math.max(1, Math.min(setFor(view, asks, computer.name) ?? (measured === null ? UNKNOWN_CORES : whole(measured)), limitOf(view.settings, computer) || computer.facts.processors, groupLimit(view, computer)));
  const longest = mostOf([...shown?.seconds ?? [], ...shown?.red_seconds ?? []]);
  const isBrief = asks.short || (longest !== null && longest <= briefSeconds);
  const cores = setFor(view, asks, computer.name) ?? (measured === null ? guessCores : isBrief ? Math.min(briefCores, whole(measured)) : whole(measured));
  return Math.max(1, Math.min(cores, limitOf(view.settings, computer) || computer.facts.processors, groupLimit(view, computer)));
}
/** Those to set aside for it now. That a command which still grows can use twice as many is a guess, so it waits for no more than it had. */
export const wantsFor = (view: View, all: Handed, computer: Computer): number => wantsBy(view)(all, computer);
const wantsBy = once((view, _: void) => forBoth((all: Handed, computer: Computer): number => {
  const asks = asksOn(all, computer.facts.system);
  const [most, shown] = [mostFor(view, asks, computer), shownOf(view, asks)];
  if (!shown?.grows || setFor(view, asks, computer.name) !== undefined) return most;
  return Math.min(most, Math.max(whole(shownCores(view, shown, computer.name) ?? 0), shown.grows.had, freeOn(view, computer)));
}));
/** Seconds until a run is usually over, less than none when it is late, or nothing when nobody knows it. */
const leftOf = once((view, { job, run }: Held): number | null => {
  const usual = usualSeconds(view, asksOfRun(view.line, job.asks, run));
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
  const ends = besides(view.line, computer).flatMap((one) => stillOn(view, one).map((held) => ({ cores: countOf(view, one, held), isHere: one === computer, seconds: within(held) }))).sort((a, b) => a.seconds - b.seconds);
  for (const one of ends) {
    if (one.isHere) here += one.cores;
    together += one.cores;
    if (Math.min(here, together) + REST >= cores) return one.seconds === Infinity ? null : one.seconds;
  }
  return null;
}
/** So long a job waits for all of its cores when nobody can tell when they come free. */
const FEWER_MS = 300_000;
/**
 * Whether it is over sooner on the cores that are free now than on all of those that it could wait for. One that wants quiet measures
 * itself, for a number that a person has set nobody else decides, and of an unknown command nobody knows what half of it is.
 * A share is known by the last runs of its work, also when none was of its number.
 */
export const isSoonerOn = (view: View, job: Job, computer: Computer): boolean => soonerBy(view)(job, computer);
const soonerBy = once((view, _: void) => forBoth((job: Job, computer: Computer): boolean => {
  const asks = asksOn(job.asks, computer.facts.system);
  const { own, group } = roomOf(view, computer);
  const [wants, free] = [wantsFor(view, asks, computer), freeThroughout(view, computer)];
  const half = Math.ceil(wants / 2);
  const all = Math.min(wants, Math.max(half, fullOf(view, computer, Math.min(own, group))));
  if (free < half || freeOn(view, computer) >= all || asks.alone || asks.gpu || setFor(view, asks, computer.name) !== undefined || measuredFor(view, asks, computer.name, !asks.measured?.reckoned) === null) return false;
  const [usual, within] = [usualSeconds(view, asks), freeWithin(view, computer, all)];
  if (usual === null || within === null) return view.now.awake - job.since >= FEWER_MS;
  return usual * wants / free < within + usual * wants / all;
}));
/**
 * Those that it gets. Where something else always runs a wide job would never fit, so it may start with half of what it takes. Beside
 * other jobs that holds when it is over sooner so, and after a long wait in any case. After twice as long it takes whatever is free.
 */
export const coresFor = (view: View, job: Job, computer: Computer): number => coresBy(view)(job, computer);
const coresBy = once((view, _: void) => forBoth((job: Job, computer: Computer): number => {
  const wants = wantsFor(view, job.asks, computer);
  const { own, group } = roomOf(view, computer);
  const mayShare = isAged(view, job) && limitOf(view.settings, computer) !== 0;
  const room = mayShare ? freeOn(view, computer) : isSoonerOn(view, job, computer) ? freeThroughout(view, computer) : fullOf(view, computer, Math.min(own, group));
  const isAnyEnough = isAged(view, job, 2) || (roomAt(view, computer) !== undefined && isEmpty(view, computer));
  return Math.min(wants, Math.max(isAnyEnough ? 1 : Math.ceil(wants / 2), room));
}));
/** A run with fewer cores than it takes needs so many times as long. */
export const slowed = ({ cores, wants }: Run) => cores > 0 && cores < wants ? wants / cores : 1;
/**
 * How many processes it is told to start. Until it is known what a command takes, those cores that it gets, because more processes than
 * cores make each one slow. From then on the same number each time, or a runner that obeys it would get fewer with every run, but at most
 * twice its cores: a command that waits a lot is given few, and with many processes on them each test would reach its limit. One that
 * gets fewer cores than it takes is told so too, and from such a run nobody learns.
 */
export function toldFor(view: View, its: Handed, computer: Computer, cores: number): number {
  const asks = asksOn(its, computer.facts.system);
  const all = setFor(view, asks, computer.name) ?? of(view.settings, computer.name).told ?? (limitOf(view.settings, computer) || computer.facts.processors);
  const isHeld = (roomAt(view, computer) !== undefined || computer.facts.cores !== null) && cores > 0;
  const isOpen = measuredFor(view, asks, computer.name) === null || !!shownOf(view, asks)?.grows;
  return Math.max(1, cores < wantsFor(view, asks, computer) ? cores : isHeld ? Math.min(all, isOpen ? cores : 2 * cores) : all);
}
/** A run of a command whose own words nobody has measured is weighed while it runs. */
export const isWeighed = (view: View, asks: Handed, name: Name) =>
  !asks.gpu && !view.settings.rooms?.has(name) && setFor(view, asks, name) === undefined && measuredFor(view, asks, name, true) === null;
export const weighed = whole;

/** So coarse are the numbers of a job without names. Exact ones would show which of them were the same command. */
const [STEP_MB, STEP_SECONDS] = [256, 30];
/**
 * What a job that stays at home says of its earlier runs. The queue cannot see that such a command still grows, so the cores are worked
 * out on the computer where it was typed, with what is free there now. More memory than it ever has for jobs would keep the job waiting
 * for good, and nobody would measure it again. A job for the graphics card says it all the same, or it would start into a lack of memory. This line knows no run that the queue gave out, so what is free now would say too little.
 */
export function measuredFrom(now: View, all: Handed, its: Computer): Measured | null {
  const asks = asksOn(all, its.facts.system);
  // A program of the person goes again, so what it takes is no reason to say less.
  const [view, computer] = withoutPrograms(now, its);
  // What only others under its entry suggest goes along when nothing is known of its own words, and is called a guess.
  const own = shownOf(view, asks, true);
  const shown = own ?? shownOf(view, asks);
  if (!shown) return null;
  const [held, seconds] = [memoryKnown(view, asks), usualSeconds(view, asks, own !== null)];
  const memory_mb = held === null ? null : Math.max(0, Math.min(held, asks.gpu ? Infinity : memoryBeside(view, [computer], { count: 'now', whole: true, guesses: NONE }) ?? Infinity));
  return {
    cores: shown.cores !== null ? wantsFor(view, asks, computer) : null,
    memory_mb: memory_mb === null ? null : Math.floor(memory_mb / STEP_MB) * STEP_MB, seconds: seconds === null ? null : Math.ceil(seconds / STEP_SECONDS) * STEP_SECONDS,
    ...!own && { guess: true },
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
