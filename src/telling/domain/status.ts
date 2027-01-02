// How the computers stand, as one reader may see it.
import type { Kind } from '../../shared/domain/ways.ts';
import type { Name } from '../../shared/domain/texts.ts';
import { calls, seenJob, seesArea, seesComputer, seesGroup, seesMoney, seesProject, type Sees } from './sees.ts';
import type { Alone, Avoids, Braked, Computer, Group, Held, InShares, MemoryBraked, Money, OfProject, OneShare, ResortedTo, Runs, Stands, Unusual, Waits } from './stands.ts';
import type { Limit } from './codes.ts';
import { takesPart } from './line.ts';
import { otherSystemsOf, standingOf, stateOf, whyOf, type OtherSystems, type Standing, type State } from './standing.ts';
import { todayFor, type Today } from './today.ts';

/** Without the names that the reader may not see. */
export type SeenWord = Pick<OfProject, 'since' | 'until'> & { readonly project: Name | null; readonly typedOn: Name | null };
export type SeenAvoid = SeenWord & Pick<Avoids, 'project' | 'on' | 'because'>;
/** `gpuJobs`: so many of `jobs` are on a graphics card. */
export type Hidden = { readonly jobs: number; readonly gpuJobs: number; readonly cores: number; readonly computers: number };
/** `on` is nothing when the reader may see the job and not the computer. */
export type SeenShares = Omit<InShares, 'running'> & { readonly running: readonly (Omit<OneShare, 'on'> & { readonly on: Name | null })[] };
export type SeenRuns = Omit<Runs, 'on' | 'shares'> & { readonly on: Name | null; readonly shares?: SeenShares };
export type SeenGroup = {
  readonly name: Name | null; readonly cores: number; readonly given: number; readonly held: readonly Held[] | null; readonly limits: readonly Limit[] | null; readonly onlyOwnJobs: boolean | null; readonly brake: Braked | null; readonly memoryBrake: MemoryBraked | null; readonly lastResort: ResortedTo | null; readonly whole: Group['whole']; readonly mode: Group['mode'];
  readonly computers: readonly Computer[]; readonly runs: readonly SeenRuns[]; readonly hidden: Hidden;
};
/** For everybody: since when no job gets a place, or something is missing here, because of a fault of Engine Room itself. */
export type InItself = { readonly nothingBegins: number | null; readonly listIncomplete: number | null };
export type SeenStands = {
  readonly at: number; readonly maySteer: boolean; readonly groups: readonly SeenGroup[]; readonly waits: readonly Waits[]; readonly waitsHidden: number;
  readonly rented: (Money & { readonly runs: readonly Runs[]; readonly hidden: number }) | null;
  readonly unusual: readonly Unusual[]; readonly wrongTuning: Stands['wrongTuning'];
  /** Only for whoever may pause. */
  readonly faults: Stands['faults'];
  readonly inItself: InItself | null;
  readonly otherSystems: readonly OtherSystems[]; readonly standing: readonly Standing[]; readonly state: State; readonly today: Today;
  readonly first: SeenWord | null;
  /** `avoidsHidden`: so many more, of which the reader may not see the project or the computer. */
  readonly avoids: readonly SeenAvoid[]; readonly avoidsHidden: number;
  /** Only for whoever may use it. `reaches`: how many computers it stops, and how many of them the reader may not see. */
  readonly pause: { readonly now: Stands['pause']; readonly running: number; readonly reaches: { readonly computers: number; readonly hidden: number } } | null;
};

/** The cores that these have on some computers. Shares of one job can be on several. */
const coresOf = (runs: readonly Runs[], isThere: (on: Name) => boolean) => runs.flatMap((one): readonly Pick<OneShare, 'on' | 'cores'>[] => one.shares?.running ?? [one]).reduce((sum, { on, cores }) => isThere(on) ? sum + cores : sum, 0);

function runSeen(sees: Sees, stands: Stands, { shares, ...one }: Runs): SeenRuns {
  const on = (name: Name) => calls(sees, stands, name) ? name : null;
  const seenOn = <T extends { readonly on: Name; readonly onSystem?: Kind }>({ onSystem, ...its }: T) => ({ ...its, on: on(its.on), ...onSystem && on(its.on) && { onSystem } });
  return { ...seenOn(one), ...shares && { shares: { ...shares, running: shares.running.map(seenOn) } } };
}
function groupSeen(sees: Sees, stands: Stands, group: Group, all: readonly Runs[]): SeenGroup {
  const isThere = (on: Name) => group.computers.some(({ name }) => name === on);
  const runs = all.filter(({ on }) => isThere(on));
  const [counted, named] = [runs.filter((one) => seenJob(sees, one) === 'counted'), seesGroup(sees, group)];
  const computers = group.computers.filter((one) => seesComputer(sees, one));
  // A virtual machine shares the numbers of the computer around it, and whoever sees only the machine learns nothing of that one.
  const ifSeen = <Its extends { readonly of: Name }>(its: Its | null) => its && computers.some(({ name }) => name === its.of) ? its : null;
  return {
    name: named ? group.name : null, cores: group.cores, given: coresOf(all, isThere), limits: named ? group.limits : null, onlyOwnJobs: named ? group.onlyOwnJobs : null, brake: ifSeen(group.brake), memoryBrake: ifSeen(group.memoryBrake), lastResort: ifSeen(group.lastResort), whole: { ...group.whole, used: ifSeen(group.whole.used) }, mode: named ? group.mode : null,
    // Why somebody holds a computer are his own words, and may name what nobody else may see.
    held: named ? [...stands.pause ? [{ by: 'person', why: sees.steers ? stands.pause.because : null, until: stands.pause.until, on: null } as const] : [], ...group.held.map(({ why, on, ...one }) => {
      const [out, seen] = [on ?? group.computers.map(({ name }) => name), computers.map(({ name }) => name)];
      const shown = out.filter((name) => seen.includes(name));
      return { ...one, why: shown.length ? why : null, on: on && shown };
    })] : null,
    computers, runs: runs.filter((one) => seenJob(sees, one) === 'whole').map((one) => runSeen(sees, stands, one)),
    hidden: { jobs: counted.length, gpuJobs: counted.filter(({ gpu }) => gpu).length, cores: coresOf(all.filter((one) => seenJob(sees, one) === 'counted'), isThere), computers: group.computers.length - computers.length },
  };
}

