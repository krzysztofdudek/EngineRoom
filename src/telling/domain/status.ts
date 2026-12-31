// How the computers stand, as one reader may see it.
import type { Name } from '../../shared/domain/texts.ts';
import { calls, seenJob, seesArea, seesComputer, seesGroup, seesMoney, type Sees } from './sees.ts';
import type { Alone, Braked, Computer, Group, Held, MemoryBraked, Money, ResortedTo, Runs, Stands, Unusual, Waits } from './stands.ts';
import type { Limit } from './codes.ts';

/** `gpuJobs`: so many of `jobs` are on a graphics card. */
export type Hidden = { readonly jobs: number; readonly gpuJobs: number; readonly cores: number; readonly computers: number };
/** `on` is nothing when the reader may see the job and not the computer. */
export type SeenRuns = Omit<Runs, 'on'> & { readonly on: Name | null };
export type SeenGroup = {
  readonly name: Name | null; readonly cores: number; readonly given: number; readonly held: readonly Held[] | null; readonly limits: readonly Limit[] | null; readonly onlyOwnJobs: boolean | null; readonly brake: Braked | null; readonly memoryBrake: MemoryBraked | null; readonly lastResort: ResortedTo | null; readonly whole: Group['whole'];
  readonly computers: readonly Computer[]; readonly runs: readonly SeenRuns[]; readonly hidden: Hidden;
};
export type SeenStands = {
  readonly at: number; readonly maySteer: boolean; readonly groups: readonly SeenGroup[]; readonly waits: readonly Waits[]; readonly waitsHidden: number;
  readonly rented: (Money & { readonly runs: readonly Runs[]; readonly hidden: number }) | null;
  readonly unusual: readonly Unusual[]; readonly wrongTuning: Stands['wrongTuning'];
};

const coresOf = (runs: readonly Runs[]) => runs.reduce((sum, { cores }) => sum + cores, 0);

function groupSeen(sees: Sees, stands: Stands, group: Group, all: readonly Runs[]): SeenGroup {
  const runs = all.filter(({ on }) => group.computers.some(({ name }) => name === on));
  const [counted, named] = [runs.filter((one) => seenJob(sees, one) === 'counted'), seesGroup(sees, group)];
  const computers = group.computers.filter((one) => seesComputer(sees, one));
  // A virtual machine shares the numbers of the computer around it, and whoever sees only the machine learns nothing of that one.
  const ifSeen = <Its extends { readonly of: Name }>(its: Its | null) => its && computers.some(({ name }) => name === its.of) ? its : null;
  return {
    name: named ? group.name : null, cores: group.cores, given: coresOf(runs), limits: named ? group.limits : null, onlyOwnJobs: named ? group.onlyOwnJobs : null, brake: ifSeen(group.brake), memoryBrake: ifSeen(group.memoryBrake), lastResort: ifSeen(group.lastResort), whole: { ...group.whole, used: ifSeen(group.whole.used) },
    // Why somebody holds a computer are his own words, and may name what nobody else may see.
    held: named ? group.held.map(({ why, on, ...one }) => {
      const [out, seen] = [on ?? group.computers.map(({ name }) => name), computers.map(({ name }) => name)];
      const shown = out.filter((name) => seen.includes(name));
      return { ...one, why: shown.length ? why : null, on: on && shown };
    }) : null,
    computers, runs: runs.filter((one) => seenJob(sees, one) === 'whole').map((one) => ({ ...one, on: calls(sees, stands, one.on) ? one.on : null })),
    hidden: { jobs: counted.length, gpuJobs: counted.filter(({ gpu }) => gpu).length, cores: coresOf(counted), computers: group.computers.length - computers.length },
  };
}

function aloneSeen(sees: Sees, stands: Stands, alone: Alone): Alone {
  const on = alone.on !== null && calls(sees, stands, alone.on) ? alone.on : null;
  return seenJob(sees, alone) === 'whole' ? { ...alone, on } : { ...alone, on, number: null, project: null };
}
export function statusFor(sees: Sees, stands: Stands): SeenStands {
  const { at, groups, runs, waits, rented, unusual, wrongTuning } = stands;
  const onRented = runs.filter(({ on }) => !groups.some(({ computers }) => computers.some(({ name }) => name === on)));
  const money = rented && seesMoney(sees, rented) ? rented : null;
  return {
    at, maySteer: sees.steers,
    groups: groups.filter(({ cores }) => cores > 0).map((group) => groupSeen(sees, stands, group, runs)),
    waits: waits.filter((one) => seenJob(sees, one) === 'whole').map((one) => ({ ...one, on: one.on !== null && calls(sees, stands, one.on) ? one.on : null, reasons: one.reasons.filter(({ on }) => calls(sees, stands, on)).map((its) => ({ ...its, alone: its.alone && aloneSeen(sees, stands, its.alone) })) })),
    waitsHidden: waits.filter((one) => seenJob(sees, one) === 'counted').length,
    // Which project a computer worked for is for whoever may see all jobs.
    rented: money && { ...money, more: sees.steers ? money.more : { ...money.more, each: money.more.each.map(({ empty: _, ...one }) => one) }, areas: money.areas.filter((area) => seesArea(sees, area)), runs: onRented.filter((one) => seenJob(sees, one) === 'whole'), hidden: onRented.filter((one) => seenJob(sees, one) === 'counted').length },
    unusual: unusual.filter(({ what }) => money || (what !== 'money-ends' && what !== 'renting-stopped')).map((one) => one.computer === null || calls(sees, stands, one.computer) ? one : { ...one, computer: null }),
    wrongTuning: sees.steers ? wrongTuning : [],
  };
}