function aloneSeen(sees: Sees, stands: Stands, alone: Alone): Alone {
  const on = alone.on !== null && calls(sees, stands, alone.on) ? alone.on : null;
  return seenJob(sees, alone) === 'whole' ? { ...alone, on } : { ...alone, on, number: null, project: null };
}
const wordSeen = (sees: Sees, stands: Stands, one: OfProject): SeenWord =>
  ({ project: seesProject(sees, one) ? one.project : null, typedOn: one.typedOn === sees.self || calls(sees, stands, one.typedOn) ? one.typedOn : null, since: one.since, until: one.until });
const avoidsSeen = (sees: Sees, stands: Stands): readonly SeenAvoid[] =>
  stands.avoids.flatMap((one) => seesProject(sees, one) && calls(sees, stands, one.on) ? [{ ...wordSeen(sees, stands, one), project: one.project, on: one.on, because: one.because }] : []);
export function statusFor(sees: Sees, stands: Stands): SeenStands {
  const { at, groups, runs, waits, rented, unusual, wrongTuning, pause, pauses, typed, lately, faults } = stands;
  const onRented = runs.filter(({ on }) => !groups.some(({ computers }) => computers.some(({ name }) => name === on)));
  const money = rented && seesMoney(sees, rented) ? rented : null;
  const there = groups.filter(takesPart).flatMap(({ computers }) => computers);
  const shown = groups.filter(takesPart).map((group) => groupSeen(sees, stands, group, runs));
  const waitsSeen = waits.filter((one) => seenJob(sees, one) === 'whole').map(({ otherSystem: other, ...one }) => { const free = other?.free.filter((name) => calls(sees, stands, name)) ?? []; return { ...one, ...other && free.length && { otherSystem: { ...other, free } }, on: one.on !== null && calls(sees, stands, one.on) ? one.on : null, reasons: one.reasons.filter(({ on }) => calls(sees, stands, on)).map((its) => ({ ...its, alone: its.alone && aloneSeen(sees, stands, its.alone) })) }; });
  const unusualSeen = unusual.filter(({ what }) => money || (what !== 'money-ends' && what !== 'renting-stopped')).map((one) => one.computer === null || calls(sees, stands, one.computer) ? one : { ...one, computer: null });
  const [nothingBegins = null, listIncomplete = null] = (['nothing-begins', 'not-shown'] as const).map((does) => faults.find((one) => one.does === does)?.since ?? null);
  const inItself = nothingBegins === null && listIncomplete === null ? null : { nothingBegins, listIncomplete };
  const beside = { pause, pauses, groups, rented: money };
  const avoids = avoidsSeen(sees, stands);
  // A job without a name for this reader makes it slow too. It gives a code and an hour, and nothing of whose it is.
  const told = waits.filter((one) => seenJob(sees, one) !== 'untold').map((job) => ({ job, why: whyOf(job, beside, (name) => calls(sees, stands, name)) }));
  return {
    otherSystems: otherSystemsOf(waitsSeen),
    standing: standingOf(told.filter(({ job }) => seenJob(sees, job) === 'whole')), today: todayFor(sees, typed, lately, at),
    state: stateOf(told, beside, unusualSeen, lately, at, nothingBegins),
    pause: sees.steers ? { now: pause, running: runs.length, reaches: { computers: there.length, hidden: there.filter((one) => !seesComputer(sees, one)).length } } : null,
    first: stands.first && wordSeen(sees, stands, stands.first), avoids, avoidsHidden: stands.avoids.length - avoids.length,
    at, maySteer: sees.steers,
    groups: shown,
    waits: waitsSeen,
    waitsHidden: waits.filter((one) => seenJob(sees, one) === 'counted').length,
    // Which project a computer worked for is for whoever may see all jobs.
    rented: money && { ...money, more: sees.steers ? money.more : { ...money.more, each: money.more.each.map(({ empty: _, ...one }) => one) }, areas: money.areas.filter((area) => seesArea(sees, area)), runs: onRented.filter((one) => seenJob(sees, one) === 'whole'), hidden: onRented.filter((one) => seenJob(sees, one) === 'counted').length },
    unusual: unusualSeen,
    wrongTuning: sees.steers ? wrongTuning : [], faults: sees.steers ? faults : [], inItself,
  };
}
